// Cloudflare Workers entry point. One Durable Object per room keeps the game
// state and the room's WebSockets on the same machine, so every action is
// broadcast instantly with no polling and no database round-trips.

import { DurableObject } from 'cloudflare:workers';
import { loadGameData } from '../data/index.ts';
import { Room } from '../engine/room.ts';
import type { RoomState } from '../engine/state.ts';
import { LENGTHS, MODES, isRoomCode } from '../shared/protocol.ts';
import type { MatchLength, ModeId } from '../shared/types.ts';
import { CLOSE, RoomHub, randomRoomCode, randomSeed, type HubSocket, type Scheduler } from './hub.ts';

interface Env {
  ROOMS: DurableObjectNamespace<GameRoom>;
  ASSETS: Fetcher;
}

const data = loadGameData();
const catalogBody = JSON.stringify(data.catalog);
const catalogTag = `"${data.catalog.version}"`;

const jsonHeaders = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: jsonHeaders });

class TimeoutScheduler implements Scheduler {
  private t: ReturnType<typeof setTimeout> | null = null;
  set(at: number, fn: () => void) {
    this.clear();
    this.t = setTimeout(fn, Math.max(0, at - Date.now()));
  }
  clear() {
    if (this.t !== null) clearTimeout(this.t);
    this.t = null;
  }
}

export class GameRoom extends DurableObject<Env> {
  private hub: RoomHub | null = null;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private pending: RoomState | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      const saved = await ctx.storage.get<RoomState>('room');
      if (saved) {
        // After an eviction/redeploy nobody is connected any more.
        const now = Date.now();
        for (const m of saved.members) {
          m.connected = false;
          m.lastSeen = now;
        }
        saved.lastActive = now;
        this.hub = this.makeHub(saved);
      }
    });
  }

  private makeHub(state: RoomState): RoomHub {
    return new RoomHub(data, state, new TimeoutScheduler(), Date.now, {
      onChange: (s) => this.persist(s),
      onDead: () => {
        this.hub = null;
        this.pending = null;
        if (this.persistTimer !== null) clearTimeout(this.persistTimer);
        this.ctx.storage.deleteAll().catch(() => {});
      },
    });
  }

  /** Coalesced persistence so a redeploy can resume the room. */
  private persist(state: RoomState) {
    this.pending = state;
    if (this.persistTimer !== null) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      if (this.pending) this.ctx.storage.put('room', this.pending).catch(() => {});
      this.pending = null;
    }, 1000);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.headers.get('Upgrade') === 'websocket') return this.upgrade();
    if (url.pathname === '/init' && request.method === 'POST') {
      if (this.hub && !this.hub.isDead) return json(409, { error: 'exists' });
      const body = (await request.json()) as { code: string; mode: ModeId; length: MatchLength };
      this.hub = this.makeHub(Room.create(data, body.code, Date.now(), randomSeed(), body.mode, body.length).state);
      await this.ctx.storage.put('room', this.hub.room.state);
      return json(201, { code: body.code });
    }
    if (url.pathname === '/info') {
      if (!this.hub || this.hub.isDead) return json(200, { exists: false });
      return json(200, { exists: true, ...this.hub.info() });
    }
    return json(404, { error: 'Not found' });
  }

  private upgrade(): Response {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();
    const hub = this.hub;
    if (!hub || hub.isDead) {
      server.close(CLOSE.NOT_FOUND, 'room not found');
      return new Response(null, { status: 101, webSocket: client });
    }
    const adapter: HubSocket = {
      send: (d) => server.send(d),
      close: (code, reason) => {
        try {
          server.close(code, reason);
        } catch {
          /* already closed */
        }
      },
    };
    hub.onOpen(adapter);
    server.addEventListener('message', (e) => {
      if (typeof e.data === 'string' && e.data.length <= 4096) hub.onMessage(adapter, e.data);
    });
    server.addEventListener('close', () => hub.onClose(adapter));
    server.addEventListener('error', () => hub.onClose(adapter));
    return new Response(null, { status: 101, webSocket: client });
  }
}

const roomStub = (env: Env, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (path === '/api/health') return json(200, { ok: true });

    if (path === '/api/catalog') {
      if (request.headers.get('If-None-Match') === catalogTag) return new Response(null, { status: 304, headers: { ETag: catalogTag } });
      return new Response(catalogBody, {
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300', ETag: catalogTag },
      });
    }

    if (path === '/api/rooms' && request.method === 'POST') {
      let body: { mode?: unknown; length?: unknown } = {};
      try {
        body = (await request.json()) as typeof body;
      } catch {
        /* defaults */
      }
      const mode = MODES.includes(body.mode as ModeId) ? (body.mode as ModeId) : 'club';
      const length = LENGTHS.includes(body.length as MatchLength) ? (body.length as MatchLength) : 'standard';
      for (let i = 0; i < 8; i++) {
        const code = randomRoomCode();
        const res = await roomStub(env, code).fetch('https://room/init', {
          method: 'POST',
          body: JSON.stringify({ code, mode, length }),
        });
        if (res.status === 201) return json(201, { code });
      }
      return json(503, { error: 'The server is busy. Please try again shortly.' });
    }

    const info = /^\/api\/rooms\/([0-9]+)$/.exec(path);
    if (info && request.method === 'GET') {
      if (!isRoomCode(info[1])) return json(200, { exists: false });
      return roomStub(env, info[1]).fetch('https://room/info');
    }

    const ws = /^\/ws\/([0-9]+)$/.exec(path);
    if (ws) {
      if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected WebSocket', { status: 426 });
      if (!isRoomCode(ws[1])) return new Response('Not found', { status: 404 });
      return roomStub(env, ws[1]).fetch(request);
    }

    if (path.startsWith('/api/')) return json(404, { error: 'Not found' });
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
