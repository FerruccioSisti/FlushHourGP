import { COURSES, type CourseId, type CourseInfo, courseInfo } from './data';

export interface Pad { i: number; o: number }
export interface BoxSpot { x: number; y: number; i: number; o: number }
export interface Track {
  id: CourseId;
  info: CourseInfo;
  pts: [number, number][];
  dir: number[];
  N: number;
  length: number;
  step: number;
  pads: Pad[];
  boxes: BoxSpot[];
}
export interface Placed { x: number; y: number; off: number; prog: number }

/** Checkpoints per lap. Laps only count when they are passed in order. */
export const CHECKPOINTS = 8;
/** The start line sits this many nodes into the track. */
export const LINE = 8;

export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const mod = (i: number, n: number) => ((i % n) + n) % n;

const cache = new Map<CourseId, Track>();

export function getTrack(id: CourseId): Track {
  let t = cache.get(id);
  if (!t) cache.set(id, (t = buildTrack(courseInfo(id))));
  return t;
}

function buildTrack(info: CourseInfo): Track {
  // Closed Catmull-Rom curve, resampled to about 16 units per node.
  const P = info.points, n = P.length, raw: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = P[(i + n - 1) % n], b = P[i], d = P[(i + 1) % n], e = P[(i + 2) % n];
    for (let j = 0; j < 40; j++) {
      const t = j / 40, t2 = t * t, t3 = t2 * t;
      const f = (k: 0 | 1) => 0.5 * (2 * b[k] + (d[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * d[k] - e[k]) * t2 + (3 * b[k] - a[k] - 3 * d[k] + e[k]) * t3);
      raw.push([f(0), f(1)]);
    }
  }
  let L = 0;
  const cum = [0];
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i], b = raw[(i + 1) % raw.length];
    L += Math.hypot(b[0] - a[0], b[1] - a[1]);
    cum.push(L);
  }
  const N = Math.round(L / 16), pts: [number, number][] = [];
  let k = 0;
  for (let i = 0; i < N; i++) {
    const s = (i * L) / N;
    while (cum[k + 1] < s) k++;
    const u = (s - cum[k]) / (cum[k + 1] - cum[k]), a = raw[k], b = raw[(k + 1) % raw.length];
    pts.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
  }
  const dir = pts.map((_, i) => {
    const a = pts[(i + N - 2) % N], b = pts[(i + 2) % N];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  const pads = [0.2, 0.47, 0.74].map((f, i) => ({ i: Math.round(f * N), o: [-28, 30, 0][i] }));
  const boxes: BoxSpot[] = [];
  for (const f of info.id === 'round' ? [0.12, 0.4, 0.7] : [0.1, 0.33, 0.58, 0.84])
    for (const q of [-48, -16, 16, 48]) {
      const i = Math.round(f * N), p = pts[i], a = dir[i];
      boxes.push({ x: p[0] - Math.sin(a) * q, y: p[1] + Math.cos(a) * q, i, o: q });
    }
  return { id: info.id, info, pts, dir, N, length: L, step: L / N, pads, boxes };
}

/** Puts something at track position i, sideways offset o. Returns the track direction there. */
export function place(t: Track, k: { x: number; y: number }, i: number, o: number): number {
  const f = i - Math.floor(i), j = mod(Math.floor(i), t.N), p = t.pts[j], q = t.pts[(j + 1) % t.N], a = t.dir[j];
  k.x = p[0] + (q[0] - p[0]) * f - Math.sin(a) * o;
  k.y = p[1] + (q[1] - p[1]) * f + Math.cos(a) * o;
  return a;
}

/** Works out progress and offset from a world position, looking near the last known progress. */
export function near(t: Track, k: Placed, span = 14): number {
  const g = Math.floor(k.prog);
  let best = 1e9, bi = g;
  for (let d = -span; d <= span; d++) {
    const p = t.pts[mod(g + d, t.N)], q = (p[0] - k.x) ** 2 + (p[1] - k.y) ** 2;
    if (q < best) { best = q; bi = g + d; }
  }
  const j = mod(bi, t.N), p = t.pts[j], a = t.dir[j];
  k.off = -(k.x - p[0]) * Math.sin(a) + (k.y - p[1]) * Math.cos(a);
  k.prog = bi + ((k.x - p[0]) * Math.cos(a) + (k.y - p[1]) * Math.sin(a)) / t.step;
  return a;
}

export const dirAt = (t: Track, prog: number) => t.dir[mod(Math.floor(prog), t.N)];
export const checkpointAt = (t: Track, prog: number) => Math.floor(((prog - LINE) * CHECKPOINTS) / t.N);
export const COURSE_IDS = COURSES.map((c) => c.id);
