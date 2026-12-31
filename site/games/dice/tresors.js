// Dés brillants: the «Trésors» sheet (data and zone rules, used by engine.js).
// Released data is frozen: box indexes and region letters are in the saves
// (docs/dice-sheets.md). The zone interface is described in cristaux.js.

const zone = (z) => ({ type: 'zone', zone: z });
const REROLL = { type: 'reroll' };
const PLUS = { type: 'plus' };
const POLISH = { type: 'polish' };
const BIJOU = { type: 'bijou' };
const ANY = { type: 'any' };
const [RUBIS, SAPHIR, EMERAUDE, AMBRE, AMETHYSTE] = ['rubis', 'saphir', 'emeraude', 'ambre', 'amethyste'].map(zone);

const SIX = [1, 2, 3, 4, 5, 6];
const bools = (n) => () => Array(n).fill(false);
const validBools = (n) => (m) => Array.isArray(m) && m.length === n && m.every((b) => typeof b === 'boolean');
const isFace = (v) => Number.isInteger(v) && v >= 1 && v <= 6;

// Lines of `len` boxes filled left to right, in one flat array (null = empty).
const filled = (m, line, len) => m.slice(line * len, line * len + len).filter((v) => v !== null);
const validLines = (m, lines, len) => Array.isArray(m) && m.length === lines * len
  && m.every((v, i) => v === null || (isFace(v) && (i % len === 0 || m[i - 1] !== null)));

// ---------------------------------------------------------------- ambre: 3 rows x 5

const ambre = {
  columnPoints: [10, 10, 15, 15, 20],
  boxBonuses: [
    null, POLISH, RUBIS, EMERAUDE, BIJOU,
    REROLL, AMETHYSTE, SAPHIR, PLUS, AMBRE,
    null, null, null, null, null,
  ],
  empty: () => Array(15).fill(null),
  valid: (m) => validLines(m, 3, 5) && filled(m, 0, 5).every((v, i, a) => !i || v > a[i - 1]),
  // The next box of each row that accepts v (row 1 must rise strictly).
  options(m, v) {
    return [0, 1, 2].flatMap((r) => {
      const row = filled(m, r, 5);
      if (row.length >= 5 || (r === 0 && row.length && v <= row[row.length - 1])) return [];
      return [{ box: r * 5 + row.length, value: v }];
    });
  },
  targets(m, { die, faces }) {
    return this.options(m, faces[die]);
  },
  bonus(m) {
    return SIX.flatMap((v) => this.options(m, v));
  },
  mark(m, { box, value }) {
    m[box] = value;
    return this.boxBonuses[box] ? [this.boxBonuses[box]] : [];
  },
  // Row 2 counts against, row 3 counts for, full columns give points.
  score(m) {
    const sum = (r) => filled(m, r, 5).reduce((t, v) => t + v, 0);
    return this.columnPoints.reduce((t, p, c) => t + ([0, 5, 10].every((r) => m[r + c] !== null) ? p : 0), sum(2) - sum(1));
  },
};

// ---------------------------------------------------------------- saphir: 6 x 6 (saphir x diamant)

const saphir = {
  rowBonuses: [EMERAUDE, AMETHYSTE, AMBRE, PLUS, RUBIS, BIJOU],
  diagonalBonus: REROLL,
  columnPoints: [7, 8, 9, 10, 11, 12],
  antiDiagonalPoints: 6,
  empty: bools(36),
  valid: validBools(36),
  targets(m, { die, faces }) {
    const box = (faces[1] - 1) * 6 + faces[5] - 1;
    return m[box] ? [] : [{ box, value: faces[die] }];
  },
  bonus: (m) => m.map((_, box) => ({ box, value: null })).filter((t) => !m[t.box]),
  mark(m, { box }) {
    m[box] = true;
    const row = Math.floor(box / 6);
    const earned = [];
    if (SIX.filter((v) => m[row * 6 + v - 1]).length === 2) earned.push(this.rowBonuses[row]);
    if (row === box % 6 && SIX.filter((v) => m[(v - 1) * 7]).length === 2) earned.push(this.diagonalBonus);
    return earned;
  },
  score(m) {
    const two = (cells) => cells.filter((i) => m[i]).length >= 2;
    const columns = this.columnPoints.reduce((t, p, c) => t + (two(SIX.map((v) => (v - 1) * 6 + c)) ? p : 0), 0);
    return columns + (two(SIX.map((v) => v * 5)) ? this.antiDiagonalPoints : 0);
  },
};

// ---------------------------------------------------------------- rubis: regions

const MAP = [
  'acceeeeiikkmnnpp',
  'bccfffeiiikmnopp',
  'bbcggfhjjkklnoop',
  'bddgffhjjkllnoqp',
];
const LETTERS = 'abcdefghijklmnopq';
const GRID = MAP.map((row) => [...row].map((c) => LETTERS.indexOf(c)));
const COLS = GRID[0].length;
// Per region (box = letter index): its cells [row, column] and its neighbours.
const REGIONS = [...LETTERS].map((_, box) => {
  const cells = GRID.flatMap((row, r) => row.flatMap((x, c) => (x === box ? [[r, c]] : [])));
  const near = new Set(cells.flatMap(([r, c]) => [GRID[r - 1]?.[c], GRID[r + 1]?.[c], GRID[r][c - 1], GRID[r][c + 1]])
    .filter((x) => x !== undefined && x !== box));
  return { cells, size: cells.length, near: [...near], first: cells.some(([, c]) => c === 0) };
});

const rubis = {
  map: MAP,
  shades: [2, 1, 0, 2, 1, 2, 1, 0, 0, 2, 1, 0, 2, 1, 0, 2, 1], // shade of each region
  columnPoints: [1, 2, 3, 4, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11],
  regions: REGIONS,
  // [row, column (both from 1), bonus]
  cellBonuses: [
    [1, 1, POLISH], [4, 1, REROLL], [3, 4, AMETHYSTE], [1, 6, EMERAUDE], [3, 6, POLISH],
    [2, 8, REROLL], [4, 8, PLUS], [3, 10, POLISH], [4, 12, AMBRE], [1, 13, POLISH],
    [3, 14, SAPHIR], [4, 15, POLISH], [2, 16, EMERAUDE],
  ],
  empty: bools(REGIONS.length),
  valid: validBools(REGIONS.length),
  // Regions a die of value v can take: large enough die, touching the marked area.
  options(m, v) {
    const started = m.includes(true);
    return REGIONS.flatMap((g, box) => (!m[box] && v >= g.size && (started ? g.near.some((n) => m[n]) : g.first)
      ? [{ box, value: g.size }] : []));
  },
  targets(m, { die, faces }) {
    return this.options(m, faces[die]);
  },
  bonus(m) {
    return this.options(m, 6);
  },
  mark(m, { box }) {
    m[box] = true;
    const earned = this.cellBonuses.filter(([r, c]) => GRID[r - 1][c - 1] === box).map(([, , b]) => b);
    if (this.shades.every((sh, i) => sh !== this.shades[box] || m[i])) earned.push(BIJOU);
    return earned;
  },
  score(m) {
    return this.columnPoints.reduce((t, p, c) => t + (GRID.every((row) => m[row[c]]) ? p : 0), 0);
  },
};

// ---------------------------------------------------------------- emeraude: 11 boxes, top and bottom

const emeraude = {
  // Bottom half only.
  boxBonuses: [REROLL, SAPHIR, POLISH, AMBRE, RUBIS, PLUS, AMETHYSTE, SAPHIR, AMBRE, BIJOU, PLUS],
  doubleFrom: 3, // index of the first box worth twice its sum
  empty: () => Array(22).fill(null),
  valid: (m) => validLines(m, 2, 11),
  // Box 0..10 = top line, 11..21 = bottom line.
  options(m, v) {
    return [0, 1].flatMap((line) => {
      const n = filled(m, line, 11).length;
      return n < 11 ? [{ box: line * 11 + n, value: v }] : [];
    });
  },
  targets(m, { die, faces }) {
    return this.options(m, faces[die]);
  },
  bonus(m) {
    return this.options(m, 6);
  },
  mark(m, { box, value }) {
    m[box] = value;
    return box >= 11 ? [this.boxBonuses[box - 11]] : [];
  },
  score(m) {
    return this.boxBonuses.reduce((t, _, i) => (m[i] === null || m[i + 11] === null
      ? t : t + (m[i] + m[i + 11]) * (i >= this.doubleFrom ? 2 : 1)), 0);
  },
};

// ---------------------------------------------------------------- amethyste: 12 boxes

const amethyste = {
  scores: [2, 4, 6, 9, 12, 15, 19, 23, 27, 32, 37, 42], // by last box filled
  points: { 2: 2, 4: 4, 6: 3 }, // extra points of a written value
  boxBonuses: [POLISH, null, EMERAUDE, PLUS, REROLL, null, RUBIS, BIJOU, null, SAPHIR, null, AMBRE], // on a 5 or a 6
  empty: () => [],
  valid: (m) => Array.isArray(m) && m.length <= 12 && m.every(isFace),
  options: (m, v) => (m.length < 12 ? [{ box: m.length, value: v }] : []),
  targets(m, { die, faces }) {
    return this.options(m, faces[die]);
  },
  bonus(m) {
    return SIX.flatMap((v) => this.options(m, v));
  },
  mark(m, { value }) {
    const b = this.boxBonuses[m.length];
    m.push(value);
    if (value === 3 && m.length < 12) m.push(3); // written twice, once only
    return value >= 5 && b ? [b] : [];
  },
  score(m) {
    return m.reduce((t, v) => t + (this.points[v] || 0), this.scores[m.length - 1] || 0);
  },
};

export const TRESORS = {
  id: 'tresors',
  name: 'Trésors',
  rounds: 6,
  roundBonuses: { 1: REROLL, 2: PLUS, 3: POLISH, 4: ANY },
  tracks: {
    reroll: { cap: 7, milestone: AMETHYSTE },
    plus: { cap: 7, milestone: null },
    polish: { cap: 9, milestone: null },
  },
  zones: { rubis, saphir, emeraude, ambre, amethyste },
};
