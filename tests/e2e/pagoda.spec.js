// Pagode: tap two free equal tiles and they go; a blocked tile does not select; the layout sheet.
import { test, expect } from './fixture.js';
import * as L from '../../site/games/pagoda/logic.js';

/** A free game of the "pagode" layout where two free tiles match (the first free pair). */
function seeded() {
  const g = L.newGame('pagode', L.rngFrom('e2e'));
  const layout = L.layoutById('pagode');
  const [a, b] = L.freePairs(layout, g.faces)[0];
  const blocked = g.faces.findIndex((_, i) => !L.isFree(layout, g.faces, i));
  return {
    data: { mode: 'free', daily: null, free: { game: g }, stats: { wins: {}, lastDaily: null, streak: 0, bestStreak: 0 } },
    a,
    b,
    blocked,
    total: g.faces.length,
  };
}

async function open(page, data) {
  await page.goto('./');
  await page.evaluate((data) => localStorage.setItem('tc:game:pagoda', JSON.stringify({ v: 1, data })), data);
  await page.goto('games/pagoda/');
}

test('a free pair is removed, a blocked tile does not select', async ({ page }) => {
  const s = seeded();
  await open(page, s.data);
  const tile = (i) => page.locator(`.tile[data-i="${i}"]`);
  await expect(page.locator('#tiles')).toHaveText(String(s.total));

  await tile(s.blocked).click();
  await expect(page.locator('.tile.sel')).toHaveCount(0);

  await tile(s.a).click();
  await expect(tile(s.a)).toHaveClass(/sel/);
  await tile(s.b).click();
  await expect(tile(s.a)).toBeHidden();
  await expect(tile(s.b)).toBeHidden();
  await expect(page.locator('#tiles')).toHaveText(String(s.total - 2));

  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tc:game:pagoda')).data.free.game);
  expect(saved.faces.filter((f) => f < 0)).toHaveLength(2);
});

test('the daily and the layout sheet', async ({ page }) => {
  await open(page, seeded().data);
  await page.locator('#new').click();
  await expect(page.locator('#layouts')).toBeVisible();
  await expect(page.locator('#layout-list .btn')).toHaveCount(4); // phone layouts only
  await page.locator('#layout-list .btn', { hasText: 'Pont' }).click();
  await expect(page.locator('#tiles')).toHaveText(String(L.layoutById('pont').positions.length));

  await page.locator('#mode-daily').click();
  await expect(page.locator('#streak-box')).toBeVisible();
  await expect(page.locator('#new')).toBeHidden();
  const day = await page.evaluate(() => JSON.parse(localStorage.getItem('tc:game:pagoda')).data.daily.day);
  expect(day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
});

test('the Tuiles button swaps the tile faces at once, in both modes, and the choice is saved', async ({ page }) => {
  await open(page, seeded().data);
  const first = page.locator('.tile:not([hidden])').first();
  const before = await first.innerHTML();
  await page.locator('#tiles-btn').click();
  await expect(page.locator('#layouts')).toBeHidden(); // no popup
  expect(await first.innerHTML()).not.toBe(before);
  await page.reload();
  expect(await first.innerHTML()).not.toBe(before);
  const tiles = () => page.evaluate(() => JSON.parse(localStorage.getItem('tc:game:pagoda')).data.tiles);
  expect(await tiles()).toBe('classic');
  await page.locator('#tiles-btn').click();
  expect(await first.innerHTML()).toBe(before);
  await page.locator('#mode-daily').click();
  await page.locator('#tiles-btn').click();
  expect(await tiles()).toBe('classic');
});

test('the board is centred and no tile leaves the screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await open(page, seeded().data);
  const [left, right] = await page.locator('.tile:not([hidden])').evaluateAll((els) => {
    const r = els.map((e) => e.getBoundingClientRect());
    return [Math.min(...r.map((q) => q.left)), Math.max(...r.map((q) => q.right))];
  });
  expect(left).toBeGreaterThanOrEqual(0);
  expect(right).toBeLessThanOrEqual(375);
  // The board itself is centred (the tiles lean right a little: each layer is shifted).
  const b = await page.locator('#board').boundingBox();
  expect(Math.abs(b.x - (375 - b.x - b.width))).toBeLessThan(3);
});

test('the buttons fit on one line on an iPhone SE', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await open(page, seeded().data);
  const a = await page.locator('.seg').first().boundingBox();
  const b = await page.locator('#tiles-btn').boundingBox();
  expect(b.x + b.width).toBeLessThanOrEqual(375 - 15);
  expect(Math.abs(a.y + a.height / 2 - b.y - b.height / 2)).toBeLessThan(3);
});
