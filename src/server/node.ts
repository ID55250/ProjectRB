// Node.js server: static client + JSON API + WebSocket rooms.
// Used for local development, self-hosting (Docker/Render/Fly/Railway) and e2e tests.

import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { WebSocketServer, type WebSocket } from 'ws';
import { loadGameData } from '../data/index.ts';
import { LENGTHS, MODES, isRoomCode } from '../shared/protocol.ts';
import type { MatchLength, ModeId } from '../shared/types.ts';
import { CLOSE, RoomHub, randomRoomCode, randomSeed, type HubSocket, type Scheduler } from './hub.ts';

const PORT = Number(process.env.PORT ?? 8787);
const HOST = process.env.HOST ?? '0.0.0.0';
const MAX_ROOMS = Number(process.env.MAX_ROOMS ?? 500);
const here = dirname(fileURLToPath(import.meta.url));
const STATIC_DIR = resolve(process.env.STATIC_DIR ?? join(here, '..', 'client'));
const serveStatic = existsSync(join(STATIC_DIR, 'index.html'));

const data = loadGameData();
const catalogBody = JSON.stringify(data.catalog);
const catalogGzip = gzipSync(catalogBody);
const catalogTag = `"${data.catalog.version}"`;

const rooms = new Map<string, RoomHub>();

class NodeScheduler implements Scheduler {
  private t: NodeJS.Timeout | null = null;
  set(at: number, fn: () => void) {
    this.clear();
    this.t = setTimeout(fn, Math.max(0, at - Date.now()));
  }
  clear() {
    if (this.t) clearTimeout(this.t);
    this.t = null;
  }
}

function createRoom(mode: ModeId, length: MatchLength): RoomHub | null {
  if (rooms.size >= MAX_ROOMS) return null;
  for (let i = 0; i < 50; i++) {
    const code = randomRoomCode();
    if (rooms.has(code)) continue;
    const hub = RoomHub.create(data, code, mode, length, randomSeed(), new NodeScheduler(), Date.now, {
      onDead: () => rooms.delete(code),
    });
    rooms.set(code, hub);
    return hub;
  }
  return null;
}

// ----- tiny per-IP rate limiter for room creation ---------------------------------------
const createHits = new Map<string, { n: number; reset: number }>();
function allowCreate(ip: string): boolean {
  const now = Date.now();
  const e = createHits.get(ip);
  if (!e || now > e.reset) {
    createHits.set(ip, { n: 1, reset: now + 60_000 });
    return true;
  }
  e.n += 1;
  return e.n <= 20;
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, e] of createHits) if (now > e.reset) createHits.delete(ip);
}, 60_000).unref();

// ----- HTTP ---------------------------------------------------------------------------
const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' ws: wss:; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
};

function json(res: ServerResponse, status: number, body: unknown) {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
  res.end(text);
}

function readBody(req: IncomingMessage, limit = 2048): Promise<string> {
  return new Promise((resolveBody, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

function sendFile(res: ServerResponse, file: string, immutable: boolean) {
  const type = MIME[extname(file)] ?? 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': type,
    'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
    ...SECURITY_HEADERS,
  });
  createReadStream(file).pipe(res);
}

function handleStatic(req: IncomingMessage, res: ServerResponse, pathname: string) {
  if (!serveStatic) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Client not built. Run `npm run build` or use `npm run dev`.');
    return;
  }
  const rel = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '');
  const file = resolve(STATIC_DIR, rel);
  if (file.startsWith(STATIC_DIR + sep) && existsSync(file) && statSync(file).isFile()) {
    sendFile(res, file, rel.startsWith('assets' + sep) || rel.startsWith('assets/'));
    return;
  }
  // SPA fallback for page navigations (e.g. /room/123456)
  if (req.method === 'GET' && !extname(rel)) {
    sendFile(res, join(STATIC_DIR, 'index.html'), false);
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain', ...SECURITY_HEADERS });
  res.end('Not found');
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = url.pathname;
    if (path === '/api/health') return json(res, 200, { ok: true, rooms: rooms.size });
    if (path === '/api/catalog') {
      if (req.headers['if-none-match'] === catalogTag) {
        res.writeHead(304, { ETag: catalogTag });
        res.end();
        return;
      }
      const gzip = /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? ''));
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        ETag: catalogTag,
        Vary: 'Accept-Encoding',
        ...(gzip ? { 'Content-Encoding': 'gzip' } : {}),
        ...SECURITY_HEADERS,
      });
      res.end(gzip ? catalogGzip : catalogBody);
      return;
    }
    if (path === '/api/rooms' && req.method === 'POST') {
      const ip = req.socket.remoteAddress ?? 'unknown';
      if (!allowCreate(ip)) return json(res, 429, { error: 'Too many rooms created. Try again in a minute.' });
      let body: { mode?: unknown; length?: unknown } = {};
      try {
        body = JSON.parse((await readBody(req)) || '{}');
      } catch {
        return json(res, 400, { error: 'Bad request' });
      }
      const mode = MODES.includes(body.mode as ModeId) ? (body.mode as ModeId) : 'club';
      const length = LENGTHS.includes(body.length as MatchLength) ? (body.length as MatchLength) : 'standard';
      const hub = createRoom(mode, length);
      if (!hub) return json(res, 503, { error: 'The server is busy. Please try again shortly.' });
      return json(res, 201, { code: hub.room.state.code });
    }
    const m = /^\/api\/rooms\/([0-9]+)$/.exec(path);
    if (m && req.method === 'GET') {
      const hub = isRoomCode(m[1]) ? rooms.get(m[1]) : undefined;
      if (!hub || hub.isDead) return json(res, 200, { exists: false });
      return json(res, 200, { exists: true, ...hub.info() });
    }
    if (path.startsWith('/api/')) return json(res, 404, { error: 'Not found' });
    handleStatic(req, res, path);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) json(res, 500, { error: 'Internal error' });
    else res.end();
  }
});

// ----- WebSocket ------------------------------------------------------------------------
const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
const alive = new WeakMap<WebSocket, boolean>();

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const m = /^\/ws\/([0-9]+)$/.exec(url.pathname);
  if (!m) {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    const hub = isRoomCode(m[1]) ? rooms.get(m[1]) : undefined;
    if (!hub || hub.isDead) {
      ws.close(CLOSE.NOT_FOUND, 'room not found');
      return;
    }
    const adapter: HubSocket = {
      send: (d) => {
        if (ws.readyState === ws.OPEN) ws.send(d);
      },
      close: (code, reason) => ws.close(code, reason),
    };
    alive.set(ws, true);
    hub.onOpen(adapter);
    ws.on('pong', () => alive.set(ws, true));
    ws.on('message', (raw, isBinary) => {
      if (isBinary) return;
      hub.onMessage(adapter, raw.toString());
    });
    ws.on('close', () => hub.onClose(adapter));
    ws.on('error', () => ws.terminate());
  });
});

// Transport-level heartbeat to drop half-open TCP connections.
setInterval(() => {
  for (const ws of wss.clients) {
    if (!alive.get(ws)) {
      ws.terminate();
      continue;
    }
    alive.set(ws, false);
    ws.ping();
  }
}, 20_000).unref();

server.listen(PORT, HOST, () => {
  console.log(`RB10 server listening on http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}${serveStatic ? '' : ' (API only)'}`);
});

function shutdown() {
  for (const hub of rooms.values()) hub.kill();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
