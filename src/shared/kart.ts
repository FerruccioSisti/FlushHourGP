import { BASE_SPEED, HALF, WALL, kartInfo, type DriverId, type ItemId, type KartId } from './data';
import type { CpuLevel } from './rules';
import type { Rng } from './rng';
import { clamp, dirAt, near, place, wrap, type Track } from './track';

export interface Input { left: boolean; right: boolean; up: boolean; down: boolean; drift: boolean; use: 0 | 1 | -1 }
export const NO_INPUT: Input = { left: false, right: false, up: false, down: false, drift: false, use: 0 };

/** cpu: the sim drives. input: a local player drives through setInput. net: a browser drives and reports its position. */
export type Control = 'cpu' | 'input' | 'net';

export interface Kart {
  i: number; driver: DriverId; kart: KartId; name: string;
  human: boolean; here: boolean; ctrl: Control;
  x: number; y: number; a: number; v: number; off: number; prog: number;
  lap: number; cp: number; rank: number;
  spin: number; boost: number; gold: number; vape: number; hair: number; blind: number; cut: number; hitT: number;
  cd: number; roll: number; hold: number; item: ItemId | null; uses: number; iT: number;
  sk: number; lane: number; drift: number; dT: number; steer: number;
  fin: number; place: number; shL: number;
  /** Goes up every time the server moves this kart. Positions from an older number are ignored. */
  ep: number;
  /** Last item press the server has dealt with. */
  ack: number;
}

export function makeKart(i: number, driver: DriverId, kart: KartId, name: string, human: boolean): Kart {
  return {
    i, driver, kart, name, human, here: human, ctrl: 'cpu', x: 0, y: 0, a: 0, v: 0, off: 0, prog: 0, lap: 0, cp: -1, rank: i + 1,
    spin: 0, boost: 0, gold: 0, vape: 0, hair: 0, blind: 0, cut: 0, hitT: 0, cd: 0, roll: 0, hold: 0, item: null, uses: 1, iT: 5,
    sk: 1, lane: 0, drift: 0, dT: 0, steer: 0, fin: 0, place: 0, shL: -1, ep: 0, ack: 0,
  };
}

/** Everything the driving code needs to know about the race. */
export interface DriveEnv {
  t: Track;
  equal: boolean;
  cpu: CpuLevel;
  rng: Rng | null;
  /** Called when this kart gets a boost from a drift or a pad. */
  onBoost?: (k: Kart, why: 'drift' | 'pad') => void;
  /** How far this CPU is ahead of the nearest human, in track nodes. */
  gapToHuman?: (k: Kart) => number | null;
  traffic?: { s: number; o: number }[];
}

export interface KartStats { topSpeed: number; launch: number; grip: number; weight: number }
const EQUAL: KartStats = { topSpeed: 1, launch: 1, grip: 1, weight: 1 };
export const statsOf = (kart: KartId, equal: boolean): KartStats => (equal ? EQUAL : kartInfo(kart));
export const hasPerk = (k: Kart, id: KartId, equal: boolean) => !equal && k.kart === id;
export const maxSpeed = (k: Kart, equal: boolean) => BASE_SPEED * statsOf(k.kart, equal).topSpeed;
/** Golden iced capp or vape: can't be hit, blinded, cut off or swapped. */
export const isSafe = (k: Kart) => k.gold > 0 || k.vape > 0;
/** True while the sim steers this kart, even if a human owns it. */
export const isAuto = (k: Kart) => k.ctrl === 'cpu' || k.cut > 0 || k.vape > 0 || k.fin > 0;

const TIMERS = ['spin', 'boost', 'gold', 'cut', 'hitT', 'hair', 'blind', 'cd', 'vape', 'roll', 'hold'] as const;
export function tickTimers(k: Kart, dt: number) {
  for (const q of TIMERS) if (k[q] > 0) k[q] = Math.max(0, k[q] - dt);
}

/** A person driving. These numbers are the demo's. Don't retune them. */
export function driveHuman(k: Kart, inp: Input, dt: number, env: DriveEnv) {
  const st = statsOf(k.kart, env.equal), MX = BASE_SPEED * st.topSpeed, perk = (id: KartId) => hasPerk(k, id, env.equal);
  const sd = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  k.steer += (sd - k.steer) * Math.min(1, dt * 9);
  const off = Math.abs(k.off) > HALF + 4;
  let T = inp.up ? MX : 0;
  if (off && k.boost <= 0 && k.gold <= 0) T *= perk('moe') ? 0.86 : 0.45;
  if (k.boost > 0) T = MX * 1.38;
  if (k.gold > 0) T = Math.max(T, MX * 1.2);
  if (inp.down) T = k.v > 10 ? 0 : -70;
  if (k.spin > 0) T = 0;
  k.v += (T - k.v) * Math.min(1, dt * (inp.down ? 2.6 : k.v < T ? 1.15 * st.launch : off ? 2.6 : 0.9));

  if (inp.drift && sd && k.v > 150 && k.spin <= 0) {
    if (!k.drift) k.drift = sd;
    k.dT += dt * (perk('youssef') ? 1.45 : 1);
  } else {
    if (k.drift && k.dT > 0.7) {
      k.boost = Math.max(k.boost, (k.dT > 1.5 ? 1 : 0.55) * (perk('julian') ? 1.6 : 1));
      env.onBoost?.(k, 'drift');
    }
    k.drift = 0;
    k.dT = 0;
  }
  const w = (k.drift ? 1.05 * k.drift + 0.95 * k.steer : 1.62 * k.steer) * st.grip * Math.min(1, k.v / 130);
  if (k.spin <= 0) k.a += w * dt * (k.v < 0 ? -1 : 1);
  const sl = k.drift ? -k.drift * 0.2 : 0;
  k.x += Math.cos(k.a + sl) * k.v * dt;
  k.y += Math.sin(k.a + sl) * k.v * dt;
  const ta = near(env.t, k);
  if (Math.abs(k.off) > WALL) {
    const e = Math.sign(k.off) * WALL;
    place(env.t, k, k.prog, e);
    k.off = e;
    k.v *= 0.96;
    k.a += wrap(ta - k.a) * Math.min(1, dt * 4);
  }
}

const SKILL: Record<CpuLevel, number> = { easy: 0.9, normal: 1, hard: 1.045 };

/** CPU karts, the vape's autopilot, coasting through a cut out, and karts past the finish. */
export function driveAuto(k: Kart, dt: number, env: DriveEnv) {
  const { t, rng } = env, st = statsOf(k.kart, env.equal), MX = BASE_SPEED * st.topSpeed, cpu = k.ctrl === 'cpu';
  const ah = dirAt(t, k.prog + 10), now = dirAt(t, k.prog), turn = Math.abs(wrap(ah - now));
  let T = MX * k.sk * (cpu ? SKILL[env.cpu] : 1) * (1 - Math.min(0.2, turn * 0.16));
  if (cpu) {
    // Gentle catch-up against the nearest human. Never more than 5% slower or 6% faster.
    const d = env.gapToHuman?.(k) ?? null;
    if (d !== null) T *= 1 - clamp(d * 0.0022, -0.06, 0.05);
  }
  if (k.boost > 0) T *= 1.35;
  if (k.gold > 0) T *= 1.2;
  if (k.blind > 0 && cpu) {
    T *= 0.9;
    if (rng && rng() < dt * 3) k.lane = (rng() - 0.5) * 124;
  }
  if (k.spin > 0) T *= 0.12;
  if (k.cut > 0) T *= cpu ? 0.15 : 0.6;
  if (k.fin) T *= 0.6;
  if (k.vape > 0) { T = MX * 1.75; k.v = Math.max(k.v, MX); }
  k.v += (T - k.v) * Math.min(1, dt * (k.vape > 0 ? 5 : k.v < T ? 1.3 * st.launch : 3));
  if (rng && rng() < dt * 0.5) k.lane = (rng() - 0.5) * 96;
  if (env.traffic && k.sk > 0.95)
    for (const v of env.traffic) {
      const d = v.s - k.prog - Math.round((v.s - k.prog) / t.N) * t.N;
      if (d > 0 && d < 15 && Math.abs(v.o - k.off) < 40) k.lane = v.o > 0 ? -44 : 44;
    }
  const want = clamp(k.lane + wrap(ah - now) * 50, -56, 56);
  k.off += (want - k.off) * Math.min(1, dt * 1.4);
  k.prog += (k.v * dt) / t.step;
  const a = place(t, k, k.prog, k.off);
  k.steer = clamp(wrap(ah - a) * 2, -1, 1);
  k.a = k.human ? k.a + wrap(a - k.a) * Math.min(1, dt * 6) : a;
  k.drift = 0;
  k.dT = 0;
}

/** Slipstream perk and boost pads. Runs for every kart after it moves. */
export function trackEffects(k: Kart, others: readonly Kart[], dt: number, env: DriveEnv) {
  if (hasPerk(k, 'arsh', env.equal) && k.spin <= 0)
    for (const q of others) {
      if (q === k) continue;
      const d = q.prog - k.prog;
      if (d > 1 && d < 9 && Math.abs(q.off - k.off) < 30) { k.v += dt * 55; break; }
    }
  const n = env.t.N;
  for (const q of env.t.pads) {
    const d = (((k.prog - q.i) % n) + n) % n;
    if (d < 5 && Math.abs(k.off - q.o) < 26 && k.boost < 0.5) { k.boost = 0.8; env.onBoost?.(k, 'pad'); }
  }
}
