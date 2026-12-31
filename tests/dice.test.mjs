// Dés brillants: the Joyaux sheet (site/games/dice/joyaux.js, docs/dice-sheets.md). The
// flow shared by the sheets is tested in dice-sheets.test.mjs. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../site/games/dice/engine.js';
import { JOYAUX as J } from '../site/games/dice/joyaux.js';

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ZEROS = () => 0; // every die rolls 1
const clone = (s) => JSON.parse(JSON.stringify(s));
const RUBIS = 0, SAPHIR = 1, EMERAUDE = 2, AMBRE = 3, AMETHYSTE = 4, DIAMANT = 5;
const Z = (zone) => ({ type: 'zone', zone });
const name = (b) => b && (b.type === 'write' ? `${b.zone} ${b.value ?? 'X'}` : b.type === 'zone' ? `${b.zone} X` : b.type);

// Round 5 (no round bonus), active phase, only the ★ marked, no actions.
function setup(dice = [1, 1, 1, 1, 1, 1], marks = {}, over = {}) {
  const s = clone(E.newGame('joyaux', ZEROS));
  return Object.assign(s, {
    round: 5, dice: dice.slice(), got: { reroll: 0, plus: 0 }, marks: { ...s.marks, ...marks },
  }, over);
}
const grid = (...boxes) => J.zones.rubis.empty().map((b, i) => b || boxes.includes(i));
const sums = (...list) => Array.from({ length: 11 }, (_, i) => list.includes(i + 2));
const FULL = {
  rubis: Array(16).fill(true), saphir: Array(11).fill(true), emeraude: [1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 6],
  ambre: Array(11).fill(1), amethyste: [1, 2, 3, 4, 5, 6, 1, 2, 3, 4, 5],
};
function mark(s, die, zone, box) {
  const t = E.targets(s, die).find((x) => x.zone === zone && (box === undefined || x.box === box));
  assert.ok(t, `no ${zone} target: ${JSON.stringify(E.targets(s, die))}`);
  return E.pick(s, die, t, ZEROS);
}
const boxes = (s, die, zone) => E.targets(s, die).filter((t) => t.zone === zone).map((t) => t.box);

test('the sheet is the printed one', () => {
  const { rubis, saphir, emeraude, ambre, amethyste } = J.zones;
  assert.deepEqual(rubis.grid, [[3, 6, 5, null], [2, 1, null, 5], [1, null, 2, 4], [null, 3, 4, 6]]);
  assert.deepEqual(rubis.rowBonuses.map(name), ['saphir X', 'ambre 4', 'emeraude X', 'bijou']);
  assert.deepEqual([rubis.colPoints, name(rubis.diagonalBonus)], [[10, 14, 16, 20], 'plus']);
  assert.deepEqual(saphir.layout, [[null, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]]);
  assert.deepEqual(saphir.rowBonuses.map(name), ['ambre 5', 'rubis X', 'bijou']);
  assert.deepEqual(saphir.colBonuses.map(name), ['reroll', 'emeraude X', 'amethyste 6', 'plus']);
  assert.deepEqual(saphir.scores, [1, 2, 4, 7, 11, 16, 22, 29, 37, 46, 56]);
  assert.deepEqual(emeraude.thresholds, [1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(emeraude.scores, [1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 66]);
  assert.deepEqual(ambre.multipliers, [1, 1, 1, 2, 1, 1, 2, 1, 2, 1, 3]);
  const byBox = (z) => Object.fromEntries(z.boxBonuses.map((b, i) => [i + 1, name(b)]).filter(([, b]) => b));
  assert.deepEqual(byBox(emeraude), { 4: 'plus', 6: 'saphir X', 7: 'bijou', 9: 'amethyste 6', 10: 'reroll' });
  assert.deepEqual(byBox(ambre), { 3: 'reroll', 5: 'rubis X', 6: 'plus', 8: 'bijou', 10: 'amethyste 6' });
  assert.deepEqual(byBox(amethyste), {
    3: 'reroll', 4: 'saphir X', 5: 'plus', 6: 'rubis X', 7: 'bijou', 8: 'reroll', 9: 'emeraude X', 10: 'ambre 6', 11: 'plus',
  });
});

test('round bonuses: reroll, +1, reroll, then an X or a 6 in any zone', () => {
  assert.deepEqual(E.newGame('joyaux', ZEROS).got, { reroll: 1, plus: 0 });
  const next = (round) => E.pass(setup([6, 6, 6, 6, 6, 6], FULL, { round, phase: 'tray', diceState: Array(6).fill('tray') }), ZEROS);
  assert.deepEqual([next(1).got.plus, next(2).got.reroll], [1, 1]);
  const s = setup(undefined, {}, { phase: 'bonus', after: 'active', pending: [{ type: 'any' }] });
  const t = E.bonusTargets(s);
  const count = (z) => t.filter((x) => x.zone === z).length;
  assert.deepEqual(E.ZONES.map(count), [12, 11, 1, 1, 1]);
  for (const zone of ['ambre', 'amethyste']) {
    assert.deepEqual(E.resolveBonus(s, t.find((x) => x.zone === zone), ZEROS).marks[zone], [6]);
  }
});

test('zone legality', () => {
  assert.deepEqual(boxes(setup([5, 1, 1, 1, 1, 1]), RUBIS, 'rubis'), [2, 7]);
  assert.deepEqual(boxes(setup([1, 3, 1, 1, 1, 4]), SAPHIR, 'saphir'), [5]);
  assert.deepEqual(boxes(setup([1, 3, 1, 1, 1, 4]), DIAMANT, 'saphir'), [5]);
  const green = (n, v) => boxes(setup([1, 1, v, 1, 1, 1], { emeraude: FULL.emeraude.slice(0, n) }), EMERAUDE, 'emeraude');
  assert.deepEqual([green(4, 4), green(4, 5), green(5, 1), green(10, 5), green(11, 6)], [[], [4], [5], [], []]);
  const purple = (m, v) => boxes(setup([1, 1, 1, 1, v, 1], { amethyste: m }), AMETHYSTE, 'amethyste');
  assert.deepEqual([purple([3], 3), purple([3], 4), purple([6], 1)], [[], [1], [1]]);
  assert.equal(new Set(E.targets(setup(), DIAMANT).map((t) => t.zone)).size, 5);
});

test('Rubis and Saphir bonuses', () => {
  const x = mark(setup([3, 1, 1, 1, 1, 1], { rubis: grid(1, 2) }), RUBIS, 'rubis', 0);
  assert.deepEqual([x.phase, x.pending], ['bonus', [Z('saphir')]]);
  assert.equal(E.bonusTargets(x).length, 11);
  assert.equal(E.skipBonus(x, ZEROS).phase, 'tray'); // the 3 sent every 1 to the tray
  assert.deepEqual(mark(setup([2, 1, 1, 1, 1, 1], { rubis: grid(5, 7) }), RUBIS, 'rubis', 4).marks.ambre, [4]);
  // The Émeraude X ignores the threshold.
  assert.equal(mark(setup([1, 1, 1, 1, 1, 1], { rubis: grid(10, 11), emeraude: [1] }), RUBIS, 'rubis', 8).marks.emeraude.length, 2);
  assert.equal(mark(setup([3, 1, 1, 1, 1, 1], { rubis: grid(14, 15) }), RUBIS, 'rubis', 13).bijou, 1);
  assert.equal(mark(setup([3, 1, 1, 1, 1, 1], { rubis: grid(5, 10, 15) }), RUBIS, 'rubis', 0).got.plus, 1);
  const sum = (a, b, m) => mark(setup([1, a, 1, 1, 1, b], { saphir: m }), SAPHIR, 'saphir');
  assert.deepEqual(sum(1, 1, sums(3, 4)).marks.ambre, [5]);
  assert.deepEqual(sum(1, 4, sums(6, 7, 8)).pending, [Z('rubis')]);
  assert.equal(sum(5, 4, sums(10, 11, 12)).bijou, 1);
  assert.equal(sum(1, 4, sums(9)).got.reroll, 1);
  assert.equal(sum(1, 1, sums(6, 10)).marks.emeraude.length, 1);
  assert.deepEqual(sum(1, 2, sums(7, 11)).marks.amethyste, [6]);
  assert.equal(sum(1, 3, sums(8, 12)).got.plus, 1);
});

test('forced bonuses chain, and are lost when their zone is full', () => {
  // Row 2 of Rubis: 4 in Ambre box 10, then 6 in Améthyste box 3 (reroll).
  const s = mark(setup([2, 1, 1, 1, 1, 1], { rubis: grid(5, 7), ambre: Array(9).fill(1), amethyste: [1, 2] }), RUBIS, 'rubis', 4);
  assert.equal(s.marks.ambre.length, 10);
  assert.deepEqual(s.marks.amethyste, [1, 2, 6]);
  assert.equal(s.got.reroll, 1);
  const lost = mark(setup([2, 1, 1, 1, 1, 1], { rubis: grid(5, 7), ambre: Array(11).fill(1) }), RUBIS, 'rubis', 4);
  assert.deepEqual([lost.marks.ambre.length, lost.phase], [11, 'tray']);
  // A forced mark waiting behind a choice survives a save.
  const q = mark(setup([1, 1, 1, 1, 1, 4], { saphir: sums(6, 7, 8, 9) }), SAPHIR, 'saphir');
  assert.equal(q.phase, 'bonus');
  const w = { ...q, pending: [...q.pending, { type: 'write', zone: 'ambre', value: 5 }] };
  assert.ok(E.isValidState(clone(w)));
  assert.deepEqual(E.skipBonus(w, ZEROS).marks.ambre, [5]);
});

test('passing: only when no die can be marked; the slot stays empty and no die is lost', () => {
  assert.throws(() => E.pass(setup(), ZEROS), /pick/);
  const s = E.pass(setup(undefined, FULL), ZEROS);
  assert.deepEqual(s.slots, [null]);
  assert.ok(s.diceState.every((d) => d === 'available'));
  const tray = setup(undefined, {}, { phase: 'tray', slots: [3, 4, 5], diceState: ['tray', 'tray', 'tray', 'slot', 'slot', 'slot'] });
  assert.throws(() => E.pass(tray, ZEROS), /pick/);
});

test('tray turn: the other dice only when no tray die can be marked; +1 after it in every round', () => {
  const over = { phase: 'tray', round: 2, slots: [3, 4, 5], diceState: ['tray', 'tray', 'tray', 'slot', 'slot', 'slot'], got: { reroll: 0, plus: 1 } };
  const s = setup([1, 1, 1, 4, 5, 6], {}, over);
  assert.deepEqual(E.targets(s, AMBRE), []);
  const n = mark(s, RUBIS, 'rubis');
  assert.deepEqual([n.phase, n.stage, n.round], ['plusOne', 'end', 2]);
  const blocked = setup([1, 1, 1, 4, 5, 6], { rubis: FULL.rubis, saphir: FULL.saphir, emeraude: FULL.emeraude }, over);
  assert.deepEqual(boxes(blocked, AMBRE, 'ambre'), [0]);
});

test('score', () => {
  const s = setup(undefined, {
    rubis: grid(0, 4, 8), saphir: sums(2, 3, 4, 5, 6), emeraude: [1, 2, 3, 4], ambre: [2, 3, 4, 1, 1], amethyste: [1, 2, 3, 6, 2],
  }, { bijou: 2 });
  assert.deepEqual(E.score(s), {
    rubis: 10, saphir: 11, emeraude: 10, ambre: 12, amethyste: 14, bijouCount: 2, bijou: 20, total: 77,
  });
  const full = E.score(setup(undefined, { ...FULL, ambre: Array(11).fill(6) }));
  assert.deepEqual([full.rubis, full.saphir, full.emeraude, full.ambre], [60, 56, 66, 6 * 16]);
});

test('malformed and pre-v0.14 saves are rejected', () => {
  const bad = (f) => { const s = clone(E.newGame('joyaux', ZEROS)); f(s); return !E.isValidState(s); };
  assert.ok(!bad(() => {}));
  assert.ok(bad((s) => { delete s.got; s.rerolls = 1; }));
  assert.ok(bad((s) => { s.marks.rubis[3] = false; })); // a ★
  assert.ok(bad((s) => { s.marks.amethyste = [4, 2]; }));
  assert.ok(bad((s) => { s.marks.emeraude = [1, 1]; }));
  assert.ok(bad((s) => { s.pending = [{ type: 'write', zone: 'rubis', value: 3 }]; }));
});

test('random full games reach the end with valid saves', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const rng = mulberry32(seed);
    const any = (list) => list[Math.floor(rng() * list.length)];
    let s = E.newGame('joyaux', rng);
    for (let step = 0; step < 600 && !E.isOver(s); step++) {
      if (s.phase === 'bonus') s = rng() < 0.1 ? E.skipBonus(s, rng) : E.resolveBonus(s, any(E.bonusTargets(s)), rng);
      else {
        const moves = [0, 1, 2, 3, 4, 5].flatMap((d) => E.targets(s, d).map((t) => [d, t]));
        if (!moves.length || (s.phase === 'plusOne' && rng() < 0.1)) s = E.pass(s, rng);
        else if (s.phase === 'active' && s.got.reroll > s.used.reroll && rng() < 0.2) s = E.reroll(s, rng);
        else s = (s.phase === 'plusOne' ? E.usePlusOne : E.pick)(s, ...any(moves), rng);
      }
      s = clone(s);
      assert.ok(E.isValidState(s), `seed ${seed} step ${step}`);
    }
    assert.ok(E.isOver(s), `seed ${seed}`);
  }
});
