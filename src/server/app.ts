import { randomInt } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { WebSocketServer, type WebSocket } from 'ws';
import { CODE_CHARS } from '../shared/protocol';
import { Room } from './room';

/** How long an empty room waits for someone to come back. */
const EMPTY_MS = 2 * 60_000;
/** Connections that miss a whole beat are gone, even if they never said so. */
const BEAT_MS = 15_000;
/** Far more than friends need. Stops a runaway script filling the memory. */
const MAX_ROOMS = 200;
/** A connection this far behind (bytes) skips updates until it catches up. */
const BEHIND = 64 * 1024;

const CODE = new RegExp(`^[${CODE_CHARS}]{4}$`);

interface Entry { room: Room<WebSocket>; expiry?: NodeJS.Timeout; shot?: NodeJS.Timeout; loop?: NodeJS.Timeout }

/** One bad message must not take everybody's race down with it. */
const guard = (what: string, f: () => void) => { try { f(); } catch (e) { console.error(`Error in ${what}:`, e); } };

/** Every room, plus the /api and /ws addresses. The game server and `npm run dev` both use this. */
export class GameServer {
  private rooms = new Map<string, Entry>();
  private wss = new WebSocketServer({ noServer: true, maxPayload: 2000, perMessageDeflate: false });
  private alive = new WeakSet<WebSocket>();
  private beat = setInterval(() => {
    for (const ws of this.wss.clients) {
      if (!this.alive.has(ws)) { ws.terminate(); continue; }
      this.alive.delete(ws); ws.ping();
    }
  }, BEAT_MS);

  constructor(private readonly testHooks = false) {}

  private create(): string | null {
    if (this.rooms.size >= MAX_ROOMS) return null;
    let code: string;
    do code = Array.from({ length: 4 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join(''); while (this.rooms.has(code));
    const drop = () => { const e = this.rooms.get(code); if (e) { clearInterval(e.loop); clearTimeout(e.shot); clearTimeout(e.expiry); this.rooms.delete(code); } };
    const e: Entry = {
      expiry: setTimeout(drop, EMPTY_MS), // in case nobody ever connects
      room: new Room<WebSocket>(code, {
        send: (ws, data) => { if (ws.readyState === ws.OPEN && (typeof data === 'string' || ws.bufferedAmount < BEHIND)) ws.send(data); },
        close: (ws, c, why) => ws.close(c, why),
        now: () => Date.now(),
        random: () => Math.random(),
        setLoop: (on) => { clearInterval(e.loop); if (on) e.loop = setInterval(() => guard('tick', () => e.room.tick()), 1000 / 60); },
        setTimer: (ms) => { clearTimeout(e.shot); if (ms !== null) e.shot = setTimeout(() => guard('timer', () => e.room.timer()), ms); },
        empty: (on) => { clearTimeout(e.expiry); if (on) e.expiry = setTimeout(drop, EMPTY_MS); },
        testHooks: this.testHooks,
      }),
    };
    this.rooms.set(code, e);
    return code;
  }

  /** Answers /api requests. False if the address is not one of ours. */
  http(req: IncomingMessage, res: ServerResponse): boolean {
    const path = (req.url ?? '/').split('?')[0];
    if (!path.startsWith('/api/')) return false;
    const say = (status: number, body: object) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body)); };
    if (path === '/api/health') say(200, { ok: true });
    else if (path === '/api/room' && req.method === 'POST') { const code = this.create(); if (code) say(200, { code }); else say(503, { error: 'Too many rooms. Try again later.' }); }
    else say(404, { error: 'Not found' });
    return true;
  }

  /** Takes over /ws/CODE connections. False if the address is not one of ours. */
  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer): boolean {
    const m = (req.url ?? '').split('?')[0].match(/^\/ws\/([A-Za-z]{4})$/);
    if (!m) return false;
    this.wss.handleUpgrade(req, socket, head, (ws) => {
      const code = m[1].toUpperCase(), room = CODE.test(code) ? this.rooms.get(code)?.room : undefined;
      ws.binaryType = 'arraybuffer';
      ws.on('error', () => { /* 'close' always follows */ });
      if (!room) {
        ws.send(JSON.stringify({ t: 'fatal', code: 'missing', msg: 'That room does not exist any more. Check the code, or make a new room.' }));
        ws.close(4000, 'missing');
        return;
      }
      this.alive.add(ws);
      ws.on('pong', () => this.alive.add(ws));
      ws.on('message', (data, binary) => { this.alive.add(ws); guard('message', () => room.message(ws, binary ? data as ArrayBuffer : data.toString())); });
      ws.on('close', () => guard('close', () => room.disconnect(ws)));
    });
    return true;
  }

  stop() {
    clearInterval(this.beat);
    for (const e of this.rooms.values()) { clearInterval(e.loop); clearTimeout(e.shot); clearTimeout(e.expiry); }
    this.rooms.clear();
    for (const ws of this.wss.clients) ws.close(1012, 'restarting');
  }
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
/** Discord needs full addresses, and a room link should say which room it is. */
export function fillPreview(html: string, path: string, origin: string): string {
  const room = path.match(/^\/r\/([A-Za-z]{4})\/?$/)?.[1].toUpperCase();
  const set = (h: string, key: string, value: string) => h.replace(new RegExp(`(<meta (?:property|name)="${key}" content=")[^"]*`), (_, a: string) => a + esc(value));
  let h = html;
  for (const k of ['og:title', 'twitter:title']) h = set(h, k, room ? `Race me in room ${room} | Flush Hour GP` : 'Flush Hour GP');
  for (const k of ['og:image', 'twitter:image']) h = set(h, k, `${origin}/og.png`);
  return set(h, 'og:url', origin + (room ? `/r/${room}` : '/'));
}
export const originOf = (req: IncomingMessage) => process.env.RENDER_EXTERNAL_URL ?? `http://${req.headers.host ?? 'localhost'}`;
