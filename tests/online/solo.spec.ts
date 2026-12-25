import { expect, test } from '@playwright/test';
import { drive, person } from './helpers';

test('one person against bots, start to finish, with the server unreachable', async ({ browser }) => {
  const p = await person(browser, 'Ana');
  await p.goto('/');
  await p.click('[data-f=solo]');
  await p.context().setOffline(true);
  await p.click('[data-f="laps:1"]');
  await p.click('[data-f=go]');
  await drive(p, { items: true, drift: true });
  await p.waitForTimeout(8000);
  const { frames, work } = await p.evaluate(() => { const s = window.__fhgp.stage; return { frames: [...s.frames.slice(-300)].sort((a, b) => a - b), work: s.work.slice(-300) }; });
  const avg = work.reduce((a, b) => a + b) / work.length;
  console.log(`8 karts: ${avg.toFixed(2)} ms of work a frame, median frame ${frames[150].toFixed(1)} ms, 95th ${frames[285].toFixed(1)} ms`);
  expect(avg).toBeLessThan(8); // half of a 60 fps frame
  expect(frames[150]).toBeLessThan(18);
  // The menu pauses solo.
  await p.keyboard.press('Escape');
  const t = await p.evaluate(() => window.__fhgp.stage.view!.time);
  await p.waitForTimeout(500);
  expect(await p.evaluate(() => window.__fhgp.stage.view!.time)).toBeCloseTo(t, 1);
  await p.click('[data-f=close]');
  await drive(p, { items: true, drift: true }); // pausing lets go of every key, so press them again
  await p.waitForSelector('table.results', { timeout: 60_000 });
  expect(await p.locator('table.results tbody tr').count()).toBe(8);
  await expect(p.locator('main')).toContainText('Race 1 of 4');
  await expect(p.locator('[data-f="c:jackson"]')).toHaveAttribute('aria-pressed', 'false'); // suggests a new one
  await p.context().close();
});

test('a solo GP: 4 races against the same CPUs, then a winner, then a new one', async ({ browser }) => {
  test.setTimeout(240_000);
  const p = await person(browser, 'Ana');
  await p.goto('/');
  await p.click('[data-f=solo]');
  for (const k of ['c:gym', 'laps:1', 'size:4', 'item:ticket']) await p.click(`[data-f="${k}"]`);
  await p.click('[data-f=go]');
  const cpus = new Set<string>();
  for (let race = 1; race <= 4; race++) {
    if (race > 1) {
      await p.click('[data-f="c:gym"]');
      await expect(p.locator('[data-f=next]')).toHaveText(race === 4 ? 'Final race' : 'Next race');
      if (race === 2) await p.screenshot({ path: 'screenshots/gp-solo-results.png', fullPage: true });
      await p.click('[data-f=next]');
    }
    await p.waitForFunction(() => window.__fhgp.screen === 'soloRace');
    expect(await p.evaluate(() => window.__fhgp.stage.view!.banned)).toEqual(['ticket']);
    cpus.add(await p.evaluate(() => window.__fhgp.stage.view!.karts.slice(1).map((k) => k.driver + k.kart).join()));
    await drive(p, { items: true });
    await p.waitForSelector('table.results', { timeout: 60_000 });
  }
  expect(cpus.size).toBe(1);
  const points = await p.$$eval('table.standings tbody tr', (r) => r.map((x) => Number(x.lastElementChild!.textContent)));
  expect(points.length).toBe(4);
  expect(points.reduce((a, b) => a + b)).toBe(4 * 45);
  expect(await p.locator('h1').first().textContent()).toMatch(/wins? the GP!/);
  await p.setViewportSize({ width: 390, height: 844 });
  await p.screenshot({ path: 'screenshots/gp-solo-final.png', fullPage: true });
  await p.click('[data-f=again]');
  await p.waitForFunction(() => window.__fhgp.screen === 'soloRace');
  await p.keyboard.press('Escape'); await p.click('.leave');
  await expect(p.locator('[data-f=go]')).toHaveText('Start 4 player race');
  await p.context().close();
});

test('keys can be changed, and stick', async ({ browser }) => {
  const p = await person(browser, 'Ana');
  await p.goto('/');
  await p.click('[data-f=settings]');
  await p.click('[data-f="key:up0"]');
  await p.keyboard.press('KeyI');
  await expect(p.locator('[data-f="key:up0"]')).toHaveText('I');
  await p.click('[data-f="cam:far"]');
  await p.click('[data-f=close]');
  await p.reload();
  await expect(p.locator('.guide kbd').first()).toHaveText('I');
  await p.click('[data-f=solo]'); await p.click('[data-f=go]');
  await p.waitForFunction(() => window.__fhgp.stage.view!.time > 0.1);
  await p.keyboard.down('KeyI');
  await p.waitForTimeout(900);
  expect(await p.evaluate(() => { const v = window.__fhgp.stage.view!; return v.karts[v.me].v; })).toBeGreaterThan(80);
  await p.context().close();
});
