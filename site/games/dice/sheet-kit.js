// Dés brillants: shared helpers to draw a sheet.

import { ZN } from './adapters.js';

export { ZN };

export const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

const CHIPS = {
  reroll: ['k-reroll', '↻', 'Relance'],
  plus: ['k-plus', '+1', '+1'],
  bijou: ['k-bijou', '◆', 'Bijou'],
  num: ['k-num', '#', 'Chiffre'],
  polish: ['k-polish', '±', 'Polir'],
  any: ['k-any', '?', 'Une case au choix'],
};

export function chipFor(b) {
  const c = el('span', 'chip');
  const known = CHIPS[b.type];
  if (known) {
    c.classList.add(known[0]);
    c.textContent = known[1];
    c.title = known[2];
  } else if (b.type === 'zone') {
    c.classList.add('k-x', 'z-' + b.zone);
    c.textContent = '?';
    c.title = `Bonus ${ZN[b.zone]}`;
  } else if (b.value === null) {
    c.classList.add('k-x', 'z-' + b.zone);
    c.textContent = '✕';
    c.title = `Prochaine case ${ZN[b.zone]}`;
  } else {
    c.classList.add('k-val', 'z-' + b.zone);
    c.textContent = String(b.value);
    c.title = `${b.value} en ${ZN[b.zone]}`;
  }
  return c;
}

/**
 * What a sheet draws into: `boxes[zone][box]` is the list of elements of that box (a map
 * region has several), `chips` the earned marks, `scores` the zone score elements.
 */
export function createView() {
  const view = {
    boxes: {},
    chips: [],
    scores: {},
    box(zone, i, text, cls = '') {
      const b = el('button', 'box ' + cls, text);
      b.type = 'button';
      b.dataset.zone = zone;
      b.dataset.box = i;
      ((view.boxes[zone] ||= [])[i] ||= []).push(b);
      return b;
    },
    zone(zone, scale) {
      const s = el('section', 'zone z-' + zone);
      const h = el('header', 'zhead');
      h.append(el('span', 'zname', ZN[zone]));
      if (scale) h.append(el('span', 'zscale', scale));
      view.scores[zone] = el('span', 'zscore', '0');
      h.append(view.scores[zone]);
      s.append(h);
      return s;
    },
    chip(parent, b, done) {
      const c = chipFor(b);
      view.chips.push({ el: c, done });
      parent.append(c);
      return c;
    },
  };
  return view;
}

/** Put an element at grid column / row (1-based, like CSS). */
export function at(e, column, row) {
  e.style.gridColumn = String(column);
  e.style.gridRow = String(row);
  return e;
}

/** Set the text, the marked look and the label of a box. */
export function paint(b, on, text, label) {
  if (text !== null) b.textContent = text;
  b.classList.toggle('on', !!on);
  b.setAttribute('aria-label', `${ZN[b.dataset.zone]}, ${label}${on ? ', marquée' : ''}`);
}
