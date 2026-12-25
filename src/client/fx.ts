import { shortName, type ItemId } from '../shared/data';
import type { Kart } from '../shared/kart';
import { SWAP_HOLD, WHEEL } from '../shared/rules';
import type { SimEvent } from '../shared/sim';
import { powerChord, sfx } from './audio';
import type { RaceView } from './view';

export interface Particle { x: number; y: number; h: number; vh: number; t: number; s: string | null; q: string | null }

/** Name shown over karts and in messages. */
export const nameOf = (k: Kart) => (k.human ? k.name : shortName(k.driver));

/** Messages, sounds, particles and screen effects. Only for show, so it may use Math.random. */
export class Fx {
  parts: Particle[] = [];
  msg = ''; msgT = 0;
  shake = 0; flash = 0; fly = 0; black = 0; roll = 0;
  /** Race time when your Flight to Cancun leaves without you. */
  leaves = 0;
  /** Seconds left on the "internet cut out" sign for people who dropped. */
  gone: number[] = [];
  private lastCount = 9;
  constructor(private readonly quiet = false) {}

  say(s: string, t = 1.6) { this.msg = s; this.msgT = t; }
  private sound(n: Parameters<typeof sfx>[0]) { if (!this.quiet) sfx(n); }
  private boostSound(k: Kart) { if (this.quiet) return; if (k.kart === 'julian') powerChord(); else sfx('boost'); }

  puff(x: number, y: number, s: string | null, q: string | null) {
    if (this.parts.length < 110) this.parts.push({ x: x + Math.random() * 24 - 12, y: y + Math.random() * 24 - 12, h: 8 + Math.random() * 10, vh: 26 + Math.random() * 30, t: 0.8, s, q });
  }
  burst(p: { x: number; y: number }, s: string | null, q: string | null, n = 10) { for (let i = 0; i < n; i++) this.puff(p.x, p.y, s, q); }

  /** Shows your own item press at once, before the server has answered. */
  usedMine(it: ItemId, k: Kart) {
    switch (it) {
      case 'capp': this.boostSound(k); break;
      case 'gcapp': this.sound('gold'); break;
      case 'vape': case 'ticket': this.sound('fly'); break;
      case 'hair': this.sound('good'); break;
      case 'wifi': this.sound('off'); break;
      default: this.sound('shot');
    }
  }

  event(e: SimEvent, v: RaceView) {
    const { me } = v, mine = 'k' in e && e.k === me, k = 'k' in e ? v.karts[e.k] : null, at = 'k' in e ? v.poses[e.k] : null;
    switch (e.e) {
      case 'hit':
        this.burst(at!, e.w === 'bag' ? 'bill' : null, e.w === 'crutch' ? '#f1ecdf' : '#6fe0ff', 9);
        if (mine) { this.shake = 0.3; this.sound('hit'); }
        else if (e.by === me && me >= 0) { this.say(({ blast: 'You soaked ', crutch: 'You whacked ', kart: 'You flattened ' } as Record<string, string>)[e.w] ?? 'You bagged '); this.msg += nameOf(k!) + '!'; this.sound('good'); }
        break;
      case 'block': this.burst(at!, null, '#ffe99a'); if (mine) { this.say('Paw block!'); this.sound('good'); } break;
      case 'item': if (mine) { this.roll = WHEEL; this.leaves = e.it === 'ticket' ? e.t + WHEEL + SWAP_HOLD : 0; this.sound('box'); } break;
      case 'gone': if (mine) { this.leaves = 0; this.say('Your flight left without you'); this.sound('off'); } break;
      case 'nope': if (mine && e.why !== 'busy') this.say(e.why === 'first' ? 'You are already in first' : 'Nobody to use it on'); break;
      case 'use': this.used(e, v); break;
      case 'boost': if (mine) this.boostSound(k!); break;
      case 'lap': if (mine) { this.say(e.lap === v.laps ? 'FINAL LAP' : 'LAP ' + e.lap); this.sound('lap'); } break;
      case 'fin': if (mine) this.sound('win'); break;
      case 'crash': this.burst(e, null, '#ff9a3a', 12); this.burst(e, null, '#5e5e70', 8); if (this.close(e, v)) this.sound('crash'); break;
      case 'smash': this.burst(e, null, '#ffd23c'); if (mine) this.sound('hit'); break;
      case 'bagcar': this.burst(e, 'bill', null, 8); break;
      case 'vend': this.burst(at!, 'cloud', null, 8); break;
      case 'drop': this.say(`${nameOf(k!)}: Sorry my internet cut out`, 3); this.gone[e.k] = 3; if (!mine) this.sound('off'); break;
      case 'back': if (!mine) this.say(`${nameOf(k!)} is back`, 2); break;
      case 'tp': break;
    }
  }

  private used(e: Extract<SimEvent, { e: 'use' }>, v: RaceView) {
    const k = v.karts[e.k], { me } = v, mine = e.k === me, target = e.to.length ? v.karts[e.to[0]] : null, hitMe = me >= 0 && e.to.includes(me);
    if (mine && !e.n) this.usedMine(e.it, k); // online, the sound already played on the press
    if (e.it === 'hair') {
      if (mine) this.say(e.to.length ? 'Broccoli blocked ' + (e.to.length === 1 ? nameOf(target!) : e.to.length + ' karts') : 'Nobody is behind you');
      else if (hitMe) { this.sound('hair'); this.say(nameOf(k) + ' grew the broccoli!', 2); }
    }
    if (e.it === 'vape' && !mine && Math.abs(k.prog - v.karts[v.focus].prog) < 60) this.say(nameOf(k) + ' hit the vape!');
    if (e.it === 'ticket' && target) {
      this.fly = 1.5;
      if (mine || hitMe) { this.flash = 0.35; if (hitMe) this.sound('fly'); }
      this.say(mine ? 'Cancun! You swapped with ' + nameOf(target) : hitMe ? nameOf(k) + ' flew off with first!' : nameOf(k) + ' swapped with ' + nameOf(target), 2.2);
    }
    if (e.it === 'wifi' && target) {
      if (hitMe) { this.black = 1.7; this.sound('off'); } else if (mine) this.say(nameOf(target) + ': internet cut out', 2);
    }
  }
  private close(p: { x: number; y: number }, v: RaceView) { const q = v.poses[v.focus]; return Math.hypot(p.x - q.x, p.y - q.y) < 900; }

  step(dt: number, v: RaceView) {
    for (const q of ['msgT', 'shake', 'flash', 'fly', 'black', 'roll'] as const) if (this[q] > 0) this[q] -= dt;
    this.gone = this.gone.map((t) => Math.max(0, (t ?? 0) - dt));
    const count = Math.ceil(-v.time);
    if (count !== this.lastCount) { if (count >= 0 && count < 3 && this.lastCount <= 9 && v.time < 0.2) this.sound(count === 0 ? 'go' : 'tick'); else if (count === 3) this.sound('tick'); this.lastCount = count; }
    v.karts.forEach((k, i) => {
      const p = v.poses[i], mine = i === v.focus;
      if (k.vape > 0 && Math.random() < dt * 24) {
        const b = mine ? 14 : -22, e = mine ? (Math.random() < 0.5 ? -22 : 22) : 0;
        this.puff(p.x + Math.cos(p.a) * b - Math.sin(p.a) * e, p.y + Math.sin(p.a) * b + Math.cos(p.a) * e, 'cloud', null);
      }
      if (k.drift && Math.random() < dt * 14) {
        if (k.kart === 'julian') this.puff(p.x, p.y, 'note', null);
        if (k.kart === 'marko') this.puff(p.x, p.y, null, ['#ffffff', '#ff8fc0', '#ffe05a', '#8fc7e8'][(Math.random() * 4) | 0]);
      }
    });
    for (const c of v.cars) if (c.w > 0 && !c.gone && Math.random() < dt * 7) this.puff(c.x, c.y, null, ['#8d8d9c', '#5e5e70', '#ff9a3a'][(Math.random() * 3) | 0]);
    for (const p of this.parts) { p.t -= dt; p.h += p.vh * dt; }
    this.parts = this.parts.filter((p) => p.t > 0);
  }
}
