// Jardinage: the sheet (docs/garden-rules.md). These ids, indexes and box orders are
// in the saves: a change here bumps the store version in garden.js (see AGENTS.md).

function freeze(o) {
  Object.values(o).forEach((v) => v && typeof v === 'object' && freeze(v));
  return Object.freeze(o);
}

export const ZONES = freeze([1, 2, 3, 4, 5, 6]); // top row 1 2 3, bottom row 6 5 4

// Corn i and bean i go together; indexes run zone by zone.
export const CORN_PER_ZONE = freeze([3, 5, 4, 3, 5, 4]); // zones 1..6
export const CORN_ZONE = freeze(CORN_PER_ZONE.flatMap((n, z) => Array(n).fill(z + 1)));
export const CORN_BOXES = 4;
export const CORN_PTS = 3;
export const BEAN_BOXES = 2;
export const BEAN_PTS = 1;
export const BEAN_NEEDS = 2; // boxes of its corn before a bean can be planted

// A closed ring: `link` is the perennial between a pumpkin and the next one.
export const PUMPKINS = freeze(
  [
    [1, 1, 1, 'hydrangea'],
    [1, 3, 2, 'crocus'],
    [1, 4, 3, 'daffodil'],
    [6, 3, 2, 'hyacinth'],
    [6, 4, 3, 'tulip'],
    [5, 2, 1, 'hydrangea'],
    [4, 1, 1, 'crocus'],
    [4, 3, 3, 'daffodil'],
    [4, 4, 3, 'iris'],
    [3, 3, 2, 'hyacinth'],
    [3, 2, 1, 'tulip'],
    [2, 4, 3, 'iris'],
  ].map(([zone, boxes, goods, link]) => ({ zone, boxes, goods, link })),
);

// Six boxes each, from the bottom; the 6th scores `pts`. Keys of a box: fruit / shed = actions,
// row = one box of that fruit, goods / compost = gain, peachGoods / steps = lasting bonus.
export const PERENNIAL_IDS = freeze(['tulip', 'hydrangea', 'iris', 'hyacinth', 'crocus', 'daffodil']);
export const PERENNIALS = freeze({
  tulip: { pts: 0, perFruit: 15, boxes: [{ fruit: 1 }, { peachGoods: 2 }, null, { peachGoods: 3 }, null, null] },
  hydrangea: { pts: 7, boxes: [{ row: 'apple' }, null, { row: 'blackberry' }, { row: 'raspberry' }, { row: 'peach' }, null] },
  iris: { pts: 12, boxes: [{ compost: 1 }, { steps: 1 }, null, { steps: 2 }, null, null] },
  hyacinth: { pts: 10, boxes: [{ goods: 2 }, { goods: 2 }, null, { goods: 2 }, null, null] },
  crocus: { pts: 6, boxes: [{ compost: 2 }, { compost: 1 }, { compost: 1 }, { compost: 2 }, null, null] },
  daffodil: { pts: 4, boxes: [{ shed: 1 }, null, { shed: 1 }, { shed: 1 }, { shed: 1 }, null] },
});

// Apiary. In a branch, a null box is a plain box (no harvest).
export const HIVE = freeze([null, { fruit: 1 }, null, { fruit: 2 }, null]);
export const BRANCH_IDS = freeze(['wax', 'honey', 'split']);
export const BRANCHES = freeze({
  wax: [{ pts: 2, goods: 2 }, { pts: 2, goods: 4 }, null, { pts: 5, goods: 4 }],
  honey: [{ pts: 5 }, { pts: 5 }, null, { pts: 8 }],
  split: [{ pts: 3 }, { plant: 1 }, { fruit: 3 }, { plantwater: 2 }],
});

// Fruit rows, left to right: 1 = harvest box, 0 = plain box.
export const FRUIT_IDS = freeze(['apple', 'peach', 'blackberry', 'raspberry']);
export const FRUIT = freeze({
  apple: { harvest: [0, 1, 0, 1, 1, 1, 1, 1], pts: 3 },
  peach: { harvest: [0, 1, 0, 1, 0, 1, 0, 1], pts: 0 },
  blackberry: { harvest: [1, 1, 1, 1, 1, 1, 1], pts: 2 },
  raspberry: { harvest: [1, 1, 1, 1, 1, 1, 1, 1, 1], pts: 0, goods: 3, bonusPts: { 2: 1, 5: 2, 8: 3 } },
});

export const SHED = freeze(
  [
    ['jars', 1, 1],
    ['pantry', 2, 3],
    ['shovel', 2, 1],
    ['bowl', 3, 0],
    ['barrel', 2, 2],
    ['casserole', 2, 0],
    ['labels', 3, 2],
    ['hivetool', 3, 2],
    ['pitchfork', 1, 1],
    ['trimmer', 3, 6],
    ['wheelbarrow', 2, 3],
    ['mulch', 1, 1],
    ['tractor', 6, 18],
    ['carving', 3, 0],
    ['seeder', 4, 2],
  ].map(([id, boxes, pts]) => ({ id, boxes, pts })),
);
export const BOWL_PTS = freeze([0, 1, 4, 7, 10]); // by kinds of fruit harvested
export const SHOVEL_COST = 3;

export const GOODS_MAX = 120;
export const STAR_EVERY = 5; // a star box = 1 bonus action
export const COMPOST_MAX = 40; // ever gained, including the one given at the start

// Market rows: the highest one reached applies.
export const MARKET = freeze([
  { at: 0, perennial: 0, fruit: 0, bonus: 0, compost: 1 },
  { at: 4, perennial: 1, fruit: 0, bonus: 0, compost: 1 },
  { at: 20, perennial: 1, fruit: 1, bonus: 0, compost: 0 },
  { at: 35, perennial: 2, fruit: 0, bonus: 0, compost: 1 },
  { at: 50, perennial: 2, fruit: 1, bonus: 0, compost: 0 },
  { at: 70, perennial: 2, fruit: 0, bonus: 1, compost: 0 },
]);

// Rondel spaces, clockwise. `her` is what la voisine crosses off there.
export const RONDEL = freeze([
  { k: 'apiaryOrFruit', her: 'apiary' },
  { k: 'plantwater', her: 'crop' },
  { k: 'shed', her: 'shedA' },
  { k: 'compostGoods', her: 'star', compost: 1, goods: 4 },
  { k: 'apiaryOrFruit', her: 'fruit' },
  { k: 'shed', her: 'shedB' },
  { k: 'market', her: 'perennial' },
]);
export const HER_APIARY = freeze(['honey', 'honey', 'wax', 'wax', 'split', 'split']); // by die
export const HER_FRUIT = freeze(['apple', 'apple', 'peach', 'blackberry', 'blackberry', 'raspberry']);

export const EVENTS = freeze(['shed', 'rain', 'market', 'rain', 'market', 'shed', 'market', 'rain']);
export const ROUNDS = EVENTS.length;
