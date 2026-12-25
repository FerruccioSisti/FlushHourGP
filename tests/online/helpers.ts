import { expect, type Browser, type Page } from '@playwright/test';

export interface Net { delay: number; jitter: number; bad: number; badMs: number }

/** One browser window with its own storage, like a different person's computer. */
export async function person(browser: Browser, name: string, net?: Net): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 500 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => { throw new Error(`${name}: ${e.message}`); });
  await page.addInitScript({ path: 'tests/tools/drive.js' });
  await page.addInitScript((n) => { try { if (!localStorage.getItem('fhgp-me')) localStorage.setItem('fhgp-me', JSON.stringify({ name: n })); } catch { /* about:blank */ } }, name);
  if (net) await page.routeWebSocket(/\/ws\//, (ws) => {
    const server = ws.connectToServer();
    // Late messages hold up the ones behind them, the way a real connection does.
    const lane = (send: (m: string | Buffer) => void) => {
      let free = 0;
      const queue: (string | Buffer)[] = []; // first in, first out, always
      return (m: string | Buffer) => {
        const late = net.delay + (Math.random() * 2 - 1) * net.jitter + (Math.random() < net.bad ? net.badMs : 0);
        free = Math.max(free, Date.now() + late);
        queue.push(m);
        setTimeout(() => { try { send(queue.shift()!); } catch { /* closed meanwhile */ } }, free - Date.now());
      };
    };
    ws.onMessage(lane((m) => server.send(m)));
    server.onMessage(lane((m) => ws.send(m)));
  });
  return page;
}

export async function makeRoom(host: Page): Promise<string> {
  await host.goto('/');
  await host.click('[data-f=create]');
  await host.waitForSelector('.code');
  return (await host.textContent('.code'))!;
}
export async function joinRoom(p: Page, code: string) {
  await p.goto('/r/' + code);
  await p.click('[data-f=joinlink]');
  await p.waitForSelector('.code');
}
export async function room(browser: Browser, names: string[], net?: Net) {
  const pages = await Promise.all(names.map((n) => person(browser, n, net)));
  const code = await makeRoom(pages[0]);
  for (const p of pages.slice(1)) await joinRoom(p, code); // in order, so we know who is next host
  await expect(pages[0].locator('.slot:not(.cpu):not(.open)')).toHaveCount(names.length);
  return { pages, code };
}
export const cfg = async (host: Page, ...keys: string[]) => { for (const k of keys) { await host.click(`[data-f="${k}"]`); await expect(host.locator(`[data-f="${k}"]`)).toHaveAttribute('aria-pressed', 'true'); } };

/** Host presses Start and skips the vote. */
export async function start(pages: Page[], course = 'jackson') {
  await pages[0].click('[data-f=startrace]');
  await pages[0].click(`[data-f="h:${course}"]`);
  await Promise.all(pages.map((p) => p.waitForFunction(() => window.__fhgp.screen === 'race' && window.__fhgp.race?.ready)));
}
export const drive = (p: Page, opt: object = {}) => p.evaluate((o) => window.__drive(o), opt);
export const go = (p: Page) => p.waitForFunction(() => (window.__fhgp.race?.time ?? -9) > 0.1);

/** Final order as each window shows it: "1 Name time". */
export async function order(p: Page): Promise<string[]> {
  await p.waitForSelector('table.results', { timeout: 100_000 });
  return p.$$eval('table.results tbody tr', (rows) => rows.map((r) => [...r.querySelectorAll('td')].map((t) => t.textContent).join('|')));
}
export async function sameOrder(pages: Page[]): Promise<string[]> {
  const all = await Promise.all(pages.map(order));
  for (const o of all) expect(o).toEqual(all[0]);
  return all[0];
}
export const kart = (p: Page) => p.evaluate(() => { const r = window.__fhgp.race!; return { ...r.karts[r.me], time: r.time }; });
export const closeAll = (pages: Page[]) => Promise.all(pages.map((p) => p.context().close()));

declare global {
  interface Window {
    __drive(o?: object): void;
    __fhgp: { screen: string; race: import('../../src/client/netrace').NetRace | null; net: import('../../src/client/net').Net | null; room: import('../../src/shared/protocol').RoomInfo | null; stage: import('../../src/client/stage').Stage };
  }
}
