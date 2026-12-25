import { expect, test, type Page } from '@playwright/test';
import { cfg, closeAll, drive, go, kart, room, sameOrder, start, type Net } from './helpers';

/** Watches every kart on every frame and reports the biggest jumps, not counting real swaps. */
const watch = (p: Page) => p.evaluate(() => {
  const w = window as never as { __jumps: { own: number; other: number; frames: number; back: number } }, r = window.__fhgp.race!;
  w.__jumps = { own: -99, other: -99, frames: 0, back: 0 };
  let last: { x: number; y: number; ep: number }[] | null = null, t0 = performance.now(), skip = 0;
  const f = () => {
    if (window.__fhgp.race !== r) return;
    const now = performance.now(), dt = Math.min(0.1, (now - t0) / 1000); t0 = now;
    const cur = r.karts.map((k, i) => ({ x: r.poses[i].x, y: r.poses[i].y, ep: k.ep }));
    if (last && dt < 0.05 && r.time > 0.5) cur.forEach((c, i) => {
      if (c.ep !== last![i].ep) { if (i === r.me) skip = 3; return; }
      if (i === r.me && skip-- > 0) return;
      const extra = Math.hypot(c.x - last![i].x, c.y - last![i].y) - 600 * dt - 8;
      const key = i === r.me ? 'own' : 'other';
      w.__jumps[key] = Math.max(w.__jumps[key], extra);
    });
    last = cur; w.__jumps.frames++;
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
});
const jumps = (p: Page) => p.evaluate(() => (window as never as { __jumps: { own: number; other: number; frames: number } }).__jumps);

/** Milliseconds from a real key press to the kart starting to turn. */
const steerLag = (p: Page) => p.evaluate(async () => {
  const r = window.__fhgp.race!, k = r.karts[r.me];
  window.__drive({ stop: true }); clearInterval((window as never as { __driver: number }).__driver);
  for (const c of ['KeyA', 'KeyD', 'Space']) document.body.dispatchEvent(new KeyboardEvent('keyup', { code: c, bubbles: true }));
  await new Promise((ok) => setTimeout(ok, 500));
  const s0 = k.steer, t0 = performance.now();
  document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', bubbles: true }));
  while (Math.abs(k.steer - s0) < 0.05 && performance.now() - t0 < 2000) await new Promise((ok) => requestAnimationFrame(ok));
  document.body.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', bubbles: true }));
  return performance.now() - t0;
});

const BAD: Net = { delay: 150, jitter: 30, bad: 0.02, badMs: 350 };

test('bad connection: 150 ms each way, 30 ms jitter, 2% badly late', async ({ browser }) => {
  const { pages } = await room(browser, ['Ana', 'Bo'], BAD);
  await cfg(pages[0], 'size:6', 'laps:1');
  await start(pages, 'gym');
  await Promise.all(pages.map((p, i) => drive(p, { items: true, lane: i ? 30 : -30 })));
  await go(pages[0]);
  await Promise.all(pages.map(watch));
  await pages[0].waitForTimeout(3000);
  const lag = await steerLag(pages[0]);
  await drive(pages[0], { items: true, lane: -30 });
  const o = await sameOrder(pages);
  const j = await Promise.all(pages.map(jumps));
  console.log('steer lag ms', Math.round(lag), 'jumps', JSON.stringify(j));
  expect(lag).toBeLessThan(60);
  for (const q of j) { expect(q.frames).toBeGreaterThan(300); expect(q.other).toBeLessThan(16); expect(q.own).toBeLessThan(16); }
  expect(o.length).toBe(6);
  await closeAll(pages);
});

for (const net of [undefined, BAD])
  test(`Cancun between two humans, no snapping back${net ? ', on a bad connection' : ''}`, async ({ browser }) => {
    const { pages: [a, b] } = await room(browser, ['Ana', 'Bo'], net);
    await cfg(a, 'fill:false', 'items:off', 'laps:3');
    await start([a, b]);
    await drive(a, { lane: -20 }); // Bo stays parked near the start
    await go(a);
    await a.waitForTimeout(3500);
    await b.evaluate(() => window.__fhgp.net!.send({ t: 'test', give: 'ticket' }));
    await b.waitForFunction(() => { const r = window.__fhgp.race!; return r.karts[r.me].item === 'ticket' && r.karts[r.me].roll <= 0; });
    await b.waitForTimeout(1000);
    const [a0, b0] = await Promise.all([kart(a), kart(b)]);
    expect(a0.prog).toBeGreaterThan(b0.prog + 40);
    const log = (p: Page) => p.evaluate(() => { const r = window.__fhgp.race!, out: number[] = []; (window as never as { __log: number[] }).__log = out; const f = () => { out.push(r.karts[r.me].prog); if (out.length < 400) requestAnimationFrame(f); }; f(); });
    await Promise.all([log(a), log(b)]);
    await b.keyboard.press('KeyE');
    await b.waitForFunction((p) => { const r = window.__fhgp.race!; return r.karts[r.me].prog > p; }, a0.prog - 10);
    await a.waitForFunction((p) => { const r = window.__fhgp.race!; return r.karts[r.me].prog < p; }, a0.prog - 20);
    await a.waitForTimeout(2500);
    const [a1, b1] = await Promise.all([kart(a), kart(b)]);
    expect(b1.prog).toBeGreaterThan(a0.prog - 5);
    expect(a1.prog).toBeLessThan(a0.prog);
    expect(b1.rank).toBe(1); expect(a1.rank).toBe(2);
    // Exactly one big jump each: there, and never back again.
    for (const p of [a, b]) {
      const big = await p.evaluate(() => (window as never as { __log: number[] }).__log.reduce((n, v, i, l) => n + (i && Math.abs(v - l[i - 1]) > 15 ? 1 : 0), 0));
      expect(big).toBe(1);
    }
    // And each window agrees about the other's kart.
    const seen = await a.evaluate(() => window.__fhgp.race!.karts[1].prog);
    expect(Math.abs(seen - (await kart(b)).prog)).toBeLessThan(net ? 16 : 8);
    await closeAll([a, b]);
  });
