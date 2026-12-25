import atlasUrl from '../../assets/atlas.png?url';
import atlas from '../../assets/atlas.json';
import type { DriverId, KartId } from '../shared/data';
import { frontView } from './front';

export type Rect = [number, number, number, number];
export const POS = atlas.pos as unknown as Record<string, Rect>;
const GLYPH = atlas.font as unknown as Record<string, [number, number]>;
const SEAT = atlas.seat as unknown as Record<string, [number, number]>;
export const INK = '#17121f';
export type Ctx = CanvasRenderingContext2D;

export const sheet = new Image();
export const loadAtlas = () => new Promise<void>((ok, bad) => { sheet.onload = () => ok(); sheet.onerror = () => bad(new Error('Could not load the sprites')); sheet.src = atlasUrl; });

export function canvas(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  return [c, g];
}

const made = new Map<string, HTMLCanvasElement>();
function combo(key: string, w: number, h: number, parts: [string, number, number][]): HTMLCanvasElement {
  let c = made.get(key);
  if (!c) {
    const [t, g] = canvas(w, h);
    for (const [k, x, y] of parts) { const p = POS[k]; g.drawImage(sheet, p[0], p[1], p[2], p[3], x, y, p[2], p[3]); }
    made.set(key, (c = t));
  }
  return c;
}

/** From behind: kart back, driver, kart front. Frame 0 left, 1 straight, 2 right. */
export const rear = (d: DriverId, k: KartId | 'vape', f: number) =>
  combo(`r${d}/${k}/${f}`, 52, 52, [[`rb_${k}_${f}`, 0, 0], [`rd_${d}_${f}`, 0, k === 'vape' ? -7 : 0], [`rf_${k}_${f}`, 0, 0], ...(k === 'arsh' ? [[`rl_${d}`, 0, 0] as [string, number, number]] : [])]);

/** From the side, facing right. */
export function side(d: DriverId | null, k: KartId): HTMLCanvasElement {
  const [x, y] = SEAT[k] ?? [33, 59], parts: [string, number, number][] = [[`sb_${k}`, 0, 0]];
  if (d) parts.push([`d_${d}`, x - 30, y - 54]);
  if (d && k === 'eric') parts.push([`lw_${d}`, 0, 0]);
  parts.push([`sf_${k}`, 0, 0]);
  if (d && k === 'arsh') parts.push([`lm_${d}`, 0, 0]);
  return combo(`s${d}/${k}`, 78, 72, parts);
}

/** Facing the camera. Drawn for this game to match the other views. */
export function front(d: DriverId, k: KartId | 'vape'): HTMLCanvasElement {
  const key = `f${d}/${k}`;
  let c = made.get(key);
  if (!c) made.set(key, (c = frontView(d, k)));
  return c;
}

export function sprite(name: string): HTMLCanvasElement {
  const p = POS[name];
  return combo('=' + name, p[2], p[3], [[name, 0, 0]]);
}

/** Draws a sprite standing on (x, y). */
export function spr(g: Ctx, name: string, x: number, y: number, s = 1) {
  const p = POS[name];
  g.drawImage(sheet, p[0], p[1], p[2], p[3], Math.round(x - (p[2] * s) / 2), Math.round(y - p[3] * s), Math.max(1, Math.round(p[2] * s)), Math.max(1, Math.round(p[3] * s)));
}
export function blit(g: Ctx, t: HTMLCanvasElement, x: number, y: number, s: number, flip = false) {
  const w = Math.max(1, Math.round(t.width * s)), h = Math.max(1, Math.round(t.height * s)), X = Math.round(x - w / 2), Y = Math.round(y - h);
  if (!flip) { g.drawImage(t, X, Y, w, h); return; }
  g.save(); g.translate(X + w, Y); g.scale(-1, 1); g.drawImage(t, 0, 0, w, h); g.restore();
}

// ---- pixel font
const tints = new Map<string, HTMLCanvasElement>();
function tinted(color: string) {
  let c = tints.get(color);
  if (!c) {
    const p = POS.font, [t, g] = canvas(p[2], p[3]);
    g.drawImage(sheet, p[0], p[1], p[2], p[3], 0, 0, p[2], p[3]);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = color; g.fillRect(0, 0, p[2], p[3]);
    tints.set(color, (c = t));
  }
  return c;
}
export const textWidth = (s: string, k = 1) => [...s].reduce((a, q) => a + (GLYPH[q] ?? [0, 6])[1], 0) * k;
/** align: 0 left, 1 centre, 2 right. */
export function text(g: Ctx, str: string | number, x: number, y: number, color = '#ffffff', k = 1, align = 0, shadow: string | null = INK) {
  const s = String(str);
  x = Math.round(x - (align === 1 ? textWidth(s, k) / 2 : align === 2 ? textWidth(s, k) : 0));
  y = Math.round(y);
  for (const [col, o] of (shadow ? [[shadow, k], [color, 0]] : [[color, 0]]) as [string, number][]) {
    const f = tinted(col);
    let u = x + o;
    for (const h of s) { const m = GLYPH[h] ?? GLYPH['?']; g.drawImage(f, m[0], 0, m[1], 12, u, y + o, m[1] * k, 12 * k); u += m[1] * k; }
  }
}
export function box(g: Ctx, x: number, y: number, w: number, h: number, fill: string, border = INK) {
  g.fillStyle = border; g.fillRect(x, y, w, h);
  g.fillStyle = fill; g.fillRect(x + 2, y + 2, w - 4, h - 4);
}
