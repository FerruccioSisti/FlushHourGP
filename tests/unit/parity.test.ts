import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KARTS, type CourseId } from '../../src/shared/data';
import { NO_INPUT, driveHuman, makeKart, tickTimers, trackEffects, type DriveEnv, type Input } from '../../src/shared/kart';
import { getTrack, near, place, wrap } from '../../src/shared/track';

// Pulls the driving block straight out of demo/game.js and runs it next to ours.
const src = fs.readFileSync('demo/game.js', 'utf8');
const from = src.indexOf('const l=key.left?1:0'), to = src.indexOf('if(key.item||key.back){const d=');
const st = src.slice(src.indexOf('const ST={'), src.indexOf('const HV='));
const demoStep = new Function('k', 'key', 'dt', 'co', 'HALF', 'near', 'place', 'wrap',
  `${st};const eq=()=>false,has=(k,p)=>k.kart===p,touch=false,CFG={gas:'off'},pl={},puff=()=>{},sfx=()=>{},st=ST[k.kart],MX=335*st[0];${src.slice(from, to)}`);

describe('driving matches the demo', () => {
  it('found the demo code', () => { expect(from).toBeGreaterThan(0); expect(to).toBeGreaterThan(from); });
  for (const id of ['jackson', 'round'] as CourseId[]) for (const kart of KARTS)
    it(`${id} ${kart.id}`, () => {
      const t = getTrack(id), env: DriveEnv = { t, equal: false, cpu: 'normal', rng: null };
      const a = makeKart(0, 'moe', kart.id, '', true); a.prog = 4; a.a = place(t, a, 4, 34); a.off = 34;
      const b = { ...a };
      const co = { ...t };
      for (let i = 0; i < 1800; i++) {
        const s = Math.floor(i / 23) * 7919 % 13;
        const inp: Input = { ...NO_INPUT, up: s !== 3, down: s === 3, left: s % 3 === 1, right: s % 3 === 2, drift: s > 6 };
        for (const k of [a, b]) tickTimers(k, 1 / 60);
        driveHuman(a, inp, 1 / 60, env); trackEffects(a, [a], 1 / 60, env);
        demoStep(b, inp, 1 / 60, co, 76, (k: never) => near(t, k), (k: never, p: number, o: number) => place(t, k, p, o), wrap); trackEffects(b, [b], 1 / 60, env);
        expect([a.x, a.y, a.a, a.v, a.boost]).toEqual([b.x, b.y, b.a, b.v, b.boost]);
      }
    });
});
