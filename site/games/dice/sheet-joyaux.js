// Dés brillants: the drawing of the «Joyaux» sheet (rules in joyaux.js).

import { JOYAUX } from './joyaux.js';
import { el, createView, paint } from './sheet-kit.js';

export function buildJoyaux(card) {
  const sh = JOYAUX.zones;
  const view = createView();
  const band = el('div', 'band');

  // Rubis: 4×4 grid, a bonus after each row, points under each column, diagonal bonus.
  const rz = view.zone('rubis');
  const rg = el('div', 'rgrid');
  sh.rubis.grid.forEach((row, r) => {
    row.forEach((n, c) => rg.append(view.box('rubis', r * 4 + c, n === null ? '★' : String(n), n === null ? 'star' : '')));
    view.chip(rg, sh.rubis.rowBonuses[r], (s) => [0, 1, 2, 3].every((k) => s.marks.rubis[r * 4 + k]));
  });
  sh.rubis.colPoints.forEach((p, c) => {
    const pt = el('span', 'pts', String(p));
    view.chips.push({ el: pt, done: (s) => [0, 1, 2, 3].every((r) => s.marks.rubis[r * 4 + c]) });
    rg.append(pt);
  });
  const dg = view.chip(rg, sh.rubis.diagonalBonus, (s) => [0, 5, 10, 15].every((i) => s.marks.rubis[i]));
  dg.title = 'Diagonale\u00a0: +1';
  rz.append(rg);

  // Saphir: sums 2–12 in three rows, row bonuses on the right, column bonuses under.
  const sz = view.zone('saphir');
  const sg = el('div', 'sgrid');
  sh.saphir.layout.forEach((row, r) => {
    row.forEach((n) => sg.append(n === null ? el('span', 'gap') : view.box('saphir', n - 2, String(n))));
    view.chip(sg, sh.saphir.rowBonuses[r], (s) => sh.saphir.rowBoxes(r).every((i) => s.marks.saphir[i]));
  });
  sh.saphir.colBonuses.forEach((b, c) => {
    view.chip(sg, b, (s) => sh.saphir.colBoxes(c).every((i) => s.marks.saphir[i]));
  });
  sz.append(sg);
  band.append(rz, sz);
  card.append(band);

  // Émeraude, Ambre, Améthyste: 11 boxes left to right, a bonus under some of them.
  for (const zone of ['emeraude', 'ambre', 'amethyste']) {
    const z = view.zone(zone);
    const row = el('div', 'seq');
    for (let i = 0; i < 11; i++) {
      const col = el('div', 'scol');
      let label = '';
      let cls = '';
      if (zone === 'emeraude') label = '≥' + sh.emeraude.thresholds[i];
      if (zone === 'ambre' && sh.ambre.multipliers[i] > 1) { label = '×' + sh.ambre.multipliers[i]; cls = 'mult'; }
      const b = view.box(zone, i, label, cls);
      b.dataset.label = label;
      col.append(b);
      const bonus = sh[zone].boxBonuses[i];
      if (bonus) view.chip(col, bonus, (s) => s.marks[zone].length > i);
      else col.append(el('span', 'gap'));
      row.append(col);
    }
    z.append(row);
    card.append(z);
  }

  view.paint = (state) => {
    const m = state.marks;
    for (const zone of Object.keys(view.boxes)) {
      view.boxes[zone].forEach(([b], i) => {
        const label = `case ${i + 1}`;
        if (zone === 'rubis' || zone === 'saphir') return paint(b, m[zone][i], null, label);
        const on = i < m[zone].length;
        paint(b, on, on ? String(m[zone][i]) : b.dataset.label, label);
      });
    }
  };
  return view;
}
