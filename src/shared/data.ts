import raw from '../../assets/game-data.json';

export type DriverId = 'hammoudi' | 'violet' | 'rooch' | 'youssef' | 'moe' | 'marko' | 'julian' | 'eric' | 'adam' | 'arsh' | 'zein';
export type KartId = DriverId; // karts share ids with the driver they were drawn for
export type CourseId = 'jackson' | 'gym' | 'cards' | 'bank' | 'round';
/** What can sit in an item slot. Triples are a base item with 3 uses. */
export type ItemId = 'capp' | 'blast' | 'baggreen' | 'bagred' | 'crutch' | 'ticket' | 'wifi' | 'hair' | 'vape' | 'gcapp';
export type BoxItemId = ItemId | 'capp3' | 'baggreen3' | 'bagred3';

export interface DriverInfo { id: DriverId; name: string; mapColor: string }
export interface KartInfo { id: KartId; name: string; perk: string; topSpeed: number; launch: number; grip: number; weight: number }
export interface ItemInfo { id: BoxItemId; name: string; desc: string; icon: string; uses: number }
export interface CourseInfo {
  id: CourseId; name: string; desc: string; laps: number; trafficCount: number; itemBox: string; music: string; points: [number, number][];
}
type OddsRow = Partial<Record<BoxItemId, number>>;

export const DRIVERS = raw.drivers as DriverInfo[];
export const KARTS = raw.karts as KartInfo[];
export const ITEMS = raw.items as ItemInfo[];
export const COURSES = raw.courses as unknown as CourseInfo[];
export const ODDS = raw.itemOdds as { first: OddsRow; front: OddsRow; back: OddsRow; last: OddsRow };

export const WORLD = raw.world;
export const HALF = raw.roadHalfWidth;
export const WALL = raw.wallOffset;
export const BASE_SPEED = raw.baseTopSpeed;
export const ITEM_IDS: ItemId[] = ['capp', 'blast', 'baggreen', 'bagred', 'crutch', 'ticket', 'wifi', 'hair', 'vape', 'gcapp'];
/** Items you can throw behind you. The rest work the same either way. */
export const THROWN: Partial<Record<ItemId, true>> = { blast: true, bagred: true, baggreen: true, crutch: true };

export const driverInfo = (id: DriverId) => DRIVERS.find((d) => d.id === id)!;
export const kartInfo = (id: KartId) => KARTS.find((k) => k.id === id)!;
export const courseInfo = (id: CourseId) => COURSES.find((c) => c.id === id)!;
export const isDriver = (v: unknown): v is DriverId => DRIVERS.some((d) => d.id === v);
export const isKart = (v: unknown): v is KartId => KARTS.some((k) => k.id === v);
export const isCourse = (v: unknown): v is CourseId => COURSES.some((c) => c.id === v);

/** Short name used over karts and in messages, as in the demo. */
export function shortName(id: DriverId): string {
  return ({ julian: 'Julian', adam: 'Adam', zein: 'Zein' } as Partial<Record<DriverId, string>>)[id] ?? driverInfo(id).name;
}
