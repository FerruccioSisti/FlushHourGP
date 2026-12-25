import { ITEMS, KARTS, driverInfo, type BoxItemId, type CourseId, type DriverId, type KartId } from './data';
import { shuffle, type Rng } from './rng';

export type CpuLevel = 'easy' | 'normal' | 'hard';
export type ItemMode = 'off' | 'rare' | 'normal' | 'chaos';
export type LapSetting = 'course' | 1 | 3 | 5 | 7;

/** Host settings for a room. */
export interface RoomConfig {
  fill: boolean; // true: fill with CPUs up to size. false: players only.
  size: number; // 2 to 8
  cpu: CpuLevel;
  items: ItemMode;
  laps: LapSetting;
  equal: boolean;
  /** Items the host has switched off, in the order of the item list. */
  banned: BoxItemId[];
}
/** A change to the settings. Items are switched one at a time, so quick clicks can't undo each other. */
export type ConfigPatch = Partial<Omit<RoomConfig, 'banned'>> & { item?: BoxItemId; on?: boolean };

export const DEFAULT_CONFIG: RoomConfig = { fill: true, size: 8, cpu: 'normal', items: 'normal', laps: 'course', equal: false, banned: [] };
/** Seconds you can hold Flight to Cancun, once the item wheel has stopped, before it is gone. */
export const SWAP_HOLD = 10;
/** How long the item wheel spins. */
export const WHEEL = 0.9;
/** Races in a GP. Most points at the end wins. */
export const GP_RACES = 4;
export const MAX_PLAYERS = 8;
export const CPU_LEVELS: CpuLevel[] = ['easy', 'normal', 'hard'];
export const ITEM_MODES: ItemMode[] = ['off', 'rare', 'normal', 'chaos'];
export const LAP_CHOICES: LapSetting[] = ['course', 1, 3, 5, 7];
export const POINTS = [15, 12, 10, 8, 6, 4, 2, 1];
/** Seconds everyone else gets once the first human finishes. */
export const FINISH_WINDOW = 45;

export function cleanConfig(base: RoomConfig, patch: unknown): RoomConfig {
  const p = (patch && typeof patch === 'object' ? patch : {}) as ConfigPatch & { banned?: unknown };
  const out = { ...base };
  if (typeof p.fill === 'boolean') out.fill = p.fill;
  if (typeof p.equal === 'boolean') out.equal = p.equal;
  if (Number.isInteger(p.size) && p.size! >= 2 && p.size! <= MAX_PLAYERS) out.size = p.size!;
  if (CPU_LEVELS.includes(p.cpu!)) out.cpu = p.cpu!;
  if (ITEM_MODES.includes(p.items!)) out.items = p.items!;
  if (LAP_CHOICES.includes(p.laps!)) out.laps = p.laps!;
  const ban = new Set<unknown>(Array.isArray(p.banned) ? p.banned : base.banned);
  if (typeof p.on === 'boolean') { if (p.on) ban.delete(p.item); else ban.add(p.item); }
  out.banned = ITEMS.map((i) => i.id).filter((id) => ban.has(id));
  return out;
}

export function racerCount(humans: number, cfg: RoomConfig): number {
  return cfg.fill ? Math.max(humans, cfg.size) : humans;
}

/** What the Start button says, and whether it can be pressed. */
export function startLabel(humans: number, cfg: RoomConfig): { ok: boolean; text: string; why: string } {
  const n = racerCount(humans, cfg);
  if (n < 2) return { ok: false, text: 'Need 2 players', why: 'Players only needs at least 2 people. Share the link, or switch to Fill with CPUs.' };
  const cpus = n - humans;
  const why = cpus === 0 ? 'Players only.' : `${humans} ${humans === 1 ? 'player' : 'players'} and ${cpus} ${cpus === 1 ? 'CPU' : 'CPUs'}.`;
  return { ok: true, text: n === 2 ? 'Start 1v1' : `Start ${n} player race`, why };
}

export interface Seat { driver: DriverId; kart: KartId; name: string; human: boolean }

export interface RaceSetup {
  course: CourseId;
  laps: number;
  cfg: RoomConfig;
  seats: Seat[];
  seed: number;
  /** Seconds before GO. */
  lead: number;
}

export interface ResultRow { seat: number; name: string; driver: DriverId; kart: KartId; human: boolean; time: number | null; points: number }

/** One line of the GP leaderboard. member is 0 for CPUs and people who have left. */
export interface StandingRow { name: string; driver: DriverId; kart: KartId; human: boolean; member: number; points: number; wins: number }

/** People first, then CPUs from earlier in the GP, then new ones in drivers nobody picked, mostly in their own karts. */
export function fillSeats(people: Seat[], free: DriverId[], cfg: RoomConfig, rng: Rng, earlier: Seat[] = []): Seat[] {
  const cpus = racerCount(people.length, cfg) - people.length, stay = earlier.filter((s) => free.includes(s.driver)).slice(0, cpus);
  const spare = shuffle(free.filter((d) => !stay.some((s) => s.driver === d)), rng);
  return [...people, ...stay, ...spare.slice(0, cpus - stay.length).map((d): Seat => ({ driver: d, kart: rng() < 0.7 ? d : KARTS[Math.floor(rng() * KARTS.length)].id, name: driverInfo(d).name, human: false }))];
}
