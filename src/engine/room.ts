import type { GameData } from '../data/index.ts';
import {
  CLUB_MAX_PICKS,
  COUNTDOWN_MS,
  HIM_FINAL_MS,
  HIM_OFFLINE_TURN_MS,
  HIM_TILES,
  HIM_TURN_MS,
  JERSEY_COLORS,
  MAX_ROOM_MEMBERS,
  MODE_CONFIG,
  WHO_FINAL_CALL_MS,
  WHO_HINTS_MS,
  WHO_MIN_POINTS,
  WHO_POINTS,
  himValue,
} from '../shared/modes.ts';
import { CHAT_MAX, NAME_MAX, cleanName, cleanText, type ClientMessage, type ErrorCode } from '../shared/protocol.ts';
import { maskSpoilers } from '../shared/search.ts';
import type {
  CatalogPlayer,
  ChatView,
  GameEvent,
  GuessView,
  MatchLength,
  MatchView,
  ModeId,
  RoomView,
  RoundView,
  Standing,
  WhoCardView,
} from '../shared/types.ts';
import { Rng } from './rng.ts';
import { buildClubRound, buildHimRound, buildWhoRound } from './rounds.ts';
import type { ClubRound, Guess, HimRound, Member, Participant, RoomState, WhoRound } from './state.ts';

export type Result<T = void> = { ok: true; value: T } | { ok: false; code: ErrorCode; message: string };

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (code: ErrorCode, message: string): Result<never> => ({ ok: false, code, message });

/** Disconnected members are removed from the lobby after this long. */
export const LOBBY_GRACE_MS = 60_000;
/** Results screen returns to the lobby automatically after this long. */
export const RESULTS_MS = 180_000;
/** Rooms with nobody connected are discarded after this long. */
export const IDLE_ROOM_MS = 5 * 60_000;
export const CHAT_COOLDOWN_MS = 700;
/** A player offline this long stops blocking a Club Guesser reveal (a quick refresh never does). */
export const OFFLINE_GRACE_MS = 10_000;
const CHAT_KEEP = 60;
const HISTORY_KEEP = 120;

export interface Closure {
  id: string;
  reason: 'left' | 'kicked';
}

export class Room {
  readonly data: GameData;
  state: RoomState;
  private events: GameEvent[] = [];
  private closures: Closure[] = [];

  constructor(data: GameData, state: RoomState) {
    this.data = data;
    this.state = state;
  }

  static create(data: GameData, code: string, now: number, seed: number, mode: ModeId = 'club', length: MatchLength = 'standard'): Room {
    return new Room(data, {
      v: 1,
      code,
      createdAt: now,
      lastActive: now,
      rng: seed >>> 0,
      hostId: null,
      settings: { mode, length },
      members: [],
      phase: { kind: 'lobby', endsAt: null, skip: [] },
      chat: [],
      chatSeq: 0,
      match: null,
      history: { club: [], who: [], him: [] },
    });
  }

  // ----- helpers ---------------------------------------------------------------------

  private rand<T>(fn: (rng: Rng) => T): T {
    const rng = new Rng(this.state.rng);
    const out = fn(rng);
    this.state.rng = rng.state;
    return out;
  }

  private member(id: string): Member | undefined {
    return this.state.members.find((m) => m.id === id);
  }

  private participant(id: string): Participant | undefined {
    return this.state.match?.participants.find((p) => p.id === id);
  }

  private active(): Participant[] {
    return this.state.match?.participants.filter((p) => !p.left) ?? [];
  }

  private isConnected(id: string): boolean {
    return this.member(id)?.connected ?? false;
  }

  private emit(e: GameEvent) {
    this.events.push(e);
  }

  private system(text: string, now: number) {
    this.pushChat({ by: 'system', name: '', color: 0, text, at: now });
  }

  private pushChat(msg: { by: string; name: string; color: number; text: string; at: number }) {
    const s = this.state;
    s.chat.push({ id: ++s.chatSeq, ...msg, reactions: { yes: [], no: [], maybe: [] } });
    if (s.chat.length > CHAT_KEEP) s.chat.splice(0, s.chat.length - CHAT_KEEP);
  }

  private setPhase(kind: RoomState['phase']['kind'], endsAt: number | null) {
    this.state.phase = { kind, endsAt, skip: [] };
  }

  get mode(): ModeId {
    return this.state.settings.mode;
  }

  drainEvents(): GameEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  drainClosures(): Closure[] {
    const c = this.closures;
    this.closures = [];
    return c;
  }

  toJSON(): RoomState {
    return this.state;
  }

  // ----- membership ------------------------------------------------------------------

  join(token: string, rawName: string, color: number, now: number): Result<string> {
    const s = this.state;
    const existing = s.members.find((m) => m.token === token);
    if (existing) {
      existing.connected = true;
      existing.lastSeen = now;
      s.lastActive = now;
      return ok(existing.id);
    }
    if (s.match && s.phase.kind !== 'results') return fail('in-progress', 'A match is already being played in this room.');
    const cap = Math.min(MAX_ROOM_MEMBERS, MODE_CONFIG[this.mode].maxPlayers);
    if (s.members.length >= cap) return fail('full', 'This room is full.');
    const name = cleanName(rawName);
    if (!name) return fail('invalid', 'Pick a name with at least one letter or number.');
    let id = '';
    do id = this.rand((r) => r.id(8));
    while (this.member(id));
    const m: Member = {
      id,
      token,
      name: this.uniqueName(name),
      color: this.freeColor(color),
      connected: true,
      lastSeen: now,
      ready: false,
      joinedAt: now,
      chatAt: 0,
    };
    s.members.push(m);
    if (!s.hostId || !this.member(s.hostId)) s.hostId = id;
    s.lastActive = now;
    this.cancelCountdown();
    this.emit({ type: 'join', id, name: m.name });
    this.system(`${m.name} joined`, now);
    return ok(id);
  }

  private uniqueName(name: string, except?: string): string {
    const taken = new Set(this.state.members.filter((m) => m.id !== except).map((m) => m.name.toLowerCase()));
    if (!taken.has(name.toLowerCase())) return name;
    for (let n = 2; n < 100; n++) {
      const suffix = ` ${n}`;
      const candidate = [...name].slice(0, NAME_MAX - suffix.length).join('').trim() + suffix;
      if (!taken.has(candidate.toLowerCase())) return candidate;
    }
    return name;
  }

  private freeColor(pref: number, except?: string): number {
    const taken = new Set(this.state.members.filter((m) => m.id !== except).map((m) => m.color));
    if (pref >= 0 && pref < JERSEY_COLORS.length && !taken.has(pref)) return pref;
    for (let i = 0; i < JERSEY_COLORS.length; i++) if (!taken.has(i)) return i;
    return Math.abs(pref) % JERSEY_COLORS.length;
  }

  connect(id: string, now: number) {
    const m = this.member(id);
    if (!m) return;
    m.connected = true;
    m.lastSeen = now;
    this.state.lastActive = now;
  }

  disconnect(id: string, now: number) {
    const m = this.member(id);
    if (!m) return;
    m.connected = false;
    m.lastSeen = now;
    const phase = this.state.phase.kind;
    if (phase === 'lobby' || phase === 'countdown') {
      m.ready = false;
      this.cancelCountdown();
    }
    const r = this.state.match?.current;
    if (phase === 'play' && r?.kind === 'him' && r.order[r.turn] === id && r.turnEndsAt !== null) {
      r.turnEndsAt = Math.min(r.turnEndsAt, now + HIM_OFFLINE_TURN_MS);
    }
  }

  private removeMember(id: string, reason: 'left' | 'kicked', now: number) {
    const s = this.state;
    const m = this.member(id);
    if (!m) return;
    s.members = s.members.filter((x) => x.id !== id);
    this.closures.push({ id, reason });
    this.emit(reason === 'kicked' ? { type: 'kick', id, name: m.name } : { type: 'leave', id, name: m.name });
    this.system(reason === 'kicked' ? `${m.name} was removed by the host` : `${m.name} left`, now);
    if (s.hostId === id) {
      const next = [...s.members].sort((a, b) => Number(b.connected) - Number(a.connected) || a.joinedAt - b.joinedAt)[0];
      s.hostId = next?.id ?? null;
      if (next) {
        this.emit({ type: 'host', id: next.id, name: next.name });
        this.system(`${next.name} is now the host`, now);
      }
    }
    this.cancelCountdown();
    const p = this.participant(id);
    if (p && s.match) {
      p.left = true;
      if (this.active().length === 0) {
        this.finishMatch(now);
        return;
      }
      this.onParticipantGone(id, now);
    }
  }

  /** Keeps a round moving when somebody leaves mid-round. */
  private onParticipantGone(id: string, now: number) {
    const s = this.state;
    const r = s.match?.current;
    if (!r || s.phase.kind !== 'play') return;
    if (r.kind === 'club') this.checkClubDone(now);
    else if (r.kind === 'who') this.checkWhoDone(now);
    else {
      if (r.order[r.turn] === id && !r.final) this.nextTurn(now);
      this.checkHimDone(now);
    }
  }

  // ----- lobby -----------------------------------------------------------------------

  private maybeStartCountdown(now: number) {
    const s = this.state;
    if (s.phase.kind !== 'lobby') return;
    const cfg = MODE_CONFIG[this.mode];
    const n = s.members.length;
    if (n < cfg.minPlayers || n > cfg.maxPlayers) return;
    if (!s.members.every((m) => m.ready && m.connected)) return;
    this.setPhase('countdown', now + COUNTDOWN_MS);
    this.emit({ type: 'countdown' });
  }

  private cancelCountdown() {
    if (this.state.phase.kind === 'countdown') this.setPhase('lobby', null);
  }

  // ----- message handling --------------------------------------------------------------

  handle(id: string, msg: ClientMessage, now: number): Result {
    const m = this.member(id);
    if (!m) return fail('not-allowed', 'You are not in this room.');
    m.lastSeen = now;
    this.state.lastActive = now;
    const res = this.dispatch(m, msg, now);
    this.advance(now);
    return res;
  }

  private dispatch(m: Member, msg: ClientMessage, now: number): Result {
    const s = this.state;
    const isHost = s.hostId === m.id;
    switch (msg.t) {
      case 'ready': {
        if (s.phase.kind !== 'lobby' && s.phase.kind !== 'countdown') return fail('not-allowed', 'You can only ready up in the lobby.');
        m.ready = msg.ready;
        if (!msg.ready) this.cancelCountdown();
        else this.maybeStartCountdown(now);
        return ok(undefined);
      }
      case 'settings': {
        if (!isHost) return fail('not-allowed', 'Only the host can change settings.');
        if (s.phase.kind !== 'lobby' && s.phase.kind !== 'countdown') return fail('not-allowed', 'Settings can only change in the lobby.');
        if (msg.mode && msg.mode !== s.settings.mode) {
          if (s.members.length > MODE_CONFIG[msg.mode].maxPlayers) return fail('full', 'Too many players for that mode.');
          s.settings.mode = msg.mode;
        }
        if (msg.length) s.settings.length = msg.length;
        for (const x of s.members) x.ready = false;
        this.cancelCountdown();
        return ok(undefined);
      }
      case 'kick': {
        if (!isHost) return fail('not-allowed', 'Only the host can remove players.');
        if (msg.id === m.id || !this.member(msg.id)) return fail('invalid', 'Unknown player.');
        this.removeMember(msg.id, 'kicked', now);
        return ok(undefined);
      }
      case 'leave':
        this.removeMember(m.id, 'left', now);
        return ok(undefined);
      case 'profile': {
        if (s.phase.kind !== 'lobby' && s.phase.kind !== 'results') return fail('not-allowed', 'You can only edit your profile in the lobby.');
        if (msg.name !== undefined) {
          const name = cleanName(msg.name);
          if (!name) return fail('invalid', 'Pick a name with at least one letter or number.');
          m.name = this.uniqueName(name, m.id);
        }
        if (msg.color !== undefined) m.color = this.freeColor(msg.color, m.id);
        return ok(undefined);
      }
      case 'chat': {
        if (now - m.chatAt < CHAT_COOLDOWN_MS) return fail('rate-limit', 'Slow down a little.');
        let text = cleanText(msg.text, CHAT_MAX);
        if (!text) return fail('invalid', 'Empty message.');
        const r = s.match?.current;
        if (r?.kind === 'who' && (s.phase.kind === 'play' || s.phase.kind === 'intro')) {
          text = maskSpoilers(text, new Set(r.banned));
        }
        m.chatAt = now;
        this.pushChat({ by: m.id, name: m.name, color: m.color, text, at: now });
        this.emit({ type: 'chat', by: m.id });
        return ok(undefined);
      }
      case 'react': {
        const c = s.chat.find((x) => x.id === msg.id);
        if (!c || c.by === 'system') return fail('invalid', 'Message not found.');
        if (c.by === m.id) return fail('not-allowed', 'You cannot react to your own message.');
        const had = c.reactions[msg.r].includes(m.id);
        for (const k of ['yes', 'no', 'maybe'] as const) c.reactions[k] = c.reactions[k].filter((x) => x !== m.id);
        if (!had) c.reactions[msg.r].push(m.id);
        return ok(undefined);
      }
      case 'club.pick':
      case 'club.lock':
        return this.clubPick(m.id, msg.clubs, msg.t === 'club.lock', now);
      case 'who.guess':
        return this.whoGuess(m.id, msg.player, now);
      case 'him.open':
        return this.himOpen(m.id, msg.index, now);
      case 'him.guess':
        return this.himGuess(m.id, msg.player, now);
      case 'skip': {
        if (s.phase.kind !== 'reveal' && s.phase.kind !== 'intro') return fail('not-allowed', 'Nothing to skip.');
        if (!this.participant(m.id) || s.phase.skip.includes(m.id)) return ok(undefined);
        s.phase.skip.push(m.id);
        const waiting = this.active().filter((p) => this.isConnected(p.id) && !s.phase.skip.includes(p.id));
        if (waiting.length === 0) s.phase.endsAt = now;
        return ok(undefined);
      }
      case 'lobby': {
        if (s.phase.kind !== 'results') return fail('not-allowed', 'The match is not over yet.');
        this.backToLobby();
        return ok(undefined);
      }
      case 'hello':
      case 'ping':
        return ok(undefined);
    }
  }

  // ----- match flow -------------------------------------------------------------------

  private startMatch(now: number) {
    const s = this.state;
    const cfg = MODE_CONFIG[this.mode];
    s.match = {
      mode: this.mode,
      total: cfg.rounds[s.settings.length],
      round: 0,
      participants: s.members.map((m) => ({
        id: m.id,
        name: m.name,
        color: m.color,
        score: 0,
        left: false,
        delta: 0,
        correct: 0,
        time: 0,
      })),
      current: null,
      used: [],
    };
    for (const m of s.members) m.ready = false;
    this.startIntro(now);
  }

  private startIntro(now: number) {
    const s = this.state;
    const match = s.match!;
    match.round += 1;
    for (const p of match.participants) p.delta = 0;
    const ids = this.active().map((p) => p.id);
    const used = new Set(match.used);
    const recent = new Set(s.history[match.mode]);
    const round = this.rand((rng) => {
      if (match.mode === 'club') return buildClubRound(this.data, rng, used, recent, ids, now);
      if (match.mode === 'who') return buildWhoRound(this.data, rng, used, recent, ids, now);
      return buildHimRound(this.data, rng, used, recent, ids, match.round - 1, now);
    });
    if (round.kind === 'club') match.used.push(round.playerId);
    else if (round.kind === 'who') match.used.push(...Object.values(round.cards), `cat:${round.category.type}:${round.category.ref ?? ''}`);
    else match.used.push(round.momentId);
    match.current = round;
    this.setPhase('intro', now + MODE_CONFIG[match.mode].introMs);
    this.emit({ type: 'round', round: match.round });
  }

  private startPlay(now: number) {
    const match = this.state.match!;
    const r = match.current!;
    r.startedAt = now;
    const cfg = MODE_CONFIG[match.mode];
    if (r.kind === 'him') {
      this.setPhase('play', null);
      r.turn = 0;
      this.startTurn(now);
    } else {
      this.setPhase('play', now + cfg.playMs);
    }
    this.emit({ type: 'play' });
  }

  private reveal(now: number) {
    const s = this.state;
    const match = s.match!;
    const r = match.current!;
    if (r.kind === 'club') {
      r.results = {};
      for (const p of match.participants) {
        const clubs = r.picks[p.id] ?? [];
        const correct = clubs.filter((c) => r.answers.includes(c));
        r.results[p.id] = { clubs, correct, points: correct.length };
        p.score += correct.length;
        p.delta = correct.length;
        p.correct += correct.length;
        p.time += (r.lockedAt[p.id] ?? now) - r.startedAt;
      }
    }
    if (r.kind === 'him') r.turnEndsAt = null;
    this.setPhase('reveal', now + MODE_CONFIG[match.mode].revealMs);
    this.emit({ type: 'reveal' });
  }

  private afterReveal(now: number) {
    const match = this.state.match!;
    if (match.round < match.total && this.active().length > 0) this.startIntro(now);
    else this.finishMatch(now);
  }

  private finishMatch(now: number) {
    const s = this.state;
    const match = s.match;
    if (!match) return;
    const hist = s.history[match.mode];
    hist.push(...match.used.filter((u) => !u.startsWith('cat:')));
    if (hist.length > HISTORY_KEEP) hist.splice(0, hist.length - HISTORY_KEEP);
    if (match.current?.kind === 'him') match.current.turnEndsAt = null;
    this.setPhase('results', now + RESULTS_MS);
    this.emit({ type: 'results' });
  }

  private backToLobby() {
    const s = this.state;
    s.match = null;
    for (const m of s.members) m.ready = false;
    this.setPhase('lobby', null);
  }

  // ----- Club Guesser ----------------------------------------------------------------

  private clubPick(id: string, clubs: string[], lock: boolean, now: number): Result {
    const r = this.state.match?.current;
    if (this.state.phase.kind !== 'play' || r?.kind !== 'club') return fail('not-allowed', 'Not accepting answers right now.');
    const p = this.participant(id);
    if (!p || p.left) return fail('not-allowed', 'You are not playing this match.');
    if (r.lockedAt[id] !== undefined) return fail('not-allowed', 'Your answer is already locked in.');
    const unique = [...new Set(clubs)];
    if (unique.length > CLUB_MAX_PICKS) return fail('invalid', `Pick at most ${CLUB_MAX_PICKS} clubs.`);
    if (!unique.every((c) => this.data.clubById.has(c))) return fail('invalid', 'Unknown club.');
    if (unique.includes(r.latest)) return fail('invalid', 'That is his current club — pick former clubs.');
    r.picks[id] = unique;
    if (lock) {
      r.lockedAt[id] = now;
      this.emit({ type: 'lock', id });
      this.checkClubDone(now);
    }
    return ok(undefined);
  }

  private checkClubDone(now: number) {
    const r = this.state.match?.current as ClubRound;
    const waiting = this.active().filter((p) => r.lockedAt[p.id] === undefined && this.blocking(p.id, now));
    if (waiting.length === 0) this.reveal(now);
  }

  /** Connected players block a round; offline ones only during a short grace period. */
  private blocking(id: string, now: number): boolean {
    const m = this.member(id);
    if (!m) return false;
    return m.connected || now - m.lastSeen < OFFLINE_GRACE_MS;
  }

  // ----- Who is he? -------------------------------------------------------------------

  private whoGuess(id: string, playerId: string, now: number): Result {
    const s = this.state;
    const r = s.match?.current;
    if (s.phase.kind !== 'play' || r?.kind !== 'who') return fail('not-allowed', 'Not accepting guesses right now.');
    const p = this.participant(id);
    if (!p || p.left || !r.cards[id]) return fail('not-allowed', 'You are not playing this round.');
    if (r.guesses.some((g) => g.by === id)) return fail('not-allowed', 'You already used your guess this round.');
    if (!this.data.playerById.has(playerId)) return fail('invalid', 'Unknown player.');
    const correct = r.cards[id] === playerId;
    const order = r.guesses.filter((g) => g.correct).length;
    const points = correct ? (WHO_POINTS[order] ?? WHO_MIN_POINTS) : 0;
    r.guesses.push({ by: id, playerId, correct, at: now, points });
    if (correct) {
      p.score += points;
      p.delta += points;
      p.correct += 1;
      p.time += now - r.startedAt;
    }
    this.emit({ type: 'guess', by: id, correct, playerName: this.data.playerById.get(playerId)!.name });
    this.checkWhoDone(now);
    return ok(undefined);
  }

  private checkWhoDone(now: number) {
    const s = this.state;
    const r = s.match?.current as WhoRound;
    const players = this.active().filter((p) => r.cards[p.id]);
    const remaining = players.filter((p) => !r.guesses.some((g) => g.by === p.id));
    if (remaining.length === 0) {
      this.reveal(now);
      return;
    }
    if (remaining.length === 1 && players.length >= 2 && !r.overtime) {
      r.overtime = true;
      s.phase.endsAt = Math.min(s.phase.endsAt ?? Infinity, now + WHO_FINAL_CALL_MS);
      this.emit({ type: 'overtime' });
    }
  }

  // ----- He is Him --------------------------------------------------------------------

  private startTurn(now: number) {
    const r = this.state.match!.current as HimRound;
    for (let i = 0; i < r.order.length; i++) {
      const id = r.order[r.turn];
      const p = this.participant(id);
      if (p && !p.left) {
        r.turnEndsAt = now + (this.isConnected(id) ? HIM_TURN_MS : HIM_OFFLINE_TURN_MS);
        this.emit({ type: 'turn', id });
        return;
      }
      r.turn = (r.turn + 1) % r.order.length;
    }
    // Nobody left to take a turn.
    this.reveal(now);
  }

  private nextTurn(now: number) {
    const r = this.state.match!.current as HimRound;
    r.turn = (r.turn + 1) % r.order.length;
    this.startTurn(now);
  }

  private openTile(index: number, by: string | null, now: number) {
    const r = this.state.match!.current as HimRound;
    r.opened[index] = true;
    r.openedBy[index] = by;
    this.emit({ type: 'tile', index, by, auto: by === null });
    if (r.opened.every(Boolean)) {
      r.final = true;
      r.turnEndsAt = null;
      this.state.phase.endsAt = now + HIM_FINAL_MS;
    } else {
      this.nextTurn(now);
    }
  }

  private himOpen(id: string, index: number, now: number): Result {
    const r = this.state.match?.current;
    if (this.state.phase.kind !== 'play' || r?.kind !== 'him') return fail('not-allowed', 'Not your turn.');
    if (r.final || r.order[r.turn] !== id) return fail('not-allowed', 'Not your turn.');
    if (index < 0 || index >= HIM_TILES || r.opened[index]) return fail('invalid', 'That tile is already open.');
    this.openTile(index, id, now);
    return ok(undefined);
  }

  private autoOpen(now: number) {
    const r = this.state.match!.current as HimRound;
    const closed = r.opened.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
    if (closed.length === 0) return;
    const index = this.rand((rng) => rng.pick(closed));
    this.openTile(index, null, now);
  }

  private himGuess(id: string, playerId: string, now: number): Result {
    const s = this.state;
    const r = s.match?.current;
    if (s.phase.kind !== 'play' || r?.kind !== 'him') return fail('not-allowed', 'Not accepting guesses right now.');
    const p = this.participant(id);
    if (!p || p.left) return fail('not-allowed', 'You are not playing this match.');
    if (r.guesses.some((g) => g.by === id)) return fail('not-allowed', 'You already used your guess this round.');
    if (!this.data.playerById.has(playerId)) return fail('invalid', 'Unknown player.');
    const moment = this.data.momentById.get(r.momentId)!;
    const hidden = r.opened.filter((o) => !o).length;
    const correct = moment.player === playerId;
    const points = correct ? himValue(hidden) : 0;
    r.guesses.push({ by: id, playerId, correct, at: now, points });
    this.emit({ type: 'guess', by: id, correct, playerName: this.data.playerById.get(playerId)!.name });
    if (correct) {
      r.winner = id;
      p.score += points;
      p.delta += points;
      p.correct += 1;
      p.time += now - r.startedAt;
      this.reveal(now);
      return ok(undefined);
    }
    this.checkHimDone(now);
    return ok(undefined);
  }

  private checkHimDone(now: number) {
    if (this.state.phase.kind !== 'play') return;
    const r = this.state.match?.current as HimRound;
    const remaining = this.active().filter((p) => !r.guesses.some((g) => g.by === p.id));
    if (remaining.length === 0) this.reveal(now);
  }

  // ----- time ------------------------------------------------------------------------

  /** Applies every deadline that has passed. Safe to call at any time. */
  advance(now: number) {
    const s = this.state;
    for (let guard = 0; guard < 64; guard++) {
      const phase = s.phase;
      if (phase.kind === 'lobby' || phase.kind === 'results') {
        const stale = s.members.filter((m) => !m.connected && now - m.lastSeen >= LOBBY_GRACE_MS);
        if (stale.length) {
          for (const m of stale) this.removeMember(m.id, 'left', now);
          continue;
        }
      }
      const r = s.match?.current;
      if (phase.kind === 'play' && r?.kind === 'who') {
        const elapsed = now - r.startedAt;
        const unlocked = WHO_HINTS_MS.filter((t) => elapsed >= t).length;
        if (unlocked > r.hintsShown) {
          r.hintsShown = unlocked;
          this.emit({ type: 'hint' });
        }
      }
      if (phase.kind === 'play' && r?.kind === 'club') {
        this.checkClubDone(now);
        if (s.phase.kind !== 'play') continue;
      }
      if (phase.kind === 'play' && r?.kind === 'him' && r.turnEndsAt !== null && r.turnEndsAt <= now) {
        this.autoOpen(now);
        continue;
      }
      if (phase.endsAt !== null && phase.endsAt <= now) {
        switch (phase.kind) {
          case 'countdown':
            this.startMatch(now);
            break;
          case 'intro':
            this.startPlay(now);
            break;
          case 'play':
            this.reveal(now);
            break;
          case 'reveal':
            this.afterReveal(now);
            break;
          case 'results':
            this.backToLobby();
            break;
          default:
            phase.endsAt = null;
        }
        continue;
      }
      break;
    }
  }

  /** Next moment at which advance() would change something. */
  nextWakeAt(): number | null {
    const s = this.state;
    const times: number[] = [];
    if (s.phase.endsAt !== null) times.push(s.phase.endsAt);
    const r = s.match?.current;
    if (s.phase.kind === 'play' && r?.kind === 'him' && r.turnEndsAt !== null) times.push(r.turnEndsAt);
    if (s.phase.kind === 'play' && r?.kind === 'who' && r.hintsShown < WHO_HINTS_MS.length) {
      times.push(r.startedAt + WHO_HINTS_MS[r.hintsShown]);
    }
    if (s.phase.kind === 'lobby' || s.phase.kind === 'results') {
      for (const m of s.members) if (!m.connected) times.push(m.lastSeen + LOBBY_GRACE_MS);
    }
    if (s.phase.kind === 'play' && r?.kind === 'club') {
      for (const p of this.active()) {
        const m = this.member(p.id);
        if (m && !m.connected && r.lockedAt[p.id] === undefined) times.push(m.lastSeen + OFFLINE_GRACE_MS);
      }
    }
    return times.length ? Math.min(...times) : null;
  }

  isDead(now: number): boolean {
    const s = this.state;
    if (s.members.length === 0) return now - s.lastActive > 30_000 || s.chatSeq > 0;
    return !s.members.some((m) => m.connected) && now - s.lastActive > IDLE_ROOM_MS;
  }

  // ----- views -------------------------------------------------------------------------

  private catalogPlayer(id: string): CatalogPlayer {
    return this.data.catalogById.get(id)!;
  }

  private standings(): Standing[] {
    const match = this.state.match;
    if (!match) return [];
    return [...match.participants]
      .sort((a, b) => b.score - a.score || b.correct - a.correct || a.time - b.time || a.name.localeCompare(b.name))
      .map((p) => {
        const live = this.member(p.id);
        return {
          id: p.id,
          name: live?.name ?? p.name,
          color: live?.color ?? p.color,
          score: p.score,
          left: p.left,
          delta: p.delta,
          correct: p.correct,
          time: p.time,
        };
      });
  }

  private guessViews(guesses: Guess[]): GuessView[] {
    return guesses.map((g) => ({
      by: g.by,
      playerId: g.playerId,
      playerName: this.data.playerById.get(g.playerId)?.name ?? '?',
      correct: g.correct,
      points: g.points,
      at: g.at,
    }));
  }

  private roundView(viewer: string, now: number): RoundView | null {
    const s = this.state;
    const r = s.match?.current;
    if (!r) return null;
    const phase = s.phase.kind;
    const revealed = phase === 'reveal' || phase === 'results';
    const playing = phase === 'play' || revealed;

    if (r.kind === 'club') {
      if (!playing) return null;
      const player = this.catalogPlayer(r.playerId);
      return {
        kind: 'club',
        target: player,
        maxPicks: CLUB_MAX_PICKS,
        myPicks: r.picks[viewer] ?? [],
        myLocked: r.lockedAt[viewer] !== undefined,
        locked: Object.keys(r.lockedAt),
        reveal:
          revealed && r.results
            ? { career: this.data.playerById.get(r.playerId)!.clubs, answers: r.answers, picks: r.results }
            : null,
      };
    }

    if (r.kind === 'who') {
      const active = s.match!.participants.filter((p) => r.cards[p.id] && (!p.left || revealed));
      const elapsed = now - r.startedAt;
      const cards = playing
        ? active.map((p) => {
            const guess = r.guesses.find((g) => g.by === p.id);
            const own = p.id === viewer && !revealed;
            const card: WhoCardView = {
              memberId: p.id,
              player: own && !guess?.correct ? null : this.catalogPlayer(r.cards[p.id]),
              guessed: !!guess,
              correct: guess ? guess.correct : null,
            };
            if (own && phase === 'play') {
              const pl = this.data.playerById.get(r.cards[p.id])!;
              const hints: { pos?: string; nat?: string; initials?: string } = {};
              if (elapsed >= WHO_HINTS_MS[0]) hints.pos = pl.pos;
              if (elapsed >= WHO_HINTS_MS[1]) hints.nat = pl.nat;
              if (elapsed >= WHO_HINTS_MS[2]) {
                hints.initials = pl.name
                  .split(/\s+/)
                  .map((w) => [...w][0]?.toUpperCase() + '.')
                  .join(' ');
              }
              card.hints = hints;
            }
            return card;
          })
        : [];
      const nextHint = phase === 'play' && r.hintsShown < WHO_HINTS_MS.length ? r.startedAt + WHO_HINTS_MS[r.hintsShown] : null;
      return {
        kind: 'who',
        category: r.category,
        cards,
        guesses: playing ? this.guessViews(r.guesses) : [],
        overtime: r.overtime,
        nextHintAt: nextHint,
        reveal: revealed ? { cards: active.map((p) => ({ memberId: p.id, player: this.catalogPlayer(r.cards[p.id]) })) } : null,
      };
    }

    const hidden = r.opened.filter((o) => !o).length;
    const me = this.participant(viewer);
    const moment = this.data.momentById.get(r.momentId)!;
    return {
      kind: 'him',
      tiles: r.tiles.map((t, i) => (r.opened[i] || revealed ? { ...t, by: r.openedBy[i] } : null)),
      value: himValue(hidden),
      turn: phase === 'play' && !r.final ? r.order[r.turn] ?? null : null,
      turnEndsAt: phase === 'play' && !r.final ? r.turnEndsAt : null,
      final: r.final,
      guesses: this.guessViews(r.guesses),
      canGuess: phase === 'play' && !!me && !me.left && !r.guesses.some((g) => g.by === viewer),
      reveal: revealed
        ? { player: this.catalogPlayer(moment.player), moment, tiles: r.tiles, winner: r.winner }
        : null,
    };
  }

  viewFor(viewer: string, now: number): RoomView {
    const s = this.state;
    const match: MatchView | null = s.match
      ? {
          mode: s.match.mode,
          round: s.match.round,
          total: s.match.total,
          standings: this.standings(),
          current: this.roundView(viewer, now),
        }
      : null;
    const chat: ChatView[] = s.chat.map((c) => ({
      id: c.id,
      by: c.by,
      name: c.name,
      color: c.color,
      text: c.text,
      at: c.at,
      reactions: c.reactions,
    }));
    return {
      code: s.code,
      you: viewer,
      hostId: s.hostId,
      settings: { ...s.settings },
      phase: { kind: s.phase.kind, endsAt: s.phase.endsAt, skip: [...s.phase.skip] },
      members: s.members.map((m) => ({
        id: m.id,
        name: m.name,
        color: m.color,
        connected: m.connected,
        ready: m.ready,
        isHost: m.id === s.hostId,
        isYou: m.id === viewer,
      })),
      chat,
      match,
      now,
    };
  }
}
