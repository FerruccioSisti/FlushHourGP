import { DRIVERS, KARTS, courseInfo, type CourseId, type KartId } from '../../src/shared/data';
import { DEFAULT_CONFIG, type RoomConfig, type Seat } from '../../src/shared/rules';
import { RoomSim } from '../../src/shared/sim';
import { checkpointAt, near, place } from '../../src/shared/track';

export function seats(n: number, humans = 0, kart?: KartId): Seat[] {
  return Array.from({ length: n }, (_, i) => ({ driver: DRIVERS[i].id, kart: kart ?? KARTS[i].id, name: `P${i}`, human: i < humans }));
}
export function sim(o: { course?: CourseId; n?: number; humans?: number; kart?: KartId; cfg?: Partial<RoomConfig>; seed?: number; laps?: number; lead?: number } = {}) {
  const course = o.course ?? 'jackson', cfg = { ...DEFAULT_CONFIG, ...o.cfg };
  return new RoomSim({ course, laps: o.laps ?? courseInfo(course).laps, cfg, seats: seats(o.n ?? 4, o.humans ?? 0, o.kart), seed: o.seed ?? 7, lead: o.lead ?? 3 });
}
/** Puts a kart at a track position. */
export function put(s: RoomSim, i: number, prog: number, off = 0, v = 0) {
  const k = s.karts[i];
  k.prog = prog; k.off = off; k.v = v; k.lane = off; k.a = place(s.track, k, prog, off);
  near(s.track, k); k.cp = Math.max(k.cp, checkpointAt(s.track, k.prog)); k.lap = Math.max(k.lap, Math.floor(k.cp / 8) + 1);
}
export const run = (s: RoomSim, sec: number) => { for (let i = 0; i < sec * 60; i++) s.step(); };
/** A race already under way with item boxes off and everybody spread out and parked. */
export function parked(o: Parameters<typeof sim>[0] = {}) {
  const s = sim({ humans: o.n ?? 4, ...o, cfg: { items: 'off', ...o.cfg } });
  s.karts.forEach((_, i) => s.setControl(i, 'input'));
  run(s, 3.5);
  s.karts.forEach((_, i) => put(s, i, 20 + i * 60));
  s.drain();
  return s;
}
