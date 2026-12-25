import type { BoxItemId, CourseId, ItemId } from '../shared/data';
import type { Input, Kart } from '../shared/kart';
import type { BoltKind, SimEvent } from '../shared/sim';
import { wrap, type Track } from '../shared/track';

/** Where something is drawn this frame. */
export interface Pose { x: number; y: number; a: number }
export interface CarView extends Pose { bus: boolean; img: number; w: number; gone: boolean }
export interface BoltView { x: number; y: number; k: BoltKind }

/** What the renderer and HUD draw. Solo wraps a local RoomSim, online wraps the network. */
export interface RaceView {
  readonly course: CourseId;
  readonly track: Track;
  readonly laps: number;
  readonly equal: boolean;
  /** Items switched off for this race. */
  readonly banned: BoxItemId[];
  readonly karts: Kart[];
  readonly poses: Pose[];
  readonly cars: CarView[];
  readonly bolts: BoltView[];
  /** Seconds since GO. */
  readonly time: number;
  /** Your seat, or -1 when watching. */
  readonly me: number;
  /** Seconds left to finish, once someone has. */
  readonly windowLeft: number | null;
  boxOn(i: number): boolean;
  /** Seat the camera follows. */
  focus: number;
  step(input: Input): void;
  frame(alpha: number): void;
  drain(): SimEvent[];
  /** Online: the item you just pressed, so it can be shown before the server answers. */
  takeUse?(): ItemId | null;
}

export const mix = (a: Pose, b: Pose, t: number): Pose => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: a.a + wrap(b.a - a.a) * t });
/** Blend two ticks for drawing, unless the thing jumped. */
export const mixNear = (a: Pose, b: Pose, t: number, jump = 60): Pose => (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > jump ? { x: b.x, y: b.y, a: b.a } : mix(a, b, t));
export const poseOf = (k: Pose): Pose => ({ x: k.x, y: k.y, a: k.a });
