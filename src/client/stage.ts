import { canvas, text } from './assets';
import { Fx } from './fx';
import { readInput } from './input';
import { NetRace } from './netrace';
import { H, Renderer, W } from './render';
import type { RaceView } from './view';

export interface StageOpts { attract?: boolean; onTick?: () => void; note?: () => string }

/** Owns the one game canvas: runs the race at a fixed 60 Hz and draws it every frame. */
export class Stage {
  readonly el: HTMLCanvasElement;
  view: RaceView | null = null;
  fx = new Fx();
  paused = false;
  /** Recent frame times in ms, for the tests. */
  frames: number[] = [];
  work: number[] = [];
  private readonly g;
  private readonly ren: Renderer;
  private opts: StageOpts = {};
  private last = 0;
  private acc = 0;
  private turned = 0;

  constructor() {
    [this.el, this.g] = canvas(W, H);
    this.el.id = 'g';
    this.el.setAttribute('role', 'img');
    this.ren = new Renderer(this.g);
    new ResizeObserver(() => this.fit()).observe(document.documentElement);
    requestAnimationFrame(this.frame);
  }

  start(view: RaceView, opts: StageOpts = {}) {
    this.view = view; this.opts = opts; this.fx = new Fx(!!opts.attract); this.paused = false; this.acc = 0;
    this.el.setAttribute('aria-label', opts.attract ? 'Karts racing' : `Racing on ${view.track.info.name}`);
    this.fit();
  }
  stop() { this.view = null; }

  /** Whole screen pixels per art pixel when there is room, so nothing goes uneven. */
  fit = () => {
    const p = this.el.parentElement;
    if (!p) return;
    const dpr = devicePixelRatio || 1, exact = Math.min(p.clientWidth / W, (p.clientHeight || 1e9) / H), n = Math.floor(exact * dpr + 0.001);
    const s = n >= 2 && n / dpr > exact * 0.72 ? n / dpr : exact;
    this.el.style.width = W * s + 'px'; this.el.style.height = H * s + 'px';
    // Lets the Menu button tuck in under the timer.
    p.parentElement?.style.setProperty('--px', s + 'px'); p.parentElement?.style.setProperty('--gx', Math.max(0, (p.clientWidth - W * s) / 2) + 'px'); p.parentElement?.style.setProperty('--gy', Math.max(0, (p.clientHeight - H * s) / 2) + 'px');
  };

  private frame = (t: number) => {
    requestAnimationFrame(this.frame);
    const d = Math.min(0.1, (t - this.last) / 1000 || 0);
    if (this.last) { this.frames.push(t - this.last); if (this.frames.length > 600) this.frames.shift(); }
    this.last = t;
    const v = this.view;
    if (!v || document.hidden) return;
    const t0 = performance.now();
    if (!this.paused) {
      this.acc += d;
      while (this.acc >= 1 / 60) { this.acc -= 1 / 60; this.step(v); if (this.view !== v) return; }
    }
    v.frame(this.acc * 60);
    if (v instanceof NetRace && !v.ready) { this.g.fillStyle = '#1c1830'; this.g.fillRect(0, 0, W, H); text(this.g, 'Lining up...', W / 2, 100, '#ffd23c', 2, 1); return; }
    this.ren.draw(v, this.fx, { hud: !this.opts.attract, note: this.opts.note?.() });
    if (this.opts.attract) this.title();
    this.work.push(performance.now() - t0); if (this.work.length > 600) this.work.shift();
  };

  private step(v: RaceView) {
    const input = readInput();
    if (v.me < 0 && !this.opts.attract) {
      // Watching: left and right change who you follow.
      const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      if (dir && dir !== this.turned) v.focus = (v.focus + dir + v.karts.length) % v.karts.length;
      this.turned = dir;
    }
    v.step(input);
    const used = v.takeUse?.();
    if (used) this.fx.usedMine(used, v.karts[v.me]);
    for (const e of v.drain()) this.fx.event(e, v);
    this.fx.step(1 / 60, v);
    this.opts.onTick?.();
  }

  private title() {
    const { g } = this;
    g.fillStyle = 'rgba(23,18,31,.45)'; g.fillRect(0, 0, W, 44);
    text(g, 'FLUSH HOUR GP', W / 2, 6, '#ffd23c', 3, 1);
  }
}
