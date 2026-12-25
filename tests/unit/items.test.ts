import { describe, expect, it } from 'vitest';
import { ITEMS, ODDS, type BoxItemId } from '../../src/shared/data';
import type { SimEvent } from '../../src/shared/sim';
import { parked, put, run, sim } from './helpers';

const hits = (e: SimEvent[]) => e.filter((x) => x.e === 'hit').map((x) => (x as { k: number }).k);

describe('items do their job', () => {
  it('iced capp boosts for 1.5 s, longer in The Iced Capp', () => {
    for (const [kart, t] of [['hammoudi', 1.5], ['violet', 2.2]] as const) {
      const s = parked({ kart });
      s.give(s.karts[0], 'capp');
      expect(s.use(0)).toBe(true);
      expect(s.karts[0].boost).toBeCloseTo(t);
      s.setInput(0, { left: false, right: false, up: true, down: false, drift: false, use: 0 });
      run(s, 1);
      expect(s.karts[0].v).toBeGreaterThan(250);
      expect(s.karts[0].item).toBe(null);
    }
  });
  for (const d of [1, -1] as const) {
    it(`bidet blaster hits close karts ${d > 0 ? 'ahead' : 'behind'} only`, () => {
      const s = parked({ kart: 'violet' });
      put(s, 0, 100); put(s, 1, 100 + 7 * d); put(s, 2, 100 - 7 * d); put(s, 3, 100 + 70 * d);
      s.give(s.karts[0], 'blast'); s.use(0, d); run(s, 1.2);
      expect(hits(s.drain())).toEqual([1]);
      expect(s.bolts.length).toBe(0);
    });
    it(`green bag thrown ${d > 0 ? 'ahead' : 'behind'} hits`, () => {
      const s = parked({ kart: 'violet' });
      put(s, 0, 100); put(s, 1, 100 + 10 * d);
      s.give(s.karts[0], 'baggreen'); s.use(0, d); run(s, 1);
      expect(hits(s.drain())).toContain(1);
    });
    it(`crutch thrown ${d > 0 ? 'ahead' : 'behind'} hits going out and coming back`, () => {
      const s = parked({ kart: 'violet' });
      put(s, 0, 100); put(s, 1, 100 + 10 * d);
      s.give(s.karts[0], 'crutch'); s.use(0, d);
      const seen: number[] = [];
      for (let i = 0; i < 240; i++) { s.step(); if (s.bolts[0] && !s.bolts[0].back) { /* going out */ } s.karts[1].hitT = 0; s.karts[1].spin = 0; seen.push(...hits(s.drain())); }
      expect(seen).toEqual([1, 1]);
      expect(s.bolts.length).toBe(0);
    });
  }
  it('green bag bounces and can hit its owner', () => {
    const s = parked({ n: 2, kart: 'violet' });
    put(s, 0, 100); put(s, 1, 200);
    s.karts[0].a += Math.PI / 2;
    s.give(s.karts[0], 'baggreen'); s.use(0, 1); run(s, 1.5);
    expect(hits(s.drain())).toContain(0);
  });
  it('red bag homes in ahead, goes straight behind', () => {
    const s = parked({ kart: 'violet' });
    put(s, 0, 100, -50); put(s, 1, 140, 50); put(s, 2, 70, 50); put(s, 3, 300);
    s.give(s.karts[0], 'bagred'); s.use(0, 1); run(s, 5);
    expect(hits(s.drain())).toEqual([1]);
    s.karts[1].hitT = 0; s.karts[0].cd = 0;
    s.give(s.karts[0], 'bagred'); s.use(0, -1);
    const off = s.bolts[0].off;
    run(s, 1);
    expect(s.bolts[0].off).toBeCloseTo(off);
    run(s, 3);
    expect(hits(s.drain())).toEqual([]);
  });
  it('Cancun swaps position, lap, speed and direction with first', () => {
    const s = parked();
    put(s, 0, 50, 10, 100); put(s, 3, s.track.N + 100, -20, 300);
    const a = { ...s.karts[0] }, b = { ...s.karts[3] };
    s.give(s.karts[0], 'ticket');
    expect(s.use(0)).toBe(true);
    for (const f of ['x', 'y', 'a', 'v', 'lap', 'prog', 'cp'] as const) { expect(s.karts[0][f]).toBe(b[f]); expect(s.karts[3][f]).toBe(a[f]); }
    expect(s.karts[0].ep).toBe(a.ep + 1);
    expect(s.karts[3].ep).toBe(b.ep + 1);
  });
  it('cut out blacks out the leader, who coasts slowly', () => {
    const s = parked();
    put(s, 3, 200, 0, 330);
    s.give(s.karts[0], 'wifi'); s.use(0);
    expect(s.karts[3].cut).toBe(2);
    run(s, 1);
    expect(s.karts[3].v).toBeGreaterThan(20);
    expect(s.karts[3].v).toBeLessThan(300);
  });
  it('hair blinds everyone behind and nobody ahead', () => {
    const s = parked();
    put(s, 0, 20); put(s, 1, 80); put(s, 2, 140); put(s, 3, 200);
    s.give(s.karts[2], 'hair'); s.use(2);
    expect(s.karts.map((k) => k.blind)).toEqual([4.5, 4.5, 0, 0]);
    expect(s.karts[2].hair).toBe(5);
  });
  it('vape drives itself fast, is safe, knocks karts aside and eases off in 1st', () => {
    const s = parked({ kart: 'violet' });
    put(s, 0, 20); put(s, 1, 60); put(s, 2, 90); put(s, 3, 1000);
    s.give(s.karts[0], 'vape'); s.use(0);
    let top = 0;
    for (let i = 0; i < 120; i++) { s.step(); top = Math.max(top, s.karts[0].v); expect(s.hit(s.karts[0], 1, 1, 'bag')).toBe(false); }
    expect(top).toBeGreaterThan(335 * 1.6);
    expect(hits(s.drain()).sort()).toEqual([1, 2]);
    put(s, 3, 21);
    s.step(); s.step();
    expect(s.karts[0].vape).toBeLessThanOrEqual(0.6);
  });
  it('golden iced capp is 6 s of safe and faster', () => {
    const s = parked({ kart: 'hammoudi' });
    s.give(s.karts[0], 'gcapp'); s.use(0);
    s.setInput(0, { left: false, right: false, up: true, down: false, drift: false, use: 0 });
    expect(s.karts[0].gold).toBe(6);
    s.karts[0].v = 330; for (let i = 0; i < 90; i++) { put(s, 0, 60, 0, s.karts[0].v); s.step(); }
    expect(s.karts[0].v).toBeGreaterThan(345);
    expect(s.hit(s.karts[0], 1, 1, 'bag')).toBe(false);
    run(s, 4.6);
    expect(s.hit(s.karts[0], 1, 1, 'bag')).toBe(true);
  });
  for (const it3 of ['capp3', 'baggreen3', 'bagred3'] as BoxItemId[])
    it(`${it3} gives exactly three uses`, () => {
      const s = parked();
      s.give(s.karts[0], it3);
      let n = 0;
      for (let i = 0; i < 6; i++) { s.karts[0].cd = 0; s.karts[0].spin = 0; if (s.use(0)) n++; }
      expect(n).toBe(3);
    });
});

describe('safe karts are immune', () => {
  for (const safe of ['gold', 'vape'] as const)
    it(safe, () => {
      const s = parked();
      const k = s.karts[3];
      put(s, 0, 100); put(s, 3, 200); k[safe] = 5;
      s.give(s.karts[0], 'ticket'); expect(s.use(0)).toBe(false); expect(s.karts[0].item).toBe('ticket');
      s.give(s.karts[0], 'wifi'); expect(s.use(0)).toBe(false); expect(s.karts[0].item).toBe('wifi'); expect(k.cut).toBe(0);
      put(s, 0, 300);
      s.give(s.karts[0], 'hair'); s.use(0); expect(k.blind).toBe(0); expect(s.karts[1].blind).toBe(4.5);
      for (const w of ['blast', 'bag', 'crutch', 'car'] as const) expect(s.hit(k, 1, 0, w)).toBe(false);
      expect(k.spin).toBe(0);
    });
});

describe('Flight to Cancun leaves after 10 seconds', () => {
  for (const ctrl of ['input', 'net'] as const) it(`gone if it is not used (${ctrl})`, () => {
    const s = parked(); s.setControl(0, ctrl);
    s.give(s.karts[0], 'ticket');
    run(s, 10.7); expect(s.karts[0].item).toBe('ticket'); // 0.9 s of item wheel, then 10 s
    s.drain(); run(s, 0.4); expect(s.karts[0].item).toBe(null);
    expect(s.drain().filter((e) => e.e === 'gone')).toMatchObject([{ k: 0, it: 'ticket' }]);
    expect(s.use(0)).toBe(false);
  });
  it('works right up to the end, and a later item has no limit', () => {
    const s = parked(); put(s, 0, 100); put(s, 3, 300);
    s.give(s.karts[0], 'ticket'); run(s, 10.7);
    expect(s.use(0)).toBe(true); expect(s.karts[0].prog).toBeGreaterThan(250);
    s.give(s.karts[0], 'wifi'); run(s, 20); expect(s.karts[0].item).toBe('wifi');
  });
});

describe('no wasted items', () => {
  it('leader keeps Cancun and cut out', () => {
    const s = parked();
    put(s, 0, 500);
    for (const it of ['ticket', 'wifi'] as const) { s.give(s.karts[0], it); expect(s.use(0)).toBe(false); expect(s.karts[0].item).toBe(it); }
  });
});

describe('odds', () => {
  it('every item can come up', () => {
    const all = new Set(Object.values(ODDS).flatMap((r) => Object.keys(r)));
    expect(all).toEqual(new Set(ITEMS.map((i) => i.id)));
  });
  it('vape only ever goes to last place', () => {
    for (const n of [2, 3, 8]) {
      const s = parked({ n, cfg: { items: 'normal' } });
      s.karts.forEach((_, i) => put(s, i, 100 + i * 40));
      let last = 0;
      for (let r = 0; r < 4000; r++) {
        const k = s.karts[r % n];
        s.give(k);
        if (k.item === 'vape') { expect(k.i).toBe(0); last++; }
      }
      expect(last).toBeGreaterThan(20);
    }
  });
  it('in a 1v1, last means more than 25 nodes behind', () => {
    const s = parked({ n: 2 });
    put(s, 0, 100); put(s, 1, 124);
    expect(s.oddsRow(s.karts[0])).toBe('front');
    put(s, 1, 126.5);
    expect(s.oddsRow(s.karts[0])).toBe('last');
    expect(s.oddsRow(s.karts[1])).toBe('first');
  });
  it('items off means no items, and CPUs use Cancun and cut out at most once a race', () => {
    let uses = 0;
    for (let seed = 0; seed < 12; seed++) {
      const s = sim({ n: 8, seed, cfg: { items: seed === 0 ? 'off' : 'chaos' } });
      const c = { ticket: 0, wifi: 0 };
      while (!s.over) {
        s.step();
        for (const e of s.drain()) if (e.e === 'use') { uses++; expect(seed).not.toBe(0); if (e.it === 'ticket' || e.it === 'wifi') { c[e.it]++; expect(e.t).toBeGreaterThan(5); } }
      }
      expect(c.ticket).toBeLessThanOrEqual(1); expect(c.wifi).toBeLessThanOrEqual(1);
    }
    expect(uses).toBeGreaterThan(200);
  });
});

describe('switched off items', () => {
  /** Everything 4 karts get out of 400 boxes each, by place. */
  const drops = (banned: BoxItemId[]) => {
    const s = parked({ cfg: { items: 'normal', banned } });
    s.step(); s.drain();
    const got = s.karts.map(() => new Set<BoxItemId>());
    for (let i = 0; i < 400; i++) s.karts.forEach((k) => { s.give(k); });
    for (const e of s.drain()) if (e.e === 'item') got[e.k].add(e.it);
    return got; // kart 3 is first, kart 0 is last
  };
  it('never come out of a box, and the rest still do', () => {
    const all = drops([]), some = drops(['ticket', 'capp3']);
    expect(all[0].has('ticket')).toBe(true);
    for (const g of some) { expect(g.has('ticket')).toBe(false); expect(g.has('capp3')).toBe(false); }
    expect(some[0].has('vape')).toBe(true);
  });
  it('every place still gets something if only one item is on, and the vape stays last place only', () => {
    const but = (...on: BoxItemId[]) => ITEMS.map((i) => i.id).filter((id) => !on.includes(id));
    for (const g of drops(but('capp'))) expect([...g]).toEqual(['capp']);
    expect(drops(but('vape')).map((g) => [...g])).toEqual([['vape'], [], [], []]);
    expect(drops(but('ticket'))[3].size).toBe(0); // no use to whoever is first
    expect(drops(but()).every((g) => g.size === 0)).toBe(true);
  });
});
