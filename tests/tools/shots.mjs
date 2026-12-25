// Photographs every screen, desktop and 390 px wide, into screenshots/.
// Needs the test server: npm run serve:test   Then: npm run shots
import fs from 'node:fs';
import { chromium } from '@playwright/test';
const BASE = process.env.BASE ?? 'http://localhost:8799', OUT = 'screenshots';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch();
const open = async (name, size = 'desk') => {
  const c = await b.newContext(size === 'desk' ? { viewport: { width: 1280, height: 760 } } : size === 'land' ? { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await c.newPage();
  p.on('pageerror', (e) => console.log('PAGE ERROR', name, e.message));
  await p.addInitScript({ path: 'tests/tools/drive.js' });
  await p.addInitScript((n) => { if (!localStorage.getItem('fhgp-me')) localStorage.setItem('fhgp-me', JSON.stringify({ name: n })); }, name);
  p.shot = (n, full = false) => p.screenshot({ path: `${OUT}/${n}.png`, fullPage: full });
  // Full page shots without the sticky bar floating in the middle.
  p.tall = async (n) => { await p.addStyleTag({ content: '.bar{position:static!important}' }); await p.shot(n, true); };
  return p;
};
const group = (names) => (process.argv[2] ? names.filter((n) => n[0] === process.argv[2]) : names);

const solo = async (tag) => {
  const p = await open('Ferruccio', tag);
  await p.goto(BASE); await p.waitForFunction(() => window.__fhgp); await p.waitForTimeout(1200); await p.tall(`title-${tag}`);
  await p.click('[data-f=settings]'); await p.waitForTimeout(200); await p.shot(`settings-${tag}`);
  await p.evaluate(() => { document.querySelector('dialog').scrollTop = 500; }); await p.shot(`settings2-${tag}`); await p.click('[data-f=close]');
  await p.click('[data-f=solo]'); await p.waitForTimeout(300); await p.tall(`solo-${tag}`);
};
const courses = async (id, tag) => {
  const p = await open('Ferruccio', tag);
  await p.goto(BASE); await p.click('[data-f=solo]'); await p.click(`[data-f="c:${id}"]`); await p.click('[data-f=go]');
  await p.evaluate(() => __drive({ items: true, drift: true })); await p.waitForTimeout(tag === 'desk' ? 9500 : 6000); await p.shot(`race-${id}-${tag}`);
};
const online = async () => {
  const [a, m, c, l] = await Promise.all([open('Ferruccio'), open('Marko', 'phone'), open('Moe G'), open('Violet', 'land')]);
  await a.goto(BASE); await a.click('[data-f=create]'); await a.waitForSelector('.code');
  const code = await a.textContent('.code');
  await m.goto(`${BASE}/r/${code}`); await m.waitForTimeout(500); await m.shot('joinlink-phone');
  for (const p of [m, c, l]) { if (p !== m) await p.goto(`${BASE}/r/${code}`); await p.click('[data-f=joinlink]'); await p.waitForSelector('.code'); }
  await a.click('[data-f="size:6"]'); await a.click('[data-f="laps:1"]'); await a.click('[data-f="items:chaos"]'); await m.click('[data-f=ready]'); await a.waitForTimeout(1000);
  await Promise.all([a.shot('room-desk'), m.shot('room-phone')]);
  await Promise.all([a.shot('room-full-desk', true), m.shot('room-full-phone', true), l.shot('room-land')]);
  await a.click('[data-f=startrace]'); await m.waitForSelector('.votes'); await a.click('[data-f="c:gym"]'); await m.click('[data-f="c:gym"]'); await c.click('[data-f="c:round"]'); await a.waitForTimeout(400);
  await Promise.all([a.shot('vote-desk'), m.shot('vote-phone')]);
  await a.click('[data-f="h:gym"]');
  await a.waitForFunction(() => window.__fhgp.race?.time > -2.5); await a.shot('count-desk');
  for (const [i, p] of [a, m, c, l].entries()) await p.evaluate((lane) => __drive({ lane }), (i - 1.5) * 28);
  await a.waitForFunction(() => window.__fhgp.race?.time > 5); await Promise.all([a.shot('online-desk'), m.shot('online-phone'), l.shot('online-land')]);
  const give = (p, it) => p.evaluate((give) => __fhgp.net.send({ t: 'test', give }), it), use = async (p, it) => { await give(p, it); await p.waitForTimeout(1150); await p.evaluate(() => { for (const t of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(t, { code: 'KeyE', bubbles: true })); }); };
  const byRank = async () => { const r = []; for (const p of [a, m, c, l]) r.push([await p.evaluate(() => { const v = __fhgp.race; return v.karts[v.me].rank; }), p]); return r.sort((x, y) => x[0] - y[0]).map((x) => x[1]); };
  let o = await byRank(); await use(o[0], 'hair'); await o[3].waitForTimeout(1200); await o[3].shot('hair');
  o = await byRank(); await use(o[3], 'vape'); await o[3].waitForTimeout(500); await o[3].shot('vape');
  o = await byRank(); await use(o[2], 'wifi'); await o[2].waitForTimeout(400); await Promise.all(o.map((p, i) => p.shot(`cutout-${i}`)));
  await Promise.all([a, m, c, l].map((p) => p.waitForSelector('table.results', { timeout: 90000 })));
  await Promise.all([a.shot('results-desk'), m.shot('results-phone'), l.shot('results-land')]);
};
const og = async () => {
  const p = await open('x'); await p.goto(BASE); await p.waitForFunction(() => window.__fhgp);
  await p.click('[data-f=solo]'); await p.click('[data-f="c:jackson"]'); await p.click('[data-f=go]'); await p.evaluate(() => __drive({}));
  await p.waitForTimeout(6200);
  await p.evaluate(() => { const g = document.querySelector('#g'), c = document.createElement('canvas'); c.id = 'og'; c.width = 1200; c.height = 630; c.style.cssText = 'position:fixed;inset:0;z-index:99'; document.body.append(c);
    const st = __fhgp.stage, x = c.getContext('2d'); st.paused = true; st.opts.attract = true; st.opts.note = undefined;
    requestAnimationFrame(() => requestAnimationFrame(() => { x.imageSmoothingEnabled = false; x.fillStyle = '#1c1830'; x.fillRect(0, 0, 1200, 630); x.drawImage(g, 0, 0, 384, 210, 24, 0, 1152, 630); window.ogReady = 1; })); });
  await p.waitForFunction(() => window.ogReady); await p.setViewportSize({ width: 1200, height: 760 }); await p.locator('#og').screenshot({ path: process.argv[2] === 'g' ? 'public/og.png' : `${OUT}/og.png` });
};
const jobs = group([['s', () => solo('desk')], ['s', () => solo('phone')], ...['jackson', 'gym', 'cards', 'bank', 'round'].flatMap((id) => [['c', () => courses(id, 'desk')], ['c', () => courses(id, 'phone')]]), ['o', online], ['g', og]]);
await Promise.all(jobs.map(([, f]) => f().catch((e) => console.log('FAILED', e.message))));
await b.close();
