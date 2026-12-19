import type {
  Catalog,
  CatalogPlayer,
  Club,
  Competition,
  Honour,
  Manager,
  Moment,
  Nation,
  Player,
  Position,
} from '../shared/types.ts';
import { ACTIVE } from './players-active.ts';
import { LEGENDS } from './players-legends.ts';
import { CLUBS } from './clubs.ts';
import { COMPETITIONS, MANAGERS, NATIONS } from './meta.ts';
import { MOMENTS } from './moments.ts';

export const DATA_SNAPSHOT = '2025/26';

const POSITIONS: readonly Position[] = ['GK', 'CB', 'FB', 'DM', 'CM', 'AM', 'WG', 'ST'];
const HONOURS: readonly Honour[] = ['PL', 'LL', 'BL', 'SA', 'CL', 'WC', 'EU'];

export interface GameData {
  players: Player[];
  playerById: Map<string, Player>;
  clubs: Club[];
  clubById: Map<string, Club>;
  managers: Manager[];
  managerById: Map<string, Manager>;
  moments: Moment[];
  momentById: Map<string, Moment>;
  competitions: Competition[];
  compById: Map<string, Competition>;
  nations: Nation[];
  nationByCode: Map<string, Nation>;
  catalog: Catalog;
  catalogById: Map<string, CatalogPlayer>;
}

function lines(block: string): string[][] {
  return block
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split('|').map((c) => c.trim()));
}

const list = (cell: string | undefined, sep = ','): string[] =>
  !cell || cell === '—' || cell === '-' ? [] : cell.split(sep).map((s) => s.trim()).filter(Boolean);

function parsePlayers(block: string): Player[] {
  return lines(block).map((c) => ({
    id: c[0],
    name: c[1],
    nat: c[2],
    pos: c[3] as Position,
    born: Number(c[4]),
    clubs: list(c[5]),
    honours: list(c[6]) as Honour[],
    retired: (c[7] ?? '').includes('R'),
    icon: (c[7] ?? '').includes('I'),
    aliases: list(c[8], ';'),
  }));
}

function parseClubs(block: string): Club[] {
  return lines(block).map((c) => ({
    id: c[0],
    name: c[1],
    short: c[2],
    country: c[3],
    colors: [c[4], c[5]] as [string, string],
    aliases: list(c[6], ';'),
  }));
}

function parseManagers(block: string): Manager[] {
  return lines(block).map((c) => ({ id: c[0], name: c[1], nat: c[2], players: list(c[3]) }));
}

/** Small stable hash used as the catalogue version (cache busting). */
function hash(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** The club a player is currently at (or finished at). */
export function latestClub(p: Player): string {
  return p.clubs[p.clubs.length - 1];
}

/** Distinct former clubs (everything except the latest club). */
export function formerClubs(p: Player): string[] {
  const latest = latestClub(p);
  return [...new Set(p.clubs.filter((c) => c !== latest))];
}

let cached: GameData | null = null;

export function loadGameData(): GameData {
  if (cached) return cached;
  const players = [...parsePlayers(LEGENDS), ...parsePlayers(ACTIVE)];
  const clubs = parseClubs(CLUBS);
  const managers = parseManagers(MANAGERS);
  const toCatalog = (p: Player): CatalogPlayer => {
    const out: CatalogPlayer = { id: p.id, name: p.name, nat: p.nat, pos: p.pos, club: latestClub(p), retired: p.retired };
    if (p.aliases?.length) out.aliases = p.aliases;
    return out;
  };
  const catalogPlayers = players.map(toCatalog).sort((a, b) => a.name.localeCompare(b.name));
  const catalogBody = {
    players: catalogPlayers,
    clubs,
    nations: NATIONS,
    competitions: COMPETITIONS,
    managers: managers.map(({ id, name, nat }) => ({ id, name, nat })),
    stats: { snapshot: DATA_SNAPSHOT, moments: MOMENTS.length },
  };
  const catalog: Catalog = { version: hash(JSON.stringify(catalogBody)), ...catalogBody };
  cached = {
    players,
    playerById: new Map(players.map((p) => [p.id, p])),
    clubs,
    clubById: new Map(clubs.map((c) => [c.id, c])),
    managers,
    managerById: new Map(managers.map((m) => [m.id, m])),
    moments: MOMENTS,
    momentById: new Map(MOMENTS.map((m) => [m.id, m])),
    competitions: COMPETITIONS,
    compById: new Map(COMPETITIONS.map((c) => [c.id, c])),
    nations: NATIONS,
    nationByCode: new Map(NATIONS.map((n) => [n.code, n])),
    catalog,
    catalogById: new Map(catalogPlayers.map((p) => [p.id, p])),
  };
  return cached;
}

/** Returns a list of human-readable problems. Empty list = data is consistent. */
export function validateGameData(d: GameData): string[] {
  const errors: string[] = [];
  const err = (m: string) => errors.push(m);
  const dupes = (ids: string[], what: string) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) err(`duplicate ${what} id: ${id}`);
      seen.add(id);
    }
  };
  dupes(d.players.map((p) => p.id), 'player');
  dupes(d.clubs.map((c) => c.id), 'club');
  dupes(d.managers.map((m) => m.id), 'manager');
  dupes(d.moments.map((m) => m.id), 'moment');
  dupes(d.nations.map((n) => n.code), 'nation');

  const idRe = /^[a-z0-9-]{1,48}$/;
  const hex = /^#[0-9a-fA-F]{6}$/;
  for (const c of d.clubs) {
    if (!idRe.test(c.id)) err(`club id format: ${c.id}`);
    if (!c.name) err(`club ${c.id} has no name`);
    if (!c.short || c.short.length > 5) err(`club ${c.id} badge code must be 1-5 chars`);
    if (!d.nationByCode.has(c.country)) err(`club ${c.id} unknown country ${c.country}`);
    if (!hex.test(c.colors[0]) || !hex.test(c.colors[1])) err(`club ${c.id} bad colours`);
  }
  const usedClubs = new Set<string>();
  for (const p of d.players) {
    if (!idRe.test(p.id)) err(`player id format: ${p.id}`);
    if (!p.name) err(`player ${p.id} has no name`);
    if (!d.nationByCode.has(p.nat)) err(`player ${p.id} unknown nation ${p.nat}`);
    if (!POSITIONS.includes(p.pos)) err(`player ${p.id} bad position ${p.pos}`);
    if (!Number.isInteger(p.born) || p.born < 1930 || p.born > 2010) err(`player ${p.id} bad birth year ${p.born}`);
    if (p.clubs.length === 0) err(`player ${p.id} has no clubs`);
    for (const c of p.clubs) {
      usedClubs.add(c);
      if (!d.clubById.has(c)) err(`player ${p.id} unknown club ${c}`);
    }
    for (let i = 1; i < p.clubs.length; i++) {
      if (p.clubs[i] === p.clubs[i - 1]) err(`player ${p.id} repeats club ${p.clubs[i]} consecutively`);
    }
    for (const h of p.honours) if (!HONOURS.includes(h)) err(`player ${p.id} bad honour ${h}`);
    if (p.icon && !p.retired) err(`player ${p.id} is an icon but not retired`);
  }
  for (const m of d.managers) {
    if (!d.nationByCode.has(m.nat)) err(`manager ${m.id} unknown nation ${m.nat}`);
    dupes(m.players, `manager ${m.id} player`);
    for (const p of m.players) if (!d.playerById.has(p)) err(`manager ${m.id} unknown player ${p}`);
  }
  const side = (s: string, mid: string) => {
    if (s.startsWith('nat:')) {
      if (!d.nationByCode.has(s.slice(4))) err(`moment ${mid} unknown nation ${s}`);
    } else {
      usedClubs.add(s);
      if (!d.clubById.has(s)) err(`moment ${mid} unknown club ${s}`);
    }
  };
  for (const m of d.moments) {
    if (!d.playerById.has(m.player)) err(`moment ${m.id} unknown player ${m.player}`);
    if (!d.compById.has(m.comp)) err(`moment ${m.id} unknown competition ${m.comp}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date) || Number.isNaN(Date.parse(m.date))) err(`moment ${m.id} bad date`);
    side(m.team, m.id);
    side(m.opp, m.id);
    if (m.team === m.opp) err(`moment ${m.id} team equals opponent`);
    if (!m.score.every((n) => Number.isInteger(n) && n >= 0 && n < 20)) err(`moment ${m.id} bad score`);
    if (!m.title || m.title.length > 90) err(`moment ${m.id} title missing or too long`);
    if (m.shirt !== undefined && (!Number.isInteger(m.shirt) || m.shirt < 1 || m.shirt > 99)) err(`moment ${m.id} bad shirt`);
    const p = d.playerById.get(m.player);
    if (p && Number(m.date.slice(0, 4)) - p.born < 15) err(`moment ${m.id} player too young`);
  }
  for (const c of d.clubs) if (!usedClubs.has(c.id)) err(`club ${c.id} is never used`);
  return errors;
}
