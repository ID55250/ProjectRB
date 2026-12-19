// Accent-insensitive search helpers shared by client (autocomplete) and
// server (chat spoiler shield).

const SPECIAL: Record<string, string> = {
  ø: 'o',
  æ: 'ae',
  œ: 'oe',
  ß: 'ss',
  ł: 'l',
  đ: 'd',
  ð: 'd',
  þ: 'th',
  ı: 'i',
};

export function normalize(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[øæœßłđðþı]/g, (c) => SPECIAL[c] ?? c)
    .replace(/[^a-z0-9\u0e00-\u0e7f]+/g, ' ')
    .trim();
}

export function tokens(input: string): string[] {
  const n = normalize(input);
  return n ? n.split(' ') : [];
}

export interface Searchable {
  id: string;
  name: string;
  aliases?: string[];
}

interface Indexed<T> {
  item: T;
  full: string;
  nameToks: string[];
  aliasToks: string[];
  aliases: string[];
}

/**
 * Ranking (highest first):
 *  exact full name  >  exact alias  >  name starts with query  >
 *  every query word matches a word of the real name  >  …of a nickname  >  substring.
 * Real names always beat nicknames, so "messi" finds Lionel Messi before "Messi Jay".
 */
export class SearchIndex<T extends Searchable> {
  private entries: Indexed<T>[];

  constructor(items: T[]) {
    this.entries = items.map((item) => {
      const aliases = (item.aliases ?? []).map(normalize).filter(Boolean);
      const full = normalize(item.name);
      const nameToks = full.split(' ').filter(Boolean);
      const aliasToks = [...new Set(aliases.flatMap((a) => a.split(' ')))].filter((t) => !nameToks.includes(t));
      return { item, full, nameToks, aliasToks, aliases };
    });
  }

  private score(e: Indexed<T>, q: string, qt: string[]): number {
    if (e.full === q) return 2000;
    if (e.aliases.includes(q)) return 1800;
    let s = 0;
    if (e.full.startsWith(q)) s += 400;
    for (const t of qt) {
      let best = 0;
      for (const tok of e.nameToks) {
        if (tok === t) best = Math.max(best, 150);
        else if (tok.startsWith(t)) best = Math.max(best, 100);
      }
      for (const tok of e.aliasToks) {
        if (tok === t) best = Math.max(best, 80);
        else if (tok.startsWith(t)) best = Math.max(best, 55);
      }
      if (!best && t.length >= 3 && (e.full.includes(t) || e.aliases.some((a) => a.includes(t)))) best = 25;
      if (!best) return 0;
      s += best;
    }
    return s;
  }

  search(query: string, limit = 8, exclude?: Set<string>): T[] {
    const q = normalize(query);
    if (!q) return [];
    const qt = q.split(' ');
    const scored: Array<{ s: number; e: Indexed<T> }> = [];
    for (const e of this.entries) {
      if (exclude?.has(e.item.id)) continue;
      const s = this.score(e, q, qt);
      // Prefer shorter names for equal matches ("Ronaldo" before "Ronaldo Nazário …").
      if (s > 0) scored.push({ s: s - e.full.length * 0.1, e });
    }
    scored.sort((a, b) => b.s - a.s || a.e.full.localeCompare(b.e.full));
    return scored.slice(0, limit).map((x) => x.e.item);
  }
}

const STOP = new Set(['van', 'der', 'den', 'del', 'dos', 'das', 'von', 'the', 'jr', 'junior', 'los', 'las', 'ben', 'bin']);

/** Name fragments that would spoil a card if typed into chat. */
export function spoilerTokens(name: string, aliases: string[] = []): string[] {
  const out = new Set<string>();
  for (const src of [name, ...aliases]) {
    for (const t of tokens(src)) if (t.length >= 3 && !STOP.has(t)) out.add(t);
  }
  return [...out];
}

/** Replaces any word whose normalised form is a banned token with "•••". */
export function maskSpoilers(text: string, banned: Set<string>): string {
  if (banned.size === 0) return text;
  return text.replace(/[\p{L}\p{N}'’.-]+/gu, (word) => {
    const n = normalize(word).replace(/ /g, '');
    if (!n) return word;
    if (banned.has(n)) return '•••';
    // also catch simple possessives / plurals: "messi's", "messis"
    for (const b of banned) {
      if (n.length <= b.length + 2 && n.startsWith(b) && b.length >= 4) return '•••';
    }
    return word;
  });
}
