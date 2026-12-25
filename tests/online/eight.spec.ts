import { expect, test } from '@playwright/test';
import { cfg, closeAll, drive, go, person, room, sameOrder, start } from './helpers';

test('8 players finish a full race and all agree. A ninth is turned away', async ({ browser }) => {
  const names = ['Ana', 'Bo', 'Cy', 'Di', 'Ed', 'Flo', 'Gus', 'Hal'];
  const { pages, code } = await room(browser, names);
  const ninth = await person(browser, 'Ivy');
  await ninth.goto('/r/' + code);
  await ninth.click('[data-f=joinlink]');
  await expect(ninth.locator('.notice')).toContainText(`Room ${code} is full`);
  await ninth.context().close();

  const drivers = await pages[0].evaluate(() => window.__fhgp.room!.members.map((m) => m.driver));
  expect(new Set(drivers).size).toBe(8);
  // Count what one browser really sends while racing. (Reload would change its seat, so hook the live socket.)
  await pages[0].evaluate(() => { const w = window as never as { __sent: number[] }; w.__sent = []; const real = WebSocket.prototype.send; WebSocket.prototype.send = function (d) { w.__sent.push(performance.now()); real.call(this, d); }; });
  await cfg(pages[0], 'items:chaos');
  await start(pages, 'bank');
  await Promise.all(pages.map((p, i) => drive(p, { items: true, lane: (i - 3.5) * 16, drift: i % 2 === 0 })));
  await go(pages[0]);
  // Everyone hears GO at the same moment.
  const clocks = await Promise.all(pages.map((p) => p.evaluate(() => window.__fhgp.race!.info.goAt - (window.__fhgp.net!.now() - Date.now()))));
  expect(Math.max(...clocks) - Math.min(...clocks)).toBeLessThan(60);
  await pages[0].waitForTimeout(10_000);
  const rate = await pages[0].evaluate(() => { const t = (window as never as { __sent: number[] }).__sent, now = performance.now(); return t.filter((x) => x > now - 8000).length / 8; });
  console.log('messages a second:', rate);
  expect(rate).toBeLessThanOrEqual(20.3); expect(rate).toBeGreaterThan(3);
  const o = await sameOrder(pages);
  expect(o.length).toBe(8);
  for (const n of names) expect(o.join()).toContain(n);
  console.log(o.join('\n'));
  await closeAll(pages);
});
