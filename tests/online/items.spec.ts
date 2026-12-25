import { expect, test, type Page } from '@playwright/test';
import { cfg, closeAll, drive, go, room, start } from './helpers';

const give = async (p: Page, it: string) => {
  await p.evaluate((g) => window.__fhgp.net!.send({ t: 'test', give: g as never }), it);
  await p.waitForFunction((g) => { const r = window.__fhgp.race!; return r.karts[r.me].item === g.replace('3', ''); }, it);
  await p.waitForTimeout(1000); // the item wheel
};
const mine = (p: Page) => p.evaluate(() => { const r = window.__fhgp.race!; return { ...r.karts[r.me] }; });
const theirs = (p: Page, i: number) => p.evaluate((n) => ({ ...window.__fhgp.race!.karts[n] }), i);

test('hair, cut out, golden capp, vape, triples and a refused item, between two people', async ({ browser }) => {
  const { pages: [a, b] } = await room(browser, ['Ana', 'Bo']);
  await cfg(a, 'fill:false', 'items:off', 'laps:7');
  await start([a, b]);
  await drive(a, { lane: 30 });
  await go(a);
  await a.waitForTimeout(1500); // Ana is ahead, Bo has not moved
  await give(a, 'hair');
  await a.keyboard.press('KeyE');
  await b.waitForFunction(() => { const r = window.__fhgp.race!; return r.karts[r.me].blind > 4; });
  await b.waitForTimeout(900);
  await b.screenshot({ path: 'screenshots/t-hair.png' });
  expect(await b.evaluate(() => window.__fhgp.stage.fx.msg)).toBe('Ana grew the broccoli!');
  expect((await theirs(b, 0)).hair).toBeGreaterThan(2);

  await give(b, 'wifi');
  await b.keyboard.press('KeyE');
  await a.waitForFunction(() => window.__fhgp.stage.fx.black > 0);
  await a.waitForTimeout(300);
  await a.screenshot({ path: 'screenshots/t-cutout.png' });
  const p0 = (await mine(a)).prog;
  await a.waitForTimeout(2600);
  const after = await mine(a);
  expect(after.cut).toBe(0); expect(after.prog).toBeGreaterThan(p0 + 5);
  const p1 = after.prog;
  await a.waitForTimeout(1000);
  expect((await mine(a)).prog).toBeGreaterThan(p1 + 8); // back in control

  // The leader can't use Cancun: refused, and still in the slot.
  await give(a, 'ticket');
  await a.keyboard.press('KeyE');
  await a.waitForTimeout(500);
  expect((await mine(a)).item).toBe('ticket');
  expect(await a.evaluate(() => window.__fhgp.stage.fx.msg)).toBe('You are already in first');

  // It shows the seconds left, then it is gone, in both windows.
  await a.screenshot({ path: 'screenshots/t-ticket.png' });
  await a.waitForTimeout(7000);
  expect((await mine(a)).item).toBe('ticket');
  await a.waitForFunction(() => { const r = window.__fhgp.race!; return r.karts[r.me].item === null; }, null, { timeout: 4000 });
  expect(await a.evaluate(() => window.__fhgp.stage.fx.msg)).toBe('Your flight left without you');
  await b.waitForFunction(() => window.__fhgp.race!.karts[0].item === null, null, { timeout: 2000 }); // drawn slightly in the past

  await give(a, 'gcapp');
  await a.keyboard.press('KeyE');
  await a.waitForTimeout(400);
  expect((await mine(a)).gold).toBeGreaterThan(5);

  // The vape drives Bo along, then hands back without a snap.
  await give(b, 'vape');
  await b.keyboard.press('KeyE');
  await b.waitForTimeout(700);
  await b.screenshot({ path: 'screenshots/t-vape.png' });
  const v0 = await mine(b);
  await b.waitForTimeout(1500);
  const v1 = await mine(b);
  expect(v1.vape).toBeGreaterThan(0); expect(v1.prog).toBeGreaterThan(v0.prog + 35);
  await drive(b, { lane: -30 });
  await b.waitForFunction(() => { const r = window.__fhgp.race!; return r.karts[r.me].vape === 0; });
  const v2 = await mine(b);
  await b.waitForTimeout(1000);
  const v3 = await mine(b);
  expect(v3.prog).toBeGreaterThan(v2.prog + 12);
  expect(Math.abs((await theirs(a, 1)).prog - (await mine(b)).prog)).toBeLessThan(8);

  await give(b, 'capp3');
  for (const left of [2, 1, 0]) {
    await b.keyboard.press('KeyE');
    await b.waitForTimeout(450);
    const k = await mine(b);
    expect(left ? k.uses : k.item).toBe(left || null);
    expect(k.boost).toBeGreaterThan(0.5);
  }
  // Thrown backwards: the bag heads away behind Bo.
  await give(b, 'baggreen');
  await b.keyboard.press('KeyQ');
  await b.waitForTimeout(350);
  const [bag, k] = await b.evaluate(() => { const r = window.__fhgp.race!; const q = r.karts[r.me]; return [r.bolts[0], { x: q.x, y: q.y, a: q.a }] as const; });
  expect((bag.x - k.x) * Math.cos(k.a) + (bag.y - k.y) * Math.sin(k.a)).toBeLessThan(-60);

  await closeAll([a, b]);
});
