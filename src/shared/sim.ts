import { HALF, ODDS, THROWN, WALL, WORLD, type BoxItemId, type ItemId } from './data';
import {
  driveAuto, driveHuman, hasPerk, isAuto, isSafe, makeKart, maxSpeed, NO_INPUT, statsOf, tickTimers, trackEffects,
  type DriveEnv, type Input, type Kart,
} from './kart';
import { makeRng, shuffle, type Rng } from './rng';
import { FINISH_WINDOW, POINTS, SWAP_HOLD, WHEEL, type RaceSetup, type ResultRow } from './rules';
import { checkpointAt, CHECKPOINTS, clamp, dirAt, getTrack, near, place, wrap, type Track } from './track';

export const TICK = 1 / 60;
/** Fastest a browser-driven kart can really go, with room for slipstream and bumps. */
const MAX_NET_SPEED = 620;

export interface Traffic {
  s: number; o: number; v: number; x: number; y: number; a: number; lane: number; ln: number;
  bus: boolean; img: number; w: number; gone: boolean; gen: number;
}
export type BoltKind = 'blast' | 'baggreen' | 'bagred' | 'crutch';
export const BOLT_KINDS: BoltKind[] = ['blast', 'baggreen', 'bagred', 'crutch'];
export interface Bolt {
  id: number; k: BoltKind; by: number; d: 1 | -1; t: number; x: number; y: number; prog: number; off: number;
  a: number; v: number; out: number; back: boolean; age: number; bounces: number; got: number[] | null;
}

/** Things that happened, for messages, sounds and particles. */
export type SimEvent =
  | { e: 'hit'; k: number; by: number; w: 'blast' | 'bag' | 'crutch' | 'car' | 'kart'; s: number; t: number }
  | { e: 'block'; k: number; t: number }
  | { e: 'item'; k: number; it: BoxItemId; t: number }
  | { e: 'gone'; k: number; it: ItemId; t: number }
  | { e: 'use'; k: number; it: ItemId; d: 1 | -1; n: number; to: number[]; t: number }
  | { e: 'nope'; k: number; it: ItemId | null; n: number; why: 'first' | 'nobody' | 'busy'; t: number }
  | { e: 'boost'; k: number; why: 'drift' | 'pad'; t: number }
  | { e: 'lap'; k: number; lap: number; t: number }
  | { e: 'fin'; k: number; place: number; t: number }
  | { e: 'crash'; x: number; y: number; t: number }
  | { e: 'smash'; k: number; x: number; y: number; t: number }
  | { e: 'bagcar'; x: number; y: number; t: number }
  | { e: 'vend'; k: number; t: number }
  | { e: 'tp'; k: number; ep: number; why: 'swap' | 'fix' | 'auto' | 'back'; x: number; y: number; a: number; v: number; prog: number; off: number; lap: number; t: number }
  | { e: 'drop'; k: number; t: number }
  | { e: 'back'; k: number; t: number };

/** What a browser reports about its own kart. */
export interface NetState { ep: number; tc: number; x: number; y: number; a: number; v: number; steer: number; drift: number; dT: number; boost: number }
interface NetBase { x: number; y: number; a: number; v: number; w: number; drift: number; t: number }

export class RoomSim {
  readonly track: Track;
  readonly karts: Kart[];
  readonly laps: number;
  readonly equal: boolean;
  readonly boxT: number[];
  npc: Traffic[] = [];
  bolts: Bolt[] = [];
  events: SimEvent[] = [];
  tick = 0;
  over = false;
  private readonly startTick: number;
  private readonly rng: Rng;
  private readonly inputs: Input[];
  private readonly bases: (NetBase | null)[];
  private readonly env: DriveEnv;
  private cutUsed = false;
  private ticketUsed = false;
  private boltId = 1;
  private placed = 0;
  private endAt = Infinity;
  private firstHuman = 0;
  private capSet = false;

  constructor(readonly setup: RaceSetup) {
    this.track = getTrack(setup.course);
    this.laps = setup.laps;
    this.equal = setup.cfg.equal;
    this.rng = makeRng(setup.seed);
    this.startTick = Math.round(setup.lead * 60);
    this.boxT = this.track.boxes.map(() => 0);
    this.karts = setup.seats.map((s, i) => makeKart(i, s.driver, s.kart, s.name, s.human));
    this.inputs = this.karts.map(() => NO_INPUT);
    this.bases = this.karts.map(() => null);
    this.env = {
      t: this.track, equal: this.equal, cpu: setup.cfg.cpu, rng: this.rng, traffic: this.npc,
      onBoost: (k, why) => this.events.push({ e: 'boost', k: k.i, why, t: this.time }),
      gapToHuman: (k) => this.gapToHuman(k),
    };
    this.grid();
    const { trafficCount } = this.track.info;
    for (let i = 0; i < trafficCount; i++) this.npc.push(this.makeCar((0.12 + (0.86 * i) / trafficCount) * this.track.N));
    this.updateRanks();
  }

  /** Seconds since GO. Negative during the countdown. */
  get time() { return (this.tick - this.startTick) * TICK; }

  /** CPUs line up in front, people at the back with one CPU behind them, like the demo. */
  private grid() {
    const order = shuffle(this.karts.filter((k) => !k.human), this.rng);
    order.splice(Math.max(0, order.length - 1), 0, ...shuffle(this.karts.filter((k) => k.human), this.rng));
    order.forEach((k, i) => {
      const o = i & 1 ? 34 : -34;
      k.prog = 4 - i * 5; k.off = o; k.lane = o;
      k.sk = k.human ? 1 : 0.93 + this.rng() * 0.075;
      k.iT = 3 + this.rng() * 5;
      k.a = place(this.track, k, k.prog, o);
      k.cp = checkpointAt(this.track, k.prog);
    });
  }

  // ---- who is driving

  setControl(seat: number, ctrl: 'input' | 'net') {
    const k = this.karts[seat];
    k.ctrl = ctrl;
    if (ctrl === 'net') this.setBase(k);
  }

  setInput(seat: number, input: Input) { this.inputs[seat] = input; }

  /** Someone disconnected or left the tab. A CPU takes the wheel. */
  drop(seat: number) {
    const k = this.karts[seat];
    if (!k?.human || !k.here) return;
    k.here = false; k.ctrl = 'cpu'; k.lane = clamp(k.off, -56, 56); k.sk = 0.97; k.drift = 0; k.dT = 0;
    this.bases[seat] = null;
    if (!k.fin) this.events.push({ e: 'drop', k: seat, t: this.time });
  }

  /** They came back. */
  rejoin(seat: number, ctrl: 'input' | 'net' = 'net') {
    const k = this.karts[seat];
    if (!k?.human || k.here) return;
    k.here = true; k.ctrl = ctrl; k.sk = 1;
    if (!k.fin) this.events.push({ e: 'back', k: seat, t: this.time });
    this.teleport(k, 'back');
  }

  /** Position report from a browser. Returns false if it was ignored or corrected. */
  netState(seat: number, s: NetState): boolean {
    const k = this.karts[seat], b = this.bases[seat];
    if (!k || k.ctrl !== 'net' || !b || isAuto(k) || this.time < 0 || s.ep !== (k.ep & 255)) return false;
    if (![s.tc, s.x, s.y, s.a, s.v, s.steer, s.dT, s.boost].every(Number.isFinite)) return false;
    const tc = Math.min(s.tc, this.time);
    if (tc <= b.t) return false;
    const gap = tc - Math.max(b.t, -0.05), dist = Math.hypot(s.x - b.x, s.y - b.y);
    const probe = { x: s.x, y: s.y, off: k.off, prog: k.prog };
    near(this.track, probe, 14 + Math.ceil(Math.min(dist, 4000) / 16));
    if (dist > MAX_NET_SPEED * gap + 45 || Math.abs(probe.off) > WALL + 40 || Math.abs(s.v) > MAX_NET_SPEED
      || checkpointAt(this.track, probe.prog) > k.cp + 1) {
      this.teleport(k, 'fix');
      return false;
    }
    const w = clamp(wrap(s.a - b.a) / Math.max(gap, 0.02), -3, 3);
    this.bases[seat] = { x: s.x, y: s.y, a: s.a, v: s.v, w, drift: Math.sign(s.drift), t: tc };
    k.steer = clamp(s.steer, -1, 1);
    k.drift = Math.sign(s.drift);
    k.dT = clamp(s.dT, 0, 5);
    k.boost = clamp(s.boost, 0, 2.5);
    return true;
  }

  private setBase(k: Kart) {
    if (k.ctrl === 'net') this.bases[k.i] = { x: k.x, y: k.y, a: k.a, v: k.v, w: 0, drift: 0, t: this.time };
  }

  /** Tell the owner that the server moved them. Reports made before this are ignored. */
  private teleport(k: Kart, why: 'swap' | 'fix' | 'auto' | 'back') {
    k.ep++;
    this.setBase(k);
    if (k.human) this.events.push({ e: 'tp', k: k.i, ep: k.ep & 255, why, x: k.x, y: k.y, a: k.a, v: k.v, prog: k.prog, off: k.off, lap: k.lap, t: this.time });
  }

  /** Between reports, carry a browser-driven kart forward from its last known state. */
  private advanceNet(k: Kart) {
    const b = this.bases[k.i];
    if (!b) return;
    const e = clamp(this.time - b.t, 0, 0.3), a = b.a + b.w * e * 0.5 - b.drift * 0.2, px = k.x, py = k.y;
    k.x = b.x + Math.cos(a) * b.v * e;
    k.y = b.y + Math.sin(a) * b.v * e;
    k.a = b.a + b.w * e;
    k.v = b.v;
    near(this.track, k, 14 + Math.ceil(Math.hypot(k.x - px, k.y - py) / 16));
    if (Math.abs(k.off) > WALL) { k.off = Math.sign(k.off) * WALL; place(this.track, k, k.prog, k.off); }
  }

  // ---- positions

  rankOf(k: Kart): number {
    let r = 1;
    for (const q of this.karts) if (q !== k && this.ahead(q, k)) r++;
    return r;
  }

  private ahead(q: Kart, k: Kart): boolean {
    if (q.fin || k.fin) return q.fin ? !k.fin || q.place < k.place : false;
    return q.prog !== k.prog ? q.prog > k.prog : q.i < k.i;
  }

  private updateRanks() { for (const k of this.karts) k.rank = this.rankOf(k); }

  private gapToHuman(k: Kart): number | null {
    let best: number | null = null;
    for (const q of this.karts) {
      if (!q.human || !q.here || q.fin || q === k) continue;
      const d = k.prog - q.prog;
      if (best === null || Math.abs(d) < Math.abs(best)) best = d;
    }
    return best;
  }

  results(): ResultRow[] {
    return [...this.karts].sort((a, b) => this.rankOf(a) - this.rankOf(b)).map((k, i) => ({
      seat: k.i, name: k.name, driver: k.driver, kart: k.kart, human: k.human, time: k.fin || null, points: POINTS[i] ?? 0,
    }));
  }

  // ---- items

  /** Hands out an item from a box. */
  give(k: Kart, force?: BoxItemId) {
    const mode = this.setup.cfg.items;
    if (!force && (mode === 'off' || this.rng() > (mode === 'rare' ? 0.35 : 1))) return;
    const it = force ?? this.roll(k);
    if (!it) return;
    k.uses = it.endsWith('3') ? 3 : 1;
    k.item = it.replace('3', '') as ItemId;
    k.roll = WHEEL;
    k.hold = k.item === 'ticket' ? WHEEL + SWAP_HOLD : 0;
    this.events.push({ e: 'item', k: k.i, it, t: this.time });
  }

  private roll(k: Kart): BoxItemId | null {
    const place = this.oddsRow(k), { banned } = this.setup.cfg, allowed = (row: object) => (Object.entries(row) as [BoxItemId, number][]).filter(([id]) => !banned.includes(id));
    let list = allowed(ODDS[place]);
    // Everything for this place is switched off: give any other item that is of use here. The vape stays last place only.
    if (!list.length) list = Object.values(ODDS).flatMap(allowed).filter(([id]) => id !== 'vape' && (place !== 'first' || (id !== 'ticket' && id !== 'wifi')));
    if (!list.length) return null;
    let q = this.rng() * list.reduce((a, b) => a + b[1], 0);
    for (const [id, w] of list) if ((q -= w) < 0) return id;
    return list[0][0];
  }

  oddsRow(k: Kart): 'first' | 'front' | 'back' | 'last' {
    const r = this.rankOf(k), n = this.karts.length;
    if (r === n && n > 1) {
      // In a 1v1 you have to be well behind to count as last.
      const lead = Math.max(...this.karts.map((q) => q.prog));
      if (n > 2 || lead - k.prog > 25) return 'last';
    }
    return r === 1 ? 'first' : r <= 3 ? 'front' : 'back';
  }

  /** d is 1 to throw ahead, -1 to throw behind. n is the press number from a browser, 0 for local. */
  use(seat: number, d: 1 | -1 = 1, n = 0): boolean {
    const k = this.karts[seat], it = k.item, { time } = this;
    if (n) k.ack = n;
    const nope = (why: 'first' | 'nobody' | 'busy') => { this.events.push({ e: 'nope', k: seat, it, n, why, t: time }); return false; };
    if (!it || k.spin > 0 || time < 0.4 || k.vape > 0 || k.cd > 0 || k.fin || k.cut > 0) return n ? nope('busy') : false;

    const to: number[] = [];
    let lead: Kart | undefined;
    if (it === 'ticket' || it === 'wifi') {
      // Nothing is used up if there is nobody to use it on.
      lead = this.karts.filter((q) => q !== k && !q.fin).sort((x, y) => y.prog - x.prog)[0];
      if (lead && lead.prog < k.prog) return nope('first');
      if (!lead || isSafe(lead)) return nope('nobody');
      to.push(lead.i);
    }
    k.cd = 0.25;
    if (--k.uses > 0) k.iT = 0.7 + this.rng();
    else { k.item = null; k.uses = 1; k.iT = (this.setup.cfg.items === 'chaos' ? 1.5 : 4) + this.rng() * 6; }

    const add = (b: Partial<Bolt> & { k: BoltKind; t: number }) => {
      const bolt: Bolt = { id: this.boltId++ & 0xffff, by: seat, d, x: k.x, y: k.y, prog: k.prog, off: k.off, a: k.a, v: 0, out: 0, back: false, age: 0, bounces: 0, got: null, ...b };
      if (bolt.k !== 'baggreen') place(this.track, bolt, bolt.prog, bolt.off);
      this.bolts.push(bolt);
    };
    switch (it) {
      case 'capp': k.boost = cappTime(k, this.equal); break;
      case 'gcapp': k.gold = 6; break;
      case 'vape': k.vape = 3.6; k.cut = 0; k.blind = 0; k.drift = 0; k.dT = 0; break;
      case 'hair':
        k.hair = 5;
        for (const q of this.karts) if (q !== k && !q.fin && q.prog < k.prog && !isSafe(q)) { q.blind = 4.5; to.push(q.i); }
        break;
      case 'blast': add({ k: 'blast', prog: k.prog + 2 * d, v: d > 0 ? k.v + 420 : -330, t: 0.8 }); break;
      case 'bagred': add({ k: 'bagred', prog: k.prog + 3 * d, v: d > 0 ? k.v + 230 : -300, t: d > 0 ? 6 : 3 }); break;
      case 'baggreen':
        add({ k: 'baggreen', x: k.x + Math.cos(k.a) * 36 * d, y: k.y + Math.sin(k.a) * 36 * d, a: d > 0 ? k.a : k.a + Math.PI, v: d > 0 ? Math.max(420, k.v + 190) : 340, t: 5, prog: k.prog + 2 * d });
        break;
      case 'crutch': add({ k: 'crutch', prog: k.prog + 2 * d, t: 5, out: 0.75, got: [] }); break;
      case 'ticket': this.swap(k, lead!); break;
      case 'wifi': lead!.cut = 2; lead!.drift = 0; lead!.dT = 0; break;
    }
    this.events.push({ e: 'use', k: seat, it, d, n, to, t: time });
    if (it === 'ticket') { this.teleport(k, 'swap'); this.teleport(lead!, 'swap'); }
    return true;
  }

  private swap(a: Kart, b: Kart) {
    for (const f of ['x', 'y', 'a', 'off', 'prog', 'lap', 'cp', 'v', 'lane'] as const) { const q = a[f]; a[f] = b[f]; b[f] = q; }
    for (const z of [a, b]) { z.drift = 0; z.dT = 0; z.spin = 0; z.hitT = Math.max(z.hitT, 1.2); }
  }

  /** Spins a kart out, unless something protects it. */
  hit(k: Kart, t: number, by: number, w: 'blast' | 'bag' | 'crutch' | 'car' | 'kart'): boolean {
    if (isSafe(k) || k.hitT > 0 || k.fin) return false;
    if (hasPerk(k, 'adam', this.equal) && k.shL !== k.lap) {
      k.shL = k.lap; k.hitT = 1;
      this.events.push({ e: 'block', k: k.i, t: this.time });
      return false;
    }
    k.spin = t * (hasPerk(k, 'eric', this.equal) ? 1.35 : hasPerk(k, 'hammoudi', this.equal) ? 0.65 : 1);
    k.hitT = t + 1.6; k.v *= 0.25; k.boost = 0; k.drift = 0; k.dT = 0;
    this.events.push({ e: 'hit', k: k.i, by, w, s: k.spin, t: this.time });
    return true;
  }

  // ---- traffic

  private makeCar(s: number, gen = 0): Traffic {
    const r = this.rng, bus = r() < 0.22, o = r() < 0.5 ? -36 : 36;
    const v: Traffic = { bus, img: Math.floor(r() * 3), s, o, v: bus ? 95 : 105 + r() * 75, ln: 2 + r() * 4, x: 0, y: 0, a: 0, lane: o, w: 0, gone: false, gen };
    v.a = place(this.track, v, s, o);
    return v;
  }

  private stepTraffic(dt: number) {
    const { npc, track } = this;
    for (let i = 0; i < npc.length; i++) {
      const v = npc[i];
      if (v.w > 0) {
        v.w -= dt;
        if (v.w <= 0) Object.assign(v, this.makeCar(v.s + track.N * (0.35 + this.rng() * 0.3), (v.gen + 1) & 255));
        continue;
      }
      v.s += (v.v * dt) / track.step;
      v.ln -= dt;
      if (v.ln < 0) { v.ln = 2.5 + this.rng() * 4; v.lane = -v.lane; }
      v.o += (v.lane - v.o) * Math.min(1, dt * 1.6);
      v.a = place(track, v, v.s, v.o);
      for (const u of npc)
        if (u !== v && !u.gone && Math.hypot(u.x - v.x, u.y - v.y) < 36) {
          for (const z of [u, v]) if (!(z.w > 0)) z.w = 9;
          this.events.push({ e: 'crash', x: v.x, y: v.y, t: this.time });
          break;
        }
    }
  }

  // ---- the race

  /** Moves the race on by one tick (1/60 s). */
  step() {
    if (this.over) return;
    const dt = TICK, { karts, track } = this;
    this.tick++;
    if (this.time < 0) return;

    for (const k of karts) this.stepKart(k, dt);
    this.stepContacts();
    for (let i = 0; i < this.boxT.length; i++) if (this.boxT[i] > 0) this.boxT[i] -= dt;
    this.stepTraffic(dt);
    this.stepBolts(dt);

    for (const k of karts) {
      // Only ever one checkpoint at a time, in order. Backing over the line does nothing.
      if (checkpointAt(track, k.prog) > k.cp) k.cp++;
      const lap = Math.floor(k.cp / CHECKPOINTS) + 1;
      if (lap > k.lap) {
        k.lap = lap;
        if (lap > this.laps && !k.fin) {
          k.fin = Math.max(this.time, TICK); k.place = ++this.placed; k.blind = 0;
          this.events.push({ e: 'fin', k: k.i, place: k.place, t: this.time });
        } else if (lap > 1 && !k.fin) this.events.push({ e: 'lap', k: k.i, lap, t: this.time });
      }
    }
    this.updateRanks();
    this.checkEnd();
  }

  private stepKart(k: Kart, dt: number) {
    const { env, npc } = this, wasVape = k.vape > 0, wasAuto = isAuto(k);
    tickTimers(k, dt);
    if (wasVape && k.vape <= 0) {
      k.v = maxSpeed(k, this.equal); k.hitT = Math.max(k.hitT, 1.2); k.a = dirAt(this.track, k.prog + 3);
      this.events.push({ e: 'vend', k: k.i, t: this.time });
    }
    if (k.vape > 0.6 && this.rankOf(k) === 1) k.vape = 0.6; // eases off once it takes the lead
    if (k.item === 'ticket' && k.hold <= 0) { k.item = null; k.uses = 1; this.events.push({ e: 'gone', k: k.i, it: 'ticket', t: this.time }); }
    const auto = isAuto(k);
    if (wasAuto && !auto && k.ctrl === 'net') this.teleport(k, 'auto');

    if (auto) {
      driveAuto(k, dt, env);
      if (k.ctrl === 'cpu' && !k.fin && k.vape <= 0) this.cpuItems(k, dt);
    } else if (k.ctrl === 'net') this.advanceNet(k);
    else {
      const inp = this.inputs[k.i];
      driveHuman(k, inp, dt, env);
      if (inp.use && k.roll <= 0) this.use(k.i, inp.use);
    }
    if (inp0(this.inputs[k.i])) this.inputs[k.i] = { ...this.inputs[k.i], use: 0 };

    if (k.ctrl !== 'net' || auto) trackEffects(k, this.karts, dt, env);

    if (!k.item && !k.fin)
      for (let i = 0; i < this.boxT.length; i++) {
        const b = this.track.boxes[i];
        if (this.boxT[i] <= 0 && Math.hypot(b.x - k.x, b.y - k.y) < 24) { this.boxT[i] = this.setup.cfg.items === 'chaos' ? 1 : 4; this.give(k); break; }
      }
    for (const v of npc) {
      if (v.gone || Math.hypot(v.x - k.x, v.y - k.y) >= (v.bus ? 31 : 27)) continue;
      if (isSafe(k)) {
        v.w = 5; v.gone = true;
        this.events.push({ e: 'smash', k: k.i, x: v.x, y: v.y, t: this.time });
      } else {
        this.hit(k, 0.9, -1, 'car');
        if (isAuto(k)) k.off += (k.off > v.o ? 1 : -1) * 2;
        else if (k.ctrl === 'input') pushOut(k, v);
      }
    }
  }

  private cpuItems(k: Kart, dt: number) {
    k.iT -= dt;
    if (!k.item || k.iT >= 0) return;
    // Cut out and Cancun: once a race each for all CPUs together, and not in the opening seconds.
    if (k.item === 'wifi' && (this.cutUsed || this.time < 5)) k.item = 'capp';
    if (k.item === 'ticket' && (this.ticketUsed || this.time < 11)) k.item = 'bagred';
    const it = k.item;
    const behind = this.karts.some((q) => q !== k && k.prog - q.prog > 2 && k.prog - q.prog < 16);
    const ahead = this.karts.some((q) => q !== k && q.prog - k.prog > 0 && q.prog - k.prog < 45);
    if (this.use(k.i, THROWN[it] && behind && !ahead ? -1 : 1)) {
      if (it === 'wifi') this.cutUsed = true;
      if (it === 'ticket') this.ticketUsed = true;
    } else if (k.cd <= 0) k.iT = 1; // no target or spinning: hold on to it and try again
    this.events = this.events.filter((e) => !(e.e === 'nope' && e.k === k.i));
  }

  private stepContacts() {
    const { karts, track } = this;
    for (let i = 0; i < karts.length; i++)
      for (let j = i + 1; j < karts.length; j++) {
        const a = karts[i], b = karts[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= 24 || d <= 0) continue;
        if (isSafe(a) && !isSafe(b)) this.hit(b, 1.1, a.i, 'kart');
        else if (isSafe(b) && !isSafe(a)) this.hit(a, 1.1, b.i, 'kart');
        if (a.vape > 0 || b.vape > 0) continue;
        const wa = statsOf(a.kart, this.equal).weight, wb = statsOf(b.kart, this.equal).weight;
        for (const [k, s, m] of [[a, -1, ((24 - d) * wb) / (wa + wb)], [b, 1, ((24 - d) * wa) / (wa + wb)]] as const) {
          if (isAuto(k)) {
            const t = dirAt(track, k.prog);
            k.off = clamp(k.off + (s * m * (-dx * Math.sin(t) + dy * Math.cos(t))) / d, -66, 66);
          } else if (k.ctrl === 'input') { k.x += (dx / d) * m * s; k.y += (dy / d) * m * s; }
          // Browser-driven karts push themselves aside in their own browser.
        }
      }
  }

  private stepBolts(dt: number) {
    const { karts, track, npc } = this;
    for (const b of this.bolts) {
      const by = karts[b.by];
      b.t -= dt;
      b.age += dt;
      if (b.k === 'baggreen') {
        b.x += Math.cos(b.a) * b.v * dt;
        b.y += Math.sin(b.a) * b.v * dt;
        const ta = near(track, b);
        if (Math.abs(b.off) > HALF + 34) {
          const e = Math.sign(b.off);
          b.off = e * (HALF + 33);
          place(track, b, b.prog, b.off);
          if (Math.sin(wrap(b.a - ta)) * e > 0) { b.a = 2 * ta - b.a; if (++b.bounces > 7) b.t = 0; }
        }
      } else if (b.k === 'crutch') {
        b.out -= dt;
        if (b.out > 0) b.prog += ((by.v + 430 * b.d) * dt) / track.step;
        else {
          if (!b.back) { b.back = true; b.got = []; }
          const e = by.prog - b.prog;
          b.prog += ((by.v + Math.sign(e) * 430) * dt) / track.step;
          b.off += (by.off - b.off) * Math.min(1, dt * 3);
          if (Math.abs(e) < 2) b.t = 0;
        }
        place(track, b, b.prog, b.off);
      } else {
        if (b.k === 'bagred' && b.d > 0) {
          let q: Kart | null = null;
          for (const k of karts) if (k !== by && !k.fin && k.prog > b.prog - 2 && (!q || k.prog < q.prog)) q = k;
          if (q) b.off += (q.off - b.off) * Math.min(1, dt * 6);
        }
        b.prog += (b.v * dt) / track.step;
        place(track, b, b.prog, b.off);
      }
      if (b.k !== 'blast' && b.k !== 'crutch')
        for (const v of npc)
          if (!v.gone && Math.hypot(v.x - b.x, v.y - b.y) < 28) {
            b.t = 0;
            if (!(v.w > 0)) v.w = 7;
            this.events.push({ e: 'bagcar', x: v.x, y: v.y, t: this.time });
          }
      for (const k of karts) {
        if (k === by && !(b.k === 'baggreen' && b.age > 0.6)) continue;
        if (b.got?.includes(k.i) || Math.hypot(k.x - b.x, k.y - b.y) >= (b.k === 'blast' ? 44 : 28)) continue;
        if (b.got) b.got.push(k.i); else b.t = 0;
        this.hit(k, b.k === 'blast' ? 0.8 : 1.2, b.by, b.k === 'blast' ? 'blast' : b.k === 'crutch' ? 'crutch' : 'bag');
        break;
      }
      if (b.x < -200 || b.y < -200 || b.x > WORLD + 200 || b.y > WORLD + 200) b.t = 0;
    }
    if (this.bolts.some((b) => b.t <= 0)) this.bolts = this.bolts.filter((b) => b.t > 0);
  }

  private checkEnd() {
    const { karts, time } = this, humans = karts.filter((k) => k.human);
    if (!this.firstHuman && humans.some((k) => k.fin)) { this.firstHuman = time; this.endAt = Math.min(this.endAt, time + FINISH_WINDOW); }
    // Safety net: if no human ever finishes, don't tick forever.
    if (!this.capSet && this.placed) { this.capSet = true; this.endAt = Math.min(this.endAt, time + 180); }
    const here = humans.filter((k) => k.here);
    if (karts.every((k) => k.fin)) this.endAt = Math.min(this.endAt, time + 1.5);
    else if (here.length && here.every((k) => k.fin)) this.endAt = Math.min(this.endAt, time + 4);
    if (time >= this.endAt) this.over = true;
  }

  /** Seconds left for everyone still racing, or null before the first human finishes. */
  get windowLeft(): number | null { return this.firstHuman ? Math.max(0, this.firstHuman + FINISH_WINDOW - this.time) : null; }

  drain(): SimEvent[] { const e = this.events; this.events = []; return e; }
}

const inp0 = (i: Input) => i.use !== 0;
export const cappTime = (k: Kart, equal: boolean) => (hasPerk(k, 'violet', equal) ? 2.2 : 1.5);

/** Nudges a kart out of a car it is touching. */
export function pushOut(k: Kart, v: { x: number; y: number }) {
  const d = Math.hypot(k.x - v.x, k.y - v.y) || 1;
  k.x += ((k.x - v.x) / d) * 3;
  k.y += ((k.y - v.y) / d) * 3;
}
