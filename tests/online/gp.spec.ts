import { expect, test } from '@playwright/test';
import { cfg, closeAll, drive, room, start } from './helpers';

test('a whole GP: an item switched off, 4 races, a winner everyone agrees on, back to the room', async ({ browser }) => {
  test.setTimeout(240_000);
  const { pages } = await room(browser, ['Ana', 'Bo']);
  const [a, b] = pages;
  await b.setViewportSize({ width: 390, height: 844 });
  await cfg(a, 'laps:1', 'items:chaos', 'size:6');
  // Quick clicks, one after the other, all count.
  await a.evaluate(() => { for (const i of ['ticket', 'hair']) document.querySelector<HTMLElement>(`[data-f="item:${i}"]`)!.click(); });
  await expect(b.locator('[data-f="item:ticket"]')).toHaveAttribute('aria-pressed', 'false');
  await expect(b.locator('[data-f="item:hair"]')).toHaveAttribute('aria-pressed', 'false');
  await expect(b.locator('[data-f="item:ticket"]')).toBeDisabled();
  await a.click('[data-f="item:hair"]');
  await expect(b.locator('[data-f="item:hair"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(a.locator('[data-f="item:hair"]')).toHaveAttribute('aria-pressed', 'true');
  await a.locator('.switches').screenshot({ path: 'screenshots/gp-items-desk.png' });
  await b.locator('.switches').screenshot({ path: 'screenshots/gp-items-phone.png' });

  const seen = new Set<string>();
  for (let race = 1; race <= 4; race++) {
    if (race === 1) await start(pages, 'gym');
    else {
      await expect(a.locator('[data-f=next]')).toHaveText(race === 4 ? 'Final race' : 'Next race');
      await a.click('[data-f=next]');
      await expect(b.locator('main')).toContainText(`Race ${race} of 4`);
      await a.click('[data-f="h:gym"]');
      await Promise.all(pages.map((p) => p.waitForFunction(() => window.__fhgp.screen === 'race' && window.__fhgp.race?.ready)));
    }
    await Promise.all(pages.map((p, i) => drive(p, { items: true, lane: i ? 30 : -30 })));
    while (await a.evaluate(() => window.__fhgp.screen === 'race')) {
      for (const it of await a.evaluate(() => window.__fhgp.race?.karts.map((k) => k.item) ?? [])) if (it) seen.add(it);
      await a.waitForTimeout(150);
    }
    await a.waitForSelector('table.results');
    if (race === 2) await a.screenshot({ path: 'screenshots/gp-results-desk.png' });
  }
  expect(seen.size).toBeGreaterThan(3); expect(seen.has('ticket')).toBe(false);

  const table = (p: typeof a) => p.$$eval('table.standings tbody tr', (r) => r.map((x) => x.textContent));
  await Promise.all(pages.map((p) => p.waitForSelector('table.standings')));
  const rows = await table(a);
  expect(rows.length).toBe(6);
  expect(await table(b)).toEqual(rows);
  expect(await a.locator('h1').first().textContent()).toMatch(/wins? the GP!/);
  await a.screenshot({ path: 'screenshots/gp-final-desk.png', fullPage: true });
  await b.screenshot({ path: 'screenshots/gp-final-phone.png', fullPage: true });
  await expect(b.locator('[data-f=toroom]')).toHaveCount(0);
  // Nobody presses anything: it goes back by itself, with the same people and settings.
  await Promise.all(pages.map((p) => p.waitForSelector('.code', { timeout: 35_000 })));
  await expect(a.locator('[data-f=startrace]')).toBeEnabled();
  expect(await a.evaluate(() => window.__fhgp.room!.cfg.banned)).toEqual(['ticket']);
  expect(await a.evaluate(() => window.__fhgp.room!.members.map((m) => m.points))).toEqual([0, 0]);
  await a.click('[data-f=startrace]');
  await expect(b.locator('main')).toContainText('Race 1 of 4');
  await closeAll(pages);
});
