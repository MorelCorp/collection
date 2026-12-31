// Jardinage: a turn, undo, saves, the events, the end and the wide layout.
import { test, expect } from './fixture.js';
import * as L from '../../site/games/garden/logic.js';

const KEY = 'tc:game:garden';

/** Open the game with this saved data (seeded from the menu, as the game saves on load). */
async function open(page, game, more = {}) {
  await page.goto('./');
  await page.evaluate(([key, data]) => localStorage.setItem(key, JSON.stringify({ v: 1, data })),
    [KEY, { game, undo: [], best: 0, gamesPlayed: 0, ...more }]);
  await page.goto('games/garden/');
}

const saved = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)).data, KEY);

/** The next roll gives these dice. */
const loadDice = (page, values) => page.evaluate((v) => {
  let i = 0;
  Math.random = () => (v[i++] - 1) / 6 + 0.01;
}, values);

/** Play random but repeatable moves until `done`. */
function playUntil(done) {
  for (let seed = 1; seed < 200; seed++) {
    let n = seed;
    const rng = () => (n = (n * 16807) % 2147483647) / 2147483647;
    let s = L.newGame();
    for (let i = 0; i < 600; i++) {
      if (done(s)) return s;
      if (s.phase === 'roll') s = L.roll(s, rng);
      else if (s.phase === 'pick') s = L.pick(s, L.pickable(s)[0]);
      else if (s.phase === 'act') {
        const p = s.pending[0];
        const t = L.targets(s, p.id);
        let next = L.resolve(s, p.id);
        if (next === s) next = L.fill(s, p.id, t[Math.floor(rng() * t.length)]);
        for (const z of t) {
          if (next === s && z.canPlant) next = L.plant(s, p.id, z.zone, z.plantable.slice(0, 2));
          if (next === s && z.canWater) next = L.water(s, p.id, z.zone);
        }
        s = next === s ? L.skip(s, p.id) : next;
      } else break;
    }
  }
  throw new Error('no such state');
}

test('roll, pick a die, plant two crops, tick the shed, undo and reload', async ({ page }) => {
  await open(page, L.newGame());
  await loadDice(page, [1, 1, 4, 6]);
  await page.getByRole('button', { name: 'Lancer les dés' }).click();
  const undo = page.locator('#undo');
  await expect(undo).toBeDisabled(); // never back through a roll
  await page.locator('[data-act=tile][data-space="2"]').click(); // die 6, shed space
  await page.locator('g[data-zone="6"]').click();
  await page.locator('.crop.can').nth(0).click();
  await page.locator('.crop.can').nth(1).click();
  await page.getByRole('button', { name: 'Planter (2)' }).click();
  await expect(page.locator('#panel-cabanon')).toBeVisible();
  const planted = (await saved(page)).game;
  expect([...planted.corn, ...planted.beans, ...planted.pumpkins].filter((n) => n === 1)).toHaveLength(2);

  await page.locator('.card.can').first().click();
  await expect.poll(async () => (await saved(page)).game.phase).toBe('pick');
  expect((await saved(page)).undo).toHaveLength(3); // pick, plant, shed
  await undo.click();
  await expect(page.locator('.chip.on')).toContainText('Cabanon');
  expect((await saved(page)).game).toEqual(planted);

  await page.reload();
  await expect(page.locator('.chip.on')).toContainText('Cabanon');
  expect((await saved(page)).game).toEqual(planted);
  await undo.click();
  await undo.click();
  await expect(undo).toBeDisabled();
  expect((await saved(page)).game.phase).toBe('pick');
});

test('a roll clears the undo history', async ({ page }) => {
  const game = playUntil((s) => s.round === 2 && s.phase === 'roll');
  await open(page, game, { undo: [L.newGame()] });
  await expect(page.locator('#undo')).toBeEnabled();
  await page.getByRole('button', { name: 'Lancer les dés' }).click();
  await expect(page.locator('#undo')).toBeDisabled();
  expect((await saved(page)).undo).toEqual([]);
});

test('the shed event is filled by tapping a card', async ({ page }) => {
  const game = playUntil((s) => s.event?.kind === 'shed' && s.pending.length === 1);
  await open(page, game);
  await expect(page.locator('#panel-cabanon')).toBeVisible();
  await page.locator('.card.can').first().click();
  await expect(page.getByRole('button', { name: 'Lancer les dés' })).toBeVisible();
  const after = (await saved(page)).game;
  expect(after.round).toBe(game.round + 1);
  expect(after.shed).not.toEqual(game.shed);
});

test('the end counts the record and the game once', async ({ page }) => {
  const game = playUntil((s) => s.phase === 'end');
  const total = L.score(game).total;
  await open(page, game);
  await page.getByRole('button', { name: 'Terminer la partie' }).click();
  await expect(page.locator('#final .total dd')).toHaveText(String(total));
  await expect(page.locator('#best')).toHaveText(String(total));
  await page.reload();
  await expect(page.locator('#final')).toBeVisible();
  const data = await saved(page);
  expect([data.best, data.gamesPlayed, data.game.phase]).toEqual([total, 1, 'over']);
  await page.getByRole('button', { name: 'Voir la feuille' }).click();
  await expect(page.locator('#final')).toBeHidden();
  await expect(page.locator('#undo')).toBeDisabled();
});

test('an iPhone SE does not scroll, a wide screen shows the whole sheet', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  const fitsNow = () => page.evaluate(() =>
    document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth &&
    [...document.querySelectorAll('#play, .tile')].every((e) => e.scrollHeight <= e.clientHeight + 8));
  await open(page, playUntil((s) => s.round === 4 && s.phase === 'act'));
  await expect(page.locator('#rondel')).toBeHidden();
  await page.getByRole('button', { name: 'Dés', exact: true }).click();
  await expect(page.locator('#rondel')).toBeVisible();
  await expect(page.locator('#sheets')).toBeHidden();
  expect(await fitsNow(), 'dice view').toBe(true);
  await page.locator('[data-view=sheet]').last().click();
  for (const tab of ['jardin', 'vivaces', 'ruche', 'fruits', 'cabanon']) {
    await page.locator(`[data-tab=${tab}]`).click();
    await expect(page.locator(`#panel-${tab}`)).toBeVisible();
    const fits = await page.evaluate(() =>
      document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth &&
      document.querySelector('#play').scrollHeight <= document.querySelector('#play').clientHeight + 1);
    expect(fits, tab).toBe(true);
  }
  await page.setViewportSize({ width: 1366, height: 1024 });
  for (const tab of ['jardin', 'vivaces', 'ruche', 'fruits', 'cabanon']) {
    await expect(page.locator(`#panel-${tab}`)).toBeVisible();
  }
  await expect(page.locator('.tabs')).toBeHidden();
  await expect(page.locator('#views')).toBeHidden();
  await expect(page.locator('#rondel')).toBeVisible();
});
