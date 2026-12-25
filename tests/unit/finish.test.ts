import { describe, expect, it } from 'vitest';
import { COURSE_IDS } from '../../src/shared/track';
import { CPU_LEVELS } from '../../src/shared/rules';
import { sim } from './helpers';

describe('CPU races finish on every course', () => {
  for (const course of COURSE_IDS) for (const n of [2, 4, 8]) for (const cpu of CPU_LEVELS)
    it(`${course}, ${n} karts, ${cpu}`, () => {
      const go = () => {
        const s = sim({ course, n, cfg: { cpu }, seed: 1234 });
        let i = 0;
        while (!s.over && i++ < 60 * 600) { s.step(); s.drain(); }
        return s;
      };
      const s = go();
      expect(s.over).toBe(true);
      expect(s.karts.every((k) => k.fin > 0)).toBe(true);
      const r = s.results();
      expect(new Set(r.map((x) => x.seat)).size).toBe(n);
      for (let i = 1; i < n; i++) expect(r[i].time!).toBeGreaterThanOrEqual(r[i - 1].time!);
      expect(go().results()).toEqual(r); // same seed, same race
    });
});
