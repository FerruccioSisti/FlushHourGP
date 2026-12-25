import { describe, expect, it } from 'vitest';
import { KARTS, COURSES, type KartId } from '../../src/shared/data';
import { NO_INPUT, statsOf, type Input } from '../../src/shared/kart';
import { getTrack } from '../../src/shared/track';
import { cleanConfig, DEFAULT_CONFIG, startLabel } from '../../src/shared/rules';
import { parked, put, run, sim } from './helpers';

const gas: Input = { ...NO_INPUT, up: true };
const solo = (kart: KartId, equal = false) => { const s = parked({ n: 2, kart, cfg: { equal } }); put(s, 0, 20); put(s, 1, 200); return s; };
const drive = (kart: KartId, f: (s: ReturnType<typeof solo>) => number, equal = false) => f(solo(kart, equal));

describe('perks', () => {
  it('Wolf Wagon recovers faster, Rocket Chair spins longer', () => {
    const spin = (k: KartId) => drive(k, (s) => { s.hit(s.karts[0], 1, 1, 'bag'); return s.karts[0].spin; });
    expect(spin('hammoudi')).toBeCloseTo(0.65); expect(spin('eric')).toBeCloseTo(1.35); expect(spin('moe')).toBe(1);
  });
  it('Banana Boat shoves lighter karts', () => {
    const s = parked({ n: 2 });
    s.karts[0].kart = 'rooch'; s.karts[1].kart = 'youssef';
    put(s, 0, 100, -5); put(s, 1, 100, 5);
    const a = { ...s.karts[0] }, b = { ...s.karts[1] };
    s.step();
    expect(Math.hypot(s.karts[1].x - b.x, s.karts[1].y - b.y)).toBeGreaterThan(3 * Math.hypot(s.karts[0].x - a.x, s.karts[0].y - a.y));
  });
  it('Broccoli charges drifts faster, Guitar boosts last longer', () => {
    const drift = (k: KartId, t: number) => drive(k, (s) => {
      const z = s.karts[0]; z.v = 330;
      s.setInput(0, { ...gas, drift: true, left: true });
      for (let i = 0; i < t * 60; i++) { s.step(); z.v = 330; z.x = s.track.pts[20][0]; z.y = s.track.pts[20][1]; }
      s.setInput(0, gas); s.step();
      return z.boost;
    });
    expect(drift('moe', 0.6)).toBe(0); expect(drift('youssef', 0.6)).toBeGreaterThan(0.5);
    expect(drift('moe', 0.9)).toBeCloseTo(0.55); expect(drift('julian', 0.9)).toBeCloseTo(0.88);
    expect(drift('moe', 1.7)).toBeCloseTo(1); expect(drift('julian', 1.7)).toBeCloseTo(1.6);
  });
  it('letting go of the steering ends the drift', () => {
    const s = solo('moe'), z = s.karts[0]; z.v = 300;
    s.setInput(0, { ...gas, drift: true, left: true }); run(s, 0.2); expect(z.drift).toBe(-1);
    s.setInput(0, { ...gas, drift: true }); s.step(); expect(z.drift).toBe(0);
  });
  it('Flamingo barely slows off the road', () => {
    const v = (k: KartId) => drive(k, (s) => { s.setInput(0, gas); for (let i = 0; i < 180; i++) { put(s, 0, 60, 120, s.karts[0].v); s.step(); } return s.karts[0].v; });
    expect(v('moe')).toBeGreaterThan(v('hammoudi') * 1.6);
  });
  it('Chalkboard turns sharpest', () => {
    const turn = (k: KartId) => drive(k, (s) => { const z = s.karts[0]; z.v = 300; const a = z.a; s.setInput(0, { ...gas, right: true }); run(s, 0.5); return Math.abs(z.a - a); });
    for (const k of KARTS) if (k.id !== 'marko') expect(turn('marko')).toBeGreaterThan(turn(k.id));
  });
  it('Paw Mobile blocks one hit a lap', () => {
    const s = solo('adam'), k = s.karts[0];
    expect(s.hit(k, 1, 1, 'bag')).toBe(false); k.hitT = 0;
    expect(s.hit(k, 1, 1, 'bag')).toBe(true); k.hitT = 0; k.spin = 0; k.lap++;
    expect(s.hit(k, 1, 1, 'bag')).toBe(false);
  });
  it('Champ Bike slipstreams', () => {
    const v = (k: KartId) => drive(k, (s) => { s.setInput(0, gas); s.karts[0].v = 300; for (let i = 0; i < 45; i++) { put(s, 1, s.karts[0].prog + 5, s.karts[0].off); s.step(); } return s.karts[0].v; });
    expect(v('arsh')).toBeGreaterThan(v('hammoudi') + 15);
  });
  it('Golden Bidet is fastest and slowest off the line, Iced Capp launches best', () => {
    const launch = (k: KartId) => drive(k, (s) => { s.setInput(0, gas); run(s, 0.6); return s.karts[0].v; });
    for (const k of KARTS) {
      if (k.id !== 'zein') { expect(k.topSpeed).toBeLessThan(statsOf('zein', false).topSpeed); expect(launch(k.id)).toBeGreaterThan(launch('zein')); }
      if (k.id !== 'violet') expect(launch('violet')).toBeGreaterThan(launch(k.id));
    }
  });
});

describe('equal karts', () => {
  it('same stats, same driving, no perks for all 11', () => {
    const trace = (kart: KartId) => {
      const s = solo(kart, true), z = s.karts[0], out: number[] = [];
      put(s, 1, 25, 0);
      s.setInput(0, { ...gas, right: true, drift: true }); run(s, 1.2); s.setInput(0, gas); run(s, 0.5);
      out.push(z.x, z.y, z.v, z.boost);
      z.hitT = 0; s.hit(z, 1, 1, 'bag'); out.push(z.spin);
      s.karts[1].hitT = 0; s.give(s.karts[1], 'capp'); s.use(1); out.push(s.karts[1].boost);
      return out;
    };
    const base = trace('hammoudi');
    expect(base[4]).toBe(1); expect(base[5]).toBe(1.5);
    for (const k of KARTS) { expect(statsOf(k.id, true)).toEqual({ topSpeed: 1, launch: 1, grip: 1, weight: 1 }); expect(trace(k.id)).toEqual(base); }
  });
});

describe('laps and rules', () => {
  it('reversing over the line does nothing', () => {
    const s = parked({ n: 2 });
    const k = s.karts[0], N = s.track.N;
    k.cp = 0; k.lap = 1; put(s, 0, 12);
    for (const p of [6, 12, 4, 12, 6, -20, 12]) { put2(p); s.step(); }
    expect(k.lap).toBe(1);
    for (let p = 12; p < N + 12; p += 5) { put2(p); s.step(); }
    expect(k.lap).toBe(2);
    function put2(p: number) { const c = k.cp, l = k.lap; put(s, 0, p); k.cp = c; k.lap = l; }
  });
  it('45 seconds after the first human, the rest are ranked by distance', () => {
    const s = parked({ n: 3, laps: 1 });
    s.karts[2].ctrl = 'input';
    put(s, 0, 100); put(s, 1, 150); put(s, 2, s.track.N + 5);
    s.karts[2].cp = 7; s.karts[2].lap = 1; s.setInput(2, gas);
    run(s, 2); expect(s.karts[2].fin).toBeGreaterThan(0); expect(s.over).toBe(false);
    run(s, 42); expect(s.over).toBe(false);
    run(s, 3); expect(s.over).toBe(true);
    expect(s.results().map((r) => r.seat)).toEqual([2, 1, 0]);
    expect(s.results().map((r) => r.points)).toEqual([15, 12, 10]);
    expect(s.results()[1].time).toBe(null);
  });
  it('start button text', () => {
    const c = DEFAULT_CONFIG;
    expect(startLabel(1, { ...c, fill: false }).ok).toBe(false);
    expect(startLabel(2, { ...c, fill: false }).text).toBe('Start 1v1');
    expect(startLabel(3, { ...c, size: 6 }).text).toBe('Start 6 player race');
    expect(startLabel(5, { ...c, size: 2 }).text).toBe('Start 5 player race');
    expect(cleanConfig(c, { size: 99, cpu: 'nope', laps: 4, equal: 'x', items: 'chaos' })).toEqual({ ...c, items: 'chaos' });
  });
  it('no corner is tighter than 200 units', () => {
    for (const c of COURSES) {
      const t = getTrack(c.id);
      for (let i = 0; i < t.N; i++) {
        const [a, b, d] = [t.pts[(i + t.N - 5) % t.N], t.pts[i], t.pts[(i + 5) % t.N]];
        const A = Math.hypot(b[0] - a[0], b[1] - a[1]), B = Math.hypot(d[0] - b[0], d[1] - b[1]), C = Math.hypot(d[0] - a[0], d[1] - a[1]);
        const area = Math.abs((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])) / 2;
        expect((A * B * C) / (4 * Math.max(area, 1e-6))).toBeGreaterThan(190);
      }
    }
  });
  it('catch-up is gentle', () => {
    const s = sim({ n: 2, humans: 1 }); s.setControl(0, 'input'); run(s, 25);
    const cpu = s.karts[1];
    expect(cpu.v).toBeGreaterThan(335 * 0.93 * 0.95 * 0.8);
  });
});
