import type { Input } from '../shared/kart';
import type { RaceSetup } from '../shared/rules';
import { RoomSim, type SimEvent } from '../shared/sim';
import { mixNear, poseOf, type BoltView, type CarView, type Pose, type RaceView } from './view';

/** A race running entirely in this browser, on the same RoomSim the server uses. */
export class SoloRace implements RaceView {
  readonly sim: RoomSim;
  readonly me: number;
  focus: number;
  poses: Pose[];
  cars: CarView[] = [];
  bolts: BoltView[] = [];
  private prev: Pose[];
  private prevCars: Pose[] = [];
  private prevBolts = new Map<number, Pose>();

  constructor(setup: RaceSetup) {
    this.sim = new RoomSim(setup);
    this.me = setup.seats.findIndex((s) => s.human);
    if (this.me >= 0) this.sim.setControl(this.me, 'input');
    this.focus = Math.max(0, this.me);
    this.prev = this.sim.karts.map(poseOf);
    this.poses = this.sim.karts.map(poseOf);
    this.frame(1);
  }
  get course() { return this.sim.setup.course; }
  get track() { return this.sim.track; }
  get laps() { return this.sim.laps; }
  get equal() { return this.sim.equal; }
  get banned() { return this.sim.setup.cfg.banned; }
  get karts() { return this.sim.karts; }
  get time() { return this.sim.time; }
  get windowLeft() { return this.sim.windowLeft; }
  boxOn(i: number) { return this.sim.boxT[i] <= 0; }

  step(input: Input) {
    this.prev = this.sim.karts.map(poseOf);
    this.prevCars = this.sim.npc.map(poseOf);
    this.prevBolts = new Map(this.sim.bolts.map((b) => [b.id, poseOf(b)]));
    if (this.me >= 0) this.sim.setInput(this.me, input);
    this.sim.step();
  }
  frame(t: number) {
    this.poses = this.sim.karts.map((k, i) => mixNear(this.prev[i], k, t));
    this.cars = this.sim.npc.map((v, i) => ({ ...(this.prevCars[i] ? mixNear(this.prevCars[i], v, t) : poseOf(v)), bus: v.bus, img: v.img, w: v.w, gone: v.gone }));
    this.bolts = this.sim.bolts.map((b) => { const p = this.prevBolts.get(b.id); return { ...(p ? mixNear(p, b, t) : poseOf(b)), k: b.k }; });
  }
  drain(): SimEvent[] { return this.sim.drain(); }
}
