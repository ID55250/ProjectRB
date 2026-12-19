import type { MatchLength, ModeId, PhaseKind, Tile, WhoCategory } from '../shared/types.ts';

// Internal, server-only room state. Plain JSON so it can be persisted.

export interface Member {
  id: string;
  token: string;
  name: string;
  color: number;
  connected: boolean;
  lastSeen: number;
  ready: boolean;
  joinedAt: number;
  chatAt: number;
}

export interface ChatMessage {
  id: number;
  by: string; // member id or "system"
  name: string;
  color: number;
  text: string;
  at: number;
  reactions: { yes: string[]; no: string[]; maybe: string[] };
}

export interface Participant {
  id: string;
  name: string;
  color: number;
  score: number;
  left: boolean;
  delta: number;
  correct: number;
  time: number;
}

export interface Guess {
  by: string;
  playerId: string;
  correct: boolean;
  at: number;
  points: number;
}

export interface ClubRound {
  kind: 'club';
  playerId: string;
  latest: string;
  answers: string[];
  picks: Record<string, string[]>;
  lockedAt: Record<string, number>;
  startedAt: number;
  results: Record<string, { clubs: string[]; correct: string[]; points: number }> | null;
}

export interface WhoRound {
  kind: 'who';
  category: WhoCategory;
  cards: Record<string, string>;
  guesses: Guess[];
  startedAt: number;
  overtime: boolean;
  hintsShown: number;
  banned: string[];
}

export interface HimRound {
  kind: 'him';
  momentId: string;
  tiles: Tile[];
  opened: boolean[];
  /** Who opened each tile (null = closed or auto-opened by the server). */
  openedBy: Array<string | null>;
  order: string[];
  turn: number;
  turnEndsAt: number | null;
  final: boolean;
  guesses: Guess[];
  winner: string | null;
  startedAt: number;
}

export type RoundState = ClubRound | WhoRound | HimRound;

export interface MatchState {
  mode: ModeId;
  total: number;
  round: number;
  participants: Participant[];
  current: RoundState | null;
  used: string[];
}

export interface Phase {
  kind: PhaseKind;
  endsAt: number | null;
  skip: string[];
}

export interface RoomState {
  v: 1;
  code: string;
  createdAt: number;
  lastActive: number;
  rng: number;
  hostId: string | null;
  settings: { mode: ModeId; length: MatchLength };
  members: Member[];
  phase: Phase;
  chat: ChatMessage[];
  chatSeq: number;
  match: MatchState | null;
  history: { club: string[]; who: string[]; him: string[] };
}
