import type { DriverId, KartId } from '../shared/data';
import { canvas, INK, POS, sheet, type Ctx } from './assets';

// Front views, 52 x 52, same pixel size and palette as the rear views. Each layer is drawn as flat
// blocks, then gets a 1 px dark outline, then sits on top of the layer behind it.

type Px = [string, number, number, number, number];
const layer = (g: Ctx, px: Px[], outline = true) => {
  const [c, q] = canvas(52, 52);
  for (const [col, x, y, w, h] of px) { q.fillStyle = col; q.fillRect(x, y, w, h); }
  if (outline) {
    const im = q.getImageData(0, 0, 52, 52), src = im.data.slice(), on = (x: number, y: number) => x >= 0 && y >= 0 && x < 52 && y < 52 && src[(y * 52 + x) * 4 + 3] > 0;
    q.fillStyle = INK;
    for (let y = 0; y < 52; y++) for (let x = 0; x < 52; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) q.fillRect(x, y, 1, 1);
  }
  g.drawImage(c, 0, 0);
};
const stamp = (g: Ctx, name: string, x: number, y: number) => { const p = POS[name]; g.drawImage(sheet, p[0], p[1], p[2], p[3], x, y, p[2], p[3]); };

/** Shirt, shade, and what shows down the middle. */
const TORSO: Record<DriverId, { c: string; s: string; arm: string; mid?: [string, string] }> = {
  hammoudi: { c: '#30303f', s: '#1f1f2b', arm: '#e2ab82' },
  violet: { c: '#f1ecf4', s: '#c3bacf', arm: '#f1ecf4' },
  rooch: { c: '#e2ab82', s: '#b97e5c', arm: '#e2ab82', mid: ['#ffd23c', '#c48a18'] },
  youssef: { c: '#9a7a52', s: '#6b5236', arm: '#9a7a52', mid: ['#ece8f0', '#17121f'] },
  moe: { c: '#d99a6c', s: '#b06f4a', arm: '#d99a6c' },
  marko: { c: '#d9dae4', s: '#a9abbd', arm: '#d9dae4' },
  julian: { c: '#262631', s: '#17171f', arm: '#262631', mid: ['#d9552e', '#6fa4e8'] },
  eric: { c: '#f1ecdf', s: '#c4bba6', arm: '#f1ecdf' },
  adam: { c: '#3a3fae', s: '#262a78', arm: '#3a3fae', mid: ['#d9cfe4', '#5f68dd'] },
  arsh: { c: '#5a2f4c', s: '#3a1c32', arm: '#5a2f4c', mid: ['#f5c542', '#3a1c32'] },
  zein: { c: '#b4cf94', s: '#7f9f68', arm: '#b4cf94', mid: ['#235230', '#2f9a4c'] },
};

function driver(g: Ctx, d: DriverId, dy = 0) {
  const t = TORSO[d], y = 27 + dy, px: Px[] = [
    [t.c, 17, y, 18, 12], [t.arm, 14, y + 2, 4, 10], [t.arm, 34, y + 2, 4, 10],
    [t.s, 17, y + 4, 1, 8], [t.s, 34, y + 4, 1, 8],
  ];
  if (t.mid) px.push([t.mid[0], 23, y, 6, 12], [t.mid[1], 25, y + 2, 2, 10]);
  layer(g, px);
  const p = POS['h_' + d];
  stamp(g, 'h_' + d, Math.round(26 - p[2] / 2), 30 + dy - p[3]);
}

function wheels(g: Ctx) {
  for (const x of [5, 38]) layer(g, [['#22222d', x + 1, 37, 7, 13], ['#22222d', x, 38, 9, 11], ['#30303f', x + 1, 38, 7, 1], ['#4b4b5c', x + 2, 40, 5, 8], ['#3b3b4a', x + 2, 47, 5, 1]]);
}
const lights = (g: Ctx, y = 41) => layer(g, [['#fff0b0', 16, y, 4, 3], ['#fff0b0', 32, y, 4, 3], ['#ffffff', 16, y, 2, 1], ['#ffffff', 32, y, 2, 1]]);
const bumper = (g: Ctx) => layer(g, [['#b7c2d6', 17, 47, 18, 1]]);

/** A plain kart nose: hood, highlight, lower shade. */
const nose = (g: Ctx, c: string, hi: string, lo: string, y = 35) =>
  layer(g, [[c, 16, y, 20, 3], [c, 13, y + 2, 26, 12], [hi, 17, y, 18, 1], [hi, 14, y + 2, 2, 1], [lo, 13, y + 9, 26, 3]]);

const KART: Record<KartId | 'vape', { back?: (g: Ctx) => void; front: (g: Ctx) => void; dy?: number }> = {
  hammoudi: { front: (g) => {
    nose(g, '#c79a4b', '#e8c57a', '#8f6a30'); wheels(g);
    layer(g, [['#dfe4f5', 23, 37, 2, 2], ['#dfe4f5', 27, 37, 2, 2], ['#dfe4f5', 22, 39, 8, 4], ['#30303f', 23, 40, 2, 1], ['#30303f', 27, 40, 2, 1], ['#dfe4f5', 24, 43, 4, 2], ['#30303f', 25, 44, 2, 1]]);
    lights(g, 40); bumper(g);
  } },
  violet: { back: (g) => { stamp(g, 'capp', 3, 18); stamp(g, 'capp', 33, 18); },
    front: (g) => { nose(g, '#f1ecf4', '#ffffff', '#b9aec8'); wheels(g); layer(g, [['#d2283c', 25, 36, 2, 9]], false); lights(g); bumper(g); } },
  rooch: { front: (g) => {
    layer(g, [['#ffd23c', 10, 31, 6, 8], ['#ffd23c', 36, 31, 6, 8], ['#fff08a', 10, 32, 1, 5], ['#fff08a', 40, 32, 1, 5]]);
    layer(g, [['#7a4526', 9, 26, 4, 5], ['#7a4526', 39, 26, 4, 5]]);
    nose(g, '#ffd23c', '#fff08a', '#c48a18'); wheels(g); layer(g, [['#c48a18', 25, 36, 2, 8]], false); lights(g); bumper(g);
  } },
  youssef: { front: (g) => {
    layer(g, [['#3f8a36', 13, 37, 26, 11], ['#3f8a36', 14, 34, 7, 5], ['#3f8a36', 22, 33, 8, 5], ['#3f8a36', 31, 34, 7, 5], ['#5fae4a', 15, 34, 4, 1], ['#5fae4a', 23, 33, 5, 1], ['#5fae4a', 32, 34, 4, 1], ['#377a30', 13, 44, 26, 3],
      ['#9add74', 17, 37, 1, 1], ['#9add74', 25, 36, 1, 1], ['#9add74', 34, 37, 1, 1], ['#9add74', 21, 41, 1, 1], ['#9add74', 30, 41, 1, 1]]);
    wheels(g); lights(g, 42); bumper(g);
  } },
  moe: { front: (g) => {
    nose(g, '#ff6fae', '#ffb3d6', '#d23f86'); wheels(g); lights(g); bumper(g);
    layer(g, [['#ff6fae', 10, 27, 4, 7], ['#ff6fae', 11, 33, 5, 8], ['#ff6fae', 13, 39, 7, 4], ['#ffb3d6', 11, 28, 1, 6]]);
    layer(g, [['#ff6fae', 9, 18, 5, 10], ['#ff6fae', 8, 19, 7, 8], ['#ff6fae', 7, 21, 9, 4], ['#ffb3d6', 9, 19, 4, 1], [INK, 8, 22, 1, 2], [INK, 14, 22, 1, 2]]);
    layer(g, [['#ffd23c', 10, 25, 3, 2], [INK, 11, 27, 1, 1]]);
  } },
  marko: { front: (g) => {
    layer(g, [['#a8743f', 12, 31, 28, 16], ['#d19a5c', 12, 31, 28, 1], ['#2f6b4a', 14, 33, 24, 12]]); wheels(g);
    layer(g, [['#f4f7f0', 17, 34, 1, 3], ['#f4f7f0', 16, 35, 3, 1], ['#f4f7f0', 33, 34, 3, 1], ['#f4f7f0', 33, 36, 3, 1]], false);
    layer(g, [['#ffffff', 22, 36, 8, 10], ['#ffffff', 21, 37, 10, 8], ['#dfe5f2', 24, 39, 4, 4]]); lights(g, 42); bumper(g);
  } },
  julian: { front: (g) => {
    nose(g, '#c4263c', '#ef6070', '#8a1f33'); wheels(g); lights(g); bumper(g);
    layer(g, [['#7a4526', 23, 33, 6, 5]]);
    layer(g, [['#d19a5c', 21, 37, 10, 10], ['#e8c57a', 21, 37, 10, 1], ['#dfe5f2', 23, 34, 1, 11], ['#dfe5f2', 25, 34, 1, 11], ['#dfe5f2', 27, 34, 1, 11]]);
    layer(g, [['#dfe5f2', 18, 38, 2, 2], ['#dfe5f2', 32, 38, 2, 2], ['#dfe5f2', 18, 43, 2, 2], ['#dfe5f2', 32, 43, 2, 2]], false);
  } },
  eric: { front: (g) => {
    layer(g, [['#3a78c9', 13, 29, 26, 14], ['#7fb0ee', 13, 29, 26, 1]]);
    for (const x of [7, 42]) layer(g, [['#2b2b38', x, 27, 3, 22], ['#b7c2d6', x + 1, 30, 1, 16]]);
  }, dy: -1 },
  adam: { back: (g) => layer(g, [['#c98f52', 7, 29, 9, 8], ['#c98f52', 8, 28, 7, 10]]), front: (g) => {
    nose(g, '#3a3fae', '#6a73e8', '#262a78'); wheels(g);
    layer(g, [['#f0e4c8', 20, 34, 12, 10], ['#f0e4c8', 21, 33, 10, 12]]);
    layer(g, [['#c98f52', 23, 39, 6, 4], ['#c98f52', 21, 36, 2, 2], ['#c98f52', 25, 34, 2, 3], ['#c98f52', 29, 36, 2, 2]], false);
    lights(g, 42); bumper(g);
  } },
  arsh: { front: (g) => {
    layer(g, [['#b7c2d6', 8, 28, 36, 1]]);
    layer(g, [['#9fc4e0', 5, 22, 5, 5], ['#9fc4e0', 42, 22, 5, 5], ['#ffffff', 6, 23, 2, 1], ['#ffffff', 43, 23, 2, 1]]);
    layer(g, [['#22222d', 22, 37, 8, 14], ['#4b4b5c', 24, 40, 4, 9], ['#3b3b4a', 24, 43, 4, 1], ['#3b3b4a', 24, 46, 4, 1]]);
    layer(g, [['#eef0f7', 19, 32, 14, 8], ['#eef0f7', 21, 40, 10, 3], ['#b3b9cb', 19, 38, 14, 1], ['#ff3040', 20, 39, 2, 2], ['#ff3040', 30, 39, 2, 2]]);
    layer(g, [['#9fc4e0', 21, 27, 10, 5], ['#ffffff', 22, 28, 3, 1]]);
    layer(g, [['#fff0b0', 23, 34, 6, 3], ['#ffffff', 23, 34, 3, 1]]);
  }, dy: -3 },
  zein: { front: (g) => {
    layer(g, [['#f5c542', 12, 35, 28, 10], ['#f5c542', 15, 45, 22, 3], ['#ffe99a', 13, 35, 26, 1], ['#b9862a', 13, 43, 26, 2]]); wheels(g);
    layer(g, [['#ffe99a', 14, 33, 24, 4], ['#ffe99a', 17, 32, 18, 6], ['#2f86e8', 18, 34, 16, 2], ['#b8ecff', 20, 34, 6, 1]]);
    layer(g, [['#b7c2d6', 24, 38, 4, 6], ['#ffffff', 24, 38, 1, 5]]); lights(g, 42); bumper(g);
  } },
  vape: { front: (g) => { stamp(g, 'rb_vape_1', 0, 0); stamp(g, 'rf_vape_1', 0, 0); }, dy: -8 },
};

/** Legs, drawn last where the kart shows them. */
function legs(g: Ctx, d: DriverId, k: KartId | 'vape') {
  const t = TORSO[d], c = d === 'eric' ? '#ffffff' : ['hammoudi', 'moe', 'rooch', 'marko'].includes(d) ? '#3b3b4a' : t.s;
  if (k === 'eric') for (const x of [17, 28]) {
    layer(g, [[c, x, 36, 7, 6]]);
    layer(g, d === 'eric' ? [['#f1ecdf', x, 40, 7, 9], ['#ffffff', x + 1, 41, 5, 6], ['#c4bba6', x, 47, 7, 2]] : [['#30303f', x, 41, 7, 8], ['#4b4b5c', x + 1, 42, 5, 5], ['#22222d', x, 47, 7, 2]]);
  }
  if (k === 'arsh') for (const x of [12, 33]) layer(g, [[t.c, x, 34, 7, 6], [t.s, x + (x < 20 ? 0 : 1), 39, 6, 7], ['#1c1c26', x + (x < 20 ? 0 : 2), 45, 5, 4]]);
}

export function frontView(d: DriverId, k: KartId | 'vape'): HTMLCanvasElement {
  const [c, g] = canvas(52, 52), art = KART[k];
  art.back?.(g);
  if (k === 'eric') art.front(g);
  driver(g, d, art.dy ?? 0);
  if (k !== 'eric') art.front(g);
  legs(g, d, k);
  return c;
}
