import { formerClubs, latestClub, type GameData } from '../data/index.ts';
import { CLUB_MIN_FORMER, HIM_TILES } from '../shared/modes.ts';
import { spoilerTokens } from '../shared/search.ts';
import type { Honour, Moment, Player, Tile, WhoCategory, WhoCategoryType } from '../shared/types.ts';
import type { Rng } from './rng.ts';
import type { ClubRound, HimRound, WhoRound } from './state.ts';

/** Avoid picking something used in this match; prefer things not in the room's recent history. */
function choose<T extends { id: string }>(rng: Rng, pool: T[], used: Set<string>, recent: Set<string>): T | null {
  const fresh = pool.filter((p) => !used.has(p.id) && !recent.has(p.id));
  if (fresh.length) return rng.pick(fresh);
  const unused = pool.filter((p) => !used.has(p.id));
  if (unused.length) return rng.pick(unused);
  return pool.length ? rng.pick(pool) : null;
}

// ----- Club Guesser ----------------------------------------------------------------

export function clubPool(data: GameData): Player[] {
  return data.players.filter((p) => formerClubs(p).length >= CLUB_MIN_FORMER);
}

export function buildClubRound(
  data: GameData,
  rng: Rng,
  used: Set<string>,
  recent: Set<string>,
  participants: string[],
  now: number,
): ClubRound {
  const target = choose(rng, clubPool(data), used, recent);
  if (!target) throw new Error('No Club Guesser players available');
  const picks: Record<string, string[]> = {};
  for (const id of participants) picks[id] = [];
  return {
    kind: 'club',
    playerId: target.id,
    latest: latestClub(target),
    answers: formerClubs(target),
    picks,
    lockedAt: {},
    startedAt: now,
    results: null,
  };
}

// ----- Who is he? --------------------------------------------------------------------

/** Original game's category weights (they add up to 100). */
export const WHO_CATEGORY_WEIGHTS: ReadonlyArray<readonly [WhoCategoryType, number]> = [
  ['PL', 10],
  ['LL', 5],
  ['BL', 5],
  ['club', 25],
  ['icon', 25],
  ['CL', 10],
  ['manager', 10],
  ['WC', 5],
  ['EU', 5],
];

const HONOUR_LABEL: Record<string, string> = {
  PL: 'Premier League winners',
  LL: 'La Liga winners',
  BL: 'Bundesliga winners',
  CL: 'Champions League winners',
  WC: 'World Cup winners',
  EU: 'European Championship winners',
};

export function categoryPool(data: GameData, cat: WhoCategory): Player[] {
  switch (cat.type) {
    case 'icon':
      return data.players.filter((p) => p.icon);
    case 'club':
      return data.players.filter((p) => p.clubs.includes(cat.ref ?? ''));
    case 'manager': {
      const m = data.managerById.get(cat.ref ?? '');
      return m ? m.players.map((id) => data.playerById.get(id)!).filter(Boolean) : [];
    }
    default:
      return data.players.filter((p) => p.honours.includes(cat.type as Honour));
  }
}

/** Minimum pool size so cards stay varied and guessable. */
const minPool = (players: number) => Math.max(8, players + 3);

export function pickCategory(data: GameData, rng: Rng, players: number, usedCats: Set<string>): WhoCategory {
  const need = minPool(players);
  for (let attempt = 0; attempt < 40; attempt++) {
    const type = rng.weighted(WHO_CATEGORY_WEIGHTS);
    let cat: WhoCategory;
    if (type === 'club') {
      const clubs = data.clubs.filter((c) => data.players.filter((p) => p.clubs.includes(c.id)).length >= Math.max(12, need));
      const club = rng.pick(clubs);
      cat = { type, ref: club.id, label: `Played for ${club.name}` };
    } else if (type === 'manager') {
      const managers = data.managers.filter((m) => m.players.length >= need);
      const m = rng.pick(managers);
      cat = { type, ref: m.id, label: `Played under ${m.name}` };
    } else if (type === 'icon') {
      cat = { type, label: 'Retired ICONs' };
    } else {
      cat = { type, label: HONOUR_LABEL[type] };
    }
    const key = `${cat.type}:${cat.ref ?? ''}`;
    if (usedCats.has(key) && attempt < 30) continue;
    if (categoryPool(data, cat).length >= need) return cat;
  }
  return { type: 'icon', label: 'Retired ICONs' };
}

export function buildWhoRound(
  data: GameData,
  rng: Rng,
  used: Set<string>,
  recent: Set<string>,
  participants: string[],
  now: number,
): WhoRound {
  const usedCats = new Set([...used].filter((u) => u.startsWith('cat:')).map((u) => u.slice(4)));
  const category = pickCategory(data, rng, participants.length, usedCats);
  const pool = categoryPool(data, category);
  let candidates = rng.shuffle(pool.filter((p) => !used.has(p.id) && !recent.has(p.id)));
  if (candidates.length < participants.length) candidates = rng.shuffle(pool.filter((p) => !used.has(p.id)));
  if (candidates.length < participants.length) candidates = rng.shuffle(pool);
  const cards: Record<string, string> = {};
  const banned = new Set<string>();
  participants.forEach((id, i) => {
    const p = candidates[i];
    cards[id] = p.id;
    for (const t of spoilerTokens(p.name, p.aliases)) banned.add(t);
  });
  return { kind: 'who', category, cards, guesses: [], startedAt: now, overtime: false, hintsShown: 0, banned: [...banned] };
}

// ----- He is Him ---------------------------------------------------------------------

const ATMOSPHERE: Tile['kind'][] = ['crowd', 'lights', 'pitch', 'net'];

export function momentTiles(data: GameData, m: Moment): Tile[] {
  const player = data.playerById.get(m.player)!;
  const comp = data.compById.get(m.comp)!;
  const national = m.team.startsWith('nat:');
  const tiles: Tile[] = [
    { kind: 'year', value: m.date.slice(0, 4) },
    { kind: 'comp', value: comp.short, ref: comp.id },
    { kind: 'stage', value: m.stage },
    { kind: 'score', value: `${m.score[0]}–${m.score[1]}`, sub: m.scoreNote },
    { kind: 'team', ref: m.team },
    { kind: 'opp', ref: m.opp },
    { kind: 'position', value: player.pos },
    { kind: 'event', value: m.event },
    { kind: 'born', value: String(player.born) },
  ];
  if (!national) tiles.push({ kind: 'nation', ref: `nat:${player.nat}` });
  if (m.minute) tiles.push({ kind: 'minute', value: `${m.minute}′` });
  if (m.shirt) tiles.push({ kind: 'shirt', value: String(m.shirt), ref: m.team });
  if (m.venue) tiles.push({ kind: 'venue', value: m.venue });
  if (m.manager) tiles.push({ kind: 'manager', value: m.manager });
  let i = 0;
  while (tiles.length < HIM_TILES) tiles.push({ kind: ATMOSPHERE[i++ % ATMOSPHERE.length] });
  return tiles.slice(0, HIM_TILES);
}

export function buildHimRound(
  data: GameData,
  rng: Rng,
  used: Set<string>,
  recent: Set<string>,
  participants: string[],
  roundIndex: number,
  now: number,
): HimRound {
  const moment = choose(rng, data.moments, used, recent);
  if (!moment) throw new Error('No He is Him moments available');
  // Rotate the first turn each round so everybody gets to open first.
  const offset = participants.length ? roundIndex % participants.length : 0;
  const order = [...participants.slice(offset), ...participants.slice(0, offset)];
  return {
    kind: 'him',
    momentId: moment.id,
    tiles: rng.shuffle(momentTiles(data, moment)),
    opened: new Array(HIM_TILES).fill(false),
    openedBy: new Array(HIM_TILES).fill(null),
    order,
    turn: 0,
    turnEndsAt: null,
    final: false,
    guesses: [],
    winner: null,
    startedAt: now,
  };
}
