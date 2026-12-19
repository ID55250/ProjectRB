import { describe, expect, it } from 'vitest';
import { Room } from '../../src/engine/room.ts';
import type { ClubRound, HimRound, WhoRound } from '../../src/engine/state.ts';
import { COUNTDOWN_MS, HIM_FINAL_MS, HIM_TURN_MS, MODE_CONFIG, WHO_HINTS_MS, himValue } from '../../src/shared/modes.ts';
import type { ClubRoundView, HimRoundView, WhoRoundView } from '../../src/shared/types.ts';
import { Harness, data } from './helpers.ts';

describe('lobby & membership', () => {
  it('rejoins with the same token instead of adding a member', () => {
    const h = new Harness('club', 2);
    h.room.disconnect(h.ids[0], h.now);
    const again = h.room.join('token-0-xxxxxxxxxxxxxxxx', 'Someone else', 5, h.now);
    expect(again).toEqual({ ok: true, value: h.ids[0] });
    expect(h.state.members).toHaveLength(2);
    expect(h.state.members[0].connected).toBe(true);
  });

  it('dedupes names and colours', () => {
    const room = Room.create(data, '111111', 0, 1, 'club');
    const a = room.join('aaaaaaaaaaaaaaaaaaaa', 'Golf', 2, 0);
    const b = room.join('bbbbbbbbbbbbbbbbbbbb', 'golf', 2, 0);
    expect(a.ok && b.ok).toBe(true);
    expect(room.state.members.map((m) => m.name)).toEqual(['Golf', 'golf 2']);
    expect(new Set(room.state.members.map((m) => m.color)).size).toBe(2);
  });

  it('rejects empty/invisible names', () => {
    const room = Room.create(data, '111111', 0, 1, 'club');
    const r = room.join('aaaaaaaaaaaaaaaaaaaa', '\u200b  \u0007 ', 0, 0);
    expect(r.ok).toBe(false);
  });

  it('enforces the per-mode capacity', () => {
    const h = new Harness('who', MODE_CONFIG.who.maxPlayers);
    const r = h.room.join('zzzzzzzzzzzzzzzzzzzz', 'Late', 0, h.now);
    expect(r).toMatchObject({ ok: false, code: 'full' });
  });

  it('blocks new members while a match is running but allows reconnects', () => {
    const h = new Harness('club', 2);
    h.startToPlay();
    expect(h.room.join('newnewnewnewnewnewnew', 'New', 0, h.now)).toMatchObject({ ok: false, code: 'in-progress' });
    expect(h.room.join('token-1-xxxxxxxxxxxxxxxx', 'x', 0, h.now)).toEqual({ ok: true, value: h.ids[1] });
  });

  it('starts a countdown only when everybody is ready, and cancels it on unready/join', () => {
    const h = new Harness('club', 2);
    h.send(0, { t: 'ready', ready: true });
    expect(h.state.phase.kind).toBe('lobby');
    h.send(1, { t: 'ready', ready: true });
    expect(h.state.phase.kind).toBe('countdown');
    h.send(1, { t: 'ready', ready: false });
    expect(h.state.phase.kind).toBe('lobby');
    h.send(1, { t: 'ready', ready: true });
    expect(h.state.phase.kind).toBe('countdown');
    h.room.join('cccccccccccccccccccc', 'Third', 0, h.now);
    expect(h.state.phase.kind).toBe('lobby');
  });

  it('does not start Who is he? alone (min 2 players)', () => {
    const h = new Harness('who', 1);
    h.readyAll();
    expect(h.state.phase.kind).toBe('lobby');
  });

  it('lets only the host change settings, and resets ready flags', () => {
    const h = new Harness('club', 2);
    h.send(1, { t: 'ready', ready: true });
    expect(h.send(1, { t: 'settings', mode: 'him' })).toMatchObject({ ok: false, code: 'not-allowed' });
    expect(h.send(0, { t: 'settings', mode: 'him', length: 'short' }).ok).toBe(true);
    expect(h.state.settings).toEqual({ mode: 'him', length: 'short' });
    expect(h.state.members.every((m) => !m.ready)).toBe(true);
  });

  it('transfers host when the host leaves, and supports kicking', () => {
    const h = new Harness('club', 3);
    h.send(0, { t: 'leave' });
    expect(h.state.hostId).toBe(h.ids[1]);
    expect(h.room.drainClosures()).toEqual([{ id: h.ids[0], reason: 'left' }]);
    h.room.handle(h.ids[1], { t: 'kick', id: h.ids[2] }, h.now);
    expect(h.state.members.map((m) => m.id)).toEqual([h.ids[1]]);
  });

  it('removes members who stay disconnected in the lobby', () => {
    const h = new Harness('club', 2);
    h.room.disconnect(h.ids[1], h.now);
    h.tick(30_000);
    expect(h.state.members).toHaveLength(2);
    h.skipToWake();
    expect(h.state.members).toHaveLength(1);
  });

  it('rate-limits chat and supports exclusive reactions', () => {
    const h = new Harness('club', 2);
    expect(h.send(0, { t: 'chat', text: 'hello' }).ok).toBe(true);
    expect(h.send(0, { t: 'chat', text: 'again' })).toMatchObject({ ok: false, code: 'rate-limit' });
    const msg = h.state.chat.at(-1)!;
    h.send(1, { t: 'react', id: msg.id, r: 'yes' });
    h.send(1, { t: 'react', id: msg.id, r: 'no' });
    expect(msg.reactions).toEqual({ yes: [], no: [h.ids[1]], maybe: [] });
    expect(h.send(0, { t: 'react', id: msg.id, r: 'yes' }).ok).toBe(false);
  });
});

describe('Club Guesser', () => {
  it('hides the answers during play and scores correct picks at the reveal', () => {
    const h = new Harness('club', 2);
    h.startToPlay();
    const r = h.state.match!.current as ClubRound;
    expect(r.answers.length).toBeGreaterThanOrEqual(3);
    const v = h.view(0).match!.current as ClubRoundView;
    expect(v.reveal).toBeNull();
    expect(JSON.stringify(h.view(0))).not.toContain('"answers"');

    const wrong = data.clubs.find((c) => !r.answers.includes(c.id) && c.id !== r.latest)!.id;
    expect(h.send(0, { t: 'club.lock', clubs: [r.answers[0], r.answers[1], wrong] }).ok).toBe(true);
    expect(h.state.phase.kind).toBe('play');
    expect(h.send(0, { t: 'club.pick', clubs: [] })).toMatchObject({ ok: false });
    expect(h.send(1, { t: 'club.lock', clubs: [r.answers[0]] }).ok).toBe(true);
    expect(h.state.phase.kind).toBe('reveal');

    const s = h.view(0).match!.standings;
    expect(s[0]).toMatchObject({ id: h.ids[0], score: 2, delta: 2 });
    expect(s[1]).toMatchObject({ id: h.ids[1], score: 1 });
    const rv = h.view(1).match!.current as ClubRoundView;
    expect(rv.reveal!.picks[h.ids[0]].correct).toHaveLength(2);
  });

  it('rejects the current club and more than three picks', () => {
    const h = new Harness('club', 1);
    h.startToPlay();
    const r = h.state.match!.current as ClubRound;
    expect(h.send(0, { t: 'club.pick', clubs: [r.latest] })).toMatchObject({ ok: false, code: 'invalid' });
    expect(h.send(0, { t: 'club.pick', clubs: ['arsenal', 'chelsea', 'milan', 'inter'] })).toMatchObject({ ok: false });
    expect(h.send(0, { t: 'club.pick', clubs: ['not-a-club'] })).toMatchObject({ ok: false });
  });

  it('auto-submits unlocked picks when time runs out', () => {
    const h = new Harness('club', 2);
    h.startToPlay();
    const r = h.state.match!.current as ClubRound;
    h.send(0, { t: 'club.pick', clubs: [r.answers[0]] });
    h.tick(MODE_CONFIG.club.playMs - 1);
    expect(h.state.phase.kind).toBe('play');
    h.tick(1);
    expect(h.state.phase.kind).toBe('reveal');
    expect(h.view(0).match!.standings.find((x) => x.id === h.ids[0])!.score).toBe(1);
  });

  it('plays a full short match, never repeats a target, then returns to the lobby', () => {
    const h = new Harness('club', 2, 'short');
    h.startToPlay();
    const seen = new Set<string>();
    for (let round = 1; round <= MODE_CONFIG.club.rounds.short; round++) {
      expect(h.state.match!.round).toBe(round);
      const r = h.state.match!.current as ClubRound;
      expect(seen.has(r.playerId)).toBe(false);
      seen.add(r.playerId);
      h.send(0, { t: 'club.lock', clubs: r.answers.slice(0, 3) });
      h.send(1, { t: 'club.lock', clubs: [] });
      expect(h.state.phase.kind).toBe('reveal');
      h.send(0, { t: 'skip' });
      h.send(1, { t: 'skip' });
      if (round < MODE_CONFIG.club.rounds.short) {
        expect(h.state.phase.kind).toBe('intro');
        h.skipToWake();
      }
    }
    expect(h.state.phase.kind).toBe('results');
    expect(h.view(0).match!.standings[0]).toMatchObject({ id: h.ids[0], score: 9 });
    expect(h.state.history.club).toHaveLength(3);
    h.send(1, { t: 'lobby' });
    expect(h.state.phase.kind).toBe('lobby');
    expect(h.state.match).toBeNull();
  });

  it('waits briefly for a disconnected player, then reveals without them', () => {
    const h = new Harness('club', 2);
    h.startToPlay();
    h.send(0, { t: 'club.lock', clubs: [] });
    h.room.disconnect(h.ids[1], h.now);
    h.tick(3000);
    expect(h.state.phase.kind).toBe('play'); // a refresh must not end the round
    h.skipToWake();
    expect(h.state.phase.kind).toBe('reveal');
  });

  it('reveals immediately when the last unlocked player leaves', () => {
    const h = new Harness('club', 2);
    h.startToPlay();
    h.send(0, { t: 'club.lock', clubs: [] });
    h.room.handle(h.ids[1], { t: 'leave' }, h.now);
    expect(h.state.phase.kind).toBe('reveal');
  });
});

describe('Who is he?', () => {
  it('gives distinct cards from the same category and hides your own card', () => {
    const h = new Harness('who', 4);
    h.startToPlay();
    const r = h.state.match!.current as WhoRound;
    const cards = Object.values(r.cards);
    expect(new Set(cards).size).toBe(4);
    const v = h.view(0).match!.current as WhoRoundView;
    const own = v.cards.find((c) => c.memberId === h.ids[0])!;
    expect(own.player).toBeNull();
    expect(v.cards.filter((c) => c.player !== null)).toHaveLength(3);
    expect(JSON.stringify(h.view(0))).not.toContain(`"id":"${r.cards[h.ids[0]]}"`);
  });

  it('scores 3/2/1 in order, reveals wrong guesses and ends when all have guessed', () => {
    const h = new Harness('who', 4);
    h.startToPlay();
    const r = h.state.match!.current as WhoRound;
    const wrong = data.players.find((p) => !Object.values(r.cards).includes(p.id))!.id;
    h.tick(1000);
    h.send(2, { t: 'who.guess', player: r.cards[h.ids[2]] });
    h.tick(1000);
    h.send(0, { t: 'who.guess', player: wrong });
    expect(h.send(0, { t: 'who.guess', player: r.cards[h.ids[0]] })).toMatchObject({ ok: false });
    h.send(1, { t: 'who.guess', player: r.cards[h.ids[1]] });
    expect(r.overtime).toBe(true);
    expect(h.state.phase.endsAt).toBe(h.now + 60_000);
    h.send(3, { t: 'who.guess', player: r.cards[h.ids[3]] });
    expect(h.state.phase.kind).toBe('reveal');
    const score = Object.fromEntries(h.view(0).match!.standings.map((s) => [s.id, s.score]));
    expect(score[h.ids[2]]).toBe(3);
    expect(score[h.ids[1]]).toBe(2);
    expect(score[h.ids[3]]).toBe(1);
    expect(score[h.ids[0]]).toBe(0);
    const v = h.view(0).match!.current as WhoRoundView;
    expect(v.guesses.find((g) => g.by === h.ids[0])).toMatchObject({ correct: false });
    expect(v.reveal!.cards).toHaveLength(4);
  });

  it('unlocks personal hints over time', () => {
    const h = new Harness('who', 2);
    h.startToPlay();
    const own = () => (h.view(0).match!.current as WhoRoundView).cards.find((c) => c.memberId === h.ids[0])!;
    expect(own().hints).toEqual({});
    h.tick(WHO_HINTS_MS[0]);
    expect(own().hints!.pos).toBeDefined();
    h.tick(WHO_HINTS_MS[2] - WHO_HINTS_MS[0]);
    expect(own().hints!.nat).toBeDefined();
    expect(own().hints!.initials).toMatch(/^[A-ZÀ-Þ'ŠČŽĆĐİ]/u);
  });

  it('masks card names in chat during play', () => {
    const h = new Harness('who', 3);
    h.startToPlay();
    const r = h.state.match!.current as WhoRound;
    const other = data.playerById.get(r.cards[h.ids[1]])!;
    const surname = other.name.split(' ').at(-1)!;
    h.send(0, { t: 'chat', text: `Are you ${surname}?` });
    const last = h.state.chat.at(-1)!;
    if (surname.length >= 3) expect(last.text).toContain('•••');
    expect(last.text.toLowerCase()).not.toContain(surname.length >= 3 ? surname.toLowerCase() : '\u0000');
  });
});

describe('He is Him', () => {
  it('enforces turn order, hides closed tiles and auto-opens on timeout', () => {
    const h = new Harness('him', 3);
    h.startToPlay();
    const r = h.state.match!.current as HimRound;
    const first = r.order[0];
    const notFirst = h.ids.indexOf(r.order[1]);
    expect(h.send(notFirst, { t: 'him.open', index: 0 })).toMatchObject({ ok: false });
    const v = h.view(0).match!.current as HimRoundView;
    expect(v.tiles.every((t) => t === null)).toBe(true);
    expect(v.value).toBe(himValue(16));
    expect(JSON.stringify(h.view(0))).not.toContain(r.momentId);

    h.room.handle(first, { t: 'him.open', index: 5 }, h.now);
    expect(r.opened[5]).toBe(true);
    expect(r.order[r.turn]).toBe(r.order[1]);
    expect((h.view(0).match!.current as HimRoundView).tiles[5]).not.toBeNull();

    h.tick(HIM_TURN_MS);
    expect(r.opened.filter(Boolean)).toHaveLength(2);
    expect(r.order[r.turn]).toBe(r.order[2]);
  });

  it('awards points by hidden tiles to the first correct guess', () => {
    const h = new Harness('him', 2);
    h.startToPlay();
    const r = h.state.match!.current as HimRound;
    const answer = data.momentById.get(r.momentId)!.player;
    h.room.handle(r.order[0], { t: 'him.open', index: 0 }, h.now);
    h.room.handle(r.order[1], { t: 'him.open', index: 1 }, h.now);
    const wrong = data.players.find((p) => p.id !== answer)!.id;
    h.send(0, { t: 'him.guess', player: wrong });
    expect(h.state.phase.kind).toBe('play');
    expect(h.send(0, { t: 'him.guess', player: answer })).toMatchObject({ ok: false });
    h.send(1, { t: 'him.guess', player: answer });
    expect(h.state.phase.kind).toBe('reveal');
    expect(h.view(0).match!.standings[0]).toMatchObject({ id: h.ids[1], score: himValue(14) });
    const v = h.view(0).match!.current as HimRoundView;
    expect(v.reveal!.player.id).toBe(answer);
    expect(v.tiles.every((t) => t !== null)).toBe(true);
  });

  it('enters final guesses after 16 tiles and reveals with no winner on timeout', () => {
    const h = new Harness('him', 1);
    h.startToPlay();
    const r = h.state.match!.current as HimRound;
    for (let i = 0; i < 16; i++) h.send(0, { t: 'him.open', index: i });
    expect(r.final).toBe(true);
    expect(h.state.phase.endsAt).toBe(h.now + HIM_FINAL_MS);
    h.tick(HIM_FINAL_MS);
    expect(h.state.phase.kind).toBe('reveal');
    expect((h.view(0).match!.current as HimRoundView).reveal!.winner).toBeNull();
  });

  it('reveals when everybody guessed wrong', () => {
    const h = new Harness('him', 2);
    h.startToPlay();
    const r = h.state.match!.current as HimRound;
    const answer = data.momentById.get(r.momentId)!.player;
    const wrong = data.players.filter((p) => p.id !== answer);
    h.send(0, { t: 'him.guess', player: wrong[0].id });
    h.send(1, { t: 'him.guess', player: wrong[1].id });
    expect(h.state.phase.kind).toBe('reveal');
  });

  it('skips players who left and shortens turns of disconnected players', () => {
    const h = new Harness('him', 3);
    h.startToPlay();
    const r = h.state.match!.current as HimRound;
    const second = r.order[1];
    h.room.disconnect(second, h.now);
    h.room.handle(r.order[0], { t: 'him.open', index: 0 }, h.now);
    expect(r.order[r.turn]).toBe(second);
    expect(r.turnEndsAt! - h.now).toBeLessThan(HIM_TURN_MS);
    h.room.handle(r.order[2], { t: 'leave' }, h.now);
    h.skipToWake();
    expect(r.order[r.turn]).toBe(r.order[0]);
  });

  it('builds 16 tiles for every moment', async () => {
    const { momentTiles } = await import('../../src/engine/rounds.ts');
    for (const m of data.moments) {
      const tiles = momentTiles(data, m);
      expect(tiles).toHaveLength(16);
      expect(tiles.filter((t) => ['crowd', 'lights', 'pitch', 'net'].includes(t.kind)).length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('timers', () => {
  it('reports the next wake-up and survives serialisation round-trips', () => {
    const h = new Harness('club', 2);
    h.readyAll();
    expect(h.room.nextWakeAt()).toBe(h.now + COUNTDOWN_MS);
    const copy = new Room(data, JSON.parse(JSON.stringify(h.room.toJSON())));
    copy.advance(h.now + COUNTDOWN_MS);
    expect(copy.state.phase.kind).toBe('intro');
  });

  it('is deterministic for the same seed', () => {
    const a = new Harness('who', 3, 'standard', 7);
    const b = new Harness('who', 3, 'standard', 7);
    a.startToPlay();
    b.startToPlay();
    expect(a.state.match!.current).toEqual(b.state.match!.current);
  });
});
