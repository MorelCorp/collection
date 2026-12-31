// Dés brillants: the drawing of the «Cristaux» sheet (rules in cristaux.js).

import { CRISTAUX } from './cristaux.js';
import { el, createView, paint, at } from './sheet-kit.js';

const { ambre, emeraude, saphir, rubis, amethyste } = CRISTAUX.zones;
const SIX = [0, 1, 2, 3, 4, 5];

export function buildCristaux(card) {
  const view = createView();
  const band = el('div', 'band c-band');

  // Ambre: 3 rows (one per slot), a link bonus between two marked boxes of a column.
  const az = view.zone('ambre', ambre.scores.join(' '));
  const ag = el('div', 'zbody c-ambre');
  for (let r = 0; r < 3; r++) {
    ag.append(at(el('span', 'tag', String(r + 1)), 1, r * 2 + 1));
    SIX.forEach((c) => {
      const shaded = ambre.shadedRow(c + 1) === r;
      ag.append(at(view.box('ambre', r * 6 + c, String(c + 1), shaded ? 'shaded' : ''), c + 2, r * 2 + 1));
    });
  }
  ambre.links.forEach((list, r) => list.forEach((b, c) => {
    at(view.chip(ag, b, (s) => s.marks.ambre[r * 6 + c] && s.marks.ambre[r * 6 + 6 + c]), c + 2, r * 2 + 2);
  }));
  az.append(ag);

  // Émeraude: 5 rows, key boxes (gold corner) give the row and column bonuses.
  const ez = view.zone('emeraude', emeraude.scores.join(' '));
  const eg = el('div', 'zbody c-emeraude');
  const isKey = (r, c) => c + 1 <= emeraude.keys[r];
  emeraude.keys.forEach((_, r) => {
    SIX.forEach((c) => eg.append(at(view.box('emeraude', r * 6 + c, String(c + 1), isKey(r, c) ? 'key' : ''), c + 1, r + 1)));
    const b = emeraude.rowBonuses[r];
    if (b) at(view.chip(eg, b, (s) => SIX.every((c) => !isKey(r, c) || s.marks.emeraude[r * 6 + c])), 7, r + 1);
  });
  emeraude.colBonuses.forEach((b, c) => {
    at(view.chip(eg, b, (s) => emeraude.keys.every((_, r) => !isKey(r, c) || s.marks.emeraude[r * 6 + c])), c + 1, 6);
  });
  ez.append(eg);
  band.append(az, ez);
  card.append(band);

  // Saphir: two runs going out from a 7.
  const sz = view.zone('saphir', `${saphir.scores.join(' ')} · +4${'\u00a0'}: ${saphir.extra.join(' ')}`);
  sz.classList.add('line');
  const sg = el('div', 'zbody c-saphir');
  sg.append(at(el('span', 'box on seven', '7'), 7, 1));
  for (let i = 0; i < 12; i++) {
    const col = i < 6 ? 6 - i : i + 2;
    sg.append(at(view.box('saphir', i, ''), col, 1));
    const b = saphir.boxBonuses[i];
    if (b) at(view.chip(sg, b, (s) => s.marks.saphir[i] !== null), col, 2);
  }
  sz.append(sg);
  card.append(sz);

  // Rubis: left to right, skipped boxes are lost; a link bonus between two marked boxes.
  const rz = view.zone('rubis', rubis.scores.join(' '));
  rz.classList.add('line');
  const rg = el('div', 'zbody c-rubis');
  rubis.values.forEach((v, i) => rg.append(at(view.box('rubis', i, String(v)), i + 1, 1)));
  const links = at(el('div', 'links'), '1 / -1', 2);
  rubis.links.forEach(([i, b]) => {
    const c = view.chip(links, b, (s) => s.marks.rubis[i] && s.marks.rubis[i + 1]);
    c.style.left = `${((i + 1) / 12) * 100}%`;
  });
  rg.append(links);
  rz.append(rg);
  card.append(rz);

  // Améthyste: half (with the bonus) or multiplied.
  const mz = view.zone('amethyste', 'moitié + bonus, ou ×');
  mz.classList.add('line');
  const mg = el('div', 'zbody c-amethyste');
  amethyste.multipliers.forEach((k, i) => {
    const b = view.box('amethyste', i, '', i ? '' : 'half');
    b.dataset.label = i ? `×${k}` : '½';
    mg.append(at(b, i + 1, 1));
    const bonus = amethyste.boxBonuses[i];
    if (bonus) at(view.chip(mg, bonus, (s) => s.marks.amethyste.length > i), i + 1, 2);
  });
  mz.append(mg);
  card.append(mz);

  view.paint = ({ marks: m }) => {
    view.boxes.ambre.forEach(([b], i) => paint(b, m.ambre[i], null, `rangée ${Math.floor(i / 6) + 1}, ${(i % 6) + 1}`));
    view.boxes.emeraude.forEach(([b], i) => paint(b, m.emeraude[i], null, `rangée ${Math.floor(i / 6) + 1}, ${(i % 6) + 1}`));
    view.boxes.saphir.forEach(([b], i) => {
      const v = m.saphir[i];
      paint(b, v !== null, v === null ? '' : String(v), `${i < 6 ? 'gauche' : 'droite'} ${(i % 6) + 1}`);
    });
    const last = m.rubis.lastIndexOf(true);
    view.boxes.rubis.forEach(([b], i) => {
      paint(b, m.rubis[i], null, `case ${i + 1}, ${rubis.values[i]}`);
      b.classList.toggle('lost', !m.rubis[i] && i < last);
    });
    view.boxes.amethyste.forEach(([b], i) => {
      const on = i < m.amethyste.length;
      paint(b, on, on ? String(m.amethyste[i]) : b.dataset.label, `case ${i + 1}`);
    });
  };
  return view;
}
