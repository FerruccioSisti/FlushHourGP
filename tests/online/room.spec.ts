import { expect, test } from '@playwright/test';
import { cfg, closeAll, drive, go, joinRoom, kart, person, room, sameOrder, start } from './helpers';

const send = (p: import('@playwright/test').Page, m: object) => p.evaluate((x) => window.__fhgp.net!.send(x as never), m);

test('two people grab the same driver at once: one gets it, the other is told', async ({ browser }) => {
  const { pages } = await room(browser, ['Ana', 'Bo']);
  const before = await pages[0].evaluate(() => window.__fhgp.room!.members.map((m) => m.driver));
  await Promise.all(pages.map((p) => send(p, { t: 'pick', driver: 'zein' })));
  await pages[0].waitForFunction(() => window.__fhgp.room!.members.some((m) => m.driver === 'zein'));
  await pages[0].waitForTimeout(300);
  const [a, b] = await Promise.all(pages.map((p) => p.evaluate(() => window.__fhgp.room!.members.map((m) => m.driver))));
  expect(a).toEqual(b);
  expect(a.filter((d) => d === 'zein').length).toBe(1);
  const loser = a[0] === 'zein' ? 1 : 0;
  expect(a[loser]).toBe(before[loser]);
  await expect(pages[loser].locator('.toast')).toContainText('already has Zein');
  await expect(pages[loser].locator('[data-f="d:zein"]')).toBeDisabled();
  await closeAll(pages);
});

test('only the host can start or change settings, on the server too', async ({ browser }) => {
  const { pages } = await room(browser, ['Ana', 'Bo']);
  await expect(pages[1].locator('[data-f=startrace]')).toHaveCount(0);
  await expect(pages[1].locator('[data-f="items:chaos"]')).toBeDisabled();
  for (const m of [{ t: 'cfg', c: { items: 'chaos' } }, { t: 'start' }, { t: 'course', course: 'gym' }, { t: 'next' }]) await send(pages[1], m);
  await expect(pages[1].locator('.toast')).toContainText('Only the host');
  const r = await pages[0].evaluate(() => window.__fhgp.room!);
  expect(r.phase).toBe('lobby'); expect(r.cfg.items).toBe('normal');
  await cfg(pages[0], 'items:chaos');
  await pages[1].waitForFunction(() => window.__fhgp.room!.cfg.items === 'chaos');
  // Locked during a race, even for the host.
  await cfg(pages[0], 'laps:1');
  await start(pages);
  await send(pages[0], { t: 'cfg', c: { items: 'off' } });
  await pages[0].waitForTimeout(300);
  expect(await pages[0].evaluate(() => window.__fhgp.room!.cfg.items)).toBe('chaos');
  await closeAll(pages);
});

test('players only needs 2, and says why', async ({ browser }) => {
  const { pages } = await room(browser, ['Ana']);
  await cfg(pages[0], 'fill:false');
  await expect(pages[0].locator('[data-f=startrace]')).toBeDisabled();
  await expect(pages[0].locator('#why')).toContainText('at least 2 people');
  await closeAll(pages);
});

test('host leaves in the lobby: next in line takes over and the driver is free again', async ({ browser }) => {
  const { pages } = await room(browser, ['Ana', 'Bo', 'Cy']);
  const d = await pages[0].evaluate(() => window.__fhgp.room!.members[0].driver);
  await expect(pages[1].locator(`[data-f="d:${d}"]`)).toBeDisabled();
  await pages[0].click('[data-f=leave]');
  await expect(pages[1].locator('[data-f=startrace]')).toBeVisible();
  await expect(pages[2].locator('[data-f=startrace]')).toHaveCount(0);
  await expect(pages[1].locator(`[data-f="d:${d}"]`)).toBeEnabled();
  await closeAll(pages);
});

test('host drops mid-race: race carries on, a CPU drives, they can come back', async ({ browser }) => {
  const { pages, code } = await room(browser, ['Ana', 'Bo', 'Cy']);
  await cfg(pages[0], 'fill:false', 'laps:1', 'items:off');
  await start(pages);
  await Promise.all(pages.map((p, i) => drive(p, { lane: (i - 1) * 40 })));
  await go(pages[1]);
  await pages[1].waitForTimeout(2500);
  const seat = await pages[0].evaluate(() => window.__fhgp.race!.me);
  await pages[0].goto('about:blank'); // tab gone
  await pages[1].waitForFunction((s) => !window.__fhgp.race!.karts[s].here, seat);
  expect(await pages[1].evaluate(() => window.__fhgp.stage.fx.msg)).toContain('Ana: Sorry my internet cut out');
  expect(await pages[1].evaluate(() => window.__fhgp.room!.host === window.__fhgp.net!.id)).toBe(true);
  const p0 = await pages[1].evaluate((s) => window.__fhgp.race!.karts[s].prog, seat);
  await pages[1].waitForTimeout(1500);
  expect(await pages[1].evaluate((s) => window.__fhgp.race!.karts[s].prog, seat)).toBeGreaterThan(p0 + 15);
  await pages[0].goto('/r/' + code); // back in the same tab: straight into the race
  await pages[0].waitForFunction(() => window.__fhgp?.race?.ready);
  expect(await pages[0].evaluate(() => window.__fhgp.race!.me)).toBe(seat);
  await drive(pages[0], { lane: -40 });
  await pages[1].waitForFunction((s) => window.__fhgp.race!.karts[s].here, seat);
  const a = (await kart(pages[0])).prog;
  await pages[0].waitForTimeout(1000);
  expect((await kart(pages[0])).prog).toBeGreaterThan(a + 8);
  const o = await sameOrder(pages);
  expect(o.length).toBe(3);
  expect(o.join()).not.toContain('No finish');
  await closeAll(pages);
});

test('switching tabs hands over to a CPU, coming back takes over', async ({ browser }) => {
  const { pages } = await room(browser, ['Ana', 'Bo']);
  await cfg(pages[0], 'fill:false', 'laps:3', 'items:off');
  await start(pages);
  await go(pages[0]);
  const hide = (on: boolean) => pages[1].evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); }, on);
  await hide(true);
  await pages[0].waitForFunction(() => !window.__fhgp.race!.karts[1].here);
  const a = await pages[0].evaluate(() => window.__fhgp.race!.karts[1].prog);
  await pages[0].waitForTimeout(2500);
  expect(await pages[0].evaluate(() => window.__fhgp.race!.karts[1].prog)).toBeGreaterThan(a + 20);
  await hide(false);
  await pages[0].waitForFunction(() => window.__fhgp.race!.karts[1].here);
  await drive(pages[1]);
  const b = await kart(pages[1]);
  await pages[1].waitForTimeout(1500);
  expect((await kart(pages[1])).prog).toBeGreaterThan(b.prog + 12);
  // Both windows put the kart in the same place.
  const [x, y] = await Promise.all([kart(pages[1]), pages[0].evaluate(() => ({ ...window.__fhgp.race!.karts[1] }))]);
  expect(Math.abs(x.prog - y.prog)).toBeLessThan(10);
  await closeAll(pages);
});

test('someone opening the link mid-race watches, then joins the next one', async ({ browser }) => {
  const { pages, code } = await room(browser, ['Ana', 'Bo']);
  await cfg(pages[0], 'fill:false', 'laps:1');
  await start(pages);
  await Promise.all(pages.map((p, i) => drive(p, { items: true, lane: i ? 30 : -30 })));
  const late = await person(browser, 'Cy');
  await late.goto('/r/' + code);
  await late.click('[data-f=joinlink]');
  await late.waitForFunction(() => window.__fhgp.race?.ready);
  expect(await late.evaluate(() => window.__fhgp.race!.me)).toBe(-1);
  expect((await sameOrder([...pages, late])).length).toBe(2);
  await pages[0].click('[data-f=next]');
  await pages[0].click('[data-f="h:round"]');
  await late.waitForFunction(() => window.__fhgp.race?.course === 'round' && window.__fhgp.race.ready);
  expect(await late.evaluate(() => window.__fhgp.race!.me)).toBeGreaterThanOrEqual(0);
  expect(await late.evaluate(() => window.__fhgp.race!.karts.length)).toBe(3);
  await closeAll([...pages, late]);
});

test('bad code, missing room and old version all get a clear message', async ({ browser }) => {
  const p = await person(browser, 'Ana');
  await p.goto('/r/ZZZZ');
  await p.click('[data-f=joinlink]');
  await expect(p.locator('.notice')).toContainText('does not exist any more');
  await p.goto('/');
  const msg = await p.evaluate(async () => {
    const { code } = await (await fetch('/api/room', { method: 'POST' })).json();
    const ws = new WebSocket(`ws://${location.host}/ws/${code}`);
    ws.onopen = () => ws.send(JSON.stringify({ t: 'hi', v: 0, name: 'Old' }));
    return new Promise((ok) => { ws.onmessage = (e) => ok(e.data); });
  });
  expect(msg).toContain('Refresh the page');
  await p.context().close();
});

test('a quiet lobby is still there after half a minute', async ({ browser }) => {
  const { pages, code } = await room(browser, ['Ana', 'Bo']);
  await cfg(pages[0], 'laps:1', 'fill:false');
  // No messages from the page at all, like hidden tabs: only the browser's own replies keep it connected.
  for (const p of pages) await p.evaluate(() => { window.__fhgp.net!.maybePing = () => false; });
  await pages[0].waitForTimeout(32_000);
  await cfg(pages[0], 'items:rare');
  await pages[1].waitForFunction(() => window.__fhgp.room!.cfg.items === 'rare' && window.__fhgp.room!.cfg.laps === 1 && window.__fhgp.room!.members.length === 2);
  const c = await person(browser, 'Cy');
  await joinRoom(c, code);
  await expect(pages[0].locator('.slot:not(.cpu):not(.open)')).toHaveCount(3);
  await closeAll([...pages, c]);
});
