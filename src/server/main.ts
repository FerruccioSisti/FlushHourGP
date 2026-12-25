// The whole game in one program: the built page, rooms and WebSockets. Started by `npm start`.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { fillPreview, GameServer, originOf } from './app';

const PORT = Number(process.env.PORT) || 8787;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client');
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.woff': 'font/woff' };
const SMALLER = new Set(['.html', '.js', '.css', '.json']);

interface File { body: Buffer; gz?: Buffer; type: string; tag: string; cache: string }
const files = new Map<string, File>();
if (!fs.existsSync(path.join(ROOT, 'index.html'))) { console.error('The game is not built yet. Run "npm run build" first.'); process.exit(1); }
for (const f of fs.readdirSync(ROOT, { recursive: true, withFileTypes: true })) {
  if (!f.isFile()) continue;
  const full = path.join(f.parentPath, f.name), url = '/' + path.relative(ROOT, full).replaceAll('\\', '/'), ext = path.extname(f.name), body = fs.readFileSync(full);
  files.set(url, {
    body, gz: SMALLER.has(ext) ? gzipSync(body) : undefined, type: TYPES[ext] ?? 'application/octet-stream', tag: `"${createHash('sha1').update(body).digest('hex').slice(0, 16)}"`,
    // Built files have their contents in the name, so they never change.
    cache: url.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600',
  });
}
const page = files.get('/index.html')!.body.toString();

const game = new GameServer(process.env.TEST_HOOKS === '1');
const server = http.createServer((req, res) => {
  if (game.http(req, res)) return;
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
  const url = (req.url ?? '/').split('?')[0], head = req.method === 'HEAD';
  if (url === '/' || url === '/index.html' || /^\/r\/[^/]*\/?$/.test(url)) {
    const html = fillPreview(page, url, originOf(req));
    res.writeHead(200, { 'content-type': TYPES['.html'], 'cache-control': 'no-cache' }).end(head ? undefined : html);
    return;
  }
  const f = files.get(url);
  if (!f) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
  if (req.headers['if-none-match'] === f.tag) { res.writeHead(304, { etag: f.tag, 'cache-control': f.cache }).end(); return; }
  const gz = f.gz && /\bgzip\b/.test(String(req.headers['accept-encoding'] ?? '')), body = gz ? f.gz! : f.body;
  res.writeHead(200, { 'content-type': f.type, 'content-length': body.length, 'cache-control': f.cache, etag: f.tag, ...(f.gz ? { vary: 'accept-encoding' } : {}), ...(gz ? { 'content-encoding': 'gzip' } : {}) }).end(head ? undefined : body);
});
server.on('upgrade', (req, socket, head) => { if (!game.upgrade(req, socket, head)) socket.destroy(); });
server.listen(PORT, '0.0.0.0', () => console.log(`Flush Hour GP is running at http://localhost:${PORT}`));

// Render asks nicely before it stops the old version.
for (const s of ['SIGTERM', 'SIGINT'] as const) process.on(s, () => { game.stop(); server.close(); setTimeout(() => process.exit(0), 500); });
