// Dés brillants: the «Cristaux» sheet (data and zone rules, used by engine.js).
// Released data is frozen: box indexes are in the saves (docs/dice-sheets.md).
//
// A zone gives: empty() and valid(m) for its marks, targets(m, ctx) for a die
// (ctx: { die, faces, slot: 1-3 or 0 in the tray, groupFaces }), bonus(m, diamant) for a
// zone bonus, mark(m, target, ctx) which fills m and returns the bonuses earned, score(m).

const zone = (z) => ({ type: 'zone', zone: z });
const REROLL = { type: 'reroll' };
const PLUS = { type: 'plus' };
const NUM = { type: 'num' };
const BIJOU = { type: 'bijou' };
const ANY = { type: 'any' };
const [RUBIS, SAPHIR, EMERAUDE, AMBRE, AMETHYSTE] = ['rubis', 'saphir', 'emeraude', 'ambre', 'amethyste'].map(zone);

const SIX = [1, 2, 3, 4, 5, 6];
const bools = (n) => () => Array(n).fill(false);
const validBools = (n) => (m) => Array.isArray(m) && m.length === n && m.every((b) => typeof b === 'boolean');
const free = (m) => m.map((_, box) => box).filter((box) => !m[box]);

// ---------------------------------------------------------------- ambre: 3 rows x 6

const ambre = {
  scores: [2, 6, 12, 20, 30, 42], // per row, by number of marks
  // Bonus when both boxes of a column are marked: rows 1-2, then rows 2-3, by value.
  links: [
    [REROLL, NUM, AMETHYSTE, PLUS, EMERAUDE, BIJOU],
    [NUM, EMERAUDE, SAPHIR, RUBIS, AMBRE, PLUS],
  ],
  shadedRow: (v) => 2 - Math.floor((v - 1) / 2), // row 1 shades 5 and 6, row 2: 3 and 4, row 3: 1 and 2
  empty: bools(18),
  valid: validBools(18),
  targets(m, { die, faces, slot }) {
    const v = faces[die];
    const box = (slot ? slot - 1 : this.shadedRow(v)) * 6 + v - 1;
    return m[box] ? [] : [{ box, value: v }];
  },
  bonus: (m) => free(m).map((box) => ({ box, value: (box % 6) + 1 })),
  mark(m, { box }) {
    m[box] = true;
    const row = Math.floor(box / 6);
    const col = box % 6;
    return this.links.flatMap((list, r) => ((row === r || row === r + 1) && m[r * 6 + col] && m[r * 6 + 6 + col] ? [list[col]] : []));
  },
  score(m) {
    return [0, 1, 2].reduce((t, r) => t + (this.scores[m.slice(r * 6, r * 6 + 6).filter(Boolean).length - 1] || 0), 0);
  },
};

// ---------------------------------------------------------------- emeraude: 5 rows x 6

const emeraude = {
  scores: [1, 3, 6, 10, 15, 21], // per row, by number of marks
  keys: [6, 5, 3, 2, 1], // last key value of each row (key boxes: 1 to that value)
  rowBonuses: [BIJOU, PLUS, RUBIS, EMERAUDE, null],
  colBonuses: [RUBIS, AMETHYSTE, AMBRE, NUM, SAPHIR, REROLL],
  empty: bools(30),
  valid: validBools(30),
  bonus: (m) => free(m).map((box) => ({ box, value: (box % 6) + 1 })),
  targets(m, { die, faces }) {
    return this.bonus(m).filter((t) => t.value === faces[die]);
  },
  // With a die, one extra (optional) mark per other die of its group showing that value;
  // the extras are listed first, so they are answered before the bonuses earned here.
  mark(m, { box, value }, ctx) {
    m[box] = true;
    const earned = ctx.groupFaces.filter((f) => f === value).map(() => ({ type: 'extra', zone: 'emeraude', value }));
    const row = Math.floor(box / 6);
    const col = box % 6;
    const isKey = (r, c) => c + 1 <= this.keys[r];
    if (isKey(row, col)) {
      if (this.rowBonuses[row] && SIX.every((v) => !isKey(row, v - 1) || m[row * 6 + v - 1])) earned.push(this.rowBonuses[row]);
      if (this.keys.every((_, r) => !isKey(r, col) || m[r * 6 + col])) earned.push(this.colBonuses[col]);
    }
    return earned;
  },
  score(m) {
    return this.keys.reduce((t, _, r) => t + (this.scores[m.slice(r * 6, r * 6 + 6).filter(Boolean).length - 1] || 0), 0);
  },
};

// ---------------------------------------------------------------- saphir: two runs from a 7

// Boxes 0..5 go left from the central 7 (down by one), 6..11 go right (up by one).
const SIDES = [{ start: 0, step: -1 }, { start: 6, step: 1 }];
const fits = (prev, v, step) => v === prev + step || (v === 7 && prev !== 7); // a 7 restarts the run

const saphir = {
  scores: [3, 6, 9, 13, 17, 22], // per side, by last box filled
  extra: [2, 3, 4, 10, 11, 12], // 4 points each
  boxBonuses: [
    null, NUM, AMBRE, null, AMETHYSTE, PLUS,
    null, REROLL, RUBIS, null, EMERAUDE, BIJOU,
  ],
  empty: () => Array(12).fill(null),
  // Next box of each side that accepts the number v.
  next(m, v) {
    return SIDES.flatMap(({ start, step }) => {
      let i = 0;
      while (i < 6 && m[start + i] !== null) i++;
      return i < 6 && fits(i ? m[start + i - 1] : 7, v, step) ? [{ box: start + i, value: v }] : [];
    });
  },
  valid(m) {
    return Array.isArray(m) && m.length === 12 && SIDES.every(({ start, step }) => {
      let prev = 7;
      return m.slice(start, start + 6).every((v) => {
        const ok = v === null || (prev !== null && fits(prev, v, step));
        prev = v;
        return ok;
      });
    });
  },
  targets(m, { faces }) {
    return this.next(m, faces[1] + faces[5]);
  },
  bonus(m, diamant) {
    return SIX.flatMap((v) => this.next(m, v + diamant));
  },
  mark(m, { box, value }) {
    m[box] = value;
    return this.boxBonuses[box] ? [this.boxBonuses[box]] : [];
  },
  score(m) {
    const sides = SIDES.reduce((t, { start }) => t + (this.scores[m.slice(start, start + 6).filter((v) => v !== null).length - 1] || 0), 0);
    return sides + 4 * m.filter((v) => this.extra.includes(v)).length;
  },
};

// ---------------------------------------------------------------- rubis: 12 boxes, left to right

const rubis = {
  values: [1, 5, 3, 4, 2, 6, 4, 5, 2, 1, 6, 3],
  scores: [2, 5, 9, 14, 20, 27, 35, 44, 54, 65, 77, 90], // by number of marks
  // [first box of the pair, bonus when both are marked]
  links: [[0, NUM], [1, AMETHYSTE], [3, REROLL], [4, EMERAUDE], [6, PLUS], [7, SAPHIR], [9, AMBRE], [10, BIJOU]],
  empty: bools(12),
  valid: validBools(12),
  bonus(m) {
    const last = m.lastIndexOf(true);
    return this.values.map((value, box) => ({ box, value })).filter((t) => t.box > last);
  },
  targets(m, { die, faces }) {
    return this.bonus(m).filter((t) => t.value === faces[die]);
  },
  mark(m, { box }) {
    m[box] = true;
    return this.links.filter(([i]) => (box === i || box === i + 1) && m[i] && m[i + 1]).map(([, b]) => b);
  },
  score(m) {
    return this.scores[m.filter(Boolean).length - 1] || 0;
  },
};

// ---------------------------------------------------------------- amethyste: half or multiply

const amethyste = {
  multipliers: [1, 1, 2, 2, 1, 2, 2, 1, 3, 2, 2, 3], // box 1 has none (half only)
  boxBonuses: [null, REROLL, SAPHIR, PLUS, NUM, AMBRE, RUBIS, REROLL, BIJOU, SAPHIR, EMERAUDE, ANY],
  empty: () => [],
  valid: (m) => Array.isArray(m) && m.length <= 12 && m.every((v) => Number.isInteger(v) && v >= 1 && v <= 18),
  // 'half' writes half (rounded up) and gives the box bonus; 'mult' only multiplies.
  options(m, v) {
    const box = m.length;
    if (box >= 12) return [];
    const half = { box, value: Math.ceil(v / 2), mode: 'half' };
    return box ? [half, { box, value: v * this.multipliers[box], mode: 'mult' }] : [half];
  },
  targets(m, { die, faces }) {
    return this.options(m, faces[die]);
  },
  bonus(m) {
    return this.options(m, 6);
  },
  mark(m, { value, mode }) {
    const b = this.boxBonuses[m.length];
    m.push(value);
    return mode === 'half' && b ? [b] : [];
  },
  score: (m) => m.reduce((t, v) => t + v, 0),
};

export const CRISTAUX = {
  id: 'cristaux',
  name: 'Cristaux',
  rounds: 6,
  roundBonuses: { 1: REROLL, 2: PLUS, 3: NUM, 4: ANY },
  tracks: {
    reroll: { cap: 7, milestone: BIJOU },
    num: { cap: 7, milestone: AMETHYSTE },
    plus: { cap: 7, milestone: RUBIS },
  },
  // The «Chiffre» actions, in the order earned.
  nums: [3, 4, 5, 6, 'any', 'any', 'any'],
  zones: { rubis, saphir, emeraude, ambre, amethyste },
};
