// Billes: aiming by drag and keys, recall, resuming a killed shot, game over.
import { test, expect } from './fixture.js';

const empty = (v) => Array.from({ length: 9 }, () => Array(7).fill(v));

function game(items = [], extra = {}) {
  const grid = empty(0);
  const kind = empty('');
  for (const [r, c, v, k = 'block'] of items) {
    grid[r][c] = v;
    if (v > 0) kind[r][c] = k;
  }
  return { turn: 5, balls: 1, x: 3.5, grid, kind, shot: null, over: false, ...extra };
}

/** Seed a save from the menu, then open the game. */
async function open(page, state) {
  await page.goto('./');
  await page.evaluate((data) => localStorage.setItem('tc:game:marbles', JSON.stringify({ v: 1, data })), {
    game: state,
    best: 0,
    gamesPlayed: 1,
  });
  await page.goto('games/marbles/');
}

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tc:game:marbles')).data.game);

/** Client coordinates of a point of the board, in cells (7 wide, floor at 9, 10.25 high). */
async function point(page, x, y) {
  const b = await page.locator('#board').boundingBox();
  return { x: b.x + (b.width * x) / 7, y: b.y + (b.height * y) / 10.25 };
}

/** Drag on the board by (dx, dy) from its middle. */
async function drag(page, dx, dy) {
  const b = await page.locator('#board').boundingBox();
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.up();
}

test('dragging down launches a shot and the turn advances', async ({ page }) => {
  await open(page, game([[2, 3, 9]]));
  await drag(page, 20, 90);
  const during = await saved(page);
  expect(during.shot).toBeGreaterThan(Math.PI / 2); // dragged right: aims left
  await expect(page.locator('#recall')).toBeVisible();
  await expect(page.locator('#score')).toHaveText('6');
  expect((await saved(page)).shot).toBeNull();
  await expect(page.locator('#recall')).toBeHidden();
});

test('an upward or short drag does nothing', async ({ page }) => {
  await open(page, game([[2, 3, 9]]));
  await drag(page, 0, -90);
  await drag(page, 3, 12);
  await drag(page, 80, 2);
  await expect(page.locator('#recall')).toBeHidden();
  const s = await saved(page);
  expect(s.shot).toBeNull();
  expect(s.turn).toBe(5);
});

test('recall ends the turn at once, without moving the buttons', async ({ page }) => {
  await open(page, game([], { turn: 60, balls: 60 }));
  const before = await page.locator('#new').boundingBox();
  await drag(page, 40, 60);
  expect(await page.locator('#new').boundingBox()).toEqual(before);
  await page.locator('#recall').click();
  await expect(page.locator('#score')).toHaveText('61');
  await expect(page.locator('#recall')).toBeHidden();
  expect((await saved(page)).shot).toBeNull();
});

test('a shot left in the save is played when the game opens', async ({ page }) => {
  await open(page, game([[3, 3, 4]], { shot: Math.PI / 2 }));
  await expect(page.locator('#score')).toHaveText('6');
  const s = await saved(page);
  expect(s.shot).toBeNull();
  expect(s.grid[4][3]).toBe(3);
});

test('keys aim and launch', async ({ page }) => {
  await open(page, game([[2, 3, 9]]));
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press(' ');
  expect((await saved(page)).shot).toBeCloseTo((94 * Math.PI) / 180, 5);
  await expect(page.locator('#score')).toHaveText('6');
});

test('hiding the app pauses the shot until Reprendre', async ({ page }) => {
  await open(page, game([], { turn: 40, balls: 40 }));
  await drag(page, 30, 80);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('#overlay-title')).toHaveText('Pause');
  expect((await saved(page)).shot).not.toBeNull();
  await page.getByRole('button', { name: 'Reprendre' }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#recall')).toBeVisible();
});

test('a block reaching the bottom ends the game, and a new one starts', async ({ page }) => {
  await open(page, game([[7, 0, 999]]));
  await page.keyboard.press(' ');
  await expect(page.locator('#overlay-title')).toHaveText('Partie terminée');
  await page.locator('#overlay-actions button').click();
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#score')).toHaveText('1');
  await expect(page.locator('#best')).toHaveText('5');
});

test('the mouse aims by hovering and launches with a click', async ({ page }) => {
  await open(page, game([[2, 3, 9]]));
  const p = await point(page, 5.5, 5);
  await page.mouse.move(p.x, p.y);
  await expect(page.locator('#recall')).toBeHidden();
  await page.mouse.click(p.x, p.y);
  // From (3.5, 8.87) towards (5.5, 5).
  expect((await saved(page)).shot).toBeCloseTo(Math.atan2(8.87 - 5, 2), 1);
  await expect(page.locator('#score')).toHaveText('6');
});

test('a click below the floor, a touch tap or closing the help launch nothing', async ({ page }) => {
  await open(page, game([[2, 3, 9]]));
  const low = await point(page, 2, 9.7);
  await page.mouse.click(low.x, low.y);
  const p = await point(page, 5, 4);
  await page.touchscreen.tap(p.x, p.y);
  await page.locator('.help-btn').click();
  await page.locator('dialog.help-sheet [data-close]').click();
  await expect(page.locator('#recall')).toBeHidden();
  const s = await saved(page);
  expect(s.shot).toBeNull();
  expect(s.turn).toBe(5);
});

test('the click that starts a new game launches nothing', async ({ page }) => {
  await open(page, game([[7, 0, 999]]));
  await page.keyboard.press(' ');
  await page.locator('#overlay-actions button').click();
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#recall')).toBeHidden();
  expect((await saved(page)).shot).toBeNull();
});

test('the slingshot works from the launch zone', async ({ page }) => {
  await open(page, game([[2, 3, 9]]));
  const p = await point(page, 3.5, 9.6);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x - 30, p.y + 60, { steps: 4 });
  await page.mouse.up();
  expect((await saved(page)).shot).toBeLessThan(Math.PI / 2); // pulled left: aims right
  await expect(page.locator('#score')).toHaveText('6');
});

test('a v1 save with a bomb loads, and lasers go off without an error', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page, game([[5, 3, 1, 'laserh'], [5, 1, 30, 'bomb'], [5, 0, 9], [4, 6, 2, 'tl']], { turn: 20 }));
  await page.keyboard.press(' ');
  await expect(page.locator('#score')).toHaveText('21');
  expect(errors).toEqual([]);
});
