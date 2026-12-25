import { expect, test } from '@playwright/test';
import { cfg, closeAll, drive, room, sameOrder, start } from './helpers';

test('2 players only finish and agree', async ({ browser }) => {
  const { pages } = await room(browser, ['Ana', 'Bo']);
  await cfg(pages[0], 'fill:false', 'laps:1');
  await expect(pages[0].locator('[data-f=startrace]')).toHaveText('Start 1v1');
  await start(pages);
  await Promise.all(pages.map((p, i) => drive(p, { items: true, lane: i ? 30 : -30, drift: true })));
  const o = await sameOrder(pages);
  expect(o.length).toBe(2);
  expect(o.join()).not.toContain('No finish');
  expect(o[0]).toContain('+15|15');
  // Next race keeps the running total.
  await pages[0].click('[data-f=next]');
  await pages[1].click('[data-f="c:gym"]'); await pages[0].click('[data-f="c:gym"]'); // both voted, so it starts
  await pages[1].waitForFunction(() => window.__fhgp.race?.course === 'gym' && window.__fhgp.race.ready);
  await Promise.all(pages.map((p, i) => drive(p, { items: true, lane: i ? 30 : -30 })));
  await pages[0].waitForFunction(() => window.__fhgp.screen === 'race');
  const o2 = await sameOrder(pages);
  const totals = o2.map((r) => Number(r.split('|').pop())).sort((a, b) => b - a);
  expect(totals.reduce((a, b) => a + b)).toBe(54);
  await closeAll(pages);
});

for (const [course, n] of [['round', 6], ['cards', 8]] as const)
  test(`2 players plus CPUs on ${course}`, async ({ browser }) => {
    const { pages } = await room(browser, ['Ana', 'Bo']);
    await cfg(pages[0], `size:${n}`, 'laps:1', 'items:chaos');
    await expect(pages[0].locator('[data-f=startrace]')).toHaveText(`Start ${n} player race`);
    await start(pages, course);
    await Promise.all(pages.map((p, i) => drive(p, { items: true, lane: i ? 25 : -25 })));
    expect((await sameOrder(pages)).length).toBe(n);
    await closeAll(pages);
  });
