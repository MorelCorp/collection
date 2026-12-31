// Dés brillants: the drawing of the «Trésors» sheet (rules in tresors.js).

import { TRESORS } from './tresors.js';
import { el, createView, paint, at } from './sheet-kit.js';

const { ambre, saphir, rubis, emeraude, amethyste } = TRESORS.zones;
const SIX = [0, 1, 2, 3, 4, 5];
const BIJOU = { type: 'bijou' };
const SHADES = ['claire', 'rayée', 'pointillée'];

export function buildTresors(card) {
  const view = createView();

  // Rubis: a map of regions in three shades, points per full column.
  const rz = view.zone('rubis', 'teinte complète');
  const legend = el('span', 'legend');
  [0, 1, 2].forEach((shade) => {
    const item = el('span', 'key-item');
    item.append(el('i', 'swatch shade' + shade));
    view.chip(item, BIJOU, (s) => rubis.shades.every((sh, i) => sh !== shade || s.marks.rubis[i]));
    legend.append(item);
  });
  rz.querySelector('.zscale').append(legend);
  const map = el('div', 'zbody map');
  const rows = rubis.map.length;
  const cols = rubis.map[0].length;
  const region = (r, c) => rubis.map[r]?.[c];
  const sized = new Set(); // regions whose size is already written
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const letter = region(r, c);
      const box = letter.charCodeAt(0) - 97;
      const cell = view.box('rubis', box, '', 'cell shade' + rubis.shades[box]);
      for (const [side, other] of [['Top', region(r - 1, c)], ['Bottom', region(r + 1, c)], ['Left', region(r, c - 1)], ['Right', region(r, c + 1)]]) {
        if (other !== letter) cell.classList.add('edge' + side);
      }
      const bonus = rubis.cellBonuses.find(([br, bc]) => br === r + 1 && bc === c + 1);
      if (bonus) view.chip(cell, bonus[2], (s) => s.marks.rubis[box]);
      else if (!sized.has(box)) {
        sized.add(box);
        cell.append(el('b', 'size', String(rubis.regions[box].size)));
      }
      map.append(at(cell, c + 1, r + 1));
    }
  }
  rubis.columnPoints.forEach((p, c) => {
    const pt = at(el('span', 'pts', String(p)), c + 1, rows + 1);
    view.chips.push({ el: pt, done: (s) => rubis.map.every((line) => s.marks.rubis[line.charCodeAt(c) - 97]) });
    map.append(pt);
  });
  rz.append(map);
  card.append(rz);

  const band = el('div', 'band t-band');

  // Ambre: three rows filled left to right.
  const az = view.zone('ambre', '');
  const ag = el('div', 'zbody t-ambre');
  const signs = ['↗', '−', '+'];
  for (let r = 0; r < 3; r++) {
    ag.append(at(el('span', 'tag', signs[r]), 1, r * 2 + 1));
    for (let c = 0; c < 5; c++) {
      const i = r * 5 + c;
      ag.append(at(view.box('ambre', i, ''), c + 2, r * 2 + 1));
      const b = ambre.boxBonuses[i];
      if (b) at(view.chip(ag, b, (s) => s.marks.ambre[i] !== null), c + 2, r * 2 + 2);
    }
  }
  ambre.columnPoints.forEach((p, c) => {
    const pt = at(el('span', 'pts', String(p)), c + 2, 6);
    view.chips.push({ el: pt, done: (s) => [0, 5, 10].every((r) => s.marks.ambre[r + c] !== null) });
    ag.append(pt);
  });
  az.append(ag);

  // Saphir: the saphir die picks the row, the Diamant the column.
  const sz = view.zone('saphir', '');
  const sg = el('div', 'zbody t-saphir');
  const two = (s, cells) => cells.filter((i) => s.marks.saphir[i]).length >= 2;
  SIX.forEach((c) => sg.append(at(el('span', 'tag diamond', String(c + 1)), c + 2, 1)));
  SIX.forEach((r) => {
    sg.append(at(el('span', 'tag', String(r + 1)), 1, r + 2));
    SIX.forEach((c) => {
      const cls = r === c ? 'diag' : r + c === 5 ? 'anti' : '';
      sg.append(at(view.box('saphir', r * 6 + c, '', cls), c + 2, r + 2));
    });
    at(view.chip(sg, saphir.rowBonuses[r], (s) => two(s, SIX.map((c) => r * 6 + c))), 8, r + 2);
  });
  saphir.columnPoints.forEach((p, c) => {
    const pt = at(el('span', 'pts', String(p)), c + 2, 8);
    view.chips.push({ el: pt, done: (s) => two(s, SIX.map((r) => r * 6 + c)) });
    sg.append(pt);
  });
  const anti = at(el('span', 'pts anti-pts', `↙${saphir.antiDiagonalPoints}`), 1, 8);
  view.chips.push({ el: anti, done: (s) => two(s, SIX.map((v) => v * 5 + 5)) });
  sg.append(anti);
  at(view.chip(sg, saphir.diagonalBonus, (s) => two(s, SIX.map((v) => v * 7))), 8, 8);
  sz.append(sg);
  band.append(az, sz);
  card.append(band);

  // Émeraude: top and bottom halves; only the bottom half gives the bonus.
  const ez = view.zone('emeraude', `haut + bas, ×2 dès la ${emeraude.doubleFrom + 1}e`);
  const eg = el('div', 'zbody t-emeraude');
  emeraude.boxBonuses.forEach((b, i) => {
    const cls = i >= emeraude.doubleFrom ? 'double' : '';
    eg.append(at(view.box('emeraude', i, '', cls + ' top'), i + 1, 1));
    eg.append(at(view.box('emeraude', 11 + i, '', cls + ' bottom'), i + 1, 2));
    at(view.chip(eg, b, (s) => s.marks.emeraude[11 + i] !== null), i + 1, 3);
  });
  ez.append(eg);
  card.append(ez);

  // Améthyste: written values; bonuses on a 5 or a 6.
  const mz = view.zone('amethyste', `2${'\u00a0'}: +2 · 4${'\u00a0'}: +4 · 6${'\u00a0'}: +3`);
  const mg = el('div', 'zbody t-amethyste');
  amethyste.boxBonuses.forEach((b, i) => {
    const box = view.box('amethyste', i, '');
    box.dataset.label = String(amethyste.scores[i]);
    box.classList.add('ladder');
    mg.append(at(box, i + 1, 1));
    if (b) at(view.chip(mg, b, (s) => s.marks.amethyste[i] >= 5), i + 1, 2);
  });
  mz.append(mg);
  card.append(mz);

  view.paint = ({ marks: m }) => {
    view.boxes.rubis.forEach((cells, i) => cells.forEach((b) => paint(
      b, m.rubis[i], null, `région de ${rubis.regions[i].size}, teinte ${SHADES[rubis.shades[i]]}`,
    )));
    view.boxes.ambre.forEach(([b], i) => {
      const v = m.ambre[i];
      paint(b, v !== null, v === null ? '' : String(v), `rangée ${Math.floor(i / 5) + 1}, case ${(i % 5) + 1}`);
    });
    view.boxes.saphir.forEach(([b], i) => paint(b, m.saphir[i], null, `Saphir ${Math.floor(i / 6) + 1}, Diamant ${(i % 6) + 1}`));
    view.boxes.emeraude.forEach(([b], i) => {
      const v = m.emeraude[i];
      paint(b, v !== null, v === null ? '' : String(v), `${i < 11 ? 'haut' : 'bas'} ${(i % 11) + 1}`);
    });
    view.boxes.amethyste.forEach(([b], i) => {
      const on = i < m.amethyste.length;
      paint(b, on, on ? String(m.amethyste[i]) : b.dataset.label, `case ${i + 1}`);
    });
  };
  return view;
}
