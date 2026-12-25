import { DurableObject } from 'cloudflare:workers';
import { CODE_CHARS } from '../shared/protocol';
import { Room, type RoomHost, type SavedRoom } from './room';

interface Env { ROOMS: DurableObjectNamespace<GameRoom>; ASSETS: Fetcher; TEST_HOOKS?: string }

/** How long an empty room waits for someone to come back. */
const EMPTY_MS = 2 * 60_000;
const CODE = new RegExp(`^[${CODE_CHARS}]{4}$`);

export class GameRoom extends DurableObject<Env> {
  private room: Room<WebSocket> | null = null;
  private loop: ReturnType<typeof setInterval> | null = null;
  private shot: ReturnType<typeof setTimeout> | null = null;
  private saved = '';

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // A quiet lobby is put to sleep to save the free plan's daily allowance. Wake it from storage.
    void ctx.blockConcurrencyWhile(async () => {
      const s = await ctx.storage.get<SavedRoom>('room');
      if (s) this.room = Room.restore(s, this.host(), ctx.getWebSockets().map((ws) => [ws, (ws.deserializeAttachment() as number | null) ?? 0]));
    });
  }

  private host(): RoomHost<WebSocket> {
    return {
      send: (ws, data) => { try { ws.send(data); } catch { /* closing: webSocketClose will follow */ } },
      close: (ws, code, why) => { try { ws.close(code, why); } catch { /* already closed */ } },
      now: () => Date.now(),
      random: () => Math.random(),
      setLoop: (on) => {
        if (this.loop) clearInterval(this.loop);
        this.loop = on ? setInterval(() => this.room?.tick(), 1000 / 60) : null;
      },
      setTimer: (ms) => {
        if (this.shot) clearTimeout(this.shot);
        this.shot = ms === null ? null : setTimeout(() => this.room?.timer(), ms);
      },
      save: (s) => {
        const j = JSON.stringify(s);
        if (j !== this.saved) { this.saved = j; void this.ctx.storage.put('room', s); }
      },
      empty: (on) => { void (on ? this.ctx.storage.setAlarm(Date.now() + EMPTY_MS) : this.ctx.storage.deleteAlarm()); },
      testHooks: this.env.TEST_HOOKS === '1',
    };
  }

  /** Takes this code for a new room. False if it is in use. */
  async claim(code: string): Promise<boolean> {
    if (this.room) return false;
    this.room = new Room(code, this.host());
    this.room.save();
    await this.ctx.storage.setAlarm(Date.now() + EMPTY_MS); // in case nobody ever connects
    return true;
  }

  async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    if (!this.room) {
      server.send(JSON.stringify({ t: 'fatal', code: 'missing', msg: 'That room does not exist any more. Check the code, or make a new room.' }));
      server.close(4000, 'missing');
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    if (!this.room || (typeof data === 'string' ? data.length : data.byteLength) > 2000) return;
    const before = this.room.memberId(ws);
    this.room.message(ws, data);
    if (!before) ws.serializeAttachment(this.room.memberId(ws));
  }
  webSocketClose(ws: WebSocket) { this.room?.disconnect(ws); }
  webSocketError(ws: WebSocket) { this.room?.disconnect(ws); }

  async alarm() {
    if (this.room?.members.some((m) => m.conn !== null)) return;
    this.room = null; this.saved = '';
    await this.ctx.storage.deleteAll();
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api/room' && req.method === 'POST') {
      for (let i = 0; i < 20; i++) {
        const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');
        if (await env.ROOMS.getByName(code).claim(code)) return Response.json({ code });
      }
      return Response.json({ error: 'No free room codes. Try again.' }, { status: 503 });
    }
    const ws = url.pathname.match(/^\/ws\/([A-Za-z]{4})$/);
    if (ws) {
      const code = ws[1].toUpperCase();
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      if (!CODE.test(code)) return new Response('Bad room code', { status: 404 });
      return env.ROOMS.getByName(code).fetch(req);
    }
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws/')) return new Response('Not found', { status: 404 });

    // Room links and the home page: fill in full addresses so Discord can show the preview.
    const page = await env.ASSETS.fetch(new Request(new URL('/', url), { headers: req.headers }));
    const room = url.pathname.match(/^\/r\/([A-Za-z]{4})\/?$/)?.[1].toUpperCase();
    const title = room ? `Race me in room ${room} | Flush Hour GP` : 'Flush Hour GP';
    return new HTMLRewriter()
      .on('meta[property="og:title"], meta[name="twitter:title"]', { element: (e) => { e.setAttribute('content', title); } })
      .on('meta[property="og:image"], meta[name="twitter:image"]', { element: (e) => { e.setAttribute('content', `${url.origin}/og.png`); } })
      .on('meta[property="og:url"]', { element: (e) => { e.setAttribute('content', url.origin + url.pathname); } })
      .transform(page);
  },
} satisfies ExportedHandler<Env>;
