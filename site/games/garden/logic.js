// Jardinage: the rules (docs/garden-rules.md). No DOM in this file: pure functions on a plain,
// JSON-safe state object (it is saved as is). An illegal call returns the same state object.
//
// Sheet rows are arrays of boxes: 0 free, 1 filled, -1 crossed off by la voisine.
// Crops and shed items are a number of filled boxes, -1 when crossed off.

import * as D from './data.js';

const PHASES = ['roll', 'pick', 'act', 'end', 'over'];
const GARDEN_KINDS = ['garden', 'plantwater', 'plant', 'water', 'plantwaterAny'];
const SHEET_KINDS = [
  'shed', 'apiary', 'fruit', 'fruitRow', 'perennial', 'perennialRow', 'apiaryOrFruit', 'bonus',
];
const KINDS = [...GARDEN_KINDS, ...SHEET_KINDS, 'compostGoods', 'market'];

const shedIndex = (id) => D.SHED.findIndex((s) => s.id === id);
const has = (s, id) => {
  const i = shedIndex(id);
  return s.shed[i] === D.SHED[i].boxes;
};

export function newGame() {
  const row = (n) => Array(n).fill(0);
  const rows = (ids, length) => Object.fromEntries(ids.map((id) => [id, row(length(id))]));
  return {
    round: 1,
    phase: 'roll',
    pawn: 0,
    dice: [],
    turn: null,
    event: null,
    back: null, // phase to return to after a shovel used outside 'act'
    corn: row(D.CORN_ZONE.length),
    beans: row(D.CORN_ZONE.length),
    pumpkins: row(D.PUMPKINS.length),
    perennials: rows(D.PERENNIAL_IDS, (id) => D.PERENNIALS[id].boxes.length),
    hive: row(D.HIVE.length),
    branches: rows(D.BRANCH_IDS, (id) => D.BRANCHES[id].length),
    fruit: rows(D.FRUIT_IDS, (id) => D.FRUIT[id].harvest.length),
    shed: row(D.SHED.length),
    goods: 0,
    goodsX: [], // crossed stars, as box numbers (5, 10... 120)
    compost: { got: 1, spent: 0 },
    pending: [],
    nextId: 1,
    log: [],
  };
}

// ---- Reading the state -------------------------------------------------------

/** Compost in hand. */
export const compost = (s) => s.compost.got - s.compost.spent;

/** Zone steps that cost nothing, from the iris. */
export function irisSteps(s) {
  return D.PERENNIALS.iris.boxes.reduce((n, b, i) => (b?.steps && s.perennials.iris[i] === 1 ? b.steps : n), 0);
}

/** Compost to take a die of value `v` to `zone` (6 and 1 are neighbours). */
export function zoneCost(s, v, zone) {
  const d = Math.abs(v - zone);
  return Math.max(0, Math.min(d, 6 - d) - irisSteps(s));
}

/** Crops one plant action can start. */
export const maxPlant = (s) => (has(s, 'seeder') ? 3 : 2);

function order(round) {
  return round % 2 ? ['me', 'her', 'me', 'her'] : ['her', 'me', 'her', 'me'];
}

const taken = (s) => s.dice.filter((d) => d.by).length;

/** Indexes of the dice the player may take now. */
export function pickable(s) {
  if (s.phase !== 'pick') return [];
  const free = s.dice.map((_, i) => i).filter((i) => !s.dice[i].by);
  // In odd rounds the player's second die is the lowest left.
  if (s.round % 2 && taken(s) === 2) {
    const low = Math.min(...free.map((i) => s.dice[i].v));
    return free.filter((i) => s.dice[i].v === low);
  }
  return free;
}

// The next box of a row, or -1 when the row cannot go further. `harvest(i)`: box i gives
// something (a box with no free harvest box from it on would do nothing).
function nextBox(row, harvest = () => true) {
  const i = row.findIndex((v) => v !== 1);
  if (i < 0 || row[i] !== 0) return -1;
  return row.some((v, j) => j >= i && v === 0 && harvest(j)) ? i : -1;
}

function perennialTargets(s, ids = D.PERENNIAL_IDS) {
  return ids.flatMap((row) => {
    const box = nextBox(s.perennials[row]);
    return box < 0 ? [] : [{ area: 'perennials', row, box }];
  });
}

function apiaryTargets(s) {
  const main = nextBox(s.hive);
  if (main >= 0) return [{ area: 'apiary', row: 'hive', box: main }];
  return D.BRANCH_IDS.flatMap((row) => {
    const box = nextBox(s.branches[row], (i) => D.BRANCHES[row][i] !== null);
    return box < 0 ? [] : [{ area: 'apiary', row, box }];
  });
}

function fruitTargets(s, ids = D.FRUIT_IDS) {
  return ids.flatMap((row) => {
    const box = nextBox(s.fruit[row], (i) => D.FRUIT[row].harvest[i] === 1);
    return box < 0 ? [] : [{ area: 'fruit', row, box }];
  });
}

function shedTargets(s) {
  return s.shed.flatMap((n, row) =>
    n >= 0 && n < D.SHED[row].boxes ? [{ area: 'shed', row, box: n }] : [],
  );
}

function sheetTargets(s, item) {
  switch (item.k) {
    case 'shed': return shedTargets(s);
    case 'apiary': return apiaryTargets(s);
    case 'fruit': return fruitTargets(s);
    case 'fruitRow': return fruitTargets(s, [item.row]);
    case 'perennial': return perennialTargets(s);
    case 'perennialRow': return perennialTargets(s, [item.row]);
    case 'apiaryOrFruit': return [...apiaryTargets(s), ...fruitTargets(s)];
    case 'bonus':
      return [...perennialTargets(s), ...apiaryTargets(s), ...fruitTargets(s), ...shedTargets(s)];
    default: return [];
  }
}

const cropList = (s, area) => (area === 'corn' ? s.corn : area === 'beans' ? s.beans : s.pumpkins);
const cropBoxes = (area, i) =>
  area === 'corn' ? D.CORN_BOXES : area === 'beans' ? D.BEAN_BOXES : D.PUMPKINS[i].boxes;

/** The crops of a zone, as { area, i }. */
function zoneCrops(zone) {
  const of = (area, list, zoneOf) =>
    list.map((x, i) => ({ area, i, zone: zoneOf(x) })).filter((c) => c.zone === zone);
  return [
    ...of('corn', D.CORN_ZONE, (z) => z),
    ...of('beans', D.CORN_ZONE, (z) => z),
    ...of('pumpkins', D.PUMPKINS, (p) => p.zone),
  ].map(({ area, i }) => ({ area, i }));
}

const canStart = (s, { area, i }) =>
  cropList(s, area)[i] === 0 && (area !== 'beans' || s.corn[i] >= D.BEAN_NEEDS);
const canGrow = (s, { area, i }) => {
  const n = cropList(s, area)[i];
  return n > 0 && n < cropBoxes(area, i);
};

// The die's own actions pay to leave its zone; the others work anywhere for free.
function gardenTargets(s, item) {
  const fromDie = item.k === 'garden' || item.k === 'plantwater';
  return D.ZONES.map((zone) => {
    const chosen = fromDie ? s.turn.zone : null;
    const cost = !fromDie || chosen === zone ? 0 : zoneCost(s, s.turn.v, zone);
    const open = chosen === null ? cost <= compost(s) : chosen === zone;
    const crops = open ? zoneCrops(zone) : [];
    const plantable = item.k === 'water' ? [] : crops.filter((c) => canStart(s, c));
    const canWater = item.k !== 'plant' && crops.some((c) => canGrow(s, c));
    return { zone, cost, canWater, canPlant: plantable.length > 0, plantable };
  });
}

const find = (s, id) => s.pending.find((p) => p.id === id);

/**
 * What a pending item can do. Sheet kinds: [{ area, row, box }]. Garden kinds: one entry per
 * zone, { zone, cost, canWater, canPlant, plantable }. 'compostGoods' and 'market': [] (use
 * resolve). Unknown id: [].
 */
export function targets(s, id) {
  const item = find(s, id);
  if (!item) return [];
  return GARDEN_KINDS.includes(item.k) ? gardenTargets(s, item) : sheetTargets(s, item);
}

function hasTarget(s, item) {
  if (item.k === 'compostGoods' || item.k === 'market') return true;
  if (GARDEN_KINDS.includes(item.k)) return gardenTargets(s, item).some((z) => z.canWater || z.canPlant);
  return sheetTargets(s, item).length > 0;
}

/** May the mulch swap this pending item for a perennial action? */
export function canMulch(s, id) {
  return s.phase === 'act' && !!find(s, id)?.rondel && has(s, 'mulch') && perennialTargets(s).length > 0;
}

/** May 3 compost be traded for a bonus action now? */
export function canShovel(s) {
  return (
    s.phase !== 'over' && has(s, 'shovel') && compost(s) >= D.SHOVEL_COST &&
    sheetTargets(s, { k: 'bonus' }).length > 0
  );
}

// ---- Changing the state (these mutate a private copy) ------------------------

const copy = (s) => structuredClone(s);

function push(s, k, more) {
  s.pending.push({ id: s.nextId++, k, ...more });
}

function gainCompost(s, n) {
  s.compost.got = Math.min(D.COMPOST_MAX, s.compost.got + n);
}

function gainGoods(s, n) {
  for (let i = 0; i < n; i++) {
    let p = s.goods + 1;
    while (s.goodsX.includes(p)) p++; // a crossed star is jumped over
    if (p > D.GOODS_MAX) return;
    s.goods = p;
    if (p % D.STAR_EVERY === 0) push(s, 'bonus');
  }
}

// One more box in a crop; the last one is its harvest.
function grow(s, { area, i }) {
  const list = cropList(s, area);
  list[i]++;
  if (area !== 'pumpkins' || list[i] < D.PUMPKINS[i].boxes) return;
  gainGoods(s, D.PUMPKINS[i].goods);
  // The link with a neighbour fires when the second of the two is harvested.
  const n = D.PUMPKINS.length;
  const done = (j) => s.pumpkins[j] === D.PUMPKINS[j].boxes;
  const prev = (i + n - 1) % n;
  if (done(prev)) push(s, 'perennialRow', { row: D.PUMPKINS[prev].link });
  if (done((i + 1) % n)) push(s, 'perennialRow', { row: D.PUMPKINS[i].link });
}

function waterZone(s, zone) {
  zoneCrops(zone).filter((c) => canGrow(s, c)).forEach((c) => grow(s, c));
}

function fillPerennial(s, row, box) {
  s.perennials[row][box] = 1;
  const e = D.PERENNIALS[row].boxes[box];
  if (e?.fruit) push(s, 'fruit');
  if (e?.row) push(s, 'fruitRow', { row: e.row });
  if (e?.shed) push(s, 'shed');
  if (e?.compost) gainCompost(s, e.compost);
  if (e?.goods) gainGoods(s, e.goods);
  if (row === 'crocus' && has(s, 'hivetool')) push(s, 'apiary');
  if (row === 'hydrangea' && has(s, 'pitchfork')) gainCompost(s, 1);
}

function fillApiary(s, row, box) {
  const cells = row === 'hive' ? s.hive : s.branches[row];
  cells[box] = 1;
  const e = (row === 'hive' ? D.HIVE : D.BRANCHES[row])[box];
  for (let i = 0; i < (e?.fruit ?? 0); i++) push(s, 'fruit');
  if (e?.goods) gainGoods(s, e.goods);
  if (e?.plant) push(s, 'plant');
  for (let i = 0; i < (e?.plantwater ?? 0); i++) push(s, 'plantwaterAny');
}

function fillFruit(s, row, box) {
  s.fruit[row][box] = 1;
  if (!D.FRUIT[row].harvest[box]) return;
  let goods = D.FRUIT[row].goods ?? 0;
  if ((row === 'apple' || row === 'peach') && has(s, 'pantry')) goods++;
  if (row === 'blackberry' && has(s, 'jars')) goods++;
  if (row === 'peach') {
    push(s, 'water');
    goods += D.PERENNIALS.tulip.boxes.reduce(
      (n, b, i) => (b?.peachGoods && s.perennials.tulip[i] === 1 ? b.peachGoods : n), 0);
  }
  gainGoods(s, goods);
}

function fillShed(s, row) {
  const barrow = has(s, 'wheelbarrow'); // not for the box that completes it
  s.shed[row]++;
  if (barrow) gainGoods(s, 1);
}

// ---- La voisine --------------------------------------------------------------

function herCrop(s, zone) {
  const free = zoneCrops(zone).filter((c) => cropList(s, c.area)[c.i] === 0);
  const pumpkins = free.filter((c) => c.area === 'pumpkins')
    .sort((a, b) => D.PUMPKINS[b.i].boxes - D.PUMPKINS[a.i].boxes);
  const corn = free.filter((c) => c.area === 'corn');
  // Beans: one whose corn is crossed off (-1 sorts first), else the least grown corn.
  const beans = free.filter((c) => c.area === 'beans').sort((a, b) => s.corn[a.i] - s.corn[b.i]);
  const c = pumpkins[0] ?? corn[0] ?? beans[0];
  if (!c) return null;
  cropList(s, c.area)[c.i] = -1;
  return c;
}

// Cross the last free box of a row that gives something.
function herRow(cells, harvest) {
  for (let i = cells.length - 1; i >= 0; i--) {
    if (cells[i] === 0 && harvest(i)) {
      cells[i] = -1;
      return i;
    }
  }
  return -1;
}

function herShed(s, row) {
  if (s.shed[row] < 0 || s.shed[row] === D.SHED[row].boxes) return null;
  s.shed[row] = -1;
  return { area: 'shed', row };
}

function herRondel(s, space, v) {
  const boxed = (area, row, box) => (box < 0 ? null : { area, row, box });
  switch (D.RONDEL[space].her) {
    case 'crop': return herCrop(s, v);
    case 'shedA': return herShed(s, v - 1);
    case 'shedB': return herShed(s, v + 5);
    case 'star': {
      let p = (Math.floor(s.goods / D.STAR_EVERY) + 1) * D.STAR_EVERY;
      while (s.goodsX.includes(p)) p += D.STAR_EVERY;
      if (p > D.GOODS_MAX) return null;
      s.goodsX.push(p);
      return { area: 'goods', box: p };
    }
    case 'apiary': {
      const row = D.HER_APIARY[v - 1];
      return boxed('apiary', row, herRow(s.branches[row], (i) => D.BRANCHES[row][i] !== null));
    }
    case 'fruit': {
      const row = D.HER_FRUIT[v - 1];
      return boxed('fruit', row, herRow(s.fruit[row], (i) => D.FRUIT[row].harvest[i] === 1));
    }
    default: {
      const row = D.PERENNIAL_IDS[v - 1];
      return boxed('perennials', row, herRow(s.perennials[row], () => true));
    }
  }
}

function herPick(s) {
  const free = s.dice.filter((d) => !d.by);
  const first = !s.dice.some((d) => d.by === 'her');
  // First die: clockwise from space 0. Then: the lowest left.
  const die = free.reduce((a, b) => ((first ? b.space < a.space : b.v < a.v) ? b : a));
  die.by = 'her';
  const { v, space } = die;
  s.log.push({ die: v, space, act: 'garden', target: herCrop(s, v) });
  s.log.push({ die: v, space, act: 'rondel', target: herRondel(s, space, v) });
}

// ---- Flow --------------------------------------------------------------------

// Nothing at all can be done: the pending actions are lost. (A rondel action the mulch could
// still swap for a perennial counts.)
function prune(s) {
  const useful = (p) =>
    hasTarget(s, p) || (p.rondel && has(s, 'mulch') && perennialTargets(s).length > 0);
  if (!s.pending.some(useful)) s.pending = [];
}

// Play on until the player has something to do.
function advance(s) {
  for (;;) {
    prune(s);
    if (s.pending.length) {
      s.phase = 'act';
      return;
    }
    if (s.back) {
      s.phase = s.back;
      s.back = null;
      return;
    }
    if (s.event) {
      const e = s.event;
      if (e.kind === 'rain' && e.zone <= 6) {
        waterZone(s, e.zone++);
      } else if (e.kind === 'rain' && e.zone === 7) {
        e.zone++;
        if (has(s, 'barrel')) push(s, 'water');
      } else {
        s.event = null;
        if (s.round === D.ROUNDS) s.phase = 'end';
        else {
          s.round++;
          s.phase = 'roll';
        }
        return;
      }
      continue;
    }
    // The dice.
    s.turn = null;
    const turns = order(s.round);
    while (taken(s) < 4 && turns[taken(s)] === 'her') herPick(s);
    if (taken(s) < 4) {
      s.phase = 'pick';
      return;
    }
    const kind = D.EVENTS[s.round - 1];
    s.event = { kind, zone: kind === 'rain' ? 1 : null };
    if (kind !== 'rain') push(s, kind);
  }
}

// ---- Moves -------------------------------------------------------------------

export function roll(state, rng = Math.random) {
  if (state.phase !== 'roll') return state;
  const s = copy(state);
  const values = Array.from({ length: 4 }, () => 1 + Math.floor(rng() * 6)).sort((a, b) => a - b);
  const groups = [...new Set(values)];
  s.dice = values.map((v) => ({ v, space: (s.pawn + groups.indexOf(v)) % D.RONDEL.length, by: null }));
  s.pawn = (s.pawn + groups.length) % D.RONDEL.length;
  s.log = [];
  advance(s);
  return s;
}

export function pick(state, i) {
  if (!pickable(state).includes(i)) return state;
  const s = copy(state);
  const die = s.dice[i];
  die.by = 'me';
  s.turn = { v: die.v, space: die.space, zone: null };
  push(s, 'garden');
  push(s, D.RONDEL[die.space].k, { rondel: true });
  advance(s);
  return s;
}

// Take pending item `id` off a copy of the state, apply `act`, and play on.
function use(state, id, act) {
  const s = copy(state);
  s.pending = s.pending.filter((p) => p.id !== id);
  act(s);
  advance(s);
  return s;
}

export function fill(state, id, target) {
  if (state.phase !== 'act' || !target) return state;
  const item = find(state, id);
  if (!item || !SHEET_KINDS.includes(item.k)) return state;
  const t = sheetTargets(state, item).find(
    (x) => x.area === target.area && x.row === target.row && x.box === target.box,
  );
  if (!t) return state;
  return use(state, id, (s) => {
    if (t.area === 'perennials') fillPerennial(s, t.row, t.box);
    else if (t.area === 'apiary') fillApiary(s, t.row, t.box);
    else if (t.area === 'fruit') fillFruit(s, t.row, t.box);
    else fillShed(s, t.row);
  });
}

// Pay for the zone of a die action; it then holds for the die's other garden action.
function moveTo(s, item, z) {
  if (item.k !== 'garden' && item.k !== 'plantwater') return;
  s.compost.spent += z.cost;
  s.turn.zone = z.zone;
}

function gardenMove(state, id, zone) {
  const item = state.phase === 'act' ? find(state, id) : null;
  if (!item || !GARDEN_KINDS.includes(item.k)) return {};
  return { item, z: gardenTargets(state, item).find((z) => z.zone === zone) };
}

/** Start 1 to maxPlant(s) different crops of `zone`; `crops` are refs from targets(). */
export function plant(state, id, zone, crops) {
  const { item, z } = gardenMove(state, id, zone);
  if (!z || !Array.isArray(crops) || !crops.length || crops.length > maxPlant(state)) return state;
  const key = (c) => `${c?.area}:${c?.i}`;
  const keys = crops.map(key);
  const allowed = z.plantable.map(key);
  if (new Set(keys).size !== keys.length || !keys.every((k) => allowed.includes(k))) return state;
  return use(state, id, (s) => {
    moveTo(s, item, z);
    crops.forEach((c) => grow(s, c));
  });
}

/** One box in every planted, unfinished crop of `zone`. */
export function water(state, id, zone) {
  const { item, z } = gardenMove(state, id, zone);
  if (!z?.canWater) return state;
  return use(state, id, (s) => {
    moveTo(s, item, z);
    waterZone(s, zone);
  });
}

/** Carry out a 'compostGoods' or 'market' item. */
export function resolve(state, id) {
  const item = state.phase === 'act' ? find(state, id) : null;
  if (item?.k !== 'compostGoods' && item?.k !== 'market') return state;
  return use(state, id, (s) => {
    if (item.k === 'compostGoods') {
      const space = D.RONDEL.find((r) => r.k === 'compostGoods');
      gainCompost(s, space.compost);
      gainGoods(s, space.goods);
      return;
    }
    const row = D.MARKET.findLast((r) => s.goods >= r.at);
    gainCompost(s, row.compost);
    const perennials = row.perennial + (has(s, 'labels') ? 1 : 0);
    for (let i = 0; i < perennials; i++) push(s, 'perennial');
    for (let i = 0; i < row.fruit; i++) push(s, 'fruit');
    for (let i = 0; i < row.bonus; i++) push(s, 'bonus');
  });
}

export function skip(state, id) {
  if (state.phase !== 'act' || !find(state, id)) return state;
  return use(state, id, () => {});
}

export function mulch(state, id) {
  if (!canMulch(state, id)) return state;
  const s = copy(state);
  s.pending = s.pending.map((p) => (p.id === id ? { id, k: 'perennial' } : p));
  advance(s);
  return s;
}

export function shovel(state) {
  if (!canShovel(state)) return state;
  const s = copy(state);
  s.compost.spent += D.SHOVEL_COST;
  if (s.phase !== 'act') s.back = s.phase;
  push(s, 'bonus');
  advance(s);
  return s;
}

export function finish(state) {
  if (state.phase !== 'end') return state;
  return { ...copy(state), phase: 'over' };
}

// ---- Score -------------------------------------------------------------------

export function score(s) {
  const count = (list, f) => list.reduce((n, x, i) => n + (f(x, i) ? 1 : 0), 0);
  const sum = (list, f) => list.reduce((n, x, i) => n + f(x, i), 0);
  const harvested = (row) => count(s.fruit[row], (v, i) => v === 1 && D.FRUIT[row].harvest[i]);

  const beans = count(s.beans, (n) => n === D.BEAN_BOXES);
  const garden = count(s.corn, (n) => n === D.CORN_BOXES) * D.CORN_PTS + beans * D.BEAN_PTS;

  const perennials = sum(D.PERENNIAL_IDS, (id) => {
    const p = D.PERENNIALS[id];
    if (s.perennials[id][p.boxes.length - 1] !== 1) return 0;
    return p.perFruit ? Math.min(p.perFruit, sum(D.FRUIT_IDS, harvested)) : p.pts;
  });

  const apiary = sum(D.BRANCH_IDS, (id) =>
    sum(s.branches[id], (v, i) => (v === 1 ? D.BRANCHES[id][i]?.pts ?? 0 : 0)));

  const fruit = sum(D.FRUIT_IDS, (row) =>
    harvested(row) * D.FRUIT[row].pts +
    sum(s.fruit[row], (v, i) => (v === 1 ? D.FRUIT[row].bonusPts?.[i] ?? 0 : 0)));

  // Longest run of harvested pumpkins round the ring.
  let chain = 0;
  let run = 0;
  const n = D.PUMPKINS.length;
  for (let i = 0; i < n * 2; i++) {
    run = s.pumpkins[i % n] === D.PUMPKINS[i % n].boxes ? run + 1 : 0;
    chain = Math.max(chain, Math.min(run, n));
  }
  let shed = sum(s.shed, (v, i) => (v === D.SHED[i].boxes ? D.SHED[i].pts : 0));
  if (has(s, 'bowl')) shed += D.BOWL_PTS[count(D.FRUIT_IDS, (row) => harvested(row) > 0)];
  if (has(s, 'casserole')) shed += Math.floor(beans / 2);
  if (has(s, 'carving')) shed += chain;

  return { garden, perennials, apiary, fruit, shed, total: garden + perennials + apiary + fruit + shed };
}

// ---- Saved games -------------------------------------------------------------

/** Is `s` a game this version can resume? (A save from a bug or an old shape is not.) */
export function isValidState(s) {
  const obj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
  const list = (a, n, ok) => Array.isArray(a) && a.length === n && a.every(ok);
  const sameKeys = (o, keys) => obj(o) && Object.keys(o).length === keys.length && keys.every((k) => k in o);
  const fresh = newGame();
  if (!sameKeys(s, Object.keys(fresh))) return false;
  if (!int(s.round, 1, D.ROUNDS) || !PHASES.includes(s.phase) || !int(s.pawn, 0, 6)) return false;

  const die = (d) =>
    sameKeys(d, ['v', 'space', 'by']) && int(d.v, 1, 6) && int(d.space, 0, 6) && [null, 'me', 'her'].includes(d.by);
  if (!Array.isArray(s.dice) || ![0, 4].includes(s.dice.length) || !s.dice.every(die)) return false;
  const t = s.turn;
  if (t !== null && !(sameKeys(t, ['v', 'space', 'zone']) && int(t.v, 1, 6) && int(t.space, 0, 6) &&
    (t.zone === null || int(t.zone, 1, 6)))) return false;
  const e = s.event;
  if (e !== null && !(sameKeys(e, ['kind', 'zone']) && e.kind === D.EVENTS[s.round - 1] &&
    (e.kind === 'rain' ? int(e.zone, 1, 8) : e.zone === null))) return false;
  if (![null, 'roll', 'pick', 'end'].includes(s.back)) return false;

  const crop = (area) => (v, i) => int(v, -1, cropBoxes(area, i));
  if (!['corn', 'beans', 'pumpkins'].every((a) => list(s[a], fresh[a].length, crop(a)))) return false;
  // Filled boxes come first in a row.
  const row = (a, n) => list(a, n, (v, i) => [-1, 0, 1].includes(v) && (v !== 1 || i === 0 || a[i - 1] === 1));
  const rows = (o, like) => sameKeys(o, Object.keys(like)) && Object.keys(like).every((k) => row(o[k], like[k].length));
  if (!rows(s.perennials, fresh.perennials) || !rows(s.branches, fresh.branches) || !rows(s.fruit, fresh.fruit))
    return false;
  if (!row(s.hive, D.HIVE.length) || s.hive.includes(-1)) return false;
  if (!list(s.shed, D.SHED.length, (v, i) => int(v, -1, D.SHED[i].boxes))) return false;

  if (!int(s.goods, 0, D.GOODS_MAX) || !Array.isArray(s.goodsX)) return false;
  if (!s.goodsX.every((p) => int(p, 1, D.GOODS_MAX) && p % D.STAR_EVERY === 0 && p !== s.goods)) return false;
  if (new Set(s.goodsX).size !== s.goodsX.length) return false;
  const c = s.compost;
  if (!sameKeys(c, ['got', 'spent']) || !int(c.got, 1, D.COMPOST_MAX) || !int(c.spent, 0, c.got)) return false;

  if (!int(s.nextId, 1, Number.MAX_SAFE_INTEGER) || !Array.isArray(s.pending)) return false;
  const item = (p) => {
    if (!obj(p) || !int(p.id, 1, s.nextId - 1) || !KINDS.includes(p.k)) return false;
    const rowIds = p.k === 'fruitRow' ? D.FRUIT_IDS : p.k === 'perennialRow' ? D.PERENNIAL_IDS : null;
    if (rowIds ? !rowIds.includes(p.row) : 'row' in p) return false;
    if ('rondel' in p && p.rondel !== true) return false;
    if ((p.k === 'garden' || p.k === 'plantwater') && !t) return false;
    return Object.keys(p).every((k) => ['id', 'k', 'row', 'rondel'].includes(k));
  };
  if (!s.pending.every(item) || new Set(s.pending.map((p) => p.id)).size !== s.pending.length) return false;

  const entry = (l) =>
    sameKeys(l, ['die', 'space', 'act', 'target']) && int(l.die, 1, 6) && int(l.space, 0, 6) &&
    ['garden', 'rondel'].includes(l.act) && (l.target === null || obj(l.target));
  if (!Array.isArray(s.log) || !s.log.every(entry)) return false;

  // The phase agrees with the rest.
  if ((s.phase === 'act') !== s.pending.length > 0) return false;
  if (s.phase !== 'act' && (s.back || s.event)) return false;
  if (s.phase === 'pick' && !(s.dice.length === 4 && s.dice.some((d) => !d.by))) return false;
  if ((s.phase === 'end' || s.phase === 'over') && s.round !== D.ROUNDS) return false;
  return true;
}
