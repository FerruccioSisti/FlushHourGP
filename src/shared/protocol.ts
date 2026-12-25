import { ITEM_IDS, type BoxItemId, type CourseId, type DriverId, type KartId } from './data';
import type { ConfigPatch, ResultRow, RoomConfig, StandingRow } from './rules';
import { BOLT_KINDS, type BoltKind, type NetState, type RoomSim, type SimEvent } from './sim';
import { wrap } from './track';

/** Bump this whenever a message changes shape. Old tabs are told to refresh. */
export const PROTOCOL = 2;
export const SNAP_EVERY = 3; // ticks: 20 a second
export const NAME_MAX = 12;
export const CODE_CHARS = 'BCDFGHJKLMNPQRSTVWXZ';

export type Phase = 'lobby' | 'vote' | 'race' | 'results' | 'final';
export interface MemberInfo { id: number; name: string; driver: DriverId; kart: KartId; ready: boolean; ping: number; here: boolean; points: number; racing: boolean }
export interface ResultInfo extends ResultRow { member: number; total: number }
export interface RoomInfo {
  code: string; phase: Phase; host: number; cfg: RoomConfig; members: MemberInfo[];
  /** Races finished in this GP. */
  races: number;
  vote: { endsAt: number; votes: Record<number, CourseId> } | null;
  course: CourseId | null;
  results: ResultInfo[] | null;
  /** The leaderboard after the last race, winner first, and when everyone goes back to the room. */
  final: { rows: StandingRow[]; endsAt: number } | null;
}
export interface RaceInfo {
  course: CourseId; laps: number; equal: boolean; banned: BoxItemId[]; seat: number;
  /** Server clock at GO, in ms. */
  goAt: number;
  seats: { driver: DriverId; kart: KartId; name: string; human: boolean; here: boolean }[];
}

export type ClientMsg =
  | { t: 'hi'; v: number; name: string; tok?: string; driver?: DriverId; kart?: KartId }
  | { t: 'pick'; driver?: DriverId; kart?: KartId }
  | { t: 'ready'; on: boolean }
  | { t: 'cfg'; c: ConfigPatch }
  | { t: 'start' }
  | { t: 'vote'; course: CourseId }
  | { t: 'course'; course: CourseId }
  | { t: 'next' }
  | { t: 'room' }
  | { t: 'leave' }
  | { t: 'away'; on: boolean }
  | { t: 'ping'; c: number; rtt: number }
  | { t: 'test'; give: BoxItemId }; // only works when the server runs with TEST_HOOKS

export type FatalCode = 'version' | 'full' | 'missing' | 'elsewhere';
export type ServerMsg =
  | { t: 'hi'; id: number; tok: string; now: number }
  | { t: 'room'; r: RoomInfo }
  | { t: 'race'; r: RaceInfo }
  | { t: 'ev'; l: SimEvent[] }
  | { t: 'toast'; msg: string }
  | { t: 'pong'; c: number; s: number; pings: Record<number, number> }
  | { t: 'fatal'; code: FatalCode; msg: string };

/** Keeps names to what the pixel font can draw. */
export function cleanName(v: unknown): string {
  const s = String(v ?? '').normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
  return s || 'Player';
}

// ---- positions, as compact binary

export interface KartSnap {
  x: number; y: number; a: number; v: number; prog: number; off: number; steer: number; lap: number; rank: number;
  drift: number; dT: number; here: boolean; auto: boolean;
  spin: number; boost: number; gold: number; vape: number; hair: number; blind: number; cut: number; hitT: number;
  item: number; uses: number; ack: number; ep: number; fin: number;
}
export interface CarSnap { x: number; y: number; a: number; bus: boolean; img: number; w: number; gone: boolean; gen: number }
export interface BoltSnap { id: number; k: BoltKind; by: number; x: number; y: number }
export interface Snapshot { time: number; left: number | null; boxes: number; karts: KartSnap[]; cars: CarSnap[]; bolts: BoltSnap[] }

const TIMERS = ['spin', 'boost', 'gold', 'vape', 'hair', 'blind', 'cut', 'hitT'] as const;
const KART_BYTES = 35, CAR_BYTES = 8, BOLT_BYTES = 8, HEAD = 11;
const i16 = (v: number) => Math.max(-32768, Math.min(32767, Math.round(v)));
const u8 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const ang = (a: number) => i16((wrap(a) / Math.PI) * 32767);

export function encodeSnapshot(sim: RoomSim, isAuto: (i: number) => boolean): ArrayBuffer {
  const { karts, npc, bolts } = sim, d = new DataView(new ArrayBuffer(HEAD + karts.length * KART_BYTES + npc.length * CAR_BYTES + bolts.length * BOLT_BYTES));
  let p = 0;
  const U = (v: number) => { d.setUint8(p, v); p += 1; }, I = (v: number) => { d.setInt16(p, v); p += 2; }, F = (v: number) => { d.setFloat32(p, v); p += 4; };
  U(1); F(sim.time);
  U(sim.windowLeft === null ? 255 : u8(sim.windowLeft));
  let mask = 0;
  sim.boxT.forEach((t, i) => { if (t <= 0) mask |= 1 << i; });
  d.setUint16(p, mask); p += 2;
  U(karts.length); U(npc.length); U(bolts.length);
  for (const k of karts) {
    I(i16(k.x * 8)); I(i16(k.y * 8)); I(ang(k.a)); I(i16(k.v * 16)); F(k.prog); I(i16(k.off * 32));
    d.setInt8(p, Math.round(k.steer * 100)); p++;
    U(u8(k.lap)); U(k.rank);
    U((Math.sign(k.drift) + 1) | (k.here ? 4 : 0) | (isAuto(k.i) ? 8 : 0)); U(u8(k.dT * 50));
    for (const t of TIMERS) U(k[t] > 0 ? Math.max(1, u8(k[t] * 25)) : 0);
    U(k.item ? ITEM_IDS.indexOf(k.item) + 1 : 0); U(k.uses); U(k.ack); U(k.ep & 255);
    F(k.fin);
  }
  for (const c of npc) { I(i16(c.x * 8)); I(i16(c.y * 8)); I(ang(c.a)); U((c.bus ? 1 : 0) | (c.img << 1) | (c.w > 0 ? 8 : 0) | (c.gone ? 16 : 0)); U(c.gen); }
  for (const b of bolts) { d.setUint16(p, b.id); p += 2; U(BOLT_KINDS.indexOf(b.k)); U(b.by); I(i16(b.x * 8)); I(i16(b.y * 8)); }
  return d.buffer as ArrayBuffer;
}

export function decodeSnapshot(buf: ArrayBuffer): Snapshot {
  const d = new DataView(buf);
  let p = 1;
  const U = () => d.getUint8(p++), I = () => { const v = d.getInt16(p); p += 2; return v; }, F = () => { const v = d.getFloat32(p); p += 4; return v; };
  const A = () => (I() / 32767) * Math.PI;
  const time = F(), l = U(), boxes = (I() & 0xffff), nk = U(), nc = U(), nb = U();
  const karts: KartSnap[] = [], cars: CarSnap[] = [], bolts: BoltSnap[] = [];
  for (let i = 0; i < nk; i++) {
    const x = I() / 8, y = I() / 8, a = A(), v = I() / 16, prog = F(), off = I() / 32, steer = d.getInt8(p++) / 100, lap = U(), rank = U(), f = U(), dT = U() / 50;
    const [spin, boost, gold, vape, hair, blind, cut, hitT] = TIMERS.map(() => U() / 25);
    const item = U(), uses = U(), ack = U(), ep = U(), fin = F();
    karts.push({ x, y, a, v, prog, off, steer, lap, rank, drift: (f & 3) - 1, dT, here: !!(f & 4), auto: !!(f & 8), spin, boost, gold, vape, hair, blind, cut, hitT, item, uses, ack, ep, fin });
  }
  for (let i = 0; i < nc; i++) { const x = I() / 8, y = I() / 8, a = A(), f = U(), gen = U(); cars.push({ x, y, a, bus: !!(f & 1), img: (f >> 1) & 3, w: f & 8 ? 1 : 0, gone: !!(f & 16), gen }); }
  for (let i = 0; i < nb; i++) { const id = I() & 0xffff, k = BOLT_KINDS[U()], by = U(); bolts.push({ id, k, by, x: I() / 8, y: I() / 8 }); }
  return { time, left: l === 255 ? null : l, boxes, karts, cars, bolts };
}

/** Your own kart, plus the latest item press if there is one. */
export interface ClientState extends NetState { useN: number; useD: 1 | -1 }
export function encodeState(s: ClientState): ArrayBuffer {
  const d = new DataView(new ArrayBuffer(28));
  d.setUint8(0, 2); d.setUint8(1, s.ep & 255); d.setFloat32(2, s.tc); d.setFloat32(6, s.x); d.setFloat32(10, s.y); d.setFloat32(14, s.a); d.setFloat32(18, s.v);
  d.setInt8(22, Math.round(s.steer * 100)); d.setInt8(23, Math.sign(s.drift)); d.setUint8(24, u8(s.dT * 50)); d.setUint8(25, u8(s.boost * 100)); d.setUint8(26, s.useN); d.setInt8(27, s.useD);
  return d.buffer as ArrayBuffer;
}
export function decodeState(buf: ArrayBuffer): ClientState | null {
  if (buf.byteLength !== 28) return null;
  const d = new DataView(buf);
  if (d.getUint8(0) !== 2) return null;
  return {
    ep: d.getUint8(1), tc: d.getFloat32(2), x: d.getFloat32(6), y: d.getFloat32(10), a: d.getFloat32(14), v: d.getFloat32(18),
    steer: d.getInt8(22) / 100, drift: d.getInt8(23), dT: d.getUint8(24) / 50, boost: d.getUint8(25) / 100, useN: d.getUint8(26), useD: d.getInt8(27) < 0 ? -1 : 1,
  };
}
