import { COURSES, DRIVERS, ITEMS, courseInfo, isCourse, isDriver, isKart, shortName, type CourseId, type DriverId, type KartId } from '../shared/data';
import { isAuto } from '../shared/kart';
import {
  cleanName, decodeState, encodeSnapshot, PROTOCOL, SNAP_EVERY,
  type ClientMsg, type FatalCode, type Phase, type RaceInfo, type ResultInfo, type RoomInfo, type ServerMsg,
} from '../shared/protocol';
import { cleanConfig, DEFAULT_CONFIG, fillSeats, GP_RACES, MAX_PLAYERS, startLabel, type RoomConfig, type Seat, type StandingRow } from '../shared/rules';
import { RoomSim } from '../shared/sim';

export const VOTE_MS = 15_000;
/** How long the final leaderboard stays up before everyone goes back to the room. */
export const FINAL_MS = 30_000;
const LEAD = 4.5; // seconds from the race message to GO
const SILENT_MS = 3000; // a racer this quiet has probably lost their connection

/** What a room needs from wherever it is hosted. C is one connection. */
export interface RoomHost<C> {
  send(c: C, data: string | ArrayBuffer): void;
  close(c: C, code: number, why: string): void;
  now(): number;
  random(): number;
  /** Start or stop calling tick() about 60 times a second. */
  setLoop(on: boolean): void;
  /** Call timer() once after this many ms, or never. */
  setTimer(ms: number | null): void;
  /** True when nobody is left, so the room can be deleted later. */
  empty(on: boolean): void;
  testHooks: boolean;
}

interface Member<C> {
  id: number; tok: string; name: string; driver: DriverId; kart: KartId; ready: boolean; ping: number;
  conn: C | null; away: boolean; silent: boolean; seat: number; last: number; racer: boolean;
}
/** last is the place in the latest race, to settle ties. */
interface Score extends Omit<StandingRow, 'member'> { last: number }
interface Past { driver: DriverId; kart: KartId }

export class Room<C> {
  phase: Phase = 'lobby';
  cfg: RoomConfig = { ...DEFAULT_CONFIG };
  /** In the order they joined, so the first one left is the next host. */
  members: Member<C>[] = [];
  sim: RoomSim | null = null;
  private host = 0;
  private nextId = 1;
  private races = 0;
  private votes = new Map<number, CourseId>();
  private voteEnd = 0;
  private course: CourseId | null = null;
  private results: ResultInfo[] | null = null;
  /** Points in this GP. People are filed under their token, so a refresh keeps them, and CPUs under their driver. */
  private scores = new Map<string, Score>();
  /** The CPUs in this GP, so the same ones come back every race. */
  private cpus: Seat[] = [];
  private finalEnd = 0;
  /** Seats of people who pressed Leave during this race, so the result still counts as theirs. */
  private leftSeats = new Map<number, string>();
  /** What people who left were driving. */
  private past = new Map<string, Past>();
  private goAt = 0;
  private pausedAt = 0;
  private looping = false;

  constructor(readonly code: string, private readonly io: RoomHost<C>) {}

  // ---- talking to people

  private send(m: Member<C>, msg: ServerMsg) { if (m.conn !== null) this.io.send(m.conn, JSON.stringify(msg)); }
  private all(msg: ServerMsg) { const s = JSON.stringify(msg); for (const m of this.members) if (m.conn !== null) this.io.send(m.conn, s); }
  private toast(m: Member<C>, msg: string) { this.send(m, { t: 'toast', msg }); }
  private toastAll(msg: string) { this.all({ t: 'toast', msg }); }
  private fatal(c: C, code: FatalCode, msg: string) { this.io.send(c, JSON.stringify({ t: 'fatal', code, msg } satisfies ServerMsg)); this.io.close(c, 4000, code); }
  private changed() { this.all({ t: 'room', r: this.info() }); }
  private byConn(c: C) { return this.members.find((m) => m.conn === c); }
  private get present() { return this.members.filter((m) => m.conn !== null); }

  info(): RoomInfo {
    return {
      code: this.code, phase: this.phase, host: this.host, cfg: this.cfg, races: this.races, course: this.course, results: this.results,
      members: this.members.map((m) => ({ id: m.id, name: m.name, driver: m.driver, kart: m.kart, ready: m.ready, ping: m.ping, here: m.conn !== null && !m.away, points: this.scores.get(m.tok)?.points ?? 0, racing: m.seat >= 0 })),
      vote: this.phase === 'vote' ? { endsAt: this.voteEnd, votes: Object.fromEntries(this.votes) } : null,
      final: this.phase === 'final' ? { rows: this.standings(), endsAt: this.finalEnd } : null,
    };
  }

  message(c: C, data: string | ArrayBuffer) {
    if (typeof data !== 'string') { this.state(c, data); return; }
    let msg: ClientMsg;
    try { msg = JSON.parse(data) as ClientMsg; } catch { return; }
    if (!msg || typeof msg !== 'object') return;
    if (msg.t === 'hi') { this.hello(c, msg); return; }
    const m = this.byConn(c);
    if (!m) return;
    m.last = this.io.now();
    switch (msg.t) {
      case 'pick': this.pick(m, msg.driver, msg.kart); break;
      case 'ready': m.ready = !!msg.on; this.changed(); break;
      case 'ping': {
        m.ping = Math.max(0, Math.min(9999, Math.round(Number(msg.rtt) || 0)));
        this.send(m, { t: 'pong', c: Number(msg.c) || 0, s: this.io.now(), pings: Object.fromEntries(this.members.map((q) => [q.id, q.ping])) });
        break;
      }
      case 'away': this.away(m, !!msg.on); break;
      case 'leave': this.remove(m); this.io.close(c, 1000, 'left'); break;
      case 'vote':
        if (this.phase === 'vote' && isCourse(msg.course)) {
          this.votes.set(m.id, msg.course);
          const waiting = this.present.some((q) => !q.away && !this.votes.has(q.id)), soon = this.io.now() + 2000;
          if (!waiting && soon < this.voteEnd) { this.voteEnd = soon; this.io.setTimer(2000); }
          this.changed();
        }
        break;
      case 'test': if (this.io.testHooks && this.sim && m.seat >= 0 && ITEMS.some((i) => i.id === msg.give)) this.sim.give(this.sim.karts[m.seat], msg.give); break;
      case 'cfg': case 'start': case 'course': case 'next': case 'room': this.hostOnly(m, msg); break;
    }
  }

  private hostOnly(m: Member<C>, msg: Extract<ClientMsg, { t: 'cfg' | 'start' | 'course' | 'next' | 'room' }>) {
    if (m.id !== this.host) { this.toast(m, 'Only the host can do that.'); return; }
    switch (msg.t) {
      case 'cfg':
        if (this.phase !== 'lobby') { this.toast(m, 'Settings are locked until everyone is back in the room.'); return; }
        this.cfg = cleanConfig(this.cfg, msg.c); this.changed(); break;
      case 'start': if (this.phase === 'lobby') { this.newGp(); this.startVote(m); } break;
      case 'next': if (this.phase === 'results') this.startVote(m); break;
      case 'course': if (this.phase === 'vote' && isCourse(msg.course)) this.beginRace(msg.course); break;
      case 'room':
        if (this.phase === 'results' || this.phase === 'vote' || this.phase === 'final') this.toLobby();
        break;
    }
  }

  // ---- coming and going

  private hello(c: C, msg: Extract<ClientMsg, { t: 'hi' }>) {
    if (msg.v !== PROTOCOL) { this.fatal(c, 'version', 'The game was updated. Refresh the page to get the new version.'); return; }
    if (this.byConn(c)) return;
    let m = typeof msg.tok === 'string' ? this.members.find((q) => q.tok === msg.tok) : undefined;
    if (m) {
      if (m.conn !== null) { const old = m.conn; m.conn = null; this.fatal(old, 'elsewhere', 'You opened this room somewhere else.'); }
      m.conn = c;
    } else {
      if (this.members.length >= MAX_PLAYERS) { this.fatal(c, 'full', `Room ${this.code} is full. It holds ${MAX_PLAYERS} people.`); return; }
      const past = typeof msg.tok === 'string' ? this.past.get(msg.tok) : undefined, free = this.freeDrivers();
      const want = [msg.driver, past?.driver].find((d) => isDriver(d) && free.includes(d)) ?? free[0];
      m = {
        id: this.nextId++, tok: past ? msg.tok! : crypto.randomUUID(), name: cleanName(msg.name), driver: want!, kart: isKart(msg.kart) ? msg.kart : past?.kart ?? (want as KartId),
        ready: false, ping: 0, conn: c, away: false, silent: false, seat: -1, last: 0, racer: false,
      };
      if (past) this.past.delete(m.tok);
      this.members.push(m);
    }
    m.last = this.io.now(); m.away = false; m.silent = false;
    this.fixHost();
    this.io.empty(false);
    this.send(m, { t: 'hi', id: m.id, tok: m.tok, now: this.io.now() });
    if (this.phase === 'race' && this.sim) {
      this.resume();
      this.send(m, { t: 'race', r: this.raceInfo(m) }); // before rejoining, so they hear about being put back
      if (m.seat >= 0) { this.sim.rejoin(m.seat); this.flushEvents(); }
    }
    this.changed();
  }

  disconnect(c: C) {
    const m = this.byConn(c);
    if (!m) return;
    // Mid-race the seat is kept for them. Any other time, leaving frees up the driver.
    if (this.phase === 'race' && this.sim && m.seat >= 0) {
      m.conn = null;
      this.sim.drop(m.seat);
      this.flushEvents();
      this.left();
    } else this.remove(m);
  }

  private remove(m: Member<C>) {
    if (this.sim && m.seat >= 0) { this.leftSeats.set(m.seat, m.tok); this.sim.drop(m.seat); this.flushEvents(); }
    this.members = this.members.filter((q) => q !== m);
    this.votes.delete(m.id);
    this.past.set(m.tok, { driver: m.driver, kart: m.kart });
    if (this.past.size > 40) this.past.delete(this.past.keys().next().value!);
    this.left();
  }

  private left() {
    this.fixHost();
    if (!this.present.length) {
      // Nobody here: stop everything. A race waits where it is in case someone comes straight back.
      this.setLoop(false);
      this.pausedAt ||= this.io.now();
      if (this.phase === 'vote') this.cancelVote();
      this.io.empty(true);
      return;
    }
    if (this.phase === 'vote' && !this.canStart().ok) { this.cancelVote(); this.toastAll('Not enough players left to start.'); }
    this.changed();
  }

  private fixHost() {
    if (this.present.some((m) => m.id === this.host)) return;
    const next = this.present[0], had = this.host;
    if (!next) return; // whoever comes in first gets it
    this.host = next.id;
    if (had && this.present.length > 1) this.toastAll(`${next.name} is the host now.`); else if (had) this.toast(next, 'You are the host now.');
  }

  private away(m: Member<C>, on: boolean) {
    if (m.away === on) return;
    m.away = on;
    if (this.sim && m.seat >= 0) { if (on) this.sim.drop(m.seat); else this.sim.rejoin(m.seat); this.flushEvents(); }
    this.changed();
  }

  // ---- drivers

  private freeDrivers(but?: Member<C>): DriverId[] {
    const taken = new Set(this.members.filter((m) => m !== but).map((m) => m.driver));
    return DRIVERS.map((d) => d.id).filter((d) => !taken.has(d));
  }
  private pick(m: Member<C>, driver: unknown, kart: unknown) {
    if (isKart(kart)) m.kart = kart;
    if (isDriver(driver) && driver !== m.driver) {
      const owner = this.members.find((q) => q !== m && q.driver === driver);
      if (owner) this.toast(m, `${owner.name} already has ${shortName(driver)}. You are still ${shortName(m.driver)}.`);
      else m.driver = driver;
    }
    this.changed();
  }

  // ---- vote

  /** Forgets the points, ready for a new GP. */
  private newGp() { this.races = 0; this.scores.clear(); this.cpus = []; this.results = null; this.course = null; }
  private toLobby() { this.phase = 'lobby'; this.votes.clear(); this.io.setTimer(null); this.newGp(); this.changed(); }
  /** Between races this goes back to the last results, so the GP isn't lost because somebody refreshed. */
  private cancelVote() { this.phase = this.races ? 'results' : 'lobby'; this.votes.clear(); this.io.setTimer(null); }

  private canStart() { return startLabel(this.present.length, this.cfg); }
  private startVote(m: Member<C>) {
    const s = this.canStart();
    if (!s.ok) { this.toast(m, s.why); return; }
    this.phase = 'vote'; this.votes.clear();
    this.voteEnd = this.io.now() + VOTE_MS;
    this.io.setTimer(VOTE_MS);
    this.changed();
  }
  /** The vote ran out, or the leaderboard has been up long enough. Ties, and no votes at all, are settled at random. */
  timer() {
    if (this.phase === 'final') { this.toLobby(); return; }
    if (this.phase !== 'vote') return;
    const count = new Map<CourseId, number>(COURSES.map((c) => [c.id, 0]));
    for (const v of this.votes.values()) count.set(v, count.get(v)! + 1);
    const top = Math.max(...count.values()), tied = [...count].filter(([, n]) => n === top).map(([c]) => c);
    this.beginRace(tied[Math.floor(this.io.random() * tied.length)]);
  }

  // ---- race

  private beginRace(course: CourseId) {
    this.io.setTimer(null);
    const people = this.present, rnd = () => this.io.random();
    const seated = people.map((m, i): Seat => { m.seat = i; m.silent = false; m.last = this.io.now(); return { driver: m.driver, kart: m.kart, name: m.name, human: true }; });
    const seats = fillSeats(seated, this.freeDrivers(), this.cfg, rnd, this.cpus);
    // CPUs who sit one out because more people joined can still come back later.
    for (const s of seats) if (!s.human && !this.cpus.some((c) => c.driver === s.driver)) this.cpus.push(s);
    this.phase = 'race'; this.course = course; this.results = null; this.votes.clear(); this.leftSeats.clear(); this.pausedAt = 0;
    this.sim = new RoomSim({ course, laps: this.cfg.laps === 'course' ? courseInfo(course).laps : this.cfg.laps, cfg: this.cfg, seats, seed: Math.floor(rnd() * 2 ** 32), lead: LEAD });
    this.goAt = this.io.now() + LEAD * 1000;
    for (const m of people) { this.sim.setControl(m.seat, 'net'); if (m.away) this.sim.drop(m.seat); }
    this.changed();
    for (const m of people) this.send(m, { t: 'race', r: this.raceInfo(m) });
    this.flushEvents();
    this.setLoop(true);
  }

  private raceInfo(m: Member<C>): RaceInfo {
    const s = this.sim!;
    return { course: s.setup.course, laps: s.laps, equal: s.equal, banned: s.setup.cfg.banned, seat: m.seat, goAt: this.goAt, seats: s.karts.map((k) => ({ driver: k.driver, kart: k.kart, name: k.name, human: k.human, here: k.here })) };
  }

  private setLoop(on: boolean) { if (on !== this.looping) { this.looping = on; this.io.setLoop(on); } }
  /** Picks up a race that stopped because everyone had gone. */
  private resume() {
    if (this.pausedAt) { this.goAt += this.io.now() - this.pausedAt; this.pausedAt = 0; }
    this.setLoop(true);
  }

  private state(c: C, buf: ArrayBuffer) {
    const m = this.byConn(c);
    if (!m) return;
    m.last = this.io.now();
    if (this.phase !== 'race' || !this.sim || m.seat < 0) return;
    if (m.silent && !m.away) { m.silent = false; this.sim.rejoin(m.seat); this.flushEvents(); }
    const s = decodeState(buf);
    if (!s || m.away) return;
    this.sim.netState(m.seat, s);
    const k = this.sim.karts[m.seat];
    if (s.useN && s.useN !== k.ack) this.sim.use(m.seat, s.useD, s.useN);
  }

  private flushEvents() { const l = this.sim?.drain(); if (l?.length) this.all({ t: 'ev', l }); }

  tick() {
    const { sim } = this;
    if (this.phase !== 'race' || !sim || !this.looping) return;
    const now = this.io.now(), due = Math.floor(((now - this.goAt) / 1000 + LEAD) * 60);
    for (const m of this.members) if (m.seat >= 0 && m.conn !== null && !m.away && !m.silent && now - m.last > SILENT_MS && now > this.goAt) { m.silent = true; sim.drop(m.seat); }
    let snap = false;
    for (let n = 0; sim.tick < due && n < 90 && !sim.over; n++) { sim.step(); if (sim.tick % SNAP_EVERY === 0) snap = true; }
    this.flushEvents();
    if (snap) { const b = encodeSnapshot(sim, (i) => isAuto(sim.karts[i])); for (const m of this.members) if (m.conn !== null) this.io.send(m.conn, b); }
    if (sim.over) this.endRace();
  }

  /** Most points first. Ties go to whoever won more races, then whoever did better in the last one. */
  private standings(): StandingRow[] {
    return [...this.scores].sort(([, a], [, b]) => b.points - a.points || b.wins - a.wins || a.last - b.last)
      .map(([key, { last: _, ...s }]) => ({ ...s, member: this.members.find((m) => m.tok === key)?.id ?? 0 }));
  }

  private endRace() {
    const sim = this.sim!;
    this.setLoop(false);
    this.races++;
    for (const s of this.scores.values()) s.last = Infinity;
    this.results = sim.results().map((r, i) => {
      const m = this.members.find((q) => q.seat === r.seat), key = m?.tok ?? this.leftSeats.get(r.seat) ?? 'cpu:' + r.driver, was = this.scores.get(key);
      const s: Score = { name: r.name, driver: r.driver, kart: r.kart, human: r.human, points: (was?.points ?? 0) + r.points, wins: (was?.wins ?? 0) + (i === 0 ? 1 : 0), last: i };
      this.scores.set(key, s);
      return { ...r, member: m?.id ?? 0, total: s.points };
    });
    this.sim = null;
    if (this.races >= GP_RACES) { this.phase = 'final'; this.finalEnd = this.io.now() + FINAL_MS; this.io.setTimer(FINAL_MS); } else this.phase = 'results';
    for (const m of [...this.members]) {
      m.seat = -1; m.ready = false; m.silent = false;
      if (m.conn === null) { this.past.set(m.tok, { driver: m.driver, kart: m.kart }); this.members = this.members.filter((q) => q !== m); }
    }
    this.changed();
  }
}
