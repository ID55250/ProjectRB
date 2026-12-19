import { describe, expect, it } from 'vitest';
import { formerClubs, validateGameData } from '../../src/data/index.ts';
import { Rng } from '../../src/engine/rng.ts';
import { WHO_CATEGORY_WEIGHTS, categoryPool, pickCategory } from '../../src/engine/rounds.ts';
import { cleanName, isRoomCode, parseClientMessage } from '../../src/shared/protocol.ts';
import { SearchIndex, maskSpoilers, normalize } from '../../src/shared/search.ts';
import { data } from './helpers.ts';

describe('dataset', () => {
  it('is internally consistent', () => {
    expect(validateGameData(data)).toEqual([]);
  });

  it('has enough Club Guesser targets and category depth', () => {
    expect(data.players.filter((p) => formerClubs(p).length >= 3).length).toBeGreaterThan(200);
    for (const h of ['PL', 'LL', 'BL', 'CL', 'WC', 'EU'] as const) {
      expect(categoryPool(data, { type: h, label: '' }).length).toBeGreaterThanOrEqual(9);
    }
    expect(categoryPool(data, { type: 'icon', label: '' }).length).toBeGreaterThan(100);
  });

  it('keeps the Who is he? category weights at 100%', () => {
    expect(WHO_CATEGORY_WEIGHTS.reduce((s, [, w]) => s + w, 0)).toBe(100);
  });

  it('always finds a category big enough for 6 players', () => {
    const rng = new Rng(99);
    for (let i = 0; i < 300; i++) {
      const cat = pickCategory(data, rng, 6, new Set());
      expect(categoryPool(data, cat).length).toBeGreaterThanOrEqual(9);
    }
  });

  it('catalog never contains careers or moments', () => {
    const json = JSON.stringify(data.catalog);
    expect(json).not.toContain('"clubs":["');
    expect(json).not.toContain('"momentId"');
    expect(json).not.toContain('"honours"');
  });
});

describe('protocol', () => {
  it('accepts valid messages and rejects malformed ones', () => {
    expect(parseClientMessage('{"t":"ready","ready":true}')).toEqual({ t: 'ready', ready: true });
    expect(parseClientMessage({ t: 'him.open', index: 15 })).toEqual({ t: 'him.open', index: 15 });
    expect(parseClientMessage({ t: 'him.open', index: 16 })).toBeNull();
    expect(parseClientMessage({ t: 'club.lock', clubs: ['a', 'a', 'b'] })).toEqual({ t: 'club.lock', clubs: ['a', 'b'] });
    expect(parseClientMessage({ t: 'club.lock', clubs: ['a', 'b', 'c', 'd'] })).toBeNull();
    expect(parseClientMessage({ t: 'who.guess', player: '../etc' })).toBeNull();
    expect(parseClientMessage({ t: 'settings', mode: 'chess' })).toBeNull();
    expect(parseClientMessage('not json')).toBeNull();
    expect(parseClientMessage('x'.repeat(5000))).toBeNull();
    expect(parseClientMessage({ t: 'unknown' })).toBeNull();
    expect(parseClientMessage({ t: 'hello', token: 'short', name: 'x', color: 0, v: 2 })).toBeNull();
  });

  it('cleans names', () => {
    expect(cleanName('  Golf   Piyangkul  ')).toBe('Golf Piyangkul');
    expect(cleanName('\u202eevil')).toBe('evil');
    expect(cleanName('🙂🙂')).toBeNull();
    expect(cleanName('ก้อง')).toBe('ก้อง');
    expect([...(cleanName('a'.repeat(40)) ?? '')].length).toBe(16);
  });

  it('validates room codes', () => {
    expect(isRoomCode('123456')).toBe(true);
    expect(isRoomCode('012345')).toBe(false);
    expect(isRoomCode('12345')).toBe(false);
  });
});

describe('search', () => {
  const index = new SearchIndex(data.catalog.players);
  it('is accent-insensitive and matches aliases', () => {
    expect(normalize('Agüero')).toBe('aguero');
    expect(normalize('Ødegaard')).toBe('odegaard');
    expect(index.search('aguero')[0].id).toBe('aguero');
    expect(index.search('cr7')[0].id).toBe('cristiano');
    expect(index.search('kvara')[0].id).toBe('kvaratskhelia');
    expect(index.search('mbappe')[0].id).toBe('mbappe');
    expect(index.search('van dijk')[0].id).toBe('van-dijk');
    expect(index.search('messi')[0].id).toBe('messi');
    expect(index.search('ronaldo').slice(0, 3).map((p) => p.id)).toEqual(expect.arrayContaining(['cristiano', 'ronaldo-r9']));
    expect(index.search('son')[0].id).toBe('son');
    expect(index.search('kane')[0].id).toBe('kane');
    expect(index.search('xyzzy')).toEqual([]);
  });

  it('masks spoilers but leaves other words', () => {
    const banned = new Set(['messi', 'lionel']);
    expect(maskSpoilers('Are you Messi?', banned)).toBe('Are you •••?');
    expect(maskSpoilers("messi's boots", banned)).toBe('••• boots');
    expect(maskSpoilers('Are you a striker?', banned)).toBe('Are you a striker?');
  });
});

describe('client assets', () => {
  it('bundles a flag for every nation in the dataset', async () => {
    const { readFileSync, existsSync } = await import('node:fs');
    const src = readFileSync('src/client/lib/flags.ts', 'utf8');
    const list = /4x3\/\{([^}]+)\}/.exec(src)![1].split(',');
    for (const n of data.nations) {
      expect(list, `flag list is missing ${n.code}`).toContain(n.code);
      expect(existsSync(`node_modules/flag-icons/flags/4x3/${n.code}.svg`)).toBe(true);
    }
  });
});
