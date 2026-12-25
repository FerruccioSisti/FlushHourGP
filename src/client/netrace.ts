import { ITEM_IDS, type ItemId } from '../shared/data';
import { cappTime, pushOut, TICK, type BoltKind, type SimEvent } from '../shared/sim';
import { driveAuto, driveHuman, isAuto, isSafe, makeKart, statsOf, tickTimers, trackEffects, type DriveEnv, type Input, type Kart } from '../shared/kart';
import { decodeSnapshot, encodeState, type KartSnap, type RaceInfo, type Snapshot } from '../shared/protocol';
import { clamp, dirAt, getTrack, place, wrap, type Track } from '../shared/track';
import type { Net } from './net';
import { mix, mixNear, poseOf, type BoltView, type CarView, type Pose, type RaceView } from './view';

/** Other karts are drawn this far behind the newest snapshot, so there is always a snapshot either side to blend. */
const BUFFER = 0.1;
/** If the next snapshot is late, carry on in a straight line for at most this long. */
const MAX_EXTRA = 0.2;

export class NetRace implements RaceView {
  readonly course; readonly laps; readonly equal; readonly me: number;
  get banned() { return this.info.banned; }
  readonly track: Track;
  readonly karts: Kart[];
  poses: Pose[]; cars: CarView[] = []; bolts: BoltView[] = [];
  focus: number;
  time: number;
  ready = false;
  private snaps: Snapshot[] = [];
  /** How old snapshots are when they land, and how far back we draw because of it. */
  private lags: number[] = [];
  private delay = 0;
  /** What each kart looked like last frame, to hide the jump after a late burst. */
  private seen: ({ x: number; y: number; ex: number; ey: number; ep: number } | null)[] = [];
  private lastFrame = 0;
  private events: SimEvent[] = [];
  private prev: Pose = { x: 0, y: 0, a: 0 };
  /** Leftover from a small correction, faded out over a moment. */
  private slip: Pose = { x: 0, y: 0, a: 0 };
  /** The server is steering our kart: vape, cut out, or past the finish. */
  private held = false;
  private heldOk = 0;
  private useN = 0;
  private useD: 1 | -1 = 1;
  private pending: { n: number; item: ItemId; uses: number } | null = null;
  private used: ItemId | null = null;
  private sinceSend = 0;
  private unsent = false;
  private boxHide: number[];
  private ghost: { k: BoltKind; x: number; y: number; a: number; v: number; t: number; seen: Set<number> } | null = null;
  private readonly env: DriveEnv;

  constructor(readonly info: RaceInfo, private readonly net: Net) {
    this.course = info.course; this.laps = info.laps; this.equal = info.equal; this.me = info.seat;
    this.track = getTrack(info.course);
    this.karts = info.seats.map((s, i) => { const k = makeKart(i, s.driver, s.kart, s.name, s.human); k.here = s.here; k.ctrl = 'net'; return k; });
    this.poses = this.karts.map(poseOf);
    this.focus = this.me >= 0 ? this.me : Math.max(0, info.seats.findIndex((s) => s.human && s.here));
    this.boxHide = this.track.boxes.map(() => 0);
    this.time = this.target();
    this.env = { t: this.track, equal: this.equal, cpu: 'normal', rng: null, onBoost: (k, why) => this.events.push({ e: 'boost', k: k.i, why, t: this.time }) };
  }
  private target() { return (this.net.now() - this.info.goAt) / 1000; }
  private get last(): Snapshot | undefined { return this.snaps[this.snaps.length - 1]; }
  get windowLeft() { return this.last?.left ?? null; }
  boxOn(i: number) { return this.boxHide[i] < this.time && !!((this.last?.boxes ?? 0xffff) & (1 << i)); }
  takeUse() { const u = this.used; this.used = null; return u; }
  drain() { const e = this.events; this.events = []; return e; }

  // ---- from the server

  snapshot(buf: ArrayBuffer) {
    const s = decodeSnapshot(buf);
    if (s.karts.length !== this.karts.length || (this.last && s.time <= this.last.time)) return;
    this.snaps.push(s);
    this.lags.push(clamp(this.time - s.time, 0, 1));
    if (this.lags.length > 41) this.lags.shift();
    if (this.lags.length < 6) this.delay = this.wantDelay();
    if (this.snaps.length > 40) this.snaps.shift();
    s.karts.forEach((q, i) => { const k = this.karts[i]; k.rank = q.rank; k.here = q.here; k.fin = q.fin; k.lap = q.lap; });
    if (this.me >= 0) this.syncMine(s.karts[this.me]);
    this.ready = true;
  }

  private wantDelay() { return BUFFER + [...this.lags].sort((a, b) => a - b)[this.lags.length >> 1]; }

  private syncMine(q: KartSnap) {
    const k = this.karts[this.me];
    if (!this.ready) {
      Object.assign(k, { x: q.x, y: q.y, a: q.a, v: q.v, prog: q.prog, off: q.off, ep: q.ep, spin: q.spin, hitT: q.hitT });
      this.held = q.auto; this.useN = q.ack; this.prev = poseOf(k);
    }
    if (q.auto && (q.fin || q.cut > 0 || q.vape > 0)) this.held = true;
    // If the "you have control" message was somehow missed, don't stay stuck.
    if (this.held && !q.auto && q.ep === k.ep && !this.pending) { if (++this.heldOk > 8) this.held = false; } else this.heldOk = 0;
    if (this.pending && this.pending.n !== q.ack) return; // still waiting to hear about an item press
    this.pending = null;
    k.item = q.item ? ITEM_IDS[q.item - 1] : null;
    k.uses = q.uses;
    for (const f of ['gold', 'vape', 'hair', 'blind', 'cut', 'hitT'] as const) if (Math.abs(k[f] - q[f]) > 0.3 || q[f] === 0) k[f] = q[f];
    if (q.spin > k.spin + 0.4) k.spin = q.spin;
  }

  onEvents(l: SimEvent[]) {
    for (const e of l) {
      if ('k' in e && e.k === this.me && this.me >= 0) this.mine(e);
      if (e.e === 'use' && e.to.includes(this.me)) { const k = this.karts[this.me]; if (e.it === 'hair') k.blind = 4.5; if (e.it === 'wifi') { k.cut = 2; this.held = true; k.drift = 0; k.dT = 0; } }
      // Pad and drift boosts already played here the moment they happened.
      if (e.e === 'boost' && e.k === this.me) continue;
      this.events.push(e);
    }
  }

  private mine(e: SimEvent & { k: number }) {
    const k = this.karts[this.me];
    if (e.e === 'hit') { k.spin = e.s; k.hitT = e.s + 1.6; k.v *= 0.25; k.boost = 0; k.drift = 0; k.dT = 0; }
    else if (e.e === 'fin') { this.held = true; k.fin = e.t; }
    else if (e.e === 'nope' && this.pending?.n === e.n) {
      // Taken back: undo what we showed early.
      const p = this.pending;
      k.item = p.item; k.uses = p.uses; this.pending = null; this.ghost = null;
      if (p.item === 'capp') k.boost = 0;
      if (p.item === 'gcapp') k.gold = 0;
      if (p.item === 'hair') k.hair = 0;
      if (p.item === 'vape') { k.vape = 0; this.held = false; }
    } else if (e.e === 'tp') {
      const old = this.ready ? this.shown(1) : null, age = clamp(this.time - e.t, 0, 0.4);
      Object.assign(k, { ep: e.ep, v: e.v, off: e.off, prog: e.prog, lap: e.lap, drift: 0, dT: 0 });
      const a0 = dirAt(this.track, e.prog);
      k.prog += (e.v * age) / this.track.step;
      k.x = e.x; k.y = e.y;
      const a1 = place(this.track, k, k.prog, k.off);
      k.a = e.a + wrap(a1 - a0);
      this.prev = poseOf(k);
      if (e.why === 'swap') { k.spin = 0; k.hitT = Math.max(k.hitT, 1.2); } else this.held = isAuto(k) && e.why !== 'auto';
      if (e.why === 'auto') { k.cut = 0; k.vape = 0; }
      this.slip = old && e.why !== 'swap' && Math.hypot(old.x - k.x, old.y - k.y) < 220 ? { x: old.x - k.x, y: old.y - k.y, a: wrap(old.a - k.a) } : { x: 0, y: 0, a: 0 };
    }
  }

  // ---- your own kart: never waits for the network

  step(input: Input) {
    this.time += TICK;
    const err = this.target() - this.time;
    this.time += Math.abs(err) > 0.25 ? err : clamp(err, -0.002, 0.002);
    if (this.lags.length) this.delay += clamp(this.wantDelay() - this.delay, -0.0015, 0.0015);
    if (this.ghost) { const g = this.ghost; g.t -= TICK; g.x += Math.cos(g.a) * g.v * TICK; g.y += Math.sin(g.a) * g.v * TICK; if (g.t <= 0) this.ghost = null; }
    for (const f of ['x', 'y', 'a'] as const) this.slip[f] *= 0.88;
    if (this.me < 0) {
      if (this.net.racing && this.sinceSend++ > 60) { this.sinceSend = 0; this.net.maybePing(); }
      return;
    }
    if (!this.ready) return;
    const k = this.karts[this.me];
    this.prev = poseOf(k);
    if (this.time >= 0) {
      tickTimers(k, TICK);
      if (this.held || k.fin) this.ride(k); else this.drive(k, input);
      if (input.use) this.use(k, input.use);
    }
    this.report(k);
  }

  private drive(k: Kart, input: Input) {
    driveHuman(k, input, TICK, this.env);
    trackEffects(k, this.karts, TICK, this.env);
    const w = statsOf(k.kart, this.equal).weight;
    this.karts.forEach((q, i) => {
      if (i === this.me) return;
      const p = this.poses[i], dx = p.x - k.x, dy = p.y - k.y, d = Math.hypot(dx, dy);
      if (d >= 24 || d <= 0 || q.vape > 0) return;
      const wb = statsOf(q.kart, this.equal).weight, m = (((24 - d) * wb) / (w + wb)) * 0.35; // softly: they are drawn slightly in the past
      k.x -= (dx / d) * m; k.y -= (dy / d) * m;
    });
    for (const c of this.cars) if (!c.gone && !isSafe(k) && Math.hypot(c.x - k.x, c.y - k.y) < (c.bus ? 31 : 27)) pushOut(k, c);
    if (!k.item && !this.pending) this.track.boxes.forEach((b, i) => { if (this.boxOn(i) && Math.hypot(b.x - k.x, b.y - k.y) < 24) this.boxHide[i] = this.time + 0.6; });
  }

  /** The same autopilot the server runs, pulled gently towards where the server says we are. */
  private ride(k: Kart) {
    const s = this.last, q = s?.karts[this.me];
    driveAuto(k, TICK, this.env);
    if (!s || !q || q.ep !== k.ep || (!q.auto && !k.fin)) return;
    const want = q.prog + (q.v * clamp(this.time - s.time, 0, 0.3)) / this.track.step, d = want - k.prog, f = Math.abs(d) > 25 ? 1 : 0.1;
    k.prog += d * f; k.off += (q.off - k.off) * f; k.v += (q.v - k.v) * 0.1;
    place(this.track, k, k.prog, k.off);
  }

  private use(k: Kart, d: 1 | -1) {
    const it = k.item;
    if (!it || k.roll > 0 || k.spin > 0 || k.cd > 0 || k.vape > 0 || k.cut > 0 || k.fin || this.pending || this.time < 0.4) return;
    this.useN = (this.useN % 255) + 1; this.useD = d; this.unsent = true;
    this.pending = { n: this.useN, item: it, uses: k.uses };
    k.cd = 0.25;
    if (k.uses > 1) k.uses--; else { k.item = null; k.uses = 1; }
    this.used = it;
    if (it === 'capp') k.boost = cappTime(k, this.equal);
    if (it === 'gcapp') k.gold = 6;
    if (it === 'hair') k.hair = 5;
    if (it === 'vape') { k.vape = 3.6; k.drift = 0; k.dT = 0; this.held = true; }
    if (it === 'blast' || it === 'baggreen' || it === 'bagred' || it === 'crutch') {
      const v = it === 'blast' ? (d > 0 ? k.v + 420 : 330) : it === 'bagred' ? (d > 0 ? k.v + 230 : 300) : it === 'baggreen' ? (d > 0 ? Math.max(420, k.v + 190) : 340) : 430 + k.v * d;
      const a = d > 0 ? k.a : k.a + Math.PI;
      this.ghost = { k: it, a, v, x: k.x + Math.cos(a) * 34, y: k.y + Math.sin(a) * 34, t: 0.7, seen: new Set(this.last?.bolts.map((b) => b.id)) };
    }
  }

  private report(k: Kart) {
    // 20 a second at most. When the server is driving there is little to say, so 4 a second.
    if (++this.sinceSend < (this.held && !this.unsent ? 15 : 3)) return;
    this.sinceSend = 0;
    if (!this.unsent && this.net.maybePing()) return;
    this.unsent = false;
    this.net.sendBin(encodeState({ ep: k.ep, tc: this.time, x: k.x, y: k.y, a: k.a, v: k.v, steer: k.steer, drift: k.drift, dT: k.dT, boost: k.boost, useN: this.useN, useD: this.useD }));
  }

  // ---- everyone else, a moment in the past

  private shown(t: number): Pose {
    const p = mixNear(this.prev, this.karts[this.me], t), f = this.slip;
    return { x: p.x + f.x, y: p.y + f.y, a: p.a + f.a };
  }

  frame(alpha: number) {
    const { snaps } = this;
    if (!snaps.length) return;
    const t = this.time + alpha * TICK - this.delay, dt = clamp(t - this.lastFrame, 0, 0.1), fade = Math.exp(-dt * 9);
    this.lastFrame = t;
    let i = snaps.length - 1;
    while (i > 0 && snaps[i].time > t) i--;
    const a = snaps[i], b = snaps[i + 1], f = b ? clamp((t - a.time) / (b.time - a.time), 0, 1) : 0, extra = b ? 0 : clamp(t - a.time, 0, MAX_EXTRA);
    a.karts.forEach((q, n) => {
      if (n === this.me) return;
      const k = this.karts[n], z = b?.karts[n], same = z && z.ep === q.ep;
      const p: Pose = same ? mix(q, z, f) : { x: q.x + Math.cos(q.a) * q.v * extra, y: q.y + Math.sin(q.a) * q.v * extra, a: q.a };
      // A late burst lands somewhere other than where we had guessed. Slide there instead of jumping.
      const w = this.seen[n];
      let ex = 0, ey = 0;
      if (w && w.ep === q.ep) {
        ex = w.ex; ey = w.ey;
        const gx = w.x + Math.cos(q.a) * q.v * dt - p.x, gy = w.y + Math.sin(q.a) * q.v * dt - p.y, g = Math.hypot(gx, gy);
        if (g > 10 && g < 300) { ex += gx; ey += gy; }
        ex *= fade; ey *= fade;
      }
      this.seen[n] = { x: p.x, y: p.y, ex, ey, ep: q.ep };
      p.x += ex; p.y += ey;
      this.poses[n] = p;
      Object.assign(k, { ep: q.ep, x: p.x, y: p.y, a: p.a, v: q.v, prog: q.prog, off: q.off, steer: q.steer, drift: q.drift, dT: q.dT, spin: q.spin, boost: q.boost, gold: q.gold, vape: q.vape, hair: q.hair, blind: q.blind, cut: q.cut, item: q.item ? ITEM_IDS[q.item - 1] : null, uses: q.uses });
    });
    if (this.me >= 0) this.poses[this.me] = this.shown(alpha);
    this.cars = a.cars.map((q, n) => { const z = b?.cars[n], p = z && z.gen === q.gen ? mix(q, z, f) : q; return { x: p.x, y: p.y, a: p.a, bus: q.bus, img: q.img, w: q.w, gone: q.gone }; });

    // Your own shots are drawn in the present, like your kart. Everyone else's in the past, like theirs.
    const l = snaps[snaps.length - 1], l0 = snaps[snaps.length - 2], out: BoltView[] = [];
    if (this.ghost && l.bolts.some((q) => q.by === this.me && !this.ghost!.seen.has(q.id))) this.ghost = null;
    if (this.ghost) out.push(this.ghost);
    for (const q of l.bolts) if (q.by === this.me) {
      const p = l0?.bolts.find((r) => r.id === q.id), e = clamp(this.time + alpha * TICK - l.time, 0, 0.25) / Math.max(0.01, l.time - (l0?.time ?? 0));
      out.push({ k: q.k, x: q.x + (p ? (q.x - p.x) * e : 0), y: q.y + (p ? (q.y - p.y) * e : 0) });
    }
    for (const q of a.bolts) if (q.by !== this.me) { const z = b?.bolts.find((r) => r.id === q.id); if (z || !b) out.push({ k: q.k, x: z ? q.x + (z.x - q.x) * f : q.x, y: z ? q.y + (z.y - q.y) * f : q.y }); }
    this.bolts = out;
  }
}
