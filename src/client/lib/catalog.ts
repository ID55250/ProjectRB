import { createContext, useContext } from 'react';
import { SearchIndex } from '../../shared/search.ts';
import type { Catalog, CatalogPlayer, Club, Competition } from '../../shared/types.ts';

export interface ClientCatalog {
  raw: Catalog;
  player: (id: string) => CatalogPlayer | undefined;
  club: (id: string) => Club | undefined;
  nation: (code: string) => string;
  comp: (id: string) => Competition | undefined;
  players: SearchIndex<CatalogPlayer>;
  clubs: SearchIndex<Club>;
}

export function buildCatalog(raw: Catalog): ClientCatalog {
  const players = new Map(raw.players.map((p) => [p.id, p]));
  const clubs = new Map(raw.clubs.map((c) => [c.id, c]));
  const nations = new Map(raw.nations.map((n) => [n.code, n.name]));
  const comps = new Map(raw.competitions.map((c) => [c.id, c]));
  return {
    raw,
    player: (id) => players.get(id),
    club: (id) => clubs.get(id),
    nation: (code) => nations.get(code) ?? code.toUpperCase(),
    comp: (id) => comps.get(id),
    players: new SearchIndex(raw.players),
    clubs: new SearchIndex(raw.clubs),
  };
}

export async function fetchCatalog(): Promise<ClientCatalog> {
  let lastErr: unknown;
  for (let i = 0; i < 4; i++) {
    try {
      const res = await fetch('/api/catalog');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return buildCatalog(await res.json());
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 500 * 2 ** i));
    }
  }
  throw lastErr;
}

export const CatalogContext = createContext<ClientCatalog | null>(null);

export function useCatalog(): ClientCatalog {
  const c = useContext(CatalogContext);
  if (!c) throw new Error('Catalog not loaded');
  return c;
}
