import { HALF, type CourseId } from '../shared/data';
import { getTrack, type Track } from '../shared/track';
import { canvas, INK, type Ctx } from './assets';

/** Height of the sky, and the size of the painted floor (half world scale). */
export const HZ = 74;
const TEX = 1024;

interface Zone { sign?: string; g: [string, string]; props: string[]; tiles?: boolean; planks?: boolean; turf?: boolean; specks?: boolean }
interface Look { zones: Zone[]; zone: (x: number, y: number) => number; road: [string, string]; kerb: [string, string]; sky: [string, string, string]; fog: [number, number, number]; dim: number }

export interface Prop { s: string; x: number; y: number; k: number; bob?: boolean; over?: boolean }
export interface Scene { track: Track; look: Look; floor: HTMLCanvasElement; tex: Uint32Array; sky: HTMLCanvasElement; props: Prop[] }

const LOOKS: Record<CourseId, Look> = {
  jackson: { zones: [{ g: ['#26352b', '#2c3d31'], props: ['tree_night'] }], zone: () => 0, road: ['#4a4756', '#524f60'], kerb: ['#8c8378', '#b98a3a'], sky: ['#0d0e17', '#191a2b', '#2a2833'], fog: [20, 20, 32], dim: 0.86 },
  gym: {
    zones: [
      { sign: 'desk', g: ['#cfc6b8', '#d9d1c4'], props: ['plant'] },
      { sign: 'chg', g: ['#dfeaf0', '#cfdde6'], props: ['locker'] },
      { sign: 'pool', g: ['#e2eef2', '#d3e3ea'], props: ['flamingo', 'plant'], tiles: true },
      { sign: 'sauna', g: ['#b98350', '#ad7845'], props: ['sauna'], planks: true },
      { sign: 'mach', g: ['#5b586c', '#55526a'], props: ['bench_press', 'rack'] },
      { sign: 'free', g: ['#2d2b36', '#33313d'], props: ['rack', 'bench_press'], specks: true },
      { sign: 'cardio', g: ['#3c5f86', '#42668f'], props: ['treadmill'] },
      { sign: 'office', g: ['#8a5a6a', '#926271'], props: ['moedesk', 'plant'] },
    ],
    zone: (x, y) => [[5, 4, 3], [6, 2, 2], [7, 0, 1]][Math.min(2, Math.max(0, Math.floor(y / 683)))][Math.min(2, Math.max(0, Math.floor(x / 683)))],
    road: ['#c4544a', '#cb5f55'], kerb: ['#ffffff', '#3a3658'], sky: ['#d8dde8', '#e6eaf2', '#c3cad8'], fog: [205, 212, 224], dim: 1,
  },
  cards: { zones: [{ g: ['#3a2f5c', '#403464'], props: ['cardstack', 'd20', 'games', 'meeple', 'booster', 'cardtable', 'moecard'] }], zone: () => 0, road: ['#e9dcb8', '#dccda4'], kerb: ['#17121f', '#f5c542'], sky: ['#4a3527', '#5b4231', '#3a2a20'], fog: [58, 44, 60], dim: 1 },
  bank: {
    zones: [
      { sign: 'bay', g: ['#a9a7b0', '#b2b0b9'], props: ['tower', 'streetcar', 'planter'] },
      { sign: 'lobby', g: ['#ddcfb2', '#d3c4a5'], props: ['turnstile', 'planter'] },
      { sign: 'sky', g: ['#5f9a55', '#68a45d'], props: ['planter', 'tree_day'], turf: true },
      { sign: 'vaultz', g: ['#6e4a1c', '#7a5422'], props: ['gold_pile'] },
    ],
    zone: (x, y) => (y > 1300 ? 0 : y < 700 ? 2 : x > 1000 ? 1 : 3),
    road: ['#5a5866', '#62606f'], kerb: ['#ffffff', '#8a1f33'], sky: ['#f0a878', '#f6c79a', '#fbe0bd'], fog: [232, 196, 170], dim: 1,
  },
  round: { zones: [{ g: ['#6aa653', '#72af5b'], props: ['house', 'tree_day', 'tree_day', 'rsign'] }], zone: () => 0, road: ['#55535f', '#5b5966'], kerb: ['#dfe1e8', '#dfe1e8'], sky: ['#6fbfec', '#a0d8f5', '#dff3fb'], fog: [205, 230, 240], dim: 1 },
};

/** The demo's own generator, so the scenery lands in the same places. */
const demoRandom = (s: number) => () => (s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) | 0, ((s ^ (s >>> 13)) >>> 0) / 4294967296);

const cache = new Map<CourseId, Scene>();
export function getScene(id: CourseId): Scene {
  let s = cache.get(id);
  if (!s) cache.set(id, (s = build(id)));
  return s;
}

function disc(x: Ctx, X: number, Y: number, r: number, f: string) { x.fillStyle = f; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); }

function build(id: CourseId): Scene {
  const track = getTrack(id), look = LOOKS[id], { pts, dir, N } = track, r = demoRandom(id.length * 77);
  const floor = document.createElement('canvas');
  floor.width = floor.height = TEX;
  const x = floor.getContext('2d', { willReadFrequently: true })!;
  const zoneAt = (X: number, Y: number) => look.zones[look.zone(X, Y)];
  const rect = (X: number, Y: number, w: number, h: number, f: string) => { x.fillStyle = f; x.fillRect(X / 2, Y / 2, w / 2, h / 2); };

  // ---- ground
  for (let i = 0; i < 64; i++) for (let j = 0; j < 64; j++) {
    const z = zoneAt(i * 32 + 16, j * 32 + 16);
    x.fillStyle = z.planks ? z.g[j & 1] : z.g[(i + j) & 1];
    x.fillRect(i * 16, j * 16, 16, 16);
    x.fillStyle = 'rgba(0,0,0,.1)';
    if (z.planks) { x.fillRect(i * 16, j * 16, 16, 1); x.fillRect(i * 16, j * 16 + 8, 16, 1); }
    else if (z.tiles) { x.fillRect(i * 16, j * 16, 16, 1); x.fillRect(i * 16, j * 16, 1, 16); }
  }
  if (id === 'jackson' || id === 'round' || id === 'gym') for (let i = 0; i < 5000; i++) {
    const X = (r() * 512) << 1, Y = (r() * 512) << 1, z = zoneAt(X * 2, Y * 2);
    if (z.tiles || z.planks || (id === 'gym' && !z.specks)) continue;
    x.fillStyle = z.specks ? (r() < 0.5 ? '#8d8ba0' : '#c4544a') : z.g[(r() * 2) | 0];
    x.globalAlpha = 0.8;
    x.fillRect(X, Y, z.specks ? 2 : 4, 2);
  }
  x.globalAlpha = 1;

  if (id === 'gym') {
    const [X, Y, w, h] = [760, 790, 520, 480];
    rect(X - 14, Y - 14, w + 28, h + 28, '#ffffff'); rect(X, Y, w, h, '#35b3dd');
    for (let i = 1; i < w / 60; i++) for (let q = 0; q < h; q += 24) rect(X + i * 60 - 3, Y + q, 6, 14, (q / 24) & 1 ? '#ffffff' : '#c4263c');
    for (let i = 0; i < (w * h) / 2600; i++) rect(X + r() * (w - 30), Y + r() * h, 22, 4, '#9fe4f7');
    disc(x, 955, 600, 44, '#fff'); disc(x, 955, 600, 37, '#4fd0e8');
    x.fillStyle = '#d8f8ff';
    for (let i = 0; i < 40; i++) x.fillRect((930 + r() * 50) | 0, (576 + r() * 48) | 0, 2, 2);
    for (const [a, b, c, d] of [[678, 0, 10, 683], [1361, 0, 10, 683], [678, 1366, 10, 682], [1361, 1366, 10, 682], [0, 678, 2048, 10], [0, 1361, 683, 10], [1366, 1361, 682, 10], [678, 683, 10, 683]]) rect(a, b, c, d, '#2a2736');
  }
  if (id === 'cards') for (let i = 0; i < 46; i++) {
    x.save(); x.translate(r() * 1024, r() * 1024); x.rotate(r() * 6.3);
    const back = r() < 0.55;
    x.fillStyle = INK; x.fillRect(-22, -31, 44, 62);
    x.fillStyle = back ? '#f5c542' : '#f2e3b8'; x.fillRect(-20, -29, 40, 58);
    x.fillStyle = back ? '#4a2a7a' : ['#c4544a', '#3f7fb0', '#4f9a5a', '#b9862a'][(r() * 4) | 0]; x.fillRect(-16, -25, 32, back ? 50 : 28);
    if (back) { x.fillStyle = '#ffe99a'; x.beginPath(); x.moveTo(0, -16); for (const [a, b] of [[4, -4], [12, 0], [4, 4], [0, 16], [-4, 4], [-12, 0], [-4, -4]]) x.lineTo(a, b); x.fill(); }
    else { disc(x, 0, -11, 8, INK); x.fillStyle = '#8a7a5a'; for (let q = 0; q < 3; q++) x.fillRect(-14, 10 + q * 6, 28, 2); }
    x.restore();
  }
  if (id === 'bank') {
    for (let X = 1010; X < 2048; X += 64) for (let Y = 710; Y < 1296; Y += 64) {
      x.fillStyle = '#c0ae8a';
      x.beginPath(); x.moveTo((X + 32) / 2, Y / 2); x.lineTo((X + 64) / 2, (Y + 32) / 2); x.lineTo((X + 32) / 2, (Y + 64) / 2); x.lineTo(X / 2, (Y + 32) / 2); x.closePath(); x.stroke();
      if ((((X + Y) / 64) | 0) & 1) { x.globalAlpha = 0.35; x.fill(); x.globalAlpha = 1; }
    }
    for (const Y of [440, 520]) {
      rect(0, Y - 30, 2048, 60, '#6b6270');
      for (let X = 0; X < 2048; X += 30) rect(X, Y - 24, 12, 48, '#4a3a34');
      rect(0, Y - 17, 2048, 6, '#c8ccd8'); rect(0, Y + 11, 2048, 6, '#c8ccd8');
    }
    rect(0, 1700, 2048, 6, '#7b7986');
    for (const Y of [1560, 1580]) rect(0, Y, 2048, 5, '#7d7b88');
    rect(0, 1290, 2048, 14, '#8a1f33'); rect(0, 690, 2048, 14, '#ffffff'); rect(990, 704, 14, 590, '#f5c542');
  }
  if (id === 'round') {
    for (const [a, b, e, f] of [[1500, 694, 1500, 0], [1500, 1354, 1500, 2048], [1830, 1024, 2048, 1024], [560, 664, 560, 0], [560, 1384, 560, 2048], [200, 1024, 0, 1024]]) {
      x.strokeStyle = '#55535f'; x.lineWidth = 66;
      x.beginPath(); x.moveTo(a / 2, b / 2); x.lineTo(e / 2, f / 2); x.stroke();
      x.setLineDash([10, 14]); x.strokeStyle = '#ffd23c'; x.lineWidth = 2; x.stroke(); x.setLineDash([]);
    }
    for (const [X, Y, q] of [[1500, 1024, 215], [560, 1024, 245]]) for (const [k, f] of [[1, '#4f8f42'], [0.7, '#5fa34f'], [0.42, '#c4263c'], [0.34, '#ffd23c'], [0.24, '#4f8f42'], [0.12, '#c8ccd8']] as [number, string][]) disc(x, X / 2, Y / 2, (q * k) / 2, f);
  }
  x.lineJoin = x.lineCap = 'round';
  if (id === 'jackson') {
    for (const [a, b] of [[128, '#3d5a44'], [112, '#b04a5f'], [104, '#3d5a44'], [84, '#6b6675'], [58, '#8c8378'], [50, '#2b5f8f'], [22, '#8fd0ee'], [12, '#d8f3ff']] as [number, string][]) disc(x, 512, 480, a * 0.8, b);
    for (let i = 0; i < 300; i++) { x.fillStyle = ['#b98a3a', '#8a5a2a', '#d2a24a'][(r() * 3) | 0]; x.fillRect((r() * 1024) | 0, (r() * 1024) | 0, 3, 2); }
  }

  // ---- road
  const loop = (w: number, color: string, dash: number[] = []) => {
    x.lineWidth = w; x.strokeStyle = color; x.setLineDash(dash);
    x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0] / 2, p[1] / 2) : x.moveTo(p[0] / 2, p[1] / 2))); x.closePath(); x.stroke(); x.setLineDash([]);
  };
  x.lineCap = 'butt';
  loop(HALF + 10, look.kerb[0]); loop(HALF + 10, look.kerb[1], [14, 14]);
  loop(HALF, look.road[0]); loop(HALF, look.road[1], [24, 24]);
  if (id !== 'cards') loop(id === 'round' ? 3 : 2, '#d8d4c4', [10, 18]);
  const at = (i: number, f: () => void) => { const p = pts[i % N]; x.save(); x.translate(p[0] / 2, p[1] / 2); x.rotate(dir[i % N]); f(); x.restore(); };
  if (id === 'cards') for (let i = 0; i < N; i += 3) at(i, () => {
    x.fillStyle = ['#e8837a', '#8fc7e8', '#f2d56b', '#93cf8a', '#c9a0e0'][((i / 3) | 0) % 5]; x.fillRect(-10, -HALF / 2 + 4, 20, HALF - 8);
    x.fillStyle = '#fff6dc'; x.fillRect(-12, -HALF / 2 + 4, 2, HALF - 8);
  });
  at(6, () => { for (let i = 0; i < 3; i++) for (let j = -6; j < 6; j++) { x.fillStyle = (i + j) & 1 ? INK : '#fff'; x.fillRect(i * 6, j * 6.4, 6, 6.5); } });
  for (const q of track.pads) at(q.i, () => {
    x.fillStyle = '#1f6fc4'; x.fillRect(0, q.o / 2 - 11, 34, 22);
    x.fillStyle = '#d8f6ff';
    for (let k = 0; k < 3; k++) { x.beginPath(); x.moveTo(k * 11 + 2, q.o / 2 - 9); x.lineTo(k * 11 + 9, q.o / 2); x.lineTo(k * 11 + 2, q.o / 2 + 9); x.lineTo(k * 11 + 5, q.o / 2); x.fill(); }
  });

  // ---- scenery
  const props: Prop[] = [];
  const put = (s: string, i: number, off: number, k: number, more: Partial<Prop> = {}) => {
    const j = (i + N) % N, p = pts[j], a = dir[j], q: Prop = { s, x: p[0] - Math.sin(a) * off, y: p[1] + Math.cos(a) * off, k, ...more };
    props.push(q);
    return q;
  };
  const free = (q: Prop, m: number) => pts.every((p) => Math.hypot(p[0] - q.x, p[1] - q.y) > m);
  const inside = (q: Prop) => q.x > 30 && q.y > 30 && q.x < 2018 && q.y < 2018;
  const BIG: Record<string, number> = { tower: 2.5, sauna: 1.9, house: 2.2, streetcar: 1.7, flamingo: 1.5, plant: 1.3 };
  for (let i = 0, w = 0; i < N; i += id === 'jackson' ? 7 : 9, w++) {
    const sd = w & 1 ? 1 : -1, p = pts[i], off = sd * (136 + r() * (id === 'jackson' ? 66 : 50)), list = zoneAt(p[0] - Math.sin(dir[i]) * off, p[1] + Math.cos(dir[i]) * off).props, s = list[(w >> 1) % list.length];
    const q = put(s, i, off, BIG[s] ?? (id === 'jackson' ? 1.9 + r() * 0.5 : 1.55), { bob: s === 'flamingo' });
    if (!free(q, ['tower', 'sauna', 'house', 'streetcar'].includes(s) ? 128 : 110) || !inside(q)) props.pop();
  }
  if (id === 'jackson') {
    for (let i = 10; i < N; i += 24) {
      const sd = ((i / 24) | 0) & 1 ? 1 : -1, q = put('lamp', i, sd * 104, 1.9);
      if (!free(q, 96)) { props.pop(); continue; }
      const glow = x.createRadialGradient(q.x / 2, q.y / 2, 4, q.x / 2, q.y / 2, 62);
      glow.addColorStop(0, 'rgba(255,226,150,.5)'); glow.addColorStop(1, 'rgba(255,226,150,0)');
      x.fillStyle = glow; x.fillRect(q.x / 2 - 64, q.y / 2 - 64, 128, 128);
      if (i % 48 < 24) put('bench', i + 4, sd * 112, 1.5);
    }
    for (let i = 16; i < N; i += 37) if (!free(put(['shade', 'crawler'][((i / 37) | 0) % 2], i, (((i / 37) | 0) & 1 ? -1 : 1) * 118, 1.5, { bob: true }), 100)) props.pop();
  }
  if (look.zones.length > 1) {
    let z0 = look.zone(...pts[8]), since = 0;
    for (let i = 9; i < N; i++) {
      const z = look.zone(...pts[i]);
      since++;
      if (z !== z0) { if (since > 5) { since = 0; put('sg_' + look.zones[z].sign, i + 3, 0, 2.6, { over: true }); } z0 = z; }
    }
  }
  if (id === 'round') for (const [i, q] of [[0.05, -96], [0.3, 96], [0.52, -96], [0.8, 96]]) put('cone', Math.round(i * N), q, 1.3);
  put('arch', 7, 0, 2.35, { over: true });
  if (id === 'jackson') put('gate', Math.round(N * 0.55), 0, 2.9, { over: true });

  return { track, look, floor, tex: new Uint32Array(x.getImageData(0, 0, TEX, TEX).data.buffer), sky: paintSky(id, look, r), props };
}

function paintSky(id: CourseId, look: Look, r: () => number): HTMLCanvasElement {
  const [s, b] = canvas(1024, HZ + 1);
  look.sky.forEach((q, i) => { b.fillStyle = q; b.fillRect(0, (i * HZ) / 3, 1024, HZ / 3 + 2); });
  if (id === 'jackson') {
    b.fillStyle = '#fff';
    for (let i = 0; i < 120; i++) { b.globalAlpha = 0.3 + r() * 0.6; b.fillRect((r() * 1024) | 0, (r() * 50) | 0, 1, 1); }
    b.globalAlpha = 1;
    disc(b, 300, 24, 13, '#dfe4f5'); b.fillStyle = '#b4bcd8'; b.fillRect(294, 20, 5, 4); b.fillRect(303, 27, 4, 3);
    for (let i = 0; i < 1024; i += 22) { const h = 12 + r() * 20, f = i & 2 ? '#14131c' : '#1b1a26'; disc(b, i + 8, HZ - h * 0.6, h * 0.8, f); b.fillRect(i, HZ - h * 0.6, 24, h); }
  }
  if (id === 'gym') for (let i = 0; i < 1024; i += 64)
    for (const [f, X, Y, w, h] of [['#9fd3ee', 6, 20, 52, 34], ['#d8f0fa', 6, 20, 52, 8], ['#6f7c96', 31, 20, 2, 34], ['#6f7c96', 0, 54, 64, 3], ['#fff8d8', 14, 5, 36, 4], ['#c4263c', 0, 62, 64, 4]] as [string, number, number, number, number][]) { b.fillStyle = f; b.fillRect(i + X, Y, w, h); }
  if (id === 'cards') for (let i = 0; i < 1024; i += 8) for (let j = 0; j < 3; j++) {
    const h = (14 + r() * 5) | 0;
    b.fillStyle = ['#c4544a', '#3f7fb0', '#4f9a5a', '#d9a42c', '#7a4fc0', '#dfe5f2', '#d9762b'][(r() * 7) | 0]; b.fillRect(i, (j + 1) * 23 - h, 7, h);
    if (i % 64 === 0) { b.fillStyle = '#2b1d14'; b.fillRect(i, 0, 4, HZ + 1); }
    b.fillStyle = '#7a5636'; b.fillRect(i, (j + 1) * 23, 8, 3);
  }
  if (id === 'bank') {
    for (let i = 0; i < 1024; i += 26) {
      const h = (16 + r() * 34) | 0;
      b.fillStyle = r() < 0.5 ? '#8a6a86' : '#745a7c'; b.fillRect(i, HZ - h, 24, h + 1);
      b.fillStyle = '#ffe0a0';
      for (let q = 0; q < h / 3; q++) if (r() < 0.6) b.fillRect(i + 3 + ((r() * 6) | 0) * 3, HZ - h + 3 + ((r() * (h - 6)) | 0), 1, 2);
    }
    b.fillStyle = '#5f4a6c'; b.fillRect(520, 8, 3, 66); b.fillRect(514, 24, 15, 6); b.fillRect(517, 21, 9, 3); b.fillRect(521, 0, 1, 9);
  }
  if (id === 'round') {
    b.fillStyle = '#fff';
    for (let i = 0; i < 14; i++) { const X = (r() * 1024) | 0, Y = (8 + r() * 26) | 0; b.fillRect(X, Y, 34, 5); b.fillRect(X + 6, Y - 4, 18, 4); }
    for (let i = 0; i < 1024; i += 20) { const h = 8 + r() * 10, f = i & 4 ? '#4f8f5a' : '#5b9c64'; disc(b, i + 8, HZ - h * 0.5, h, f); b.fillRect(i, HZ - h * 0.5, 22, h); }
  }
  return s;
}
