import type { DriverId } from './data';
import type { Rng } from './rng';
import { fillSeats, GP_RACES, type ResultRow, type RoomConfig, type Seat, type StandingRow } from './rules';

/** last is the place in the latest race, to settle ties. */
export interface Score extends Omit<StandingRow, 'member'> { last: number }

/** The points and the CPUs of one GP. Rooms and solo both use it. */
export class Gp {
  /** Races finished. */
  races = 0;
  scores = new Map<string, Score>();
  /** So the same CPUs come back every race. */
  private cpus: Seat[] = [];

  get over() { return this.races >= GP_RACES; }

  seats(people: Seat[], free: DriverId[], cfg: RoomConfig, rng: Rng): Seat[] {
    const seats = fillSeats(people, free, cfg, rng, this.cpus);
    // CPUs who sit one out because more people joined can still come back later.
    for (const s of seats) if (!s.human && !this.cpus.some((c) => c.driver === s.driver)) this.cpus.push(s);
    return seats;
  }

  /** Counts a finished race. person gives the name a human's points are filed under. Returns the results with GP totals. */
  add(results: ResultRow[], person: (r: ResultRow) => string | undefined): (ResultRow & { total: number })[] {
    this.races++;
    for (const s of this.scores.values()) s.last = Infinity;
    return results.map((r, i) => {
      const key = person(r) ?? 'cpu:' + r.driver, was = this.scores.get(key);
      const s: Score = { name: r.name, driver: r.driver, kart: r.kart, human: r.human, points: (was?.points ?? 0) + r.points, wins: (was?.wins ?? 0) + (i === 0 ? 1 : 0), last: i };
      this.scores.set(key, s);
      return { ...r, total: s.points };
    });
  }

  /** Most points first. Ties go to whoever won more races, then whoever did better in the last one. */
  standings(member: (key: string) => number): StandingRow[] {
    return [...this.scores].sort(([, a], [, b]) => b.points - a.points || b.wins - a.wins || a.last - b.last)
      .map(([key, { last: _, ...s }]) => ({ ...s, member: member(key) }));
  }
}
