import { describe, expect, it } from 'vitest';
import { decodeSnapshot, encodeSnapshot, encodeState, PROTOCOL, type ClientMsg, type ServerMsg } from '../../src/shared/protocol';
import { NO_INPUT, isAuto } from '../../src/shared/kart';
import { place } from '../../src/shared/track';
import { Room, type RoomHost } from '../../src/server/room';
import { parked, put, run, sim } from './helpers';

class Fake {
  t = 1_000_000; loop = false; timer: number | null = null; isEmpty = false;
  got = new Map<number, (ServerMsg | ArrayBuffer)[]>();
  closed: number[] = [];
  io: RoomHost<number> = {
    send: (c, d) => { if (!this.got.has(c)) this.got.set(c, []); this.got.get(c)!.push(typeof d === 'string' ? (JSON.parse(d) as ServerMsg) : d); },
    close: (c) => { this.closed.push(c); }, now: () => this.t, random: () => 0.37, setLoop: (on) => { this.loop = on; }, setTimer: (ms) => { this.timer = ms; },
    empty: (on) => { this.isEmpty = on; }, testHooks: true,
  };
  room = new Room<number>('TEST', this.io);
  say(c: number, m: ClientMsg) { this.room.message(c, JSON.stringify(m)); }
  join(n: number, tok?: string) { for (let i = 1; i <= n; i++) this.say(i, { t: 'hi', v: PROTOCOL, name: 'P' + i, tok }); }
  last<T extends ServerMsg['t']>(c: number, t: T) { return this.got.get(c)!.filter((m): m is Extract<ServerMsg, { t: T }> => !(m instanceof ArrayBuffer) && m.t === t).pop()!; }
  race(n: number, laps = 1, fill = false) { this.join(n); this.say(1, { t: 'cfg', c: { laps: laps as 1, fill } }); this.say(1, { t: 'start' }); this.say(1, { t: 'course', course: 'jackson' }); }
  /** Runs the clock, with every client reporting a kart driving along the road. */
  play(sec: number, clients: number[], speed = 300) {
    for (let i = 0; i < sec * 20; i++) {
      this.t += 50; this.room.tick();
      const s = this.room.sim;
      if (!s) return;
      for (const c of clients) {
        const m = this.room.members.find((q) => q.conn === c)!, k = s.karts[m.seat], p = { x: 0, y: 0 }, a = place(s.track, p, 4 + Math.max(0, s.time) * speed / s.track.step, k.off);
        this.room.message(c, encodeState({ ep: k.ep, tc: s.time, ...p, a, v: speed, steer: 0, drift: 0, dT: 0, boost: 0, useN: 0, useD: 1 }));
      }
    }
  }
}

describe('room', () => {
  it('never ticks in the lobby, the vote, the results, or when empty', () => {
    const f = new Fake();
    f.join(2); expect(f.loop).toBe(false);
    f.say(1, { t: 'cfg', c: { fill: false, laps: 1 } }); f.say(1, { t: 'start' });
    expect(f.loop).toBe(false); expect(f.timer).toBe(15000);
    f.room.timer(); expect(f.loop).toBe(true);
    f.room.disconnect(1); expect(f.loop).toBe(true);
    f.room.disconnect(2); expect(f.loop).toBe(false); expect(f.isEmpty).toBe(true);
  });
  it('runs a whole race and gives out points', () => {
    const f = new Fake();
    f.race(2); f.play(60, [1, 2]);
    const r = f.last(1, 'room').r;
    expect(r.phase).toBe('results'); expect(f.loop).toBe(false);
    expect(r.results!.map((q) => q.points)).toEqual([15, 12]);
    expect(r.members.map((m) => m.points).sort((a, b) => b - a)).toEqual([15, 12]);
    expect(f.last(2, 'room').r.results).toEqual(r.results);
  });
  it('keeps the seat for a rejoin, and the race waits if everyone vanished', () => {
    const f = new Fake();
    f.race(1, 3, true); f.play(8, [1]);
    const tok = f.last(1, 'hi').tok, seat = f.last(1, 'race').r.seat, at = f.room.sim!.time;
    f.room.disconnect(1);
    f.t += 30_000;
    f.say(9, { t: 'hi', v: PROTOCOL, name: 'P1', tok });
    f.room.tick();
    expect(f.last(9, 'race').r.seat).toBe(seat);
    expect(f.room.sim!.time).toBeLessThan(at + 0.2);
    expect(f.room.sim!.karts[seat].here).toBe(true);
    expect(f.loop).toBe(true);
  });
  it('a racer who goes silent is covered by a CPU until they speak again', () => {
    const f = new Fake();
    f.race(2, 3); f.play(8, [1, 2]); f.play(4, [1]);
    expect(f.room.sim!.karts[1].here).toBe(false);
    f.play(0.2, [1, 2]);
    expect(f.room.sim!.karts[1].here).toBe(true);
  });
  it('points survive leaving and coming back', () => {
    const f = new Fake();
    f.race(2); f.play(60, [1, 2]);
    const tok = f.last(1, 'hi').tok, pts = f.room.info().members[0].points;
    f.room.disconnect(1);
    f.say(5, { t: 'hi', v: PROTOCOL, name: 'P1', tok });
    expect(pts).toBeGreaterThan(0);
    expect(f.room.info().members.find((m) => m.id === f.last(5, 'hi').id)!.points).toBe(pts);
  });
  /** Plays the rest of a GP and returns the CPUs seen in each race. */
  const gp = (f: Fake, clients: number[], first = true) => {
    const cpus: string[] = [];
    for (let race = first ? 0 : 1; race < 4; race++) {
      if (race) { f.say(1, { t: 'next' }); f.say(1, { t: 'course', course: 'jackson' }); }
      cpus.push(f.room.sim!.karts.filter((k) => !k.human).map((k) => k.driver + k.kart).join());
      f.play(120, clients);
    }
    return cpus;
  };
  it('a GP is 4 races, then a leaderboard with a winner, then back to the room for a new one', () => {
    const f = new Fake();
    f.race(2, 1, true);
    const cpus = gp(f, [1, 2]), r = f.last(2, 'room').r, rows = r.final!.rows;
    expect(r.phase).toBe('final'); expect(r.races).toBe(4);
    expect(new Set(cpus).size).toBe(1); // the same CPUs all the way through
    expect(rows.length).toBe(8);
    expect(rows.reduce((a, b) => a + b.points, 0)).toBe(4 * 58);
    expect(rows.reduce((a, b) => a + b.wins, 0)).toBe(4);
    expect(rows.map((q) => q.points)).toEqual(rows.map((q) => q.points).sort((a, b) => b - a));
    expect(rows.filter((q) => q.human).map((q) => q.member).sort()).toEqual([1, 2]);
    for (const q of r.results!) expect(q.total).toBe(rows.find((s) => s.driver === q.driver)!.points);
    // No fifth race. Everyone goes back by themselves.
    f.say(1, { t: 'next' }); expect(f.room.phase).toBe('final');
    expect(f.timer).toBe(30_000);
    f.room.timer();
    const l = f.last(1, 'room').r;
    expect(l.phase).toBe('lobby'); expect(l.races).toBe(0); expect(l.final).toBe(null); expect(l.members.map((m) => m.points)).toEqual([0, 0]);
    f.say(1, { t: 'start' }); expect(f.room.phase).toBe('vote');
  });
  it('level on points: more wins is ahead, then the last race', () => {
    const f = new Fake(); f.join(1);
    const row = { driver: 'moe', kart: 'moe', human: true } as const, set = (o: object) => { (f.room as never as { scores: Map<string, object> }).scores = new Map(Object.entries(o)); };
    const order = () => (f.room as never as { standings(): { name: string }[] }).standings().map((s) => s.name);
    set({ a: { ...row, name: 'A', points: 30, wins: 1, last: 0 }, b: { ...row, name: 'B', points: 30, wins: 2, last: 1 }, c: { ...row, name: 'C', points: 31, wins: 0, last: 2 } });
    expect(order()).toEqual(['C', 'B', 'A']);
    set({ a: { ...row, name: 'A', points: 30, wins: 1, last: 1 }, b: { ...row, name: 'B', points: 30, wins: 1, last: 0 } });
    expect(order()).toEqual(['B', 'A']);
  });
  it('someone refreshing during a vote does not lose the GP', () => {
    const f = new Fake();
    f.race(2); f.play(60, [1, 2]);
    const tok = f.last(2, 'hi').tok, had = f.room.info().members[1].points;
    f.say(1, { t: 'next' }); f.room.disconnect(2);
    expect(f.room.phase).toBe('results'); expect(f.room.info().races).toBe(1); expect(f.timer).toBe(null);
    f.say(7, { t: 'hi', v: PROTOCOL, name: 'P2', tok });
    expect(f.room.info().members[1].points).toBe(had);
    f.say(1, { t: 'next' }); expect(f.room.phase).toBe('vote');
  });
  it('leaving for good keeps your line on the leaderboard', () => {
    const f = new Fake();
    f.race(3); f.play(3, [1, 2, 3]);
    f.say(3, { t: 'leave' });
    f.play(120, [1, 2]);
    gp(f, [1, 2], false);
    const rows = f.last(1, 'room').r.final!.rows;
    expect(rows.length).toBe(3);
    expect(rows.find((q) => q.name === 'P3')).toMatchObject({ human: true, member: 0 });
  });
  it('items are switched off one at a time, by the host, in the room only', () => {
    const f = new Fake(); f.join(2);
    f.say(2, { t: 'cfg', c: { item: 'ticket', on: false } }); expect(f.room.cfg.banned).toEqual([]);
    f.say(1, { t: 'cfg', c: { item: 'wifi', on: false } }); f.say(1, { t: 'cfg', c: { item: 'ticket', on: false } });
    expect(f.last(2, 'room').r.cfg.banned).toEqual(['ticket', 'wifi']);
    f.say(1, { t: 'cfg', c: { item: 'wifi', on: true } }); expect(f.room.cfg.banned).toEqual(['ticket']);
    f.say(1, { t: 'cfg', c: { item: 'bogus' as never, on: false } }); expect(f.room.cfg.banned).toEqual(['ticket']);
    f.say(1, { t: 'cfg', c: { fill: false } }); f.say(1, { t: 'start' }); f.say(1, { t: 'course', course: 'jackson' });
    expect(f.room.sim!.setup.cfg.banned).toEqual(['ticket']); expect(f.last(2, 'race').r.banned).toEqual(['ticket']);
    expect(new Fake().room.cfg.banned).toEqual([]);
  });
  it('8 players: the server tick averages well under 4 ms', () => {
    const f = new Fake();
    f.race(8, 3); f.say(1, { t: 'test', give: 'baggreen3' });
    f.play(5, [1, 2, 3, 4, 5, 6, 7, 8]);
    let total = 0, n = 0, worst = 0;
    const tick = f.room.tick.bind(f.room);
    f.room.tick = () => { const t = performance.now(); tick(); const d = performance.now() - t; total += d; worst = Math.max(worst, d); n += 3; };
    f.play(30, [1, 2, 3, 4, 5, 6, 7, 8]);
    console.log(`server tick: ${(total / n).toFixed(4)} ms average, worst batch of 3: ${worst.toFixed(2)} ms`);
    expect(total / n).toBeLessThan(4);
  });
});

describe('what the server accepts from a browser', () => {
  const net = () => { const s = sim({ n: 2, humans: 2, cfg: { items: 'off' } }); s.setControl(0, 'net'); s.setControl(1, 'net'); run(s, 3); s.drain(); return s; };
  const st = (s: ReturnType<typeof net>, o: object) => { const k = s.karts[0]; return { ep: k.ep, tc: s.time, x: k.x, y: k.y, a: k.a, v: 100, steer: 0, drift: 0, dT: 0, boost: 0, ...o }; };
  it('accepts normal driving', () => { const s = net(); run(s, 0.05); expect(s.netState(0, st(s, { x: s.karts[0].x + 5 }))).toBe(true); });
  it('corrects jumps and impossible speed instead of kicking', () => {
    for (const bad of [{ x: 100, y: 100 }, { v: 5000 }]) {
      const s = net(); run(s, 0.05);
      const { ep, x } = s.karts[0];
      expect(s.netState(0, st(s, bad))).toBe(false);
      expect(s.karts[0].ep).toBe(ep + 1); expect(s.karts[0].x).toBeCloseTo(x, 0);
      expect(s.drain().some((e) => e.e === 'tp' && e.why === 'fix')).toBe(true);
      // Reports sent before they heard about it are ignored.
      expect(s.netState(0, st(s, { ep }))).toBe(false);
    }
  });
  it('ignores nonsense and items you do not have', () => {
    const s = net(); run(s, 1);
    expect(s.netState(0, st(s, { x: NaN }))).toBe(false);
    expect(s.use(0, 1, 7)).toBe(false);
    expect(s.karts[0].ack).toBe(7);
    expect(s.drain().find((e) => e.e === 'nope')).toMatchObject({ n: 7 });
    const f = new Fake(); f.join(1);
    for (const m of ['', '{', 'null', '[]', '{"t":"pick","driver":"bob"}', '{"t":"vote"}', '{"t":"cfg","c":null}']) f.room.message(1, m);
    f.room.message(1, new ArrayBuffer(3));
    expect(f.room.members.length).toBe(1);
  });
  it('swaps between browsers number both karts', () => {
    const s = parked({ n: 2 }); s.setControl(0, 'net'); s.setControl(1, 'net'); put(s, 1, 300);
    s.give(s.karts[0], 'ticket'); s.use(0, 1, 1);
    expect(s.drain().filter((e) => e.e === 'tp').map((e) => (e as { k: number }).k)).toEqual([0, 1]);
  });
});

it('snapshots survive the trip', () => {
  const s = sim({ course: 'round', n: 8, humans: 1 }); s.setControl(0, 'input'); s.setInput(0, { ...NO_INPUT, up: true });
  for (let i = 0; i < 900; i++) {
    s.step();
    const b = encodeSnapshot(s, (n) => isAuto(s.karts[n])), d = decodeSnapshot(b);
    expect(b.byteLength).toBe(11 + 8 * 35 + 9 * 8 + s.bolts.length * 8);
    expect(d.time).toBeCloseTo(s.time, 3);
    d.karts.forEach((k, n) => { const q = s.karts[n]; expect(k.x).toBeCloseTo(q.x, 0); expect(k.prog).toBeCloseTo(q.prog, 2); expect(k.rank).toBe(q.rank); expect(k.uses).toBe(q.uses); expect(k.vape).toBeCloseTo(q.vape, 1); });
    d.cars.forEach((c, n) => { expect(c.y).toBeCloseTo(s.npc[n].y, 0); expect(c.gone).toBe(s.npc[n].gone); });
    expect(d.bolts.map((q) => q.k)).toEqual(s.bolts.map((q) => q.k));
  }
});
