// Dés brillants: the «Joyaux» sheet (data and zone rules, used by engine.js).
// Released data is frozen: box indexes are in the saves (docs/dice-sheets.md). The zone
// interface is described in cristaux.js; `write(m, value)` is the box a forced bonus
// ({ type: 'write' }) fills, or null when it is lost.

const zone = (z) => ({ type: 'zone', zone: z });
const write = (z, value = null) => ({ type: 'write', zone: z, value });
const REROLL = { type: 'reroll' };
const PLUS = { type: 'plus' };
const BIJOU = { type: 'bijou' };
const [RUBIS_X, SAPHIR_X] = ['rubis', 'saphir'].map(zone);
const EMERAUDE_X = write('emeraude');

const isFace = (v) => Number.isInteger(v) && v >= 1 && v <= 6;
const free = (m) => m.map((_, box) => box).filter((box) => !m[box]);

// ---------------------------------------------------------------- rubis: 4 x 4 grid

const STAR = null; // marked from the start
const GRID = [
  [3, 6, 5, STAR],
  [2, 1, STAR, 5],
  [1, STAR, 2, 4],
  [STAR, 3, 4, 6],
];
const FOUR = [0, 1, 2, 3];

const rubis = {
  grid: GRID,
  values: GRID.flat(),
  rowBonuses: [SAPHIR_X, write('ambre', 4), EMERAUDE_X, BIJOU],
  colPoints: [10, 14, 16, 20],
  diagonalBonus: PLUS,
  empty: () => GRID.flat().map((n) => n === STAR),
  valid: (m) => Array.isArray(m) && m.length === 16 && m.every((b, i) => typeof b === 'boolean' && (b || GRID.flat()[i] !== STAR)),
  bonus(m) {
    return free(m).map((box) => ({ box, value: this.values[box] }));
  },
  targets(m, { die, faces }) {
    return this.bonus(m).filter((t) => t.value === faces[die]);
  },
  mark(m, { box }) {
    m[box] = true;
    const row = Math.floor(box / 4);
    const earned = [];
    if (FOUR.every((c) => m[row * 4 + c])) earned.push(this.rowBonuses[row]);
    if (box % 5 === 0 && FOUR.every((k) => m[k * 5])) earned.push(this.diagonalBonus);
    return earned;
  },
  score(m) {
    return this.colPoints.reduce((t, p, c) => t + (FOUR.every((r) => m[r * 4 + c]) ? p : 0), 0);
  },
};

// ---------------------------------------------------------------- saphir: sums 2 to 12

const saphir = {
  // Box = sum - 2. The first column has no box in the first row.
  layout: [[null, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12]],
  rowBonuses: [write('ambre', 5), RUBIS_X, BIJOU],
  colBonuses: [REROLL, EMERAUDE_X, write('amethyste', 6), PLUS],
  scores: [1, 2, 4, 7, 11, 16, 22, 29, 37, 46, 56], // by number of marks
  empty: () => Array(11).fill(false),
  valid: (m) => Array.isArray(m) && m.length === 11 && m.every((b) => typeof b === 'boolean'),
  rowBoxes(r) {
    return this.layout[r].filter((n) => n !== null).map((n) => n - 2);
  },
  colBoxes(c) {
    return this.layout.map((row) => row[c]).filter((n) => n !== null).map((n) => n - 2);
  },
  bonus: (m) => free(m).map((box) => ({ box, value: box + 2 })),
  targets(m, { faces }) {
    return this.bonus(m).filter((t) => t.value === faces[1] + faces[5]);
  },
  mark(m, { box }) {
    m[box] = true;
    const done = (boxes) => boxes.includes(box) && boxes.every((i) => m[i]);
    return [
      ...this.rowBonuses.filter((_, r) => done(this.rowBoxes(r))),
      ...this.colBonuses.filter((_, c) => done(this.colBoxes(c))),
    ];
  },
  score(m) {
    return this.scores[m.filter(Boolean).length - 1] || 0;
  },
};

// ---------------------------------------------------------------- the three lines of 11

// Shared by the lines: marks = the values written, left to right.
const line = {
  empty: () => [],
  mark(m, { value }) {
    m.push(value);
    const b = this.boxBonuses[m.length - 1];
    return b ? [b] : [];
  },
  targets(m, { die, faces }) {
    return this.fits(m, faces[die]) ? [{ box: m.length, value: faces[die] }] : [];
  },
  bonus(m) {
    const t = this.write(m, 6);
    return t ? [t] : [];
  },
  write(m, value) {
    return this.fits(m, value) ? { box: m.length, value } : null;
  },
  valid(m) {
    return Array.isArray(m) && m.length <= 11 && m.every((v, i) => isFace(v) && this.fits(m.slice(0, i), v));
  },
};

const emeraude = {
  ...line,
  thresholds: [1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 6],
  scores: [1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 66], // by number of marks
  boxBonuses: [null, null, null, PLUS, null, SAPHIR_X, BIJOU, null, write('amethyste', 6), REROLL, null],
  fits(m, v) {
    return m.length < 11 && v >= this.thresholds[m.length];
  },
  // An X marks the next box, whatever its threshold.
  write(m) {
    return m.length < 11 ? { box: m.length, value: this.thresholds[m.length] } : null;
  },
  score(m) {
    return this.scores[m.length - 1] || 0;
  },
};

const ambre = {
  ...line,
  multipliers: [1, 1, 1, 2, 1, 1, 2, 1, 2, 1, 3],
  boxBonuses: [null, null, REROLL, null, RUBIS_X, PLUS, null, BIJOU, null, write('amethyste', 6), null],
  fits: (m) => m.length < 11,
  score(m) {
    return m.reduce((t, v, i) => t + v * this.multipliers[i], 0);
  },
};

const amethyste = {
  ...line,
  boxBonuses: [null, null, REROLL, SAPHIR_X, PLUS, RUBIS_X, BIJOU, REROLL, EMERAUDE_X, write('ambre', 6), PLUS],
  // Rising, except after a 6.
  fits: (m, v) => m.length < 11 && (!m.length || m.at(-1) === 6 || v > m.at(-1)),
  score: (m) => m.reduce((t, v) => t + v, 0),
};

export const JOYAUX = {
  id: 'joyaux',
  name: 'Joyaux',
  rounds: 6,
  mustPick: true, // no passing while a die can be marked
  // Round 4: an X in Rubis, Saphir or Émeraude, or a 6 in Ambre or Améthyste.
  roundBonuses: { 1: REROLL, 2: PLUS, 3: REROLL, 4: { type: 'any' } },
  tracks: {
    reroll: { cap: 7, milestone: null },
    plus: { cap: 7, milestone: null },
  },
  zones: { rubis, saphir, emeraude, ambre, amethyste },
};
