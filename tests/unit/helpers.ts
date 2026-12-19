import { loadGameData } from '../../src/data/index.ts';
import { Room } from '../../src/engine/room.ts';
import type { ClientMessage } from '../../src/shared/protocol.ts';
import type { MatchLength, ModeId } from '../../src/shared/types.ts';

export const data = loadGameData();

export class Harness {
  room: Room;
  now = 1_000_000;
  ids: string[] = [];

  constructor(mode: ModeId, players: number, length: MatchLength = 'standard', seed = 42) {
    this.room = Room.create(data, '123456', this.now, seed, mode, length);
    for (let i = 0; i < players; i++) {
      const r = this.room.join(`token-${i}-xxxxxxxxxxxxxxxx`, `Player ${i + 1}`, i, this.now);
      if (!r.ok) throw new Error(r.message);
      this.ids.push(r.value);
    }
  }

  get state() {
    return this.room.state;
  }

  send(i: number, msg: ClientMessage) {
    return this.room.handle(this.ids[i], msg, this.now);
  }

  tick(ms: number) {
    this.now += ms;
    this.room.advance(this.now);
  }

  /** Jump straight to the next scheduled deadline. */
  skipToWake() {
    const at = this.room.nextWakeAt();
    if (at === null) throw new Error('nothing scheduled');
    this.now = Math.max(this.now, at);
    this.room.advance(this.now);
  }

  view(i: number) {
    return this.room.viewFor(this.ids[i], this.now);
  }

  readyAll() {
    this.ids.forEach((_, i) => this.send(i, { t: 'ready', ready: true }));
  }

  /** Ready everyone and fast-forward into the first round's play phase. */
  startToPlay() {
    this.readyAll();
    if (this.state.phase.kind !== 'countdown') throw new Error('expected countdown, got ' + this.state.phase.kind);
    this.skipToWake(); // countdown -> intro
    this.skipToWake(); // intro -> play
    const kind: string = this.state.phase.kind;
    if (kind !== 'play') throw new Error('expected play, got ' + kind);
  }
}
