// Realtime connection to one room: reconnects automatically, keeps a server
// clock offset for accurate countdowns and exposes an external store for React.

import { PROTOCOL_VERSION, type ClientMessage, type ErrorCode, type ServerMessage } from '../../shared/protocol.ts';
import type { GameEvent, RoomView } from '../../shared/types.ts';

export type ConnStatus = 'connecting' | 'open' | 'reconnecting' | 'closed';

export type EndReason = 'left' | 'kicked' | 'replaced' | 'not-found' | 'rejected' | 'version';

export interface GameSnapshot {
  status: ConnStatus;
  view: RoomView | null;
  /** Set when the connection ended for good (room closed, kicked, full …). */
  ended: null | { reason: EndReason; message?: string };
  lastError: null | { code: ErrorCode; message: string; at: number };
}

type Listener = () => void;
type EventListener = (e: GameEvent) => void;

const FINAL_CODES: Record<number, EndReason> = {
  4000: 'left',
  4001: 'replaced',
  4003: 'rejected',
  4004: 'not-found',
  4008: 'version',
};

export class GameClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private eventListeners = new Set<EventListener>();
  private attempts = 0;
  private retryTimer: number | null = null;
  private pingTimer: number | null = null;
  private stopped = false;
  private bestRtt = Infinity;
  /** serverTime ≈ Date.now() + offset */
  offset = 0;
  snapshot: GameSnapshot = { status: 'connecting', view: null, ended: null, lastError: null };

  constructor(
    readonly code: string,
    private hello: () => { token: string; name: string; color: number },
  ) {
    this.connect();
    document.addEventListener('visibilitychange', this.onVisible);
    window.addEventListener('online', this.onVisible);
  }

  private onVisible = () => {
    if (document.visibilityState === 'visible' && !this.stopped && this.ws?.readyState !== WebSocket.OPEN) {
      this.attempts = 0;
      this.scheduleReconnect(0);
    }
  };

  private set(patch: Partial<GameSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const l of this.listeners) l();
  }

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => {
      this.listeners.delete(l);
    };
  };

  getSnapshot = () => this.snapshot;

  onEvent(l: EventListener): () => void {
    this.eventListeners.add(l);
    return () => {
      this.eventListeners.delete(l);
    };
  }

  serverNow() {
    return Date.now() + this.offset;
  }

  private url() {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws/${this.code}`;
  }

  private connect() {
    if (this.stopped) return;
    const ws = new WebSocket(this.url());
    this.ws = ws;
    ws.onopen = () => {
      this.attempts = 0;
      const h = this.hello();
      this.raw({ t: 'hello', token: h.token, name: h.name, color: h.color, v: PROTOCOL_VERSION });
      this.ping();
      this.pingTimer = window.setInterval(() => this.ping(), 5000);
    };
    ws.onmessage = (e) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(e.data));
      } catch {
        return;
      }
      this.receive(msg);
    };
    ws.onclose = (e) => {
      if (this.pingTimer) clearInterval(this.pingTimer);
      this.pingTimer = null;
      if (this.ws !== ws) return;
      const final = FINAL_CODES[e.code];
      if (final || this.stopped) {
        this.stopped = true;
        this.set({ status: 'closed', ended: this.snapshot.ended ?? (final ? { reason: final, message: e.reason } : null) });
        return;
      }
      this.set({ status: 'reconnecting' });
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect(delay?: number) {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    const ms = delay ?? Math.min(5000, 400 * 2 ** this.attempts) + Math.random() * 300;
    this.attempts += 1;
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      if (this.ws && this.ws.readyState <= WebSocket.OPEN) {
        this.ws.onclose = null;
        this.ws.close();
      }
      this.connect();
    }, ms);
  }

  private receive(msg: ServerMessage) {
    switch (msg.t) {
      case 'welcome':
        this.set({ status: 'open' });
        break;
      case 'state':
        if (this.bestRtt === Infinity) this.offset = msg.view.now - Date.now();
        this.set({ view: msg.view, status: 'open' });
        break;
      case 'events':
        for (const e of msg.events) for (const l of this.eventListeners) l(e);
        break;
      case 'pong': {
        const now = Date.now();
        const rtt = now - msg.c;
        // Prefer low-latency samples; drift slowly otherwise.
        const sample = msg.s + rtt / 2 - now;
        if (rtt <= this.bestRtt * 1.5 || this.bestRtt === Infinity) {
          this.bestRtt = Math.min(this.bestRtt, rtt);
          this.offset = this.offset === 0 ? sample : this.offset * 0.6 + sample * 0.4;
        }
        break;
      }
      case 'error':
        this.set({ lastError: { code: msg.code, message: msg.message, at: Date.now() } });
        if (msg.code === 'version') this.set({ ended: { reason: 'version', message: msg.message } });
        else if (msg.code === 'full' || msg.code === 'in-progress' || msg.code === 'invalid')
          if (!this.snapshot.view) this.set({ ended: { reason: 'rejected', message: msg.message } });
        break;
      case 'bye':
        this.set({ ended: { reason: msg.reason === 'kicked' ? 'kicked' : msg.reason === 'left' ? 'left' : 'replaced' } });
        break;
    }
  }

  private ping() {
    this.raw({ t: 'ping', c: Date.now() });
  }

  private raw(msg: ClientMessage) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  send(msg: ClientMessage) {
    this.raw(msg);
  }

  close() {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.pingTimer) clearInterval(this.pingTimer);
    document.removeEventListener('visibilitychange', this.onVisible);
    window.removeEventListener('online', this.onVisible);
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
    }
    this.listeners.clear();
    this.eventListeners.clear();
  }
}

export async function createRoom(mode: string, length: string): Promise<string> {
  const res = await fetch('/api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mode, length }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? 'Could not create a room');
  return body.code;
}

export interface RoomInfo {
  code: string;
  mode: string;
  players: number;
  max: number;
  phase: string;
  joinable: boolean;
}

export async function roomInfo(code: string): Promise<RoomInfo | null> {
  const res = await fetch(`/api/rooms/${code}`);
  if (!res.ok) throw new Error('Network error');
  const body = await res.json();
  return body.exists ? body : null;
}
