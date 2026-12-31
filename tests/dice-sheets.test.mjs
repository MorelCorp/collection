// Dés brillants: the Cristaux and Trésors sheets (docs/dice-sheets.md). Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../site/games/dice/engine.js';
import { CRISTAUX as C } from '../site/games/dice/cristaux.js';
import { TRESORS as T } from '../site/games/dice/tresors.js';

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// An rng that yields the given die values in order (then repeats the last one).
function dieRng(values) {
  let i = 0;
  return () => (values[Math.min(i++, values.length - 1)] - 1) / 6 + 0.01;
}
const ZEROS = () => 0; // every die rolls 1
const clone = (s) => JSON.parse(JSON.stringify(s));

const RUBIS = 0, SAPHIR = 1, EMERAUDE = 2, AMBRE = 3, AMETHYSTE = 4, DIAMANT = 5;
// A zone bonus.
const Z = (zone) => ({ type: 'zone', zone });

// Round 5 (no round bonus), active phase, empty sheet and no actions.
function setup(sheet, dice = [1, 1, 1, 1, 1, 1], over = {}) {
  const s = clone(E.newGame(sheet, ZEROS));
  s.round = 5;
  s.phase = 'active';
  s.pending = [];
  s.marks = Object.fromEntries(E.ZONES.map((z) => [z, E.SHEETS[sheet].zones[z].empty()]));
  s.dice = dice.slice();
  s.diceState = dice.map(() => 'available');
  s.slots = [];
  s.bijou = 0;
  for (const k of Object.keys(s.got)) { s.got[k] = 0; s.used[k] = k === 'num' ? [] : 0; }
  return Object.assign(s, over);
}
// A tray-phase state: the dice in `slots` are imaginary, the others in the tray.
function trayState(sheet, dice, slots, over = {}) {
  return setup(sheet, dice, {
    phase: 'tray', slots, diceState: dice.map((_, i) => (slots.includes(i) ? 'slot' : 'tray')), ...over,
  });
}
// Marks `zone` with a die through the active turn.
function mark(s, die, zone, extra = {}) {
  const t = E.targets(s, die).find((x) => x.zone === zone && Object.entries(extra).every(([k, v]) => x[k] === v));
  assert.ok(t, `no ${zone} target for die ${die}: ${JSON.stringify(E.targets(s, die))}`);
  return E.pick(s, die, t, ZEROS);
}
// Answers a zone bonus from a state that holds only it.
function bonusState(sheet, bonus, over = {}, dice) {
  return setup(sheet, dice, { phase: 'bonus', after: 'active', pending: [bonus], ...over });
}
function resolve(s, box, extra = {}) {
  const t = E.bonusTargets(s).find((x) => x.box === box && Object.entries(extra).every(([k, v]) => x[k] === v));
  assert.ok(t, `no bonus target ${box}: ${JSON.stringify(E.bonusTargets(s))}`);
  return E.resolveBonus(s, t, ZEROS);
}
const boxes = (list, zone) => list.filter((t) => t.zone === zone).map((t) => t.box);
const zoneScore = (sheet, zone, marks) => E.SHEETS[sheet].zones[zone].score(marks);
const on = (n, list) => Array.from({ length: n }, (_, i) => list.includes(i));
const nulls = (n, at = {}) => Array.from({ length: n }, (_, i) => at[i] ?? null);

// ---------------------------------------------------------------- common flow

test('a new game is valid, JSON-safe and starts with the round bonus', () => {
  for (const id of ['cristaux', 'tresors']) {
    const s = E.newGame(id, mulberry32(1));
    assert.ok(E.isValidState(clone(s)));
    assert.equal(s.round, 1);
    assert.equal(s.phase, 'active');
    assert.ok(!E.isOver(s));
  }
  assert.equal(E.newGame('cristaux', ZEROS).got.reroll, 1);
  assert.equal(E.newGame('tresors', ZEROS).got.reroll, 1);
  assert.throws(() => E.newGame('nope'));
});

test('round bonuses of rounds 2 to 4', () => {
  for (const [id, keys] of [['cristaux', ['reroll', 'plus', 'num']], ['tresors', ['reroll', 'plus', 'polish']]]) {
    let s = E.newGame(id, ZEROS);
    let round = 1;
    while (round < 4) {
      s = s.phase === 'bonus' ? E.skipBonus(s, ZEROS) : E.pass(s, ZEROS);
      round = s.round;
    }
    assert.deepEqual(keys.map((k) => s.got[k]), [1, 1, 1]);
    assert.equal(s.phase, 'bonus');
    assert.deepEqual(s.pending, [{ type: 'any' }]);
    for (const z of E.ZONES) assert.ok(boxes(E.bonusTargets(s), z).length, `${id} ${z}`);
  }
});

test('a pick takes a slot, sends lower dice to the tray and rerolls the others', () => {
  const s = setup('cristaux', [3, 2, 4, 3, 5, 1]);
  const before = clone(s);
  const t = E.targets(s, RUBIS)[0];
  const n = E.pick(s, RUBIS, t, dieRng([6]));
  assert.deepEqual(s, before); // input untouched
  assert.deepEqual(n.slots, [RUBIS]);
  assert.deepEqual(n.diceState, ['slot', 'tray', 'available', 'available', 'available', 'tray']);
  assert.deepEqual(n.dice, [3, 2, 6, 6, 6, 1]);
});

test('lower dice follow the real face, not the changed value', () => {
  const s = setup('cristaux', [1, 3, 3, 3, 3, 3], { got: { reroll: 0, num: 1, plus: 0 } });
  const n = mark(s, RUBIS, 'rubis', { value: 3 });
  assert.ok(!n.diceState.includes('tray'));
});

test('passing keeps an empty slot, moves no die, rerolls, and the slot number advances', () => {
  let s = setup('cristaux', [2, 2, 2, 2, 2, 2]);
  s = E.pass(s, dieRng([3]));
  assert.deepEqual(s.slots, [null]);
  assert.deepEqual(s.dice, [3, 3, 3, 3, 3, 3]);
  assert.ok(s.diceState.every((d) => d === 'available'));
  // The next pick is in slot 2: Ambre row 2.
  assert.deepEqual(boxes(E.targets(s, AMBRE), 'ambre'), [6 + 2]);
  s = E.pass(s, ZEROS);
  assert.deepEqual(boxes(E.targets(s, AMBRE), 'ambre'), [12]);
});

test('the turn ends after pick 3 or with no die left: the rest goes to the tray', () => {
  const one = setup('cristaux', [6, 1, 1, 1, 1, 1], { got: { reroll: 0, num: 0, plus: 1 } });
  const n = mark(one, RUBIS, 'rubis');
  assert.equal(n.phase, 'plusOne');
  assert.equal(n.stage, 'turn');
  assert.deepEqual(n.diceState, ['slot', 'tray', 'tray', 'tray', 'tray', 'tray']);
  let s = setup('cristaux', [1, 1, 1, 1, 1, 1], { got: { reroll: 0, num: 0, plus: 1 } });
  for (let i = 0; i < 3; i++) s = E.pass(s, ZEROS);
  assert.equal(s.phase, 'plusOne');
  assert.deepEqual(s.slots, [null, null, null]);
  assert.ok(s.diceState.every((d) => d === 'tray'));
});

test('tray turn: three lowest in the tray, the rest in imaginary slots, ascending', () => {
  let s = setup('cristaux', [1, 1, 1, 1, 1, 1], { slots: [null, null] });
  s = E.pass(s, dieRng([5, 2, 4, 2, 2, 4]));
  assert.equal(s.phase, 'tray');
  assert.deepEqual(s.diceState, ['slot', 'tray', 'slot', 'tray', 'tray', 'slot']);
  assert.deepEqual(s.slots, [2, 5, 0]);
  // Ties: lower index first.
  let t = setup('cristaux', [1, 1, 1, 1, 1, 1], { slots: [null, null] });
  t = E.pass(t, ZEROS);
  assert.deepEqual(t.slots, [3, 4, 5]);
});

test('tray turn: imaginary dice only when no tray die can be marked for free', () => {
  const s = trayState('cristaux', [1, 2, 3, 4, 5, 6], [3, 4, 5]);
  assert.ok(E.targets(s, RUBIS).length);
  for (const d of [3, 4, 5]) assert.deepEqual(E.targets(s, d), []);
  assert.throws(() => E.pick(s, AMBRE, { zone: 'ambre', box: 3, value: 4 }, ZEROS));
  // Nothing free in the tray: rubis full, emeraude column 3 full, saphir sum 8 does not fit.
  s.marks.rubis[11] = true;
  s.marks.emeraude = s.marks.emeraude.map((_, i) => i % 6 === 2);
  s.marks.saphir[6] = 8;
  assert.ok(E.targets(s, AMBRE).length);
  // A tray die marked with an action stays possible, next to the imaginary ones.
  s.got.num = 2; // 3 and 4
  assert.ok(E.targets(s, EMERAUDE).every((t) => t.cost.num === 4));
  assert.ok(E.targets(s, EMERAUDE).length && E.targets(s, AMBRE).length);
});

test('tray pick: the die keeps its place, pass ends the pick, the window opens every round', () => {
  const got = { reroll: 0, num: 0, plus: 2 };
  const s = trayState('cristaux', [3, 2, 1, 4, 5, 6], [3, 4, 5], { round: 2, got: { ...got } });
  const n = mark(s, RUBIS, 'rubis');
  assert.equal(n.phase, 'plusOne');
  assert.equal(n.stage, 'end');
  assert.equal(n.diceState[RUBIS], 'tray');
  const p = E.pass(s, ZEROS);
  assert.equal(p.phase, 'plusOne');
  const next = E.pass(p, ZEROS);
  assert.equal(next.round, 3);
  assert.equal(next.got.plus, 2);
  assert.equal(next.got.num, 1); // round 3 bonus
  const none = E.pass(trayState('cristaux', [3, 2, 1, 4, 5, 6], [3, 4, 5], { round: 6 }), ZEROS);
  assert.equal(none.phase, 'over');
  assert.ok(E.isOver(none));
});

test('+1: any die once per window, costs a +1, keeps its place; pass closes it', () => {
  let s = setup('cristaux', [1, 1, 1, 1, 1, 1], {
    phase: 'plusOne', stage: 'turn', slots: [null, AMBRE, null],
    diceState: ['tray', 'tray', 'tray', 'slot', 'tray', 'tray'], got: { reroll: 0, num: 0, plus: 2 },
  });
  assert.deepEqual(boxes(E.targets(s, AMBRE), 'ambre'), [6]); // slot 2: row 2
  s = E.usePlusOne(s, AMBRE, E.targets(s, AMBRE)[0], ZEROS);
  assert.equal(s.used.plus, 1);
  assert.equal(s.phase, 'plusOne');
  assert.deepEqual(E.targets(s, AMBRE), []);
  assert.ok(E.targets(s, DIAMANT).length);
  assert.equal(E.pass(s, ZEROS).phase, 'tray');
});

test('actions: listed with held values; illegal actions throw', () => {
  const s = setup('cristaux', [1, 1, 1, 1, 1, 1], { got: { reroll: 2, num: 3, plus: 0 }, used: { reroll: 1, num: [1], plus: 0 } });
  assert.deepEqual(E.actions(s), [
    { key: 'reroll', held: 1, cap: 7, got: 2 },
    { key: 'num', held: 2, cap: 7, got: 3, values: [3, 5] },
    { key: 'plus', held: 0, cap: 7, got: 0 },
  ]);
  const n = E.reroll(s, dieRng([4]));
  assert.equal(n.used.reroll, 2);
  assert.deepEqual(n.dice, [4, 4, 4, 4, 4, 4]);
  assert.throws(() => E.reroll(n));
  assert.throws(() => E.pick(s, RUBIS, { zone: 'rubis', box: 0, value: 3 }));
  assert.throws(() => E.usePlusOne(s, 0, E.targets(s, 0)[0]));
  assert.throws(() => E.resolveBonus(s, {}));
  assert.throws(() => E.skipBonus(s));
  assert.throws(() => E.pass({ ...s, phase: 'over' }));
  assert.throws(() => E.reroll({ ...s, phase: 'tray' }));
  assert.throws(() => E.pick({ ...s, phase: 'bonus' }, 0, {}));
  const w = { ...s, phase: 'plusOne' };
  assert.throws(() => E.usePlusOne(w, 0, E.targets(w, 0)[0])); // no +1 held
  assert.throws(() => E.resolveBonus(bonusState('cristaux', Z('rubis')), { zone: 'ambre', box: 0, value: 1 }));
  assert.deepEqual(E.targets(s, 9), []);
});

test('tracks: capped, the milestone comes once with the last one', () => {
  // Cristaux reroll 7 -> bijou.
  const links = (got) => mark(setup('cristaux', [4, 4, 4, 4, 4, 4], {
    got: { reroll: got, num: 0, plus: 0 },
    marks: { ...setup('cristaux').marks, rubis: on(12, []) },
  }), RUBIS, 'rubis', { box: 3 });
  const first = links(6);
  const link = (s) => mark({ ...s, diceState: Array(6).fill('available'), slots: [], dice: [2, 2, 2, 2, 2, 2] }, RUBIS, 'rubis', { box: 4 });
  const done = link(first); // boxes 3 and 4: reroll
  assert.equal(done.got.reroll, 7);
  assert.equal(done.bijou, 1);
  const full = link({ ...first, got: { reroll: 7, num: 0, plus: 0 } });
  assert.equal(full.got.reroll, 7);
  assert.equal(full.bijou, 0);
  // Cristaux num 7 -> zone amethyste; Trésors reroll 7 -> zone amethyste.
  const num = resolve(bonusState('cristaux', Z('ambre'), {
    got: { reroll: 0, num: 6, plus: 0 }, marks: { ...setup('cristaux').marks, ambre: on(18, [1]) },
  }), 7); // link rows 1-2 of value 2: num
  assert.deepEqual(num.pending, [Z('amethyste')]);
  const emer = resolve(bonusState('tresors', Z('saphir'), {
    got: { reroll: 6, plus: 0, polish: 0 }, marks: { ...setup('tresors').marks, saphir: on(36, [0]) },
  }), 7); // second mark of the diagonal: reroll
  assert.equal(emer.got.reroll, 7);
  assert.ok(emer.pending.some((b) => b.zone === 'amethyste'));
});

test('a zone bonus with nothing to mark is dropped; a bonus can be skipped', () => {
  const s = setup('cristaux', [6, 6, 6, 6, 6, 6], { phase: 'bonus', after: 'active', pending: [Z('ambre'), Z('rubis')] });
  s.marks.rubis[11] = true;
  const n = E.skipBonus(s, ZEROS);
  assert.equal(n.phase, 'active');
  assert.deepEqual(n.pending, []);
});

test('the dice of the next pick are rolled after the bonuses of the last one', () => {
  const s = setup('cristaux', [3, 4, 4, 4, 4, 4]);
  s.marks.rubis = on(12, []);
  s.marks.ambre = on(18, [8]); // value 3, row 2
  const n = mark(s, AMBRE, 'ambre'); // slot 1, value 4: no link
  assert.equal(n.phase, 'active');
  const t = setup('cristaux', [3, 3, 3, 3, 3, 3]);
  t.marks.ambre = on(18, [8]);
  const w = E.pick(t, AMBRE, E.targets(t, AMBRE)[0], dieRng([6])); // link rows 1-2 of 3: amethyste
  assert.equal(w.phase, 'bonus');
  assert.deepEqual(w.dice, [3, 3, 3, 3, 3, 3]);
  assert.deepEqual(E.skipBonus(w, dieRng([6])).dice, [6, 6, 6, 3, 6, 6]);
});

test('score: bijoux are worth the lowest zone, never less than 0', () => {
  const s = setup('tresors', undefined, { bijou: 2 });
  s.marks.ambre[5] = 4;
  const sc = E.score(s);
  assert.equal(sc.ambre, -4);
  assert.equal(sc.bijou, 0);
  assert.equal(sc.total, -4);
  const c = setup('cristaux', undefined, { bijou: 2 });
  c.marks.rubis[0] = true; // 2
  c.marks.saphir[0] = 6; // 3
  c.marks.emeraude[0] = true; // 1
  c.marks.ambre[0] = true; // 2
  c.marks.amethyste = [3];
  assert.deepEqual(E.score(c), { rubis: 2, saphir: 3, emeraude: 1, ambre: 2, amethyste: 3, bijouCount: 2, bijou: 2, total: 13 });
});

// ---------------------------------------------------------------- Cristaux

test('num: printed values before any, one per die, any held one, die not turned', () => {
  const got = { reroll: 0, num: 5, plus: 0 }; // 3 4 5 6 any
  const s = setup('cristaux', [1, 1, 1, 1, 1, 1], { got });
  const list = E.targets(s, RUBIS);
  assert.ok(list.filter((t) => t.value === 1).every((t) => !t.cost));
  assert.ok(list.filter((t) => t.value === 4).every((t) => t.cost.num === 4));
  assert.ok(list.filter((t) => t.value === 2).every((t) => t.cost.num === 'any'));
  assert.ok(list.filter((t) => t.value === 5).every((t) => t.cost.num === 5));
  const n = mark(s, RUBIS, 'rubis', { value: 6 }); // the fourth one first
  assert.deepEqual(n.used.num, [3]);
  assert.equal(n.dice[RUBIS], 1);
  assert.deepEqual(E.actions(n)[1].values, [3, 4, 5, 'any']);
  assert.ok(E.isValidState(n));
  // Used in the tray and +1 too.
  assert.ok(E.targets(trayState('cristaux', [1, 1, 1, 2, 2, 2], [3, 4, 5], { got }), RUBIS).some((t) => t.cost));
});

test('ambre: slot gives the row, a tray die the shaded box, bonus any free box', () => {
  for (let v = 1; v <= 6; v++) {
    const t = trayState('cristaux', [6, 6, 6, v, 6, 6], [0, 1, 2]);
    assert.deepEqual(boxes(E.targets(t, AMBRE), 'ambre'), [[12, 13, 8, 9, 4, 5][v - 1]]);
  }
  const imag = trayState('cristaux', [1, 2, 3, 4, 5, 6], [3, 4, 5]);
  imag.marks.rubis[11] = true;
  imag.marks.emeraude = imag.marks.emeraude.map(() => true);
  imag.marks.saphir[0] = 6; imag.marks.saphir[6] = 8;
  assert.deepEqual(boxes(E.targets(imag, AMETHYSTE), 'amethyste'), [0]);
  assert.deepEqual(boxes(E.targets(imag, DIAMANT), 'ambre'), [12 + 5]); // slot 3
  const b = bonusState('cristaux', Z('ambre'), { marks: { ...imag.marks, ambre: on(18, [0]) } });
  assert.equal(E.bonusTargets(b).length, 17);
});

test('ambre: links between rows and row scores', () => {
  const link = (other, box) => resolve(bonusState('cristaux', Z('ambre'), { marks: { ...setup('cristaux').marks, ambre: on(18, [other]) } }), box);
  const gains = (s) => [s.got.num, s.got.reroll, s.got.plus, s.bijou, s.pending.map((b) => b.zone).join()];
  const top = [[0, 1, 0, 0, ''], [1, 0, 0, 0, ''], [0, 0, 0, 0, 'amethyste'], [0, 0, 1, 0, ''], [0, 0, 0, 0, 'emeraude'], [0, 0, 0, 1, '']];
  const low = [[1, 0, 0, 0, ''], [0, 0, 0, 0, 'emeraude'], [0, 0, 0, 0, 'saphir'], [0, 0, 0, 0, 'rubis'], [0, 0, 0, 0, 'ambre'], [0, 0, 1, 0, '']];
  for (let c = 0; c < 6; c++) {
    assert.deepEqual(gains(link(c, 6 + c)), top[c], `rows 1-2 value ${c + 1}`);
    assert.deepEqual(gains(link(12 + c, 6 + c)), low[c], `rows 2-3 value ${c + 1}`);
  }
  assert.equal(zoneScore('cristaux', 'ambre', on(18, [0, 1, 2, 3, 4, 5, 6, 7])), 42 + 6);
  assert.deepEqual(C.zones.ambre.scores, [2, 6, 12, 20, 30, 42]);
});

test('emeraude: one box of the value, optional extras per same die of the group, before bonuses', () => {
  const s = setup('cristaux', [6, 4, 4, 4, 4, 4], { slots: [null], got: { reroll: 0, num: 0, plus: 0 } });
  s.diceState = ['slot', 'slot', 'available', 'available', 'available', 'available'];
  s.slots = [0, 1];
  assert.deepEqual(boxes(E.targets(s, EMERAUDE), 'emeraude'), [3, 9, 15, 21, 27]);
  // Group = slot dice: only die 1 shows a 4. Row 1 (all key boxes) is one short: bijou.
  s.marks.emeraude = on(30, [0, 1, 2, 4, 5]);
  const n = mark(s, EMERAUDE, 'emeraude', { box: 3 });
  assert.equal(n.phase, 'bonus');
  assert.deepEqual(n.pending, [{ type: 'extra', zone: 'emeraude', value: 4 }]);
  assert.equal(n.bijou, 1);
  assert.deepEqual(boxes(E.bonusTargets(n), 'emeraude'), [9, 15, 21, 27]);
  const skipped = E.skipBonus(n, ZEROS);
  assert.equal(skipped.marks.emeraude.filter(Boolean).length, 6);
  assert.equal(resolve(n, 9).marks.emeraude.filter(Boolean).length, 7);
  // Tray group: the other tray dice.
  const t = trayState('cristaux', [4, 4, 4, 4, 4, 4], [3, 4, 5]);
  const tn = mark(t, EMERAUDE, 'emeraude', { box: 3 });
  assert.equal(tn.pending.length, 2);
  // Extras come before the zone bonus this mark earns.
  const o = setup('cristaux', [2, 2, 2, 2, 2, 2], { slots: [RUBIS], diceState: ['slot', 'available', 'available', 'available', 'available', 'available'] });
  o.marks.emeraude = on(30, [12, 14]); // row 3, keys 1-3, one short: rubis
  const on3 = mark(o, EMERAUDE, 'emeraude', { box: 13 });
  assert.deepEqual(on3.pending.map((b) => b.type), ['extra', 'zone']);
  assert.equal(on3.pending[1].zone, 'rubis');
  // A zone bonus marks exactly one box.
  const b = resolve(bonusState('cristaux', Z('emeraude'), {}, [4, 4, 4, 4, 4, 4]), 3);
  assert.deepEqual(b.pending, []);
});

test('emeraude: row and column bonuses on key boxes, row scores', () => {
  const rows = [[0, 1, 2, 3, 4, 5], [6, 7, 8, 9, 10], [12, 13, 14], [18, 19], [24]];
  const expect = ['bijou', 'plus', 'rubis', 'emeraude', 'none'];
  const got = (s) => (s.bijou ? 'bijou' : s.got.plus ? 'plus' : s.pending[0]?.zone || 'none');
  rows.forEach((cells, r) => {
    const marks = { ...setup('cristaux').marks, emeraude: on(30, cells.slice(1)) };
    const n = resolve(bonusState('cristaux', Z('emeraude'), { marks }), cells[0]);
    assert.equal(got(n), expect[r], `row ${r + 1}`);
  });
  // Columns: the key boxes of value c are rows 1..(number of rows keyed on c).
  const keyRows = [5, 4, 3, 2, 2, 1];
  const cols = [['rubis'], ['amethyste'], ['ambre'], ['num'], ['saphir'], ['reroll']];
  keyRows.forEach((n, c) => {
    const cells = Array.from({ length: n }, (_, r) => r * 6 + c);
    const marks = { ...setup('cristaux').marks, emeraude: on(30, cells.slice(0, -1)) };
    const s = resolve(bonusState('cristaux', Z('emeraude'), { marks }), cells.at(-1));
    const out = [s.got.reroll && 'reroll', s.got.num && 'num', ...s.pending.map((b) => b.zone)].filter(Boolean);
    assert.ok(out.includes(cols[c][0]), `column ${c + 1}: ${out}`);
  });
  assert.equal(zoneScore('cristaux', 'emeraude', on(30, [0, 1, 2, 3, 4, 5, 6])), 21 + 1);
});

test('saphir: sum of the two dice, outward runs, 7 restarts', () => {
  const s = setup('cristaux', [1, 2, 1, 1, 1, 4]); // 6
  assert.deepEqual(E.targets(s, SAPHIR).map((t) => [t.box, t.value]), [[0, 6]]);
  assert.deepEqual(boxes(E.targets(s, DIAMANT), 'saphir'), [0]);
  const at = (marks, sum) => C.zones.saphir.next(nulls(12, marks), sum).map((t) => t.box);
  assert.deepEqual(at({}, 8), [6]);
  assert.deepEqual(at({}, 7), []); // the centre is a 7 already
  assert.deepEqual(at({ 0: 6 }, 5), [1]);
  assert.deepEqual(at({ 0: 6 }, 4), []);
  assert.deepEqual(at({ 0: 6, 6: 8 }, 7), [1, 7]);
  assert.deepEqual(at({ 0: 6, 1: 7 }, 6), [2]);
  assert.deepEqual(at({ 0: 6, 1: 7 }, 7), []);
  assert.deepEqual(at({ 6: 8, 7: 7 }, 8), [8]);
  // num changes only the taken die.
  const n = setup('cristaux', [1, 1, 1, 1, 1, 4], { got: { reroll: 0, num: 2, plus: 0 } }); // 3 and 4
  assert.ok(E.targets(n, SAPHIR).every((t) => !(t.zone === 'saphir' && t.value !== 8))); // 4 + 4
  assert.equal(E.targets(n, SAPHIR)[0].cost.num, 4);
  // Zone bonus: chosen value + the diamant's face.
  const b = bonusState('cristaux', Z('saphir'), {}, [1, 1, 1, 1, 1, 5]);
  assert.deepEqual(E.bonusTargets(b).map((t) => [t.box, t.value]).sort(), [[0, 6], [6, 8]]);
  assert.equal(resolve(b, 6).marks.saphir[6], 8);
});

test('saphir: score and box bonuses', () => {
  assert.equal(zoneScore('cristaux', 'saphir', nulls(12, { 0: 6, 1: 5, 2: 4, 6: 8 })), 9 + 3 + 4);
  const full = nulls(12, { 0: 6, 1: 5, 2: 4, 3: 3, 4: 2, 5: 7, 6: 8, 7: 9, 8: 10, 9: 11, 10: 12, 11: 7 });
  assert.equal(zoneScore('cristaux', 'saphir', full), 22 + 22 + 4 * 6);
  assert.deepEqual(C.zones.saphir.boxBonuses.map((b) => b && (b.zone || b.type)),
    [null, 'num', 'ambre', null, 'amethyste', 'plus', null, 'reroll', 'rubis', null, 'emeraude', 'bijou']);
  const b = resolve(bonusState('cristaux', Z('saphir'), { marks: { ...setup('cristaux').marks, saphir: nulls(12, { 0: 6 }) } }, [1, 1, 1, 1, 1, 4]), 1);
  assert.equal(b.got.num, 1);
});

test('rubis: only right of the last mark, links and score', () => {
  const s = setup('cristaux', [3, 1, 1, 1, 1, 1]);
  assert.deepEqual(boxes(E.targets(s, RUBIS), 'rubis'), [2, 11]);
  s.marks.rubis[2] = true;
  assert.deepEqual(boxes(E.targets(s, RUBIS), 'rubis'), [11]);
  assert.deepEqual(E.bonusTargets(bonusState('cristaux', Z('rubis'), { marks: s.marks })).map((t) => t.box), [3, 4, 5, 6, 7, 8, 9, 10, 11]);
  const pairs = [[0, 'num'], [1, 'amethyste'], [3, 'reroll'], [4, 'emeraude'], [6, 'plus'], [7, 'saphir'], [9, 'ambre'], [10, 'bijou']];
  assert.deepEqual(C.zones.rubis.links.map(([i, b]) => [i, b.zone || b.type]), pairs);
  const n = resolve(bonusState('cristaux', Z('rubis'), { marks: { ...setup('cristaux').marks, rubis: on(12, [10]) } }), 11);
  assert.equal(n.bijou, 1);
  assert.equal(zoneScore('cristaux', 'rubis', on(12, [0, 4, 8])), 9);
  assert.equal(zoneScore('cristaux', 'rubis', Array(12).fill(true)), 90);
  assert.deepEqual(C.zones.rubis.values, [1, 5, 3, 4, 2, 6, 4, 5, 2, 1, 6, 3]);
  assert.deepEqual(C.zones.rubis.scores, [2, 5, 9, 14, 20, 27, 35, 44, 54, 65, 77, 90]);
});

test('amethyste: half with bonus or multiplied without', () => {
  const s = setup('cristaux', [1, 1, 1, 1, 5, 1]);
  assert.deepEqual(E.targets(s, AMETHYSTE), [{ zone: 'amethyste', box: 0, value: 3, mode: 'half' }]);
  s.marks.amethyste = [3, 1];
  assert.deepEqual(E.targets(s, AMETHYSTE).map((t) => [t.mode, t.value]), [['half', 3], ['mult', 10]]);
  const half = mark(s, AMETHYSTE, 'amethyste', { mode: 'half' });
  assert.equal(half.pending[0].zone, 'saphir');
  const mult = mark(s, AMETHYSTE, 'amethyste', { mode: 'mult' });
  assert.deepEqual(mult.pending, []);
  assert.deepEqual(mult.marks.amethyste, [3, 1, 10]);
  const b = bonusState('cristaux', Z('amethyste'), { marks: { ...setup('cristaux').marks, amethyste: Array(8).fill(1) } });
  assert.deepEqual(E.bonusTargets(b).map((t) => [t.mode, t.value]), [['half', 3], ['mult', 18]]);
  assert.equal(zoneScore('cristaux', 'amethyste', [3, 10]), 13);
  assert.deepEqual(C.zones.amethyste.multipliers.slice(1), [1, 2, 2, 1, 2, 2, 1, 3, 2, 2, 3]);
  assert.deepEqual(C.zones.amethyste.boxBonuses.slice(1).map((x) => x.zone || x.type),
    ['reroll', 'saphir', 'plus', 'num', 'ambre', 'rubis', 'reroll', 'bijou', 'saphir', 'emeraude', 'any']);
});

// ---------------------------------------------------------------- Trésors

test('polish: tray dice only, ±1 per point, within 1-6, cheapest cost', () => {
  const got = { reroll: 0, plus: 0, polish: 2 };
  const s = trayState('tresors', [2, 1, 1, 4, 5, 6], [3, 4, 5], { got });
  // A 2: region a (1 box) is free, region b (4 boxes) takes two points.
  assert.deepEqual(E.targets(s, RUBIS), [{ zone: 'rubis', box: 0, value: 1 }, { zone: 'rubis', box: 1, value: 4, cost: { polish: 2 } }]);
  const emer = E.targets(trayState('tresors', [1, 1, 1, 5, 5, 6], [3, 4, 5], { got }), EMERAUDE);
  assert.deepEqual([...new Set(emer.map((t) => t.value))].sort(), [1, 2, 3]);
  assert.equal(emer.find((t) => t.value === 3).cost.polish, 2);
  assert.ok(!emer.find((t) => t.value === 1).cost);
  // Slot dice cannot be polished (active turn and imaginary slots).
  assert.ok(E.targets(setup('tresors', [1, 1, 1, 1, 1, 1], { got }), EMERAUDE).every((t) => !t.cost));
  const slot = setup('tresors', [1, 1, 3, 1, 1, 1], { phase: 'plusOne', slots: [EMERAUDE], diceState: ['tray', 'tray', 'slot', 'tray', 'tray', 'tray'], got: { ...got, plus: 1 } });
  assert.ok(E.targets(slot, EMERAUDE).every((t) => t.value === 3 && !t.cost));
  const n = E.pick(s, EMERAUDE, E.targets(s, EMERAUDE).find((t) => t.value === 3), ZEROS);
  assert.equal(n.used.polish, 2);
  assert.equal(n.dice[EMERAUDE], 1);
});

test('polish: saphir reads both dice, polishing the one in the tray, even in the active turn', () => {
  const got = { reroll: 0, plus: 0, polish: 1 };
  const s = setup('tresors', [1, 3, 1, 1, 1, 2], { got, slots: [null] });
  s.diceState[DIAMANT] = 'tray';
  const list = E.targets(s, SAPHIR);
  assert.deepEqual(list.map((t) => t.box).sort((a, b) => a - b), [12, 13, 14]); // saphir 3, diamant 1-3
  assert.equal(list.find((t) => t.box === 12).cost.polish, 1);
  assert.ok(!list.find((t) => t.box === 13).cost);
  s.diceState[DIAMANT] = 'available';
  assert.equal(E.targets(s, SAPHIR).length, 1);
  const both = trayState('tresors', [6, 3, 6, 6, 6, 2], [0, 2, 3], { got: { ...got, polish: 2 } });
  assert.equal(E.targets(both, SAPHIR).find((t) => t.box === (4 - 1) * 6 + (3 - 1)).cost.polish, 2);
});

test('ambre (Trésors): rows, rising first row, bonuses, score', () => {
  const s = setup('tresors', [1, 1, 1, 4, 1, 1]);
  assert.deepEqual(boxes(E.targets(s, AMBRE), 'ambre'), [0, 5, 10]);
  s.marks.ambre[0] = 4;
  assert.deepEqual(boxes(E.targets(s, AMBRE), 'ambre'), [5, 10]);
  s.marks.ambre[0] = 6;
  const b = bonusState('tresors', Z('ambre'), { marks: s.marks });
  assert.equal(E.bonusTargets(b).length, 12);
  assert.ok(!E.bonusTargets(b).some((t) => t.box === 1));
  assert.equal(resolve(b, 5, { value: 1 }).got.reroll, 1);
  assert.deepEqual(T.zones.ambre.boxBonuses.map((x) => x && (x.zone || x.type)),
    [null, 'polish', 'rubis', 'emeraude', 'bijou', 'reroll', 'amethyste', 'saphir', 'plus', 'ambre', null, null, null, null, null]);
  assert.equal(zoneScore('tresors', 'ambre', nulls(15, { 0: 1, 5: 2, 10: 6, 1: 2, 6: 3 })), -5 + 6 + 10);
  assert.equal(zoneScore('tresors', 'ambre', [1, 2, 3, 4, 5, 1, 1, 1, 1, 1, 6, 6, 6, 6, 6]), -5 + 30 + 70);
});

test('saphir (Trésors): box by both dice, row and diagonal bonuses, score', () => {
  const s = setup('tresors', [1, 3, 1, 1, 1, 5]);
  assert.deepEqual(boxes(E.targets(s, DIAMANT), 'saphir'), [16]);
  assert.deepEqual(boxes(E.targets(s, SAPHIR), 'saphir'), [16]);
  const two = (first, box) => resolve(bonusState('tresors', Z('saphir'), { marks: { ...setup('tresors').marks, saphir: on(36, first) } }), box);
  ['emeraude', 'amethyste', 'ambre', 'plus', 'rubis', 'bijou'].forEach((b, r) => {
    const a = r === 0 ? 1 : 0; // keep off the diagonal
    const c = [2, 3, 3, 1, 1, 1][r];
    const n = two([r * 6 + a], r * 6 + c);
    assert.equal(n.bijou ? 'bijou' : n.got.plus ? 'plus' : n.pending[0].zone, b, `row ${r + 1}`);
    const third = two([r * 6 + a, r * 6 + c], r * 6 + 4);
    assert.equal(third.got.plus + third.bijou + third.pending.length, 0);
  });
  assert.equal(two([0], 7).got.reroll, 1);
  assert.equal(two([0, 7], 14).got.reroll, 0);
  assert.equal(E.bonusTargets(bonusState('tresors', Z('saphir'))).length, 36);
  assert.equal(zoneScore('tresors', 'saphir', on(36, [0, 6, 1])), 7);
  assert.equal(zoneScore('tresors', 'saphir', on(36, [5, 10])), 6);
  assert.equal(zoneScore('tresors', 'saphir', Array(36).fill(true)), 7 + 8 + 9 + 10 + 11 + 12 + 6);
});

test('Trésors map: 64 cells, shades as printed, connected regions, neighbours differ', () => {
  const { map, shades, regions } = T.zones.rubis;
  assert.deepEqual(map.map((r) => r.length), [16, 16, 16, 16]);
  assert.equal(regions.reduce((t, g) => t + g.size, 0), 64);
  // The printed sheet, cell by cell: white, light, dark.
  const shadeAt = map.map((row) => [...row].map((c) => 'WLD'[shades[c.charCodeAt(0) - 97]]).join(''));
  assert.deepEqual(shadeAt, ['DWWLLLLWWLLDLLDD', 'LWWDDDLWWWLDLWDD', 'LLWLLDWDDLLWLWWD', 'LDDLDDWDDLWWLWLD']);
  regions.forEach((g, i) => {
    assert.ok(g.size >= 1 && g.size <= 6);
    const seen = [g.cells[0]];
    for (const [r, c] of seen) {
      for (const [a, b] of g.cells) {
        if (Math.abs(a - r) + Math.abs(b - c) === 1 && !seen.some(([x, y]) => x === a && y === b)) seen.push([a, b]);
      }
    }
    assert.equal(seen.length, g.size, `region ${i} connected`);
    for (const n of g.near) assert.notEqual(shades[n], shades[i], `regions ${i} and ${n}`);
  });
});

test('rubis (Trésors): big enough die, column 1 first, adjacency, bonuses, score', () => {
  const at = (marks, v) => T.zones.rubis.options(on(17, marks), v).map((t) => t.box);
  assert.deepEqual(at([], 5), [0, 1]);
  assert.deepEqual(at([], 3), [0]);
  assert.deepEqual(at([1], 6), [0, 2, 3]); // touching b: a, c, d
  assert.deepEqual(at([1], 4), [0, 3]); // c has 5 boxes
  const b = bonusState('tresors', Z('rubis'));
  assert.deepEqual(E.bonusTargets(b).map((t) => t.box), [0, 1]); // counts as a 6
  assert.equal(resolve(b, 1).got.reroll, 1); // (4,1)
  const bonuses = T.zones.rubis.cellBonuses.map(([r, c, x]) => `${r},${c} ${x.zone || x.type}`);
  assert.deepEqual(bonuses.sort(), ['1,1 polish', '1,13 polish', '1,6 emeraude', '2,16 emeraude', '2,8 reroll', '3,10 polish',
    '3,14 saphir', '3,4 amethyste', '3,6 polish', '4,1 reroll', '4,12 ambre', '4,15 polish', '4,8 plus']);
  // Shade 1 (light): regions b, e, g, k, n, q; a is next to b.
  const marks = { ...setup('tresors').marks, rubis: on(17, [0, 4, 6, 10, 13, 16]) };
  assert.equal(resolve(bonusState('tresors', Z('rubis'), { marks }), 1).bijou, 1);
  assert.equal(zoneScore('tresors', 'rubis', on(17, [0, 1])), 1);
  assert.equal(zoneScore('tresors', 'rubis', on(17, [0, 1, 2, 3])), 1 + 2 + 3);
  assert.deepEqual(T.zones.rubis.columnPoints, [1, 2, 3, 4, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11]);
});

test('emeraude (Trésors): two lines, bottom bonuses, sums doubled from box 4', () => {
  const s = setup('tresors', [1, 1, 5, 1, 1, 1]);
  assert.deepEqual(boxes(E.targets(s, EMERAUDE), 'emeraude'), [0, 11]);
  const top = mark(s, EMERAUDE, 'emeraude', { box: 0 });
  assert.equal(top.got.reroll + top.pending.length, 0);
  assert.equal(mark(s, EMERAUDE, 'emeraude', { box: 11 }).got.reroll, 1);
  assert.deepEqual(E.bonusTargets(bonusState('tresors', Z('emeraude'))).map((t) => [t.box, t.value]), [[0, 6], [11, 6]]);
  assert.deepEqual(T.zones.emeraude.boxBonuses.map((x) => x.zone || x.type),
    ['reroll', 'saphir', 'polish', 'ambre', 'rubis', 'plus', 'amethyste', 'saphir', 'ambre', 'bijou', 'plus']);
  const m = nulls(22, { 0: 2, 11: 3, 1: 1, 12: 1, 2: 1, 13: 1, 3: 4, 14: 5, 4: 6 });
  assert.equal(zoneScore('tresors', 'emeraude', m), 5 + 2 + 2 + 18);
});

test('amethyste (Trésors): written values, second 3 without chaining, bonuses, score', () => {
  const s = setup('tresors', [1, 1, 1, 1, 3, 1]);
  const n = mark(s, AMETHYSTE, 'amethyste');
  assert.deepEqual(n.marks.amethyste, [3, 3]);
  assert.equal(n.got.polish, 0);
  const last = mark(setup('tresors', s.dice, { marks: { ...s.marks, amethyste: Array(11).fill(1) } }), AMETHYSTE, 'amethyste');
  assert.equal(last.marks.amethyste.length, 12);
  const b = bonusState('tresors', Z('amethyste'), { marks: { ...setup('tresors').marks, amethyste: [1, 1, 1] } });
  assert.deepEqual(E.bonusTargets(b).map((t) => t.value), [1, 2, 3, 4, 5, 6]);
  assert.equal(resolve(b, 3, { value: 5 }).got.plus, 1);
  assert.equal(resolve(b, 3, { value: 6 }).got.plus, 1);
  assert.equal(resolve(b, 3, { value: 4 }).got.plus, 0);
  assert.deepEqual(resolve(b, 3, { value: 3 }).marks.amethyste, [1, 1, 1, 3, 3]);
  assert.deepEqual(T.zones.amethyste.boxBonuses.map((x) => x && (x.zone || x.type)),
    ['polish', null, 'emeraude', 'plus', 'reroll', null, 'rubis', 'bijou', null, 'saphir', null, 'ambre']);
  assert.deepEqual(T.zones.amethyste.scores, [2, 4, 6, 9, 12, 15, 19, 23, 27, 32, 37, 42]);
  assert.equal(zoneScore('tresors', 'amethyste', [1, 2, 3, 3, 4, 6]), 15 + 2 + 4 + 3);
});

// ---------------------------------------------------------------- saves and full games

test('isValidState rejects malformed saves', () => {
  for (const id of ['cristaux', 'tresors']) {
    const ok = E.newGame(id, ZEROS);
    const bad = (fn) => { const s = clone(ok); fn(s); assert.ok(!E.isValidState(s), `${id} ${fn}`); };
    for (const s of [null, 3, {}, { sheetId: 'nope' }, { sheetId: 'toString' }]) assert.ok(!E.isValidState(s));
    bad((s) => { s.round = 7; });
    bad((s) => { s.phase = 'x'; });
    bad((s) => { s.dice = [1, 2]; });
    bad((s) => { s.dice[0] = 7; });
    bad((s) => { s.diceState[0] = 'table'; });
    bad((s) => { s.slots = [1, 1]; });
    bad((s) => { s.slots = [0, 1, 2, 3]; });
    bad((s) => { s.plusUsed = [9]; });
    bad((s) => { s.got.plus = 8; });
    bad((s) => { delete s.used; });
    bad((s) => { s.used.reroll = 3; });
    bad((s) => { s.bijou = -1; });
    bad((s) => { s.pending = [{ type: 'zone', zone: 'x' }]; });
    bad((s) => { s.phase = 'bonus'; });
    bad((s) => { delete s.marks.rubis; });
    for (const z of E.ZONES) bad((s) => { s.marks[z] = 'x'; });
  }
  const c = setup('cristaux');
  assert.ok(!E.isValidState({ ...c, marks: { ...c.marks, saphir: nulls(12, { 1: 6 }) } }));
  assert.ok(!E.isValidState({ ...c, used: { ...c.used, num: [0] } }));
  const t = setup('tresors');
  assert.ok(!E.isValidState({ ...t, marks: { ...t.marks, ambre: nulls(15, { 0: 4, 1: 2 }) } }));
  assert.ok(!E.isValidState({ ...t, marks: { ...t.marks, emeraude: nulls(22, { 1: 2 }) } }));
});

// Plays random legal moves to the end, round-tripping through JSON at every step.
function playRandom(id, seed) {
  const rng = mulberry32(seed);
  const any = (list) => list[Math.floor(rng() * list.length)];
  let s = E.newGame(id, rng);
  for (let step = 0; step < 600 && !E.isOver(s); step++) {
    let next;
    if (s.phase === 'bonus') {
      next = rng() < 0.9 ? E.resolveBonus(s, any(E.bonusTargets(s)), rng) : E.skipBonus(s, rng);
    } else {
      const moves = [0, 1, 2, 3, 4, 5].flatMap((d) => E.targets(s, d).map((t) => [d, t]));
      const r = rng();
      if (s.phase === 'active' && r < 0.1 && E.actions(s).find((a) => a.key === 'reroll').held) next = E.reroll(s, rng);
      else if (!moves.length || r > 0.93) next = E.pass(s, rng);
      else next = (s.phase === 'plusOne' ? E.usePlusOne : E.pick)(s, ...any(moves), rng);
    }
    s = JSON.parse(JSON.stringify(next));
    assert.ok(E.isValidState(s), `${id} seed ${seed} step ${step}`);
  }
  assert.equal(s.phase, 'over', `${id} seed ${seed}`);
  assert.ok(Number.isFinite(E.score(s).total));
}

for (const id of ['cristaux', 'tresors']) {
  test(`random full games of ${id} reach the end with valid saves`, () => {
    for (let seed = 1; seed <= 300; seed++) playRandom(id, seed);
  });
}
