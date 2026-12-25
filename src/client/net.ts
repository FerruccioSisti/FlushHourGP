import type { CourseId } from '../shared/data';
import { PROTOCOL, type ClientMsg, type FatalCode, type RaceInfo, type RoomInfo, type ServerMsg } from '../shared/protocol';
import type { SimEvent } from '../shared/sim';
import type { DriverId, KartId } from '../shared/data';

export interface NetHandlers {
  room(r: RoomInfo): void;
  race(r: RaceInfo): void;
  events(l: SimEvent[]): void;
  snapshot(b: ArrayBuffer): void;
  toast(msg: string): void;
  fatal(code: FatalCode, msg: string): void;
  status(connected: boolean): void;
}

const tokKey = (code: string) => `fhgp-room-${code}`;
const memory = new Map<string, string>(); // used when session storage is blocked
export const savedToken = (code: string) => { try { return sessionStorage.getItem(tokKey(code)); } catch { return memory.get(code) ?? null; } };
const saveToken = (code: string, t: string | null) => {
  if (t) memory.set(code, t); else memory.delete(code);
  try { if (t) sessionStorage.setItem(tokKey(code), t); else sessionStorage.removeItem(tokKey(code)); } catch { /* memory copy is enough */ }
};

export async function createRoom(): Promise<string> {
  const r = await fetch('/api/room', { method: 'POST' });
  if (!r.ok) throw new Error('Could not make a room right now. Try again in a moment.');
  return ((await r.json()) as { code: string }).code;
}

/** One connection to a room. Reconnects by itself and gets the same seat back. */
export class Net {
  id = 0;
  rtt = 0;
  connected = false;
  pings: Record<number, number> = {};
  private ws: WebSocket | null = null;
  private samples: { rtt: number; off: number }[] = [];
  private offset = 0;
  private tries = 0;
  private closed = false;
  private pinger: ReturnType<typeof setInterval>;
  private lastPing = 0;
  private lastHeard = performance.now();
  private hiddenAt = performance.now();
  /** While racing, the race sends the pings so the total stays at 20 messages a second. */
  racing = false;

  constructor(readonly code: string, private me: { name: string; driver?: DriverId; kart?: KartId }, private readonly h: NetHandlers) {
    this.open();
    this.pinger = setInterval(() => {
      if (!this.connected) return;
      // Hidden tabs keep quietly pinging for an hour, so the free server doesn't fall asleep on a lobby.
      if (document.hidden ? performance.now() - this.hiddenAt < 3_600_000 : !this.racing) this.maybePing();
      // The connection looks alive but nothing is coming through: start again.
      if (this.racing && !document.hidden && performance.now() - this.lastHeard > 4000) this.ws?.close();
    }, 1000);
    document.addEventListener('visibilitychange', this.visible);
    addEventListener('pagehide', this.bye);
    addEventListener('online', this.retryNow);
  }
  private visible = () => { this.lastHeard = this.hiddenAt = performance.now(); this.send({ t: 'away', on: document.hidden }); if (!document.hidden) this.retryNow(); };
  private bye = () => this.ws?.close();
  private retryNow = () => { if (!this.connected && !this.closed && this.ws?.readyState !== WebSocket.CONNECTING) this.open(); };

  private open() {
    const old = this.ws, ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/${this.code}`);
    this.ws = ws;
    if (old && old.readyState <= 1) old.close();
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hi', v: PROTOCOL, ...this.me, tok: savedToken(this.code) ?? undefined } satisfies ClientMsg));
    ws.onmessage = (e) => {
      if (this.ws !== ws || this.closed) return;
      this.lastHeard = performance.now();
      if (typeof e.data !== 'string') this.h.snapshot(e.data as ArrayBuffer); else this.onMsg(JSON.parse(e.data) as ServerMsg);
    };
    ws.onclose = () => {
      if (this.ws !== ws || this.closed) return;
      if (this.connected) { this.connected = false; this.h.status(false); }
      const wait = [150, 500, 1000, 2000, 3000][Math.min(this.tries++, 4)];
      setTimeout(this.retryNow, wait);
    };
  }

  private onMsg(m: ServerMsg) {
    switch (m.t) {
      case 'hi':
        this.id = m.id; saveToken(this.code, m.tok); this.connected = true; this.tries = 0;
        this.samples = []; this.offset = m.now - performance.now();
        this.h.status(true);
        if (document.hidden) this.send({ t: 'away', on: true });
        this.ping(); setTimeout(() => this.ping(), 200); setTimeout(() => this.ping(), 500);
        break;
      case 'pong': {
        const now = performance.now(), rtt = now - m.c;
        if (rtt < 0 || rtt > 10000) break;
        this.samples.push({ rtt, off: m.s + rtt / 2 - now });
        if (this.samples.length > 8) this.samples.shift();
        this.rtt = this.samples.reduce((a, s) => a + s.rtt, 0) / this.samples.length;
        // The quickest round trip has the least guesswork in it.
        const best = this.samples.reduce((a, s) => (s.rtt < a.rtt ? s : a));
        this.offset = best.off;
        this.pings = m.pings;
        this.h.toast(''); // lets the screen refresh the ping numbers
        break;
      }
      case 'room': this.h.room(m.r); break;
      case 'race': this.h.race(m.r); break;
      case 'ev': this.h.events(m.l); break;
      case 'toast': this.h.toast(m.msg); break;
      case 'fatal': { const { code, msg } = m; this.dispose(); if (code !== 'elsewhere') saveToken(this.code, null); this.h.fatal(code, msg); break; }
    }
  }

  /** Server clock, in ms. */
  now() { return performance.now() + this.offset; }
  ping() { this.lastPing = performance.now(); this.send({ t: 'ping', c: this.lastPing, rtt: this.rtt }); }
  maybePing(): boolean { if (performance.now() - this.lastPing < 5000) return false; this.ping(); return true; }

  send(m: ClientMsg) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  sendBin(b: ArrayBuffer) { if (this.connected && this.ws?.readyState === WebSocket.OPEN) this.ws.send(b); }
  vote(course: CourseId) { this.send({ t: 'vote', course }); }
  remember(driver: DriverId, kart: KartId) { this.me = { ...this.me, driver, kart }; }

  leave() { this.send({ t: 'leave' }); saveToken(this.code, null); this.dispose(); }
  private dispose() {
    this.closed = true; this.connected = false;
    clearInterval(this.pinger);
    document.removeEventListener('visibilitychange', this.visible);
    removeEventListener('pagehide', this.bye); removeEventListener('online', this.retryNow);
    const ws = this.ws;
    setTimeout(() => ws?.close(), 50);
  }
}
