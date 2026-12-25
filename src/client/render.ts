import { ITEMS, driverInfo } from '../shared/data';
import type { Kart } from '../shared/kart';
import { wrap } from '../shared/track';
import { blit, box, front, INK, POS, rear, sheet, side, spr, text, textWidth, type Ctx } from './assets';
import { Fx, nameOf } from './fx';
import { getScene, HZ } from './scene';
import { settings } from './settings';
import type { RaceView } from './view';

export const W = 384, H = 216;
const F = 200, CAM_H = 48;
const CAM = { near: 78, normal: 95, far: 122 };
const ICON: Record<string, string> = { blast: 'hose' };

export interface DrawOpts { hud: boolean; note?: string }

export class Renderer {
  private readonly img: ImageData;
  private readonly px: Uint32Array;
  private camA = 0;
  private camFor = -1;
  constructor(private readonly c: Ctx) {
    c.imageSmoothingEnabled = false;
    this.img = c.createImageData(W, H - HZ);
    this.px = new Uint32Array(this.img.data.buffer);
  }

  draw(v: RaceView, fx: Fx, o: DrawOpts) {
    const { c } = this, scene = getScene(v.course), foc = v.focus, fk = v.karts[foc], fp = v.poses[foc], own = foc === v.me, time = v.time + 60;
    // Following someone else, or the autopilot: ease the camera round instead of snapping.
    if (own || this.camFor !== foc) this.camA = fp.a; else this.camA += wrap(fp.a - this.camA) * 0.12;
    this.camFor = foc;
    const A = this.camA, ca = Math.cos(A), sa = Math.sin(A), D = CAM[settings.cam], cx = fp.x - ca * D, cy = fp.y - sa * D;

    // ---- sky and floor
    const bx = ((((A / (2 * Math.PI)) * 1024) % 1024) + 1024) % 1024 | 0;
    c.drawImage(scene.sky, -bx, 0); c.drawImage(scene.sky, 1024 - bx, 0);
    this.floor(scene.tex, scene.look.fog, scene.look.dim, cx, cy, ca, sa);

    // ---- everything standing on it, far to near
    const list: [number, () => void][] = [];
    const add = (x: number, y: number, f: (X: number, Y: number, s: number) => void) => {
      const ex = x - cx, ey = y - cy, z = ex * ca + ey * sa;
      if (z <= 42 || z >= 1500) return;
      const X = 192 + ((-ex * sa + ey * ca) * F) / z;
      if (X > -160 && X < W + 160) list.push([z, () => f(X, HZ + (CAM_H * F) / z, 95 / z)]);
    };
    // Scenery between the camera and the player is left out so it can't block the view.
    for (const q of scene.props) if (!o.hud && q.s === 'arch') continue; else if (q.over || (q.x - cx) * ca + (q.y - cy) * sa > D + 4) add(q.x, q.y, (X, Y, s) => spr(c, q.s, X, Y - (q.bob ? Math.abs(Math.sin(time * 2 + q.x)) * 8 * s : 0), s * q.k));
    const bp = POS[v.track.info.itemBox];
    v.track.boxes.forEach((b, i) => { if (v.boxOn(i)) add(b.x, b.y, (X, Y, s) => {
      const w = Math.max(0.25, Math.abs(Math.cos(time * 2 + b.o))) * bp[2] * s * 1.35, h = bp[3] * s * 1.35, y = Y - (7 + Math.sin(time * 4 + b.o) * 2) * s;
      c.globalAlpha = 0.3; c.fillStyle = '#000'; c.fillRect(X - 9 * s, Y - 2 * s, 18 * s, 3 * s); c.globalAlpha = 1;
      c.drawImage(sheet, bp[0], bp[1], bp[2], bp[3], (X - w / 2) | 0, (y - h) | 0, Math.max(1, w | 0), Math.max(1, h | 0));
    }); });
    for (const q of v.cars) if (!q.gone) add(q.x, q.y, (X, Y, s) => (q.w > 0 && !q.bus ? spr(c, 'wreck', X, Y, s * 1.15) : spr(c, q.bus ? 'bus' : 'car' + q.img, X + (q.w > 0 ? Math.sin(time * 30) * s : 0), Y, s * (q.bus ? 1.35 : 1.2))));
    for (const p of fx.parts) add(p.x, p.y, (X, Y, s) => {
      if (p.s) { if (p.s !== 'cloud' || s < 1.9) spr(c, p.s, X, Y - p.h * s, s * (p.s === 'cloud' ? 1.5 : 0.9)); }
      else { c.fillStyle = p.q!; const w = Math.max(2, 5 * s) | 0; c.fillRect((X - w / 2) | 0, (Y - p.h * s) | 0, w, w); }
    });
    for (const b of v.bolts) add(b.x, b.y, (X, Y, s) => {
      if (b.k === 'blast') for (let i = 0; i < 3; i++) spr(c, 'blast', X + (i - 1) * 9 * s, Y - (8 + (i % 2) * 6) * s, s * 1.5);
      else if (b.k === 'crutch') {
        const p = POS.crutch;
        c.save(); c.translate(Math.round(X), Math.round(Y - 14 * s)); c.rotate(Math.round((time * 20) / 0.785) * 0.785);
        c.drawImage(sheet, p[0], p[1], p[2], p[3], -p[2] * s * 0.7, -p[3] * s * 0.7, p[2] * s * 1.4, p[3] * s * 1.4); c.restore();
      } else spr(c, b.k, X, Y - Math.abs(Math.sin(time * 14)) * 6 * s, s * 1.1);
    });
    const tags: { x: number; y: number; name: string }[] = [];
    v.karts.forEach((k, i) => add(v.poses[i].x, v.poses[i].y, (X, Y, s) => {
      this.kart(k, i === foc, own, wrap(v.poses[i].a - A), X, Y, s, time, fx);
      if (i !== v.me && s > 0.32 && s < 1.3 && o.hud) tags.push({ x: X, y: Y - (k.driver === 'youssef' ? 62 : 52) * s - 13, name: nameOf(k) });
    }));

    list.sort((a, b) => b[0] - a[0]);
    if (fx.shake > 0 && !settings.calm) c.translate((Math.random() * 4 - 2) | 0, 0);
    for (const q of list) q[1]();
    this.tags(tags);
    c.setTransform(1, 0, 0, 1, 0, 0);

    if (fk.boost > 0 && !settings.calm && own) {
      c.fillStyle = 'rgba(255,255,255,.5)';
      for (let i = 0; i < 10; i++) { const a = Math.random() * 6.28, d = 130 + Math.random() * 60; c.fillRect((192 + Math.cos(a) * d * 1.3) | 0, (108 + Math.sin(a) * d * 0.8) | 0, (Math.random() * 14 + 3) | 0, 1); }
    }
    if (!o.hud) return;
    // Hair goes over the road but under the HUD, so you can still see your place and item.
    if (own && fk.blind > 0 && !fk.fin) {
      const q = Math.min(1, (4.5 - fk.blind) * 2.5, fk.blind * 1.6), b = POS.bighair;
      for (const [x, y, k, p] of [[88, 8, 1.05, 0], [296, 12, 1.05, 1.4], [192, -14, 1.15, 2.6], [60, 58, 0.75, 3.3], [318, 60, 0.75, 4.4], [186, 62, 0.8, 5.2]]) {
        const w = b[2] * k, h = b[3] * k;
        c.drawImage(sheet, b[0], b[1], b[2], b[3], (x - w / 2 + Math.sin(time * 1.7 + p) * 6) | 0, (y - h / 2 + Math.sin(time * 2.3 + p) * 4 - (1 - q) * 170) | 0, w | 0, h | 0);
      }
    }
    this.hud(v, fx, o);
    if (fx.fly > 0) spr(c, 'plane', -40 + (1.5 - fx.fly) * 320, 64 - (1.5 - fx.fly) * 16, 1.6);
    if (fx.flash > 0 && !settings.calm) { c.globalAlpha = Math.min(1, fx.flash * 2.5); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
    if (fx.black > 0) { c.fillStyle = '#000'; c.fillRect(0, 0, W, H); text(c, 'Sorry my internet cut out', 192, 102, '#ffffff', 1, 1, null); }
  }

  private floor(T: Uint32Array, fog: number[], dim: number, cx: number, cy: number, ca: number, sa: number) {
    const { px } = this, [fr, fg, fb] = fog;
    for (let y = 0; y < H - HZ; y++) {
      const z = (CAM_H * F) / Math.max(0.6, y), st = z / F, dx = -sa * st, dy = ca * st;
      let wx = cx + ca * z + sa * 192 * st, wy = cy + sa * z - ca * 192 * st, o = y * W;
      const f = Math.min(1, Math.max(0, (z - 260) / 1300)), m = (1 - f) * dim, r0 = fr * f, g0 = fg * f, b0 = fb * f;
      for (let x = 0; x < W; x++) {
        let u = wx >> 1, v = wy >> 1;
        u = u < 0 ? 0 : u > 1023 ? 1023 : u; v = v < 0 ? 0 : v > 1023 ? 1023 : v;
        const q = T[(v << 10) | u];
        px[o++] = 0xff000000 | ((((q >> 16) & 255) * m + b0) << 16) | ((((q >> 8) & 255) * m + g0) << 8) | ((q & 255) * m + r0);
        wx += dx; wy += dy;
      }
    }
    this.c.putImageData(this.img, 0, HZ);
  }

  private kart(k: Kart, focused: boolean, own: boolean, rel: number, X: number, Y: number, s: number, time: number, fx: Fx) {
    const { c } = this, mine = focused && own;
    c.globalAlpha = 0.35; c.fillStyle = '#000'; c.beginPath(); c.ellipse(X, Y - 2 * s, 22 * s, 5 * s, 0, 0, 7); c.fill(); c.globalAlpha = 1;
    const t = mine ? k.steer + (k.drift ? k.drift * 0.6 : 0) : rel * 1.6, f = t < -0.35 ? 0 : t > 0.35 ? 2 : 1;
    const jy = k.spin > 0 ? 0 : Math.abs(Math.sin(time * 22 + k.i)) * (k.v > 60 ? 1 : 0) * s;
    if (k.gold > 0) {
      c.fillStyle = settings.calm ? '#ffd23c' : ['#ffd23c', '#fff6c2'][(time * 12) & 1];
      for (let i = 0; i < 7; i++) { const a = time * 5 + i * 0.9; c.fillRect((X + Math.cos(a) * 25 * s) | 0, (Y - (22 + Math.sin(a * 1.3) * 22) * s) | 0, 2, 2); }
    }
    const facing = Math.abs(rel);
    if (k.boost > 0 && facing < 1.2) {
      c.fillStyle = '#8fe0ff'; for (const q of [-6, 6]) c.fillRect(X + (q - 2) * s, Y - (6 + Math.random() * 2) * s, 4 * s, (5 + Math.random() * 8) * s);
      c.fillStyle = '#fff'; for (const q of [-6, 6]) c.fillRect(X + (q - 1) * s, Y - 5 * s, 2 * s, 4 * s);
    }
    if (k.vape > 0) blit(c, facing > 1.9 ? front(k.driver, 'vape') : rear(k.driver, 'vape', f), X + Math.sin(time * 40) * s, Y - 5 * s, s * 1.25);
    else if (k.spin > 0) {
      const q = (time * 16) & 3;
      if (q & 1) blit(c, side(k.driver, k.kart), X, Y, s * 0.8, q === 3);
      else blit(c, q ? front(k.driver, k.kart) : rear(k.driver, k.kart, 1), X, Y, s);
    } else if (facing > 2.2) blit(c, front(k.driver, k.kart), X, Y - jy, s);
    else if (facing > 0.95) blit(c, side(k.driver, k.kart), X, Y - jy, s * 0.8, rel < 0);
    else blit(c, rear(k.driver, k.kart, f), X, Y - jy, s);
    if (k.drift) {
      c.fillStyle = k.dT > 1.5 ? '#ff6fae' : k.dT > 0.7 ? '#ffd23c' : '#ffffff';
      const w = Math.max(1, Math.round(2 * s));
      for (const q of [-17, 17]) for (let i = 0; i < 3; i++) c.fillRect((X + (q + Math.random() * 8 - 4) * s) | 0, (Y - Math.random() * 8 * s) | 0, w, w);
    }
    if (k.hair > 0 && k.vape <= 0) {
      const q = Math.max(0, Math.min(1, (5 - k.hair) * 3, k.hair * 2)), b = POS.bighair, z = s * (focused ? 0.42 : 0.62) * q, w = b[2] * z, h = b[3] * z;
      if (w > 1) c.drawImage(sheet, b[0], b[1], b[2], b[3], (X - w / 2) | 0, (Y - (focused ? 30 : 26) * s - h * 0.8) | 0, w | 0, h | 0);
    }
    if ((k.cut > 0 || fx.gone[k.i] > 0) && !mine) spr(c, 'wifi', X, Y - 52 * s, Math.max(0.6, s));
  }

  /** Names over karts, nearest first. A name that would land on another moves up, or waits its turn. */
  private tags(tags: { x: number; y: number; name: string }[]) {
    const used: [number, number, number][] = [];
    for (const t of tags.reverse()) {
      const w = textWidth(t.name) / 2 + 2, x = Math.max(34 + w, Math.min(W - w - 2, t.x));
      if (Math.abs(x - t.x) > 40) continue;
      let y = Math.max(37, t.y), tries = 0;
      while (tries < 4 && used.some(([X, Y, w2]) => Math.abs(X - x) < w + w2 && Math.abs(Y - y) < 11)) { y -= 11; tries++; }
      if (tries === 4 || y < 36) continue;
      used.push([x, y, w]);
      text(this.c, t.name, x, y, '#ffffff', 1, 1);
    }
  }

  private hud(v: RaceView, fx: Fx, o: DrawOpts) {
    const { c } = this, k = v.karts[v.focus], own = v.focus === v.me, r = k.rank, suf = ['st', 'nd', 'rd'][r - 1] ?? 'th';
    text(c, r, 8, 176, r === 1 ? '#ffd23c' : '#ffffff', 3); text(c, suf, 30, 192);
    text(c, `LAP ${Math.max(1, Math.min(v.laps, k.lap))}/${v.laps}`, 8, 6);
    text(c, fmt(k.fin || Math.max(0, v.time)), W - 8, 6, '#ffe48a', 1, 2);
    if (v.windowLeft !== null && !k.fin) text(c, `${Math.ceil(v.windowLeft)}s left`, W - 8, 20, '#ff8f7a', 1, 2);
    box(c, 174, 4, 36, 30, '#2b2a3a', '#ffffff');
    const rolling = own && fx.roll > 0, reel = rolling ? ITEMS.filter((i) => !v.banned.includes(i.id)) : [], it = reel.length ? reel[((v.time + 60) * 14) % reel.length | 0].icon.replace('3', '') : k.item && (ICON[k.item] ?? k.item);
    if (it) {
      const h = POS[it][3];
      spr(c, it, 192, h > 28 ? 33 : 30, h > 28 ? 0.8 : 1);
      if (!rolling && k.uses > 1) { c.fillStyle = INK; c.fillRect(212, 10, 20, 16); text(c, 'x' + k.uses, 215, 12, '#ffd23c'); }
      if (!rolling && own && k.item === 'ticket' && fx.leaves > v.time) { const s = Math.ceil(fx.leaves - v.time); c.fillStyle = INK; c.fillRect(212, 10, 20, 16); text(c, s, 222, 12, s <= 3 ? '#ff8f7a' : '#ffd23c', 1, 1); }
    }
    this.minimap(v);
    const order = [...v.karts].sort((a, b) => a.rank - b.rank), st = order.length > 6 ? 18 : 21;
    order.forEach((q, i) => {
      const p = POS['h_' + q.driver], w = Math.min(20, p[2]);
      c.fillStyle = q.i === v.focus ? '#ffd23c' : 'rgba(23,18,31,.65)'; c.fillRect(6, 24 + i * st, 22, st - 1);
      const h = Math.min(p[3], st - 2); // crop, never squash, so the pixels stay square
      c.drawImage(sheet, p[0] + ((p[2] - w) >> 1), p[1], w, h, 7 + ((20 - w) >> 1), 24 + i * st + (st - 1 - h), w, h);
    });
    if (v.time < 0) { const n = Math.ceil(-v.time); if (n <= 3) text(c, n, 192, 70, '#ffd23c', 4, 1); else text(c, v.track.info.name, 192, 70, '#ffffff', 2, 1); }
    else if (v.time < 1.2) text(c, 'GO!', 192, 70, '#7fe07a', 4, 1);
    if (fx.msgT > 0) text(c, fx.msg, 192, 46, '#ffffff', textWidth(fx.msg) < 150 ? 2 : 1, 1);
    if (o.note) { const w = textWidth(o.note) + 14; box(c, 192 - w / 2, H - 22, w, 18, '#c4263c', '#ffffff'); text(c, o.note, 192, H - 19, '#ffffff', 1, 1, null); }
    if (own && k.fin && v.time > k.fin + 0.6) this.finished(v, k, order);
  }

  private minimap(v: RaceView) {
    const { c } = this, k = 0.028, X0 = W - 62, Y0 = H - 64, { pts } = v.track;
    c.lineJoin = 'round';
    for (const [w, q] of [[5, INK], [3, '#ffffff']] as [number, string][]) {
      c.strokeStyle = q; c.lineWidth = w; c.beginPath();
      for (let i = 0; i < pts.length; i += 3) { const x = X0 + pts[i][0] * k, y = Y0 + pts[i][1] * k; if (i) c.lineTo(x, y); else c.moveTo(x, y); }
      c.closePath(); c.stroke();
    }
    for (const q of [...v.karts].sort((a, b) => (a.i === v.focus ? 1 : b.i === v.focus ? -1 : b.rank - a.rank))) {
      const p = v.poses[q.i], x = (X0 + p.x * k) | 0, y = (Y0 + p.y * k) | 0, foc = q.i === v.focus, s = foc ? 3 : 2;
      c.fillStyle = INK; c.fillRect(x - s, y - s, s * 2 + 1, s * 2 + 1);
      c.fillStyle = foc ? '#ff3040' : driverInfo(q.driver).mapColor; c.fillRect(x - s + 1, y - s + 1, s * 2 - 1, s * 2 - 1);
    }
  }

  private finished(v: RaceView, k: Kart, order: Kart[]) {
    const { c } = this, n = order.length, h = 62 + n * 15, y = Math.max(4, (108 - h / 2) | 0), suf = ['ST', 'ND', 'RD'][k.rank - 1] ?? 'TH';
    box(c, 92, y, 200, h, '#f7efe0');
    text(c, k.rank === 1 ? 'YOU WIN!' : `YOU CAME ${k.rank}${suf}`, 192, y + 5, '#c4263c', 2, 1, null);
    order.forEach((q, i) => {
      const Y = y + 32 + i * 15;
      if (q === k) { c.fillStyle = '#ffd23c'; c.fillRect(98, Y - 2, 188, 15); }
      text(c, `${i + 1}. ${nameOf(q)}`, 106, Y, '#1c1830', 1, 0, null);
      if (q.fin) text(c, fmt(q.fin), 278, Y, '#1c1830', 1, 2, null);
    });
    const racing = v.karts.some((q) => q.human && q.here && !q.fin);
    text(c, racing && v.windowLeft !== null ? `Waiting for the others: ${Math.ceil(v.windowLeft)}` : 'Results coming up', 192, y + h - 19, '#1c1830', 1, 1, null);
  }
}

export const fmt = (t: number) => `${(t / 60) | 0}:${(t % 60).toFixed(2).padStart(5, '0')}`;
