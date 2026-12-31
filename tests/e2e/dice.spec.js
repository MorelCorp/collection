// Dés brillants: picks on the three sheets, choosers, saves, screen sizes and whole games.
import { test, expect } from './fixture.js';
import * as E from '../../site/games/dice/engine.js';

test('tap the Diamant, tap an Ambre box: it is marked, saved, and kept after a reload', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await steadyDice(page);
  await page.goto('games/dice/');
  await expect(page.locator('#round')).toHaveText('1/6');

  // The Diamant is wild: Ambre always takes it.
  await page.locator('.die.d5').click();
  await expect(page.locator('.die.d5')).toHaveClass(/sel/);
  const lit = page.locator('.box.legal[data-zone="ambre"]');
  await expect(lit).toHaveCount(1);
  await lit.click();

  await expect(page.locator('.box[data-zone="ambre"][data-box="0"]')).toHaveClass(/on/);
  await expect(page.locator('#slots .mini:not(.empty)')).toHaveCount(1);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('tc:game:dice')).data.games.joyaux);
  expect(saved.marks.ambre).toHaveLength(1);
  expect(saved.slots).toEqual([5]);

  await page.reload();
  await expect(page.locator('.box[data-zone="ambre"][data-box="0"]')).toHaveClass(/on/);
  await expect(page.locator('#slots .mini:not(.empty)')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('Passer is only offered when no die can be marked; Relancer rerolls', async ({ page }) => {
  await page.goto('games/dice/');
  await expect(page.locator('#b-main')).toBeDisabled(); // the Diamant can always mark Ambre
  await expect(page.locator('#n-reroll')).toHaveText('1');
  await page.locator('#b-reroll').click();
  await expect(page.locator('#n-reroll')).toHaveText('0');
  await expect(page.locator('#b-reroll')).toBeDisabled();
});

// ---- The three sheets ---------------------------------------------------------

const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('tc:game:dice')).data);

/** Put a record in localStorage before the page first loads (not again on reload). */
async function seed(page, v, data) {
  await page.addInitScript(([key, record]) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem(key, record);
      sessionStorage.setItem('seeded', '1');
    }
  }, ['tc:game:dice', JSON.stringify({ v, data, savedAt: 1 })]);
}

const v2 = (sheet, state) => ({
  sheet,
  games: { joyaux: null, cristaux: null, tresors: null, [sheet]: state },
  best: {},
  stats: { played: 1 },
});

/** A game of `sheet` in the active phase with chosen dice. */
function position(sheet, dice, change = () => {}) {
  const s = E.newGame(sheet, () => 0);
  s.dice = dice;
  change(s);
  return s;
}

async function chooseSheet(page, sheet) {
  await page.locator('#sheet-btn').click();
  await page.locator(`.sheet-choice[data-sheet="${sheet}"]`).click();
}

function watch(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}

/** Every die rolls 2: a high Diamant would send the others to the tray and end the turn. */
const steadyDice = (page) => page.addInitScript(() => { Math.random = () => 0.2; });

/** Take the Diamant and mark the first lit box. */
async function pickOnce(page) {
  await page.locator('.die.d5').click();
  await page.locator('.box.legal').first().click();
  if (await page.locator('#choose[open]').count()) await page.locator('#choose-list button').first().click();
}

for (const sheet of ['cristaux', 'tresors']) {
  test(`${sheet}: a full pick marks the sheet and survives a reload`, async ({ page }) => {
    const errors = watch(page);
    await steadyDice(page);
    await page.goto('games/dice/');
    await chooseSheet(page, sheet);
    await expect(page.locator('#sheet-btn')).toContainText(sheet === 'cristaux' ? 'Cristaux' : 'Trésors');
    await pickOnce(page);
    await expect(page.locator('#slots .mini:not(.empty)')).toHaveCount(1);
    const data = await saved(page);
    expect(data.sheet).toBe(sheet);
    expect(data.games[sheet].slots).toEqual([5]);
    const marked = await page.locator('.card .box.on').count();

    await page.reload();
    await expect(page.locator('.card .box.on')).toHaveCount(marked);
    await expect(page.locator('#slots .mini:not(.empty)')).toHaveCount(1);
    expect(errors).toEqual([]);
  });
}

test('switching sheets keeps each game, also across a reload', async ({ page }) => {
  await steadyDice(page);
  await page.goto('games/dice/');
  expect((await saved(page)).games.cristaux, 'no game for a sheet never opened').toBeNull();
  await pickOnce(page);
  const joyaux = (await saved(page)).games.joyaux;
  await chooseSheet(page, 'cristaux');
  await pickOnce(page);
  const cristaux = (await saved(page)).games.cristaux;
  await chooseSheet(page, 'tresors');
  await pickOnce(page);
  const tresors = (await saved(page)).games.tresors;

  await page.reload();
  await expect(page.locator('#sheet-btn')).toContainText('Trésors');
  await chooseSheet(page, 'joyaux');
  await chooseSheet(page, 'cristaux');
  const data = await saved(page);
  expect(data.games).toEqual({ joyaux, cristaux, tresors });
  expect(data.stats.played).toBe(3);
  await expect(page.locator('#slots .mini:not(.empty)')).toHaveCount(1);
});

test('a version 1 save migrates: the record stays, a new Joyaux game starts', async ({ page }) => {
  const game = { sheetId: 'joyaux', round: 3, phase: 'active', marks: { ambre: [3] } };
  await seed(page, 1, { game, best: { joyaux: 123 }, stats: { played: 4 } });
  await page.goto('games/dice/');
  await expect(page.locator('#best')).toHaveText('123');
  await expect(page.locator('#round')).toHaveText('1/6');
  const data = await saved(page);
  expect(data.best).toEqual({ joyaux: 123 });
  expect(data.stats.played).toBe(5);
});

test('an unreadable game on one sheet does not touch the others', async ({ page }) => {
  const cristaux = E.newGame('cristaux', () => 0.5);
  const data = v2('cristaux', cristaux);
  data.games.joyaux = { sheetId: 'joyaux', broken: true };
  await seed(page, 2, data);
  await page.goto('games/dice/');
  await chooseSheet(page, 'joyaux');
  const after = await saved(page);
  expect(after.games.cristaux).toEqual(cristaux);
  expect(after.games.joyaux.round).toBe(1);
});

test('Améthyste offers half with the bonus, or the multiplied value', async ({ page }) => {
  await seed(page, 2, v2('cristaux', position('cristaux', [1, 1, 1, 1, 5, 1], (s) => s.marks.amethyste.push(2, 2))));
  await page.goto('games/dice/');
  await page.locator('.die.d4').click();
  await page.locator('.box.legal[data-zone="amethyste"]').click();
  await expect(page.locator('#choose-list button')).toHaveText(['3 + bonus', '×2\u00a0= 10']);
  await page.keyboard.press('Escape');
  await expect(page.locator('#choose')).not.toHaveAttribute('open', '');
  await page.locator('.box.legal[data-zone="amethyste"]').click();
  await page.getByRole('button', { name: '×2' }).click();
  expect((await saved(page)).games.cristaux.marks.amethyste).toEqual([2, 2, 10]);
});

test('Passer needs two taps when a die can be marked', async ({ page }) => {
  await page.goto('games/dice/');
  await chooseSheet(page, 'cristaux');
  const main = page.locator('#b-main');
  await main.click();
  await expect(main).toHaveText('Confirmer?');
  expect((await saved(page)).games.cristaux.slots).toEqual([]);
  await page.locator('.die.d5').click(); // any other action cancels
  await expect(main).toHaveText('Passer');
  await main.click();
  await main.click();
  expect((await saved(page)).games.cristaux.slots).toEqual([null]);
  await expect(page.locator('#slots .skipped')).toHaveCount(1);
});

test('a Chiffre is only spent when the player chooses it', async ({ page }) => {
  // The first Chiffre is a 3; the Rubis die shows a 2, so the 3 boxes are paid.
  const state = position('cristaux', [2, 1, 1, 1, 1, 1], (s) => { s.got.num = 1; });
  await seed(page, 2, v2('cristaux', state));
  await page.goto('games/dice/');
  await expect(page.locator('#extra-held')).toHaveText('3');
  await page.locator('.die.d0').click();
  const paid = page.locator('.box.legal.paid[data-zone="rubis"][data-box="11"]');
  await expect(paid).toHaveAttribute('data-cost', '3');
  await paid.click();
  await expect(page.locator('#choose-list button')).toHaveText(['Marquer 3 · Chiffre 3']);
  expect((await saved(page)).games.cristaux.used.num).toEqual([]);
  await page.locator('#choose-list button').click();
  const after = (await saved(page)).games.cristaux;
  expect(after.used.num).toEqual([0]);
  expect(after.marks.rubis[11]).toBe(true);
});

// ---- Screens ------------------------------------------------------------------

const SIZES = [[375, 667], [430, 932], [1024, 1366], [1366, 1024], [1920, 1080]];

test('the three sheets fit every screen size', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('games/dice/');
  for (const sheet of ['joyaux', 'cristaux', 'tresors']) {
    await chooseSheet(page, sheet);
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      const problems = await page.evaluate(() => {
        const out = [];
        const rect = (e) => e.getBoundingClientRect();
        const name = (e) => `${e.className} ${e.dataset.zone ?? ''} ${e.dataset.box ?? e.id}`;
        const root = document.documentElement;
        if (root.scrollHeight > innerHeight + 1 || root.scrollWidth > innerWidth + 1) out.push('page scrolls');
        for (const e of document.querySelectorAll('button, .zone, .mini, .prompt, .chip, .pts')) {
          const r = rect(e);
          if (!r.width || e.closest('dialog')) continue;
          if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push('outside: ' + name(e));
        }
        const inside = (a, b) => a.left >= b.left - 1.5 && a.right <= b.right + 1.5 && a.top >= b.top - 1.5 && a.bottom <= b.bottom + 1.5;
        for (const z of document.querySelectorAll('.card .zone')) {
          for (const e of z.querySelectorAll('.box, .zbody .chip, .pts')) {
            if (!inside(rect(e), rect(z))) out.push('spills out of its zone: ' + name(e));
          }
        }
        const apart = (list) => {
          list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
            const p = rect(a);
            const q = rect(b);
            if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) {
              out.push(`overlap: ${name(a)} / ${name(b)}`);
            }
          }));
        };
        apart([...document.querySelectorAll('.card .zone')]);
        apart([...document.querySelectorAll('.bar, .actions, .dicearea, .card')]);
        apart([...document.querySelectorAll('.dice, .strips, .btns')]);
        apart([...document.querySelectorAll('.card .box')]);
        return [...new Set(out)].slice(0, 10);
      });
      expect(problems, `${sheet} at ${width}×${height}`).toEqual([]);
    }
  }
});

// ---- Whole games through real clicks --------------------------------------------

for (const sheet of ['joyaux', 'cristaux', 'tresors']) {
  test(`${sheet}: a whole game, clicked at random, ends on the score`, async ({ page }) => {
    test.setTimeout(90_000);
    const errors = watch(page);
    await page.addInitScript(() => {
      let a = 11;
      Math.random = () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    });
    await page.goto('games/dice/');
    await chooseSheet(page, sheet);
    let step = 0;
    const click = async (selector) => {
      const all = page.locator(selector);
      const n = await all.count();
      if (!n) return false;
      await all.nth((step * 7) % n).click({ force: true });
      return true;
    };
    for (; step < 300; step++) {
      if (await page.locator('#overlay:not([hidden])').count()) break;
      if (await click('#choose[open] #choose-list button')) continue;
      if (await click('.card .box.legal')) continue;
      if (await click('.die.can:not(:disabled)')) continue;
      if (await click('#b-main:not(:disabled)')) continue;
      break;
    }
    await expect(page.locator('#overlay-title')).toHaveText('Partie terminée');
    await expect(page.locator('#overlay .sum .tot td')).toHaveText(await page.locator('#score').textContent());
    const data = await saved(page);
    expect(data.games[sheet].phase).toBe('over');
    expect(data.best[sheet]).toBeGreaterThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}
