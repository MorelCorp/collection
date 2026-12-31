// Jardinage: rules (site/games/garden/logic.js, docs/garden-rules.md). Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../site/games/garden/logic.js';
import * as D from '../site/games/garden/data.js';

/** rng giving these die values, in order. */
const dice = (...values) => {
  let i = 0;
  return () => (values[i++] - 1) / 6 + 0.01;
};

function deepFreeze(o) {
  Object.values(o).forEach((v) => v && typeof v === 'object' && deepFreeze(v));
  return Object.freeze(o);
}

/** A state with these pending items, going back to 'roll' once they are done. */
function acting(items, change = () => {}) {
  const s = L.newGame();
  s.phase = 'act';
  s.back = 'roll';
  s.pending = items.map((p, i) => ({ id: i + 1, ...(typeof p === 'string' ? { k: p } : p) }));
  s.nextId = items.length + 1;
  change(s);
  return s;
}

const kinds = (s) => s.pending.map((p) => p.k + (p.row ? `:${p.row}` : ''));
const sh = (id) => D.SHED.findIndex((x) => x.id === id);
const complete = (s, ...ids) => ids.forEach((id) => (s.shed[sh(id)] = D.SHED[sh(id)].boxes));
const rowsOf = (s, id) => L.targets(s, id).map((t) => `${t.area}.${t.row}.${t.box}`);
const zone = (s, id, z) => L.targets(s, id).find((t) => t.zone === z);
/** Fill the next box of one row through a fresh item of kind `k`. */
function box(s, k, area, row) {
  const item = { id: s.nextId, k };
  const t = { ...s, phase: 'act', back: s.back ?? (s.phase === 'act' ? 'roll' : s.phase), nextId: s.nextId + 1, pending: [item] };
  const target = L.targets(t, item.id).find((x) => x.area === area && x.row === row);
  assert.ok(target, `${area}.${row} can be filled`);
  return L.fill(t, item.id, target);
}
/** State after filling boxes 0..box-1 by hand. */
const upTo = (arr, n) => arr.forEach((_, i) => i < n && (arr[i] = 1));

// ---- Data --------------------------------------------------------------------

test('sheet data totals', () => {
  assert.equal(D.CORN_ZONE.length, 24);
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((z) => D.CORN_ZONE.filter((x) => x === z).length), [3, 5, 4, 3, 5, 4]);
  assert.equal(D.PUMPKINS.length, 12);
  const links = {};
  D.PUMPKINS.forEach((p) => (links[p.link] = (links[p.link] ?? 0) + 1));
  assert.deepEqual(links, { hydrangea: 2, crocus: 2, daffodil: 2, hyacinth: 2, tulip: 2, iris: 2 });
  assert.equal(D.SHED.length, 15);
  assert.deepEqual(D.FRUIT_IDS.map((r) => D.FRUIT[r].harvest.length), [8, 8, 7, 9]);
  assert.ok(Object.isFrozen(D.PUMPKINS[0]) && Object.isFrozen(D.FRUIT.apple.harvest));
});

test('new game', () => {
  const s = L.newGame();
  assert.ok(L.isValidState(s));
  assert.equal(s.phase, 'roll');
  assert.equal(s.round, 1);
  assert.equal(L.compost(s), 1);
  assert.deepEqual(L.score(s), { garden: 0, perennials: 0, apiary: 0, fruit: 0, shed: 0, total: 0 });
  assert.ok(!L.isValidState(null));
  assert.ok(!L.isValidState({ ...s, extra: 1 }));
  assert.ok(!L.isValidState({ ...s, round: 9 }));
  assert.ok(!L.isValidState({ ...s, phase: 'act' }));
  assert.ok(!L.isValidState({ ...s, corn: s.corn.slice(1) }));
  assert.ok(!L.isValidState({ ...s, hive: [0, 1, 0, 0, 0] }));
  assert.ok(!L.isValidState({ ...s, pending: [{ id: 1, k: 'nope' }], nextId: 2, phase: 'act' }));
});

// ---- Dice --------------------------------------------------------------------

test('dice are grouped by value and the pawn wraps', () => {
  let s = { ...L.newGame(), pawn: 5 };
  s = L.roll(s, dice(6, 2, 2, 4));
  assert.deepEqual(s.dice.map((d) => [d.v, d.space]), [[2, 5], [2, 5], [4, 6], [6, 0]]);
  assert.equal(s.pawn, 1);
  assert.equal(s.phase, 'pick');
  assert.equal(L.roll(s), s, 'no second roll');
});

test('odd round: player, voisine, player takes the lowest, voisine', () => {
  let s = L.roll(L.newGame(), dice(5, 2, 3, 6));
  assert.deepEqual(L.pickable(s), [0, 1, 2, 3]);
  s = L.pick(s, 3);
  assert.equal(s.dice[3].by, 'me');
  assert.deepEqual(s.turn, { v: 6, space: 3, zone: null });
  assert.deepEqual(kinds(s), ['garden', 'compostGoods']);
  assert.equal(s.pending[1].rondel, true);
  for (const p of s.pending) s = L.skip(s, p.id);
  // She took the die on space 0.
  assert.deepEqual(s.dice.map((d) => d.by), ['her', null, null, 'me']);
  assert.deepEqual(L.pickable(s), [1], 'forced lowest');
  assert.equal(L.pick(s, 2), s);
});

test('even round: the voisine starts, and gets the lowest left third', () => {
  let s = { ...L.newGame(), round: 2, pawn: 6 };
  s = L.roll(s, dice(1, 2, 3, 4)); // spaces 6, 0, 1, 2
  assert.deepEqual(s.dice.map((d) => d.by), [null, 'her', null, null], 'first die: on space 0');
  assert.deepEqual(L.pickable(s), [0, 2, 3]);
  s = L.pick(s, 3);
  for (const p of s.pending) s = L.skip(s, p.id);
  assert.deepEqual(s.dice.map((d) => d.by), ['her', 'her', null, 'me']);
  assert.deepEqual(L.pickable(s), [2]);
});

test('her first die is the first clockwise from space 0', () => {
  const s = L.roll({ ...L.newGame(), round: 2, pawn: 3 }, dice(6, 6, 2, 2)); // 2 on space 3, 6 on 4
  assert.deepEqual(s.dice.map((d) => d.by), ['her', null, null, null]);
});

// ---- La voisine --------------------------------------------------------------

/** Make her play one die of value v on `space` (an even round, one die free on space 0 rule). */
function her(v, space, change = () => {}) {
  const s = { ...L.newGame(), round: 2, pawn: space };
  change(s);
  return L.roll(s, dice(v, v, v, v));
}

test('voisine crop: tallest pumpkin, then corn, then beans, then pass', () => {
  assert.deepEqual(her(1, 3).log[0], { die: 1, space: 3, act: 'garden', target: { area: 'pumpkins', i: 2 } });
  assert.deepEqual(her(1, 3, (s) => (s.pumpkins[2] = -1)).log[0].target, { area: 'pumpkins', i: 1 });
  const noPumpkin = (s) => [0, 1, 2].forEach((i) => (s.pumpkins[i] = -1));
  assert.deepEqual(her(1, 3, noPumpkin).log[0].target, { area: 'corn', i: 0 });
  // Beans: crossed corn first, else the least grown.
  const noCorn = (values) => (s) => {
    noPumpkin(s);
    values.forEach((n, i) => (s.corn[i] = n));
  };
  assert.deepEqual(her(1, 3, noCorn([3, 1, 2])).log[0].target, { area: 'beans', i: 1 });
  assert.deepEqual(her(1, 3, noCorn([3, 1, -1])).log[0].target, { area: 'beans', i: 2 });
  const full = (s) => {
    noCorn([1, 1, 1])(s);
    [0, 1, 2].forEach((i) => (s.beans[i] = -1));
  };
  const s = her(1, 3, full);
  assert.equal(s.log[0].target, null);
});

test('voisine rondel 1: a second crop', () => {
  const s = her(1, 1);
  assert.deepEqual(s.log.map((l) => l.target), [{ area: 'pumpkins', i: 2 }, { area: 'pumpkins', i: 1 }]);
  assert.equal(s.pumpkins[1], -1);
});

test('voisine sheds: whole item, started ones lost, complete or crossed pass', () => {
  assert.deepEqual(her(1, 2).log[1].target, { area: 'shed', row: 0 });
  assert.deepEqual(her(6, 5).log[1].target, { area: 'shed', row: 11 });
  const s = her(2, 2, (x) => (x.shed[1] = 1));
  assert.equal(s.shed[1], -1);
  assert.equal(her(2, 2, (x) => (x.shed[1] = 2)).log[1].target, null);
  assert.equal(her(2, 2, (x) => (x.shed[1] = -1)).log[1].target, null);
});

test('voisine star: the next one neither reached nor crossed', () => {
  assert.deepEqual(her(1, 3).goodsX.slice(0, 1), [5]);
  const s = her(1, 3, (x) => {
    x.goods = 10;
    x.goodsX = [15];
  });
  assert.deepEqual(s.log[1].target, { area: 'goods', box: 20 });
  assert.equal(her(1, 3, (x) => (x.goods = 120)).log[1].target, null);
});

test('voisine apiary, fruit and perennial rows by die', () => {
  const at = (v, space) => her(v, space).log[1].target;
  assert.deepEqual(at(1, 0), { area: 'apiary', row: 'honey', box: 3 });
  assert.deepEqual(at(4, 0), { area: 'apiary', row: 'wax', box: 3 });
  assert.deepEqual(at(5, 0), { area: 'apiary', row: 'split', box: 3 });
  assert.deepEqual(
    [1, 3, 4, 6].map((v) => at(v, 4)),
    [['apple', 7], ['peach', 7], ['blackberry', 6], ['raspberry', 8]].map(([row, b]) => ({ area: 'fruit', row, box: b })),
  );
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6].map((v) => at(v, 6).row),
    D.PERENNIAL_IDS,
  );
  assert.equal(at(1, 6).box, 5);
  // Plain boxes are skipped: honey's and peach's.
  assert.equal(her(1, 0, (s) => (s.branches.honey[3] = -1)).log[1].target.box, 1);
  assert.equal(her(3, 4, (s) => (s.fruit.peach[7] = -1)).log[1].target.box, 5);
  assert.equal(her(1, 0, (s) => upTo(s.branches.honey, 4)).log[1].target, null);
});

test('crossed rows: no box without a free harvest box after it', () => {
  const s = acting(['fruit', 'apiary'], (x) => {
    upTo(x.fruit.peach, 4);
    x.fruit.peach[5] = x.fruit.peach[7] = -1;
    upTo(x.hive, 5);
    upTo(x.branches.wax, 2);
    x.branches.wax[3] = -1;
  });
  assert.ok(!rowsOf(s, 1).some((r) => r.startsWith('fruit.peach')));
  assert.deepEqual(rowsOf(s, 2), ['apiary.honey.0', 'apiary.split.0']);
});

// ---- Garden ------------------------------------------------------------------

const turn = (v, space = 3, change) =>
  acting(['garden'], (s) => {
    s.turn = { v, space, zone: null };
    s.back = 'pick';
    s.dice = [1, 2, 3, 4].map((n) => ({ v: n, space: 0, by: null }));
    change?.(s);
  });

test('zone cost: wraps 6 to 1, iris steps free, must be affordable', () => {
  const s = turn(1);
  assert.deepEqual(L.targets(s, 1).map((z) => z.cost), [0, 1, 2, 3, 2, 1]);
  assert.deepEqual(L.targets(s, 1).map((z) => z.canPlant), [true, true, false, false, false, true]);
  const iris = (n) => turn(1, 3, (x) => upTo(x.perennials.iris, n));
  assert.deepEqual(L.targets(iris(2), 1).map((z) => z.cost), [0, 0, 1, 2, 1, 0]);
  assert.deepEqual(L.targets(iris(4), 1).map((z) => z.cost), [0, 0, 0, 1, 0, 0]);
});

test('planting: two crops of the zone, three with the seeder, beans need their corn', () => {
  const s = turn(1);
  const crops = zone(s, 1, 1).plantable;
  assert.equal(crops.length, 6, '3 corn and 3 pumpkins; no bean yet');
  const c = (i) => ({ area: 'corn', i });
  assert.equal(L.plant(s, 1, 1, []), s);
  assert.equal(L.plant(s, 1, 1, [c(0), c(0)]), s);
  assert.equal(L.plant(s, 1, 1, [c(0), c(1), c(2)]), s);
  assert.equal(L.plant(s, 1, 1, [c(3)]), s, 'other zone');
  assert.equal(L.plant(s, 1, 4, [c(12)]), s, 'unaffordable');
  const out = L.plant(deepFreeze(s), 1, 2, [c(3), c(4)]);
  assert.deepEqual([out.corn[3], out.corn[4], L.compost(out)], [1, 1, 0]);
  const seeded = turn(1, 3, (x) => complete(x, 'seeder'));
  assert.equal(L.plant(seeded, 1, 1, [c(0), c(1), c(2)]).corn[2], 1);
  const beans = turn(1, 3, (x) => {
    x.corn[0] = 2;
    x.corn[1] = 1;
    x.corn[2] = -1;
  });
  assert.deepEqual(zone(beans, 1, 1).plantable.filter((x) => x.area === 'beans'), [{ area: 'beans', i: 0 }]);
});

test('watering grows every planted, unfinished crop of the zone', () => {
  const s = turn(1, 3, (x) => {
    x.corn[0] = 1;
    x.corn[1] = 4;
    x.corn[2] = -1;
    x.beans[0] = 1;
    x.pumpkins[2] = 1;
    x.corn[3] = 1; // zone 2
  });
  const out = L.water(s, 1, 1);
  assert.deepEqual(out.corn.slice(0, 4), [2, 4, -1, 1]);
  assert.equal(out.beans[0], 2);
  assert.equal(out.pumpkins[2], 2);
  assert.equal(L.water(s, 1, 3), s);
});

test('die zone is shared with a plant/water rondel action, paid once', () => {
  let s = L.roll({ ...L.newGame(), pawn: 1, compost: { got: 3, spent: 0 } }, dice(1, 1, 1, 1));
  s = L.pick(s, 0);
  assert.deepEqual(kinds(s), ['garden', 'plantwater']);
  const [a, b] = s.pending;
  s = L.plant(s, b.id, 2, [{ area: 'corn', i: 3 }]);
  assert.equal(s.turn.zone, 2);
  assert.equal(L.compost(s), 2);
  assert.deepEqual(L.targets(s, a.id).filter((z) => z.canPlant || z.canWater).map((z) => [z.zone, z.cost]), [[2, 0]]);
  s = L.water(s, a.id, 2);
  assert.equal(s.corn[3], 2);
  assert.equal(L.compost(s), 2);
});

test('free plant and water items reach any zone', () => {
  const s = acting(['plant', 'water', 'plantwaterAny'], (x) => {
    x.corn[0] = x.corn[12] = 1;
    x.compost = { got: 1, spent: 1 };
  });
  assert.deepEqual(L.targets(s, 1).map((z) => [z.cost, z.canPlant, z.canWater])[3], [0, true, false]);
  assert.deepEqual(L.targets(s, 2).map((z) => z.canWater), [true, false, false, true, false, false]);
  assert.deepEqual(L.targets(s, 2)[0].plantable, []);
  assert.equal(L.water(s, 3, 4).corn[12], 2);
});

test('pumpkins: goods, then the link with a harvested neighbour, both directions', () => {
  // #1 (3 boxes, 2 goods) then #0: link of #0 is hydrangea, of #1 crocus.
  const s = turn(1, 3, (x) => {
    x.pumpkins[1] = 3;
  });
  const a = L.plant(s, 1, 1, [{ area: 'pumpkins', i: 0 }]);
  assert.equal(a.goods, 1);
  assert.deepEqual(kinds(a), ['perennialRow:hydrangea']);
  const b = L.water(turn(1, 3, (x) => {
    x.pumpkins[1] = 3;
    x.pumpkins[2] = 3;
  }), 1, 1);
  assert.deepEqual([b.goods, kinds(b)], [3, ['perennialRow:crocus']]);
});

test('pumpkins: two neighbours in one watering give their link once; the ring closes', () => {
  const s = turn(1, 3, (x) => {
    x.pumpkins[1] = 2;
    x.pumpkins[2] = 3;
  });
  const out = L.water(s, 1, 1);
  assert.equal(out.goods, 5);
  assert.deepEqual(kinds(out).filter((k) => k !== 'bonus'), ['perennialRow:crocus']);
  assert.deepEqual(kinds(out).filter((k) => k === 'bonus').length, 1, 'star 5');
  // #11 and #0: the link is iris.
  const ring = turn(1, 3, (x) => (x.pumpkins[11] = 4));
  assert.deepEqual(kinds(L.plant(ring, 1, 1, [{ area: 'pumpkins', i: 0 }])), ['perennialRow:iris']);
});

// ---- Boxes -------------------------------------------------------------------

test('tulip', () => {
  let s = box(acting([]), 'perennial', 'perennials', 'tulip');
  assert.deepEqual(kinds(s), ['fruit']);
  const peach = (n) => {
    const x = acting(['fruit'], (y) => {
      upTo(y.perennials.tulip, n);
      upTo(y.fruit.peach, 1);
    });
    return L.fill(x, 1, { area: 'fruit', row: 'peach', box: 1 });
  };
  assert.deepEqual([peach(0).goods, peach(2).goods, peach(4).goods], [0, 2, 3]);
  assert.deepEqual(kinds(peach(0)), [], 'water dropped: nothing planted');
  const score = (n) => {
    const x = L.newGame();
    upTo(x.perennials.tulip, 6);
    upTo(x.fruit.raspberry, n);
    upTo(x.fruit.blackberry, 7);
    return L.score(x).perennials;
  };
  assert.equal(score(3), 10);
  assert.equal(score(9), 15);
});

test('hydrangea', () => {
  let s = acting([]);
  s = box(s, 'perennial', 'perennials', 'hydrangea');
  assert.deepEqual(kinds(s), ['fruitRow:apple']);
  for (const [n, row] of [[2, 'blackberry'], [3, 'raspberry'], [4, 'peach']]) {
    const x = box(acting([], (y) => upTo(y.perennials.hydrangea, n)), 'perennial', 'perennials', 'hydrangea');
    assert.deepEqual(kinds(x), [`fruitRow:${row}`]);
    assert.deepEqual(rowsOf(x, x.pending[0].id), [`fruit.${row}.0`]);
  }
  const fork = box(acting([], (y) => complete(y, 'pitchfork')), 'perennial', 'perennials', 'hydrangea');
  assert.equal(L.compost(fork), 2);
  assert.equal(L.score(acting([], (y) => upTo(y.perennials.hydrangea, 6))).perennials, 7);
});

test('iris, hyacinth, crocus, daffodil', () => {
  const at = (row, n, change) =>
    box(acting([], (y) => {
      upTo(y.perennials[row], n);
      change?.(y);
    }), 'perennial', 'perennials', row);
  assert.equal(L.compost(at('iris', 0)), 2);
  assert.equal(L.irisSteps(at('iris', 1)), 1);
  assert.equal(L.irisSteps(at('iris', 3)), 2);
  assert.deepEqual([0, 1, 3].map((n) => at('hyacinth', n).goods), [2, 2, 2]);
  assert.equal(at('hyacinth', 2).goods, 0);
  assert.deepEqual([0, 1, 2, 3].map((n) => L.compost(at('crocus', n))), [3, 2, 2, 3]);
  assert.deepEqual(kinds(at('crocus', 0, (y) => complete(y, 'hivetool'))), ['apiary']);
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => kinds(at('daffodil', n)).join()), ['shed', '', 'shed', 'shed', 'shed']);
  const s = L.newGame();
  for (const id of ['iris', 'hyacinth', 'crocus', 'daffodil']) upTo(s.perennials[id], 6);
  assert.equal(L.score(s).perennials, 12 + 10 + 6 + 4);
});

test('compost is capped at 40 ever gained', () => {
  const s = box(acting([], (y) => (y.compost = { got: 39, spent: 30 })), 'perennial', 'perennials', 'crocus');
  assert.deepEqual(s.compost, { got: 40, spent: 30 });
});

test('apiary: hive, then the branches', () => {
  let s = acting([]);
  s = box(s, 'apiary', 'apiary', 'hive');
  assert.equal(s.pending.length, 0);
  s = box(s, 'apiary', 'apiary', 'hive');
  assert.deepEqual(kinds(s), ['fruit']);
  s = box(acting([], (y) => upTo(y.hive, 3)), 'apiary', 'apiary', 'hive');
  assert.deepEqual(kinds(s), ['fruit', 'fruit']);
  const open = (row, n) => box(acting([], (y) => {
    upTo(y.hive, 5);
    upTo(y.branches[row], n);
  }), 'apiary', 'apiary', row);
  assert.deepEqual([0, 1, 3].map((n) => open('wax', n).goods), [2, 4, 4]);
  assert.equal(open('wax', 2).goods, 0);
  assert.equal(open('honey', 0).pending.length, 0);
  assert.deepEqual(kinds(open('split', 1)), ['plant']);
  assert.deepEqual(kinds(open('split', 2)), ['fruit', 'fruit', 'fruit']);
  assert.deepEqual(kinds(open('split', 3)), ['plantwaterAny', 'plantwaterAny']);
  const all = L.newGame();
  for (const id of D.BRANCH_IDS) upTo(all.branches[id], 4);
  assert.equal(L.score(all).apiary, 9 + 18 + 3);
});

test('fruit rows', () => {
  const at = (row, n, change) =>
    box(acting([], (y) => {
      upTo(y.fruit[row], n);
      change?.(y);
    }), 'fruit', 'fruit', row);
  assert.equal(at('apple', 1, (y) => complete(y, 'pantry')).goods, 1);
  assert.equal(at('apple', 0, (y) => complete(y, 'pantry')).goods, 0, 'plain box');
  assert.equal(at('blackberry', 0, (y) => complete(y, 'jars')).goods, 1);
  assert.equal(at('raspberry', 0).goods, 3);
  const planted = at('peach', 1, (y) => {
    complete(y, 'pantry');
    upTo(y.perennials.tulip, 2);
    y.corn[0] = 1;
  });
  assert.equal(planted.goods, 3);
  assert.deepEqual(kinds(planted), ['water']);
  const score = (row, n) => {
    const s = L.newGame();
    upTo(s.fruit[row], n);
    return L.score(s).fruit;
  };
  assert.deepEqual([score('apple', 8), score('peach', 8), score('blackberry', 7)], [18, 0, 14]);
  assert.deepEqual([2, 3, 6, 9].map((n) => score('raspberry', n)), [0, 1, 3, 6]);
});

test('shed: effects apply once complete, not to the completing box', () => {
  const barrow = (n) => box(acting([], (y) => (y.shed[10] = n)), 'shed', 'shed', 10);
  assert.equal(barrow(1).goods, 0);
  assert.equal(box(barrow(1), 'shed', 'shed', 0).goods, 1);
  const s = acting(['shed'], (y) => {
    y.shed[0] = -1;
    y.shed[1] = 2;
  });
  assert.equal(rowsOf(s, 1)[0], 'shed.2.0');
  assert.equal(rowsOf(s, 1).length, 13);
  assert.equal(L.fill(s, 1, { area: 'shed', row: 0, box: 0 }), s);
});

test('goods stars: a crossed star is jumped over', () => {
  const s = acting(['compostGoods'], (y) => {
    y.goods = 3;
    y.goodsX = [5];
  });
  const out = L.resolve(s, 1);
  assert.equal(out.goods, 8);
  assert.equal(L.compost(out), 2);
  assert.equal(out.pending.length, 0);
  const star = L.resolve(acting(['compostGoods'], (y) => (y.goods = 8)), 1);
  assert.deepEqual(kinds(star), ['bonus']);
  assert.equal(L.resolve(acting(['compostGoods'], (y) => (y.goods = 118)), 1).goods, 120);
});

test('bonus reaches everything but the garden', () => {
  const s = acting(['bonus']);
  const areas = new Set(L.targets(s, 1).map((t) => t.area));
  assert.deepEqual([...areas], ['perennials', 'apiary', 'fruit', 'shed']);
});

test('market rows and labels', () => {
  const visit = (goods, labels) => {
    const s = acting(['market'], (y) => {
      y.goods = goods;
      if (labels) complete(y, 'labels');
    });
    const out = L.resolve(s, 1);
    return [L.compost(out) - 1, ...['perennial', 'fruit', 'bonus'].map((k) => kinds(out).filter((x) => x === k).length)];
  };
  assert.deepEqual(visit(0), [1, 0, 0, 0]);
  assert.deepEqual(visit(3), [1, 0, 0, 0]);
  assert.deepEqual(visit(4), [1, 1, 0, 0]);
  assert.deepEqual(visit(20), [0, 1, 1, 0]);
  assert.deepEqual(visit(35), [1, 2, 0, 0]);
  assert.deepEqual(visit(50), [0, 2, 1, 0]);
  assert.deepEqual(visit(70), [0, 2, 0, 1]);
  assert.deepEqual(visit(0, true), [1, 1, 0, 0]);
});

// ---- Events ------------------------------------------------------------------

/** The round's fourth die is the player's and just done: the event starts. */
function beforeEvent(round, change) {
  return acting(['fruitRow'], (s) => {
    s.round = round;
    s.back = null;
    s.pending[0].row = 'apple';
    s.turn = { v: 1, space: 0, zone: null };
    s.dice = [1, 2, 3, 4].map((v, i) => ({ v, space: 0, by: i % 2 ? 'me' : 'her' }));
    change?.(s);
  });
}

test('shed and market events, then the next round or the end', () => {
  const shed = L.skip(beforeEvent(1), 1);
  assert.deepEqual([kinds(shed), shed.event, shed.turn], [['shed'], { kind: 'shed', zone: null }, null]);
  assert.ok(L.isValidState(shed));
  const next = L.skip(shed, shed.pending[0].id);
  assert.deepEqual([next.round, next.phase, next.event], [2, 'roll', null]);
  assert.deepEqual(kinds(L.skip(beforeEvent(3), 1)), ['market']);
});

test('rain waters zone by zone, waiting on what each earns, then the barrel', () => {
  let s = L.skip(beforeEvent(8, (x) => {
    x.pumpkins[0] = -1;
    x.pumpkins[1] = 2; // zone 1: 2 goods
    x.pumpkins[2] = 3; // zone 1: 3 goods, link crocus
    x.corn[3] = 1; // zone 2
    complete(x, 'barrel');
  }), 1);
  assert.deepEqual(s.event, { kind: 'rain', zone: 2 });
  assert.equal(s.corn[3], 1, 'zone 2 not watered yet');
  assert.ok(L.isValidState(s));
  while (kinds(s)[0] !== 'water') s = L.skip(s, s.pending[0].id);
  assert.equal(s.corn[3], 2);
  assert.deepEqual(s.event, { kind: 'rain', zone: 8 });
  s = L.water(s, s.pending[0].id, 2);
  assert.equal(s.corn[3], 3);
  assert.equal(s.phase, 'end');
  assert.ok(L.isValidState(s));
  assert.equal(L.finish(s).phase, 'over');
  assert.equal(L.finish(L.finish(s)).phase, 'over');
});

// ---- Mulch, shovel, skip -----------------------------------------------------

test('mulch swaps a rondel action for a perennial action', () => {
  const s = acting(['shed', { k: 'compostGoods', rondel: true }], (y) => complete(y, 'mulch'));
  assert.equal(L.mulch(s, 1), s, 'not from the rondel');
  assert.deepEqual(L.mulch(s, 2).pending[1], { id: 2, k: 'perennial' });
  const no = acting([{ k: 'compostGoods', rondel: true }]);
  assert.equal(L.mulch(no, 1), no);
});

test('shovel: 3 compost for a bonus, in every phase but over', () => {
  const rich = (x) => {
    complete(x, 'shovel');
    x.compost = { got: 7, spent: 0 };
    return x;
  };
  for (const phase of ['roll', 'pick', 'end']) {
    const base = rich(L.newGame());
    if (phase === 'pick') base.dice = [1, 2, 3, 4].map((v) => ({ v, space: 0, by: null }));
    if (phase === 'end') base.round = 8;
    base.phase = phase;
    let s = L.shovel(deepFreeze(base));
    assert.deepEqual([s.phase, s.back, L.compost(s), kinds(s)], ['act', phase, 4, ['bonus']]);
    s = L.shovel(s);
    assert.deepEqual([s.back, kinds(s)], [phase, ['bonus', 'bonus']]);
    assert.ok(L.isValidState(s));
    s = L.skip(L.skip(s, s.pending[0].id), s.pending[1].id);
    assert.deepEqual([s.phase, s.back], [phase, null]);
  }
  const act = acting(['shed'], rich);
  assert.equal(L.shovel(act).pending.length, 2);
  const none = L.newGame();
  assert.equal(L.shovel(none), none);
  const over = { ...rich(L.newGame()), phase: 'over', round: 8 };
  assert.equal(L.shovel(over), over);
});

test('actions with nothing to do are dropped together, and kept otherwise', () => {
  const s = acting(['water', 'shed']);
  const out = L.skip(s, 2);
  assert.deepEqual([out.pending, out.phase], [[], 'roll']);
  const kept = L.fill(acting(['water', 'shed', 'shed']), 2, { area: 'shed', row: 0, box: 0 });
  assert.equal(kept.pending.length, 2);
  assert.equal(L.skip(s, 9), s);
});

// ---- Score -------------------------------------------------------------------

test('garden, bowl, casserole and carving scores', () => {
  const s = L.newGame();
  s.corn[0] = s.corn[1] = 4;
  s.beans[0] = s.beans[1] = s.beans[2] = 2;
  s.beans[3] = 1;
  assert.equal(L.score(s).garden, 9);
  complete(s, 'casserole');
  assert.equal(L.score(s).shed, 1);
  complete(s, 'bowl');
  for (const [i, row] of D.FRUIT_IDS.entries()) {
    upTo(s.fruit[row], 2);
    assert.equal(L.score(s).shed, 1 + [1, 4, 7, 10][i]);
  }
  const c = L.newGame();
  complete(c, 'carving');
  for (const i of [10, 11, 0, 1, 5, 6]) c.pumpkins[i] = D.PUMPKINS[i].boxes;
  assert.equal(L.score(c).shed, 4);
  c.pumpkins = D.PUMPKINS.map((p) => p.boxes);
  assert.equal(L.score(c).shed, 12);
  complete(c, 'tractor', 'jars');
  assert.equal(L.score(c).shed, 31);
});

// ---- Random games ------------------------------------------------------------

function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function moves(s, rng) {
  const one = (a) => a[Math.floor(rng() * a.length)];
  const list = [];
  if (L.canShovel(s)) list.push(() => L.shovel(s));
  if (s.phase === 'roll') list.push(() => L.roll(s, rng));
  if (s.phase === 'pick') list.push(...L.pickable(s).map((i) => () => L.pick(s, i)));
  if (s.phase === 'end') list.push(() => L.finish(s));
  const skips = [];
  for (const p of s.pending) {
    skips.push(() => L.skip(s, p.id));
    if (L.canMulch(s, p.id)) list.push(() => L.mulch(s, p.id));
    if (p.k === 'compostGoods' || p.k === 'market') list.push(() => L.resolve(s, p.id));
    for (const t of L.targets(s, p.id)) {
      if (t.area) list.push(() => L.fill(s, p.id, t));
      if (t.canWater) list.push(() => L.water(s, p.id, t.zone));
      if (t.canPlant) {
        const n = 1 + Math.floor(rng() * L.maxPlant(s));
        list.push(() => L.plant(s, p.id, t.zone, [...t.plantable].sort(() => rng() - 0.5).slice(0, n)));
      }
    }
  }
  return !list.length || (skips.length && rng() < 0.03) ? one(skips) : one(list);
}

test('200 random games stay valid and end after 8 rounds', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const rng = seeded(seed);
    let s = L.newGame();
    let steps = 0;
    while (s.phase !== 'over') {
      assert.ok(++steps < 1500, `seed ${seed}: too long`);
      const next = moves(s, rng)();
      assert.notEqual(next, s, `seed ${seed}: a legal move did nothing`);
      s = next;
      assert.ok(L.isValidState(s), `seed ${seed}, step ${steps}`);
      if (steps % 25 === 0) assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
    }
    assert.equal(s.round, 8);
    const r = L.score(s);
    assert.equal(r.total, r.garden + r.perennials + r.apiary + r.fruit + r.shed);
  }
});

test('moves do not mutate the state they get', () => {
  const rng = seeded(7);
  let s = L.newGame();
  while (s.phase !== 'over') s = moves(deepFreeze(s), rng)();
});
