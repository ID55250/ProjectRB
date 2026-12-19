import type { MatchLength, ModeId } from './types.ts';

export interface ModeConfig {
  id: ModeId;
  minPlayers: number;
  maxPlayers: number;
  rounds: Record<MatchLength, number>;
  /** Milliseconds. */
  introMs: number;
  playMs: number;
  revealMs: number;
}

const SECOND = 1000;

export const MODE_CONFIG: Record<ModeId, ModeConfig> = {
  club: {
    id: 'club',
    minPlayers: 1,
    maxPlayers: 8,
    rounds: { short: 3, standard: 5, long: 10 },
    introMs: 3 * SECOND,
    playMs: 45 * SECOND,
    revealMs: 12 * SECOND,
  },
  who: {
    id: 'who',
    minPlayers: 2,
    maxPlayers: 6,
    rounds: { short: 2, standard: 3, long: 5 },
    introMs: 4 * SECOND,
    playMs: 5 * 60 * SECOND,
    revealMs: 14 * SECOND,
  },
  him: {
    id: 'him',
    minPlayers: 1,
    maxPlayers: 6,
    rounds: { short: 3, standard: 5, long: 8 },
    introMs: 3 * SECOND,
    playMs: 0, // turn based, see HIM_* constants
    revealMs: 12 * SECOND,
  },
};

export const COUNTDOWN_MS = 3 * SECOND;

/** Club Guesser: maximum picks per round. */
export const CLUB_MAX_PICKS = 3;
/** Club Guesser: target players need at least this many former clubs. */
export const CLUB_MIN_FORMER = 3;

/** Who is he?: points by order of correct answers. */
export const WHO_POINTS = [3, 2, 1];
export const WHO_MIN_POINTS = 1;
/** Who is he?: once only one player is still guessing they get this long. */
export const WHO_FINAL_CALL_MS = 60 * SECOND;
/** Who is he?: personal hints unlock after these elapsed times. */
export const WHO_HINTS_MS = [90 * SECOND, 180 * SECOND, 240 * SECOND];

export const HIM_TURN_MS = 20 * SECOND;
/** If the player whose turn it is is offline we auto-open faster. */
export const HIM_OFFLINE_TURN_MS = 4 * SECOND;
export const HIM_FINAL_MS = 30 * SECOND;
export const HIM_TILES = 16;

/** Points for a correct He is Him guess given the number of hidden tiles. */
export function himValue(hidden: number): number {
  return 1 + Math.ceil(Math.max(0, hidden) / 4);
}

export const JERSEY_COLORS = [
  '#e63946', // red
  '#3a86ff', // blue
  '#ffbe0b', // yellow
  '#2ec4b6', // teal
  '#ff7b00', // orange
  '#8338ec', // purple
  '#ff4fa3', // pink
  '#7bd389', // green
  '#f1f1f1', // white
  '#1d1d1f', // black
];

export const MAX_ROOM_MEMBERS = 8;
