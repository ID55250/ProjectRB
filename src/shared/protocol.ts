import type { GameEvent, MatchLength, ModeId, RoomView } from './types.ts';

export const PROTOCOL_VERSION = 2;

/** Messages the browser may send over the socket. */
export type ClientMessage =
  | { t: 'hello'; token: string; name: string; color: number; v: number }
  | { t: 'ready'; ready: boolean }
  | { t: 'settings'; mode?: ModeId; length?: MatchLength }
  | { t: 'kick'; id: string }
  | { t: 'leave' }
  | { t: 'chat'; text: string }
  | { t: 'react'; id: number; r: 'yes' | 'no' | 'maybe' }
  | { t: 'profile'; name?: string; color?: number }
  | { t: 'club.pick'; clubs: string[] }
  | { t: 'club.lock'; clubs: string[] }
  | { t: 'who.guess'; player: string }
  | { t: 'him.open'; index: number }
  | { t: 'him.guess'; player: string }
  | { t: 'skip' }
  | { t: 'lobby' }
  | { t: 'ping'; c: number };

/** Messages the server sends to one browser. */
export type ServerMessage =
  | { t: 'welcome'; you: string; code: string }
  | { t: 'state'; view: RoomView }
  | { t: 'events'; events: GameEvent[] }
  | { t: 'error'; code: ErrorCode; message: string }
  | { t: 'bye'; reason: 'left' | 'kicked' | 'closed' }
  | { t: 'pong'; c: number; s: number };

export type ErrorCode =
  | 'bad-message'
  | 'not-found'
  | 'full'
  | 'in-progress'
  | 'not-allowed'
  | 'invalid'
  | 'rate-limit'
  | 'version';

export const MODES: readonly ModeId[] = ['club', 'who', 'him'];
export const LENGTHS: readonly MatchLength[] = ['short', 'standard', 'long'];

const isStr = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{1,48}$/.test(v);

/**
 * Strictly validates an untrusted socket payload. Anything that does not
 * exactly match the protocol is rejected (returns null).
 */
export function parseClientMessage(raw: unknown): ClientMessage | null {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length > 4096) return null;
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const m = data as Record<string, unknown>;
  switch (m.t) {
    case 'hello':
      if (!isStr(m.token, 64) || !/^[A-Za-z0-9_-]{16,64}$/.test(m.token)) return null;
      if (!isStr(m.name, 64) || !isInt(m.color, 0, 31) || !isInt(m.v, 0, 1000)) return null;
      return { t: 'hello', token: m.token, name: m.name, color: m.color, v: m.v };
    case 'ready':
      return typeof m.ready === 'boolean' ? { t: 'ready', ready: m.ready } : null;
    case 'settings': {
      const out: { t: 'settings'; mode?: ModeId; length?: MatchLength } = { t: 'settings' };
      if (m.mode !== undefined) {
        if (!MODES.includes(m.mode as ModeId)) return null;
        out.mode = m.mode as ModeId;
      }
      if (m.length !== undefined) {
        if (!LENGTHS.includes(m.length as MatchLength)) return null;
        out.length = m.length as MatchLength;
      }
      return out;
    }
    case 'kick':
      return isId(m.id) ? { t: 'kick', id: m.id } : null;
    case 'leave':
    case 'skip':
    case 'lobby':
      return { t: m.t };
    case 'chat':
      return isStr(m.text, 400) ? { t: 'chat', text: m.text } : null;
    case 'react':
      if (!isInt(m.id, 0, Number.MAX_SAFE_INTEGER)) return null;
      if (m.r !== 'yes' && m.r !== 'no' && m.r !== 'maybe') return null;
      return { t: 'react', id: m.id, r: m.r };
    case 'profile': {
      const out: { t: 'profile'; name?: string; color?: number } = { t: 'profile' };
      if (m.name !== undefined) {
        if (!isStr(m.name, 64)) return null;
        out.name = m.name;
      }
      if (m.color !== undefined) {
        if (!isInt(m.color, 0, 31)) return null;
        out.color = m.color;
      }
      return out;
    }
    case 'club.pick':
    case 'club.lock':
      if (!Array.isArray(m.clubs) || m.clubs.length > 3 || !m.clubs.every(isId)) return null;
      return { t: m.t, clubs: [...new Set(m.clubs as string[])] };
    case 'who.guess':
    case 'him.guess':
      return isId(m.player) ? { t: m.t, player: m.player } : null;
    case 'him.open':
      return isInt(m.index, 0, 15) ? { t: 'him.open', index: m.index } : null;
    case 'ping':
      return typeof m.c === 'number' && Number.isFinite(m.c) ? { t: 'ping', c: m.c } : null;
    default:
      return null;
  }
}

/** Removes control / invisible characters and collapses whitespace. */
export function cleanText(input: string, maxLen: number): string {
  return input
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen)
    .trim();
}

export const NAME_MAX = 16;
export const CHAT_MAX = 140;

export function cleanName(input: string): string | null {
  const name = [...cleanText(input, 64)].slice(0, NAME_MAX).join('').trim();
  if (!name || !/[\p{L}\p{N}]/u.test(name)) return null;
  return name;
}

/** Room codes are 6 digits; the first digit is never 0 to avoid confusion. */
export function isRoomCode(code: unknown): code is string {
  return typeof code === 'string' && /^[1-9][0-9]{5}$/.test(code);
}
