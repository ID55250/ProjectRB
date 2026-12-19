import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import type { ClientMessage } from '../../shared/protocol.ts';
import type { GameEvent, RoomView } from '../../shared/types.ts';
import type { GameClient, GameSnapshot } from './client.ts';

export const GameContext = createContext<GameClient | null>(null);

export function useClient(): GameClient {
  const c = useContext(GameContext);
  if (!c) throw new Error('No game client');
  return c;
}

export function useSnapshot(): GameSnapshot {
  const c = useClient();
  return useSyncExternalStore(c.subscribe, c.getSnapshot);
}

/** The current room view (only rendered once one has arrived). */
export function useView(): RoomView {
  const v = useSnapshot().view;
  if (!v) throw new Error('No view yet');
  return v;
}

export function useSend(): (msg: ClientMessage) => void {
  const c = useClient();
  return (msg) => c.send(msg);
}

export function useGameEvents(fn: (e: GameEvent) => void, deps: unknown[] = []) {
  const c = useClient();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => c.onEvent(fn), [c, ...deps]);
}

/** Re-renders every `ms` with the server clock — use sparingly (Timer uses rAF). */
export function useServerNow(ms = 1000): number {
  const c = useClient();
  const [now, setNow] = useState(() => c.serverNow());
  useEffect(() => {
    const id = window.setInterval(() => setNow(c.serverNow()), ms);
    return () => clearInterval(id);
  }, [c, ms]);
  return now;
}
