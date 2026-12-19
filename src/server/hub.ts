// Runtime-agnostic glue between sockets and one Room. Used by the Node server
// and by the Cloudflare Durable Object.

import type { GameData } from '../data/index.ts';
import { Room } from '../engine/room.ts';
import type { RoomState } from '../engine/state.ts';
import { PROTOCOL_VERSION, parseClientMessage, type ServerMessage } from '../shared/protocol.ts';
import { MODE_CONFIG } from '../shared/modes.ts';
import type { MatchLength, ModeId } from '../shared/types.ts';

export interface HubSocket {
  send(data: string): void;
  close(code: number, reason: string): void;
}

export interface Scheduler {
  /** Run `fn` at (or shortly after) the absolute time `at`. Replaces any previous timer. */
  set(at: number, fn: () => void): void;
  clear(): void;
}

export const CLOSE = {
  LEFT: 4000,
  REPLACED: 4001,
  REJECTED: 4003,
  NOT_FOUND: 4004,
  PROTOCOL: 4008,
  IDLE: 4009,
} as const;

interface Conn {
  memberId: string | null;
  openedAt: number;
  lastMsg: number;
  tokens: number;
  refillAt: number;
}

const HELLO_TIMEOUT_MS = 10_000;
const SOCKET_IDLE_MS = 45_000;
const SWEEP_MS = 15_000;
const BUCKET = 30;
const REFILL_PER_SEC = 12;

export interface RoomInfo {
  code: string;
  mode: ModeId;
  length: MatchLength;
  players: number;
  max: number;
  phase: string;
  joinable: boolean;
}

export class RoomHub {
  readonly room: Room;
  private conns = new Map<HubSocket, Conn>();
  private dead = false;

  constructor(
    data: GameData,
    state: RoomState,
    private scheduler: Scheduler,
    private clock: () => number,
    private hooks: { onChange?: (state: RoomState) => void; onDead?: () => void } = {},
  ) {
    this.room = new Room(data, state);
    this.reschedule();
  }

  static create(data: GameData, code: string, mode: ModeId, length: MatchLength, seed: number, scheduler: Scheduler, clock: () => number, hooks?: RoomHub['hooks']) {
    return new RoomHub(data, Room.create(data, code, clock(), seed, mode, length).state, scheduler, clock, hooks);
  }

  get isDead() {
    return this.dead;
  }

  get socketCount() {
    return this.conns.size;
  }

  info(): RoomInfo {
    const s = this.room.state;
    const max = MODE_CONFIG[s.settings.mode].maxPlayers;
    const inMatch = !!s.match && s.phase.kind !== 'results';
    return {
      code: s.code,
      mode: s.settings.mode,
      length: s.settings.length,
      players: s.members.length,
      max,
      phase: s.phase.kind,
      joinable: !this.dead && !inMatch && s.members.length < max,
    };
  }

  onOpen(socket: HubSocket) {
    const now = this.clock();
    this.conns.set(socket, { memberId: null, openedAt: now, lastMsg: now, tokens: BUCKET, refillAt: now });
    this.reschedule();
  }

  onMessage(socket: HubSocket, raw: string | ArrayBuffer) {
    const c = this.conns.get(socket);
    if (!c) return;
    const now = this.clock();
    c.lastMsg = now;
    // token bucket rate limit
    c.tokens = Math.min(BUCKET, c.tokens + ((now - c.refillAt) / 1000) * REFILL_PER_SEC);
    c.refillAt = now;
    if (c.tokens < 1) {
      this.send(socket, { t: 'error', code: 'rate-limit', message: 'Too many messages.' });
      if (c.tokens < -BUCKET) socket.close(CLOSE.PROTOCOL, 'rate limit');
      c.tokens -= 1;
      return;
    }
    c.tokens -= 1;

    const text = typeof raw === 'string' ? raw : new TextDecoder().decode(raw);
    const msg = parseClientMessage(text);
    if (!msg) {
      this.send(socket, { t: 'error', code: 'bad-message', message: 'Malformed message.' });
      return;
    }
    if (msg.t === 'ping') {
      this.send(socket, { t: 'pong', c: msg.c, s: now });
      return;
    }
    if (msg.t === 'hello') {
      if (msg.v !== PROTOCOL_VERSION) {
        this.send(socket, { t: 'error', code: 'version', message: 'A new version of the game is available. Please refresh.' });
        socket.close(CLOSE.PROTOCOL, 'version');
        return;
      }
      if (this.dead) {
        socket.close(CLOSE.NOT_FOUND, 'room closed');
        return;
      }
      const res = this.room.join(msg.token, msg.name, msg.color, now);
      if (!res.ok) {
        this.send(socket, { t: 'error', code: res.code, message: res.message });
        socket.close(CLOSE.REJECTED, res.code);
        return;
      }
      // One live socket per member: a newer tab replaces the older one.
      for (const [other, oc] of this.conns) {
        if (other !== socket && oc.memberId === res.value) {
          oc.memberId = null;
          this.conns.delete(other);
          this.send(other, { t: 'bye', reason: 'closed' });
          other.close(CLOSE.REPLACED, 'replaced');
        }
      }
      c.memberId = res.value;
      this.send(socket, { t: 'welcome', you: res.value, code: this.room.state.code });
      this.flush();
      return;
    }
    if (!c.memberId) {
      this.send(socket, { t: 'error', code: 'not-allowed', message: 'Say hello first.' });
      return;
    }
    const res = this.room.handle(c.memberId, msg, now);
    if (!res.ok) this.send(socket, { t: 'error', code: res.code, message: res.message });
    this.flush();
  }

  onClose(socket: HubSocket) {
    const c = this.conns.get(socket);
    if (!c) return;
    this.conns.delete(socket);
    if (c.memberId && !this.hasSocketFor(c.memberId)) {
      this.room.disconnect(c.memberId, this.clock());
      this.flush();
    } else {
      this.reschedule();
    }
  }

  private hasSocketFor(memberId: string) {
    for (const c of this.conns.values()) if (c.memberId === memberId) return true;
    return false;
  }

  private send(socket: HubSocket, msg: ServerMessage) {
    try {
      socket.send(JSON.stringify(msg));
    } catch {
      /* socket already gone */
    }
  }

  /** Advance timers, close idle sockets, garbage-collect the room. */
  wake() {
    const now = this.clock();
    for (const [socket, c] of this.conns) {
      if ((!c.memberId && now - c.openedAt > HELLO_TIMEOUT_MS) || now - c.lastMsg > SOCKET_IDLE_MS) {
        this.conns.delete(socket);
        socket.close(CLOSE.IDLE, 'idle');
        if (c.memberId && !this.hasSocketFor(c.memberId)) this.room.disconnect(c.memberId, now);
      }
    }
    this.room.advance(now);
    this.flush();
  }

  /** Broadcast personalised state + events after any change. */
  flush() {
    const now = this.clock();
    const events = this.room.drainEvents();
    const closures = this.room.drainClosures();
    for (const cl of closures) {
      for (const [socket, c] of this.conns) {
        if (c.memberId === cl.id) {
          this.conns.delete(socket);
          this.send(socket, { t: 'bye', reason: cl.reason });
          socket.close(CLOSE.LEFT, cl.reason);
        }
      }
    }
    for (const [socket, c] of this.conns) {
      if (!c.memberId) continue;
      if (events.length) this.send(socket, { t: 'events', events });
      this.send(socket, { t: 'state', view: this.room.viewFor(c.memberId, now) });
    }
    this.hooks.onChange?.(this.room.state);
    if (this.room.isDead(now)) {
      this.kill();
      return;
    }
    this.reschedule();
  }

  private reschedule() {
    if (this.dead) return;
    const now = this.clock();
    const candidates: number[] = [];
    const next = this.room.nextWakeAt();
    if (next !== null) candidates.push(next);
    if (this.conns.size > 0) candidates.push(now + SWEEP_MS);
    // Even an empty room must wake up eventually to expire.
    candidates.push(now + 60_000);
    this.scheduler.set(Math.max(now, Math.min(...candidates)), () => this.wake());
  }

  kill() {
    if (this.dead) return;
    this.dead = true;
    this.scheduler.clear();
    for (const socket of this.conns.keys()) socket.close(CLOSE.NOT_FOUND, 'room closed');
    this.conns.clear();
    this.hooks.onDead?.();
  }
}

/** Cryptographically random 32-bit seed (works in Node 22 and Workers). */
export function randomSeed(): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
}

export function randomRoomCode(): string {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(100000 + (a[0] % 900000));
}
