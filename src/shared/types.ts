// ---------------------------------------------------------------------------
// Domain types shared by the engine, the servers and the client.
// Everything here must stay JSON-serialisable.
// ---------------------------------------------------------------------------

export type ModeId = 'club' | 'who' | 'him';
export type MatchLength = 'short' | 'standard' | 'long';
export type Position = 'GK' | 'CB' | 'FB' | 'DM' | 'CM' | 'AM' | 'WG' | 'ST';
export type Honour = 'PL' | 'LL' | 'BL' | 'SA' | 'CL' | 'WC' | 'EU';

// ----- Static football data -------------------------------------------------

export interface Club {
  id: string;
  name: string;
  /** Three/four letter code used inside generated badges. */
  short: string;
  /** ISO country / flag-icons code (e.g. "es", "gb-eng"). */
  country: string;
  /** [primary, secondary] hex colours used for the generated crest. */
  colors: [string, string];
  aliases?: string[];
}

export interface Player {
  id: string;
  name: string;
  nat: string;
  pos: Position;
  born: number;
  /** Senior clubs in career order (loans included). Last entry is the current / final club. */
  clubs: string[];
  honours: Honour[];
  retired: boolean;
  /** Legend eligible for the "Retired ICON" category. */
  icon: boolean;
  aliases?: string[];
}

export interface Manager {
  id: string;
  name: string;
  nat: string;
  players: string[];
}

export interface Competition {
  id: string;
  name: string;
  short: string;
  colors: [string, string];
}

export type MomentEvent =
  | 'goal'
  | 'header'
  | 'volley'
  | 'free-kick'
  | 'penalty'
  | 'overhead'
  | 'solo'
  | 'long-range'
  | 'chip'
  | 'save'
  | 'assist'
  | 'red-card'
  | 'hat-trick'
  | 'tackle'
  | 'trophy'
  | 'handball'
  | 'miss';

export interface Moment {
  id: string;
  player: string;
  date: string; // YYYY-MM-DD
  comp: string; // competition id
  stage: string; // e.g. "Final", "Matchday 38"
  /** Club id or "nat:<code>" for national teams. */
  team: string;
  opp: string;
  /** Final score from `team`'s perspective. */
  score: [number, number];
  /** Optional extra score note e.g. "AET", "4–3 pens". */
  scoreNote?: string;
  minute?: string;
  shirt?: number;
  event: MomentEvent;
  venue?: string;
  manager?: string;
  /** Short English headline shown at the reveal. */
  title: string;
}

export interface Nation {
  code: string;
  name: string;
}

/** Public catalogue sent to every client (no answers inside). */
export interface Catalog {
  version: string;
  players: CatalogPlayer[];
  clubs: Club[];
  nations: Nation[];
  competitions: Competition[];
  managers: Array<{ id: string; name: string; nat: string }>;
  stats: { snapshot: string; moments: number };
}

export interface CatalogPlayer {
  id: string;
  name: string;
  nat: string;
  pos: Position;
  /** Current club (or final club for retired players). */
  club: string;
  retired: boolean;
  aliases?: string[];
}

// ----- Clues for He is Him -----------------------------------------------------

export type TileKind =
  | 'year'
  | 'comp'
  | 'stage'
  | 'minute'
  | 'score'
  | 'team'
  | 'opp'
  | 'shirt'
  | 'nation'
  | 'position'
  | 'event'
  | 'venue'
  | 'born'
  | 'manager'
  | 'crowd'
  | 'lights'
  | 'pitch'
  | 'net';

export interface Tile {
  kind: TileKind;
  /** Main value (already formatted, e.g. "2012", "88′", "UCL"). */
  value?: string;
  /** Reference used to render a badge/flag (club id, "nat:fr", comp id …). */
  ref?: string;
  /** Secondary line (e.g. score note). */
  sub?: string;
}

// ----- Room / match views (server -> client) -----------------------------------

export type PhaseKind = 'lobby' | 'countdown' | 'intro' | 'play' | 'reveal' | 'results';

export interface MemberView {
  id: string;
  name: string;
  color: number;
  connected: boolean;
  ready: boolean;
  isHost: boolean;
  isYou: boolean;
}

export interface ChatView {
  id: number;
  by: string; // member id or "system"
  name: string;
  color: number;
  text: string;
  at: number;
  reactions: { yes: string[]; no: string[]; maybe: string[] };
}

export interface Standing {
  id: string;
  name: string;
  color: number;
  score: number;
  left: boolean;
  /** Score gained in the most recent revealed round. */
  delta: number;
  /** Total correct answers (for stats). */
  correct: number;
  /** Cumulative answer time in ms (tie-breaker). */
  time: number;
}

export interface ClubRoundView {
  kind: 'club';
  target: CatalogPlayer;
  /** Number of former clubs to find (max picks). */
  maxPicks: number;
  myPicks: string[];
  myLocked: boolean;
  locked: string[];
  reveal: null | {
    career: string[];
    answers: string[];
    picks: Record<string, { clubs: string[]; correct: string[]; points: number }>;
  };
}

export type WhoCategoryType = 'PL' | 'LL' | 'BL' | 'CL' | 'WC' | 'EU' | 'club' | 'manager' | 'icon';

export interface WhoCategory {
  type: WhoCategoryType;
  ref?: string;
  label: string;
}

export interface WhoCardView {
  memberId: string;
  /** null when this is the viewer's own hidden card during play. */
  player: CatalogPlayer | null;
  /** Progressive hints about your own card. */
  hints?: { pos?: string; nat?: string; initials?: string };
  guessed: boolean;
  correct: boolean | null;
}

export interface GuessView {
  by: string;
  playerId: string;
  playerName: string;
  correct: boolean;
  points: number;
  at: number;
}

export interface WhoRoundView {
  kind: 'who';
  category: WhoCategory;
  cards: WhoCardView[];
  guesses: GuessView[];
  overtime: boolean;
  nextHintAt: number | null;
  reveal: null | { cards: Array<{ memberId: string; player: CatalogPlayer }> };
}

export interface HimRoundView {
  kind: 'him';
  tiles: Array<(Tile & { by: string | null }) | null>;
  value: number;
  turn: string | null;
  turnEndsAt: number | null;
  final: boolean;
  guesses: GuessView[];
  canGuess: boolean;
  reveal: null | {
    player: CatalogPlayer;
    moment: Moment;
    tiles: Tile[];
    winner: string | null;
  };
}

export type RoundView = ClubRoundView | WhoRoundView | HimRoundView;

export interface PhaseView {
  kind: PhaseKind;
  endsAt: number | null;
  /** Ids of members who voted to skip the current reveal. */
  skip: string[];
}

export interface MatchView {
  mode: ModeId;
  round: number;
  total: number;
  standings: Standing[];
  current: RoundView | null;
}

export interface RoomView {
  code: string;
  you: string;
  hostId: string | null;
  settings: { mode: ModeId; length: MatchLength };
  phase: PhaseView;
  members: MemberView[];
  chat: ChatView[];
  match: MatchView | null;
  /** Server clock at the moment the view was produced. */
  now: number;
}

// ----- Transient events (for sounds / toasts) -----------------------------------

export type GameEvent =
  | { type: 'join'; id: string; name: string }
  | { type: 'leave'; id: string; name: string }
  | { type: 'kick'; id: string; name: string }
  | { type: 'host'; id: string; name: string }
  | { type: 'countdown' }
  | { type: 'round'; round: number }
  | { type: 'play' }
  | { type: 'reveal' }
  | { type: 'results' }
  | { type: 'lock'; id: string }
  | { type: 'tile'; index: number; by: string | null; auto: boolean }
  | { type: 'turn'; id: string }
  | { type: 'guess'; by: string; correct: boolean; playerName: string }
  | { type: 'hint' }
  | { type: 'overtime' }
  | { type: 'chat'; by: string };
