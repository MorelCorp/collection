// Jardinage: draws the sheet's sections as HTML (the garden overview as SVG sized in px).
// `v` is what the page knows: { s, keys (legal targets), fresh (just changed), her (crossed
// this round), sel (the chosen pending item or null), zones (garden targets by zone),
// picks (chosen crops), zone (zoomed zone) }.

import * as L from './logic.js';
import * as D from './data.js';
import { icon } from './art.js';
import {
  BRANCH_NAMES, FRUIT_NAMES, PERENNIAL_NAMES, SHED, apiaryGain, fruitGain, perennialGain, shedPts,
} from './texts.js';

export const COLORS = {
  corn: '#b0730a', beans: '#2f7a45', pumpkins: '#c2540f',
};

const boxKey = (area, row, i) => `${area}:${row}:${i}`;

// ---- Boxes of the sheet --------------------------------------------------------

/** One box: square, or round when it gives something. */
function box(v, key, value, { round = false, mark = 'check', hint = null } = {}) {
  const cls = [
    'box',
    round && 'round',
    value === 1 && 'filled',
    value === -1 && 'crossed',
    v.keys.has(key) && 'target',
    v.fresh.get(key),
    v.her.has(key) && 'her-now',
  ].filter(Boolean).join(' ');
  const inside = value === 1 ? icon(mark) : value === -1 ? icon('cross') : hint ? `<span class="hint-mark">${icon(hint)}</span>` : '';
  return `<span class="${cls}">${inside}</span>`;
}

const cell = (area, row, i, words, inner, extra = '') =>
  `<button type="button" class="cell ${extra}" data-act="box" data-area="${area}" data-row="${row}" data-box="${i}" aria-label="${words}">${inner}</button>`;

export function perennialsView(v) {
  const cols = D.PERENNIAL_IDS.map((id) => {
    const boxes = D.PERENNIALS[id].boxes;
    const cells = boxes.map((_, i) => {
      const [html, words] = perennialGain(id, i);
      const last = i === boxes.length - 1;
      return cell('perennials', id, i, `${PERENNIAL_NAMES[id]}, case ${i + 1}\u00a0: ${words}`,
        box(v, boxKey('perennials', id, i), v.s.perennials[id][i], { round: !!boxes[i] || last, mark: last ? id : 'check' }) +
          `<span class="gain">${html}</span>`);
    });
    return `<div class="col flower-${id}"><div class="col-head">${icon(id)}<span>${PERENNIAL_NAMES[id]}</span></div>${cells.reverse().join('')}</div>`;
  });
  return `<div class="g-perennials">${cols.join('')}</div>`;
}

export function apiaryView(v) {
  const row = (id, data, values) => {
    const cells = data.map((e, i) => {
      const [html, words] = apiaryGain(id, i);
      return cell('apiary', id, i, `${BRANCH_NAMES[id]}, case ${i + 1}\u00a0: ${words}`,
        box(v, boxKey('apiary', id, i), values[i], { round: !!e, mark: id === 'hive' ? 'bee' : 'apiary' }) +
          `<span class="gain">${html}</span>`);
    });
    return `<div class="hrow ${id}"><div class="row-head">${icon(id === 'split' || id === 'hive' ? 'bee' : 'apiary')}<span>${BRANCH_NAMES[id]}</span></div>${cells.join('')}</div>`;
  };
  return `<div class="g-apiary">${row('hive', D.HIVE, v.s.hive)}<p class="fork">La ruche pleine ouvre trois branches</p>
    ${D.BRANCH_IDS.map((id) => row(id, D.BRANCHES[id], v.s.branches[id])).join('')}</div>`;
}

export function fruitView(v) {
  const rows = D.FRUIT_IDS.map((id) => {
    const cells = D.FRUIT[id].harvest.map((h, i) => {
      const [html, words] = fruitGain(id, i);
      return cell('fruit', id, i, `${FRUIT_NAMES[id]}, case ${i + 1}\u00a0: ${words}`,
        box(v, boxKey('fruit', id, i), v.s.fruit[id][i], { round: !!h, mark: h ? id : 'check' }) +
          `<span class="gain">${html}</span>`);
    });
    return `<div class="frow ${id}"><div class="row-head">${icon(id)}<span>${FRUIT_NAMES[id]}</span></div><div class="cells">${cells.join('')}</div></div>`;
  });
  return `<div class="g-fruits">${rows.join('')}</div>`;
}

export function shedView(v) {
  const cards = D.SHED.map((item, row) => {
    const n = v.s.shed[row];
    const [name, effect] = SHED[item.id];
    const done = n === item.boxes;
    const boxes = Array.from({ length: item.boxes }, (_, i) =>
      box(v, boxKey('shed', row, i), n === -1 ? -1 : i < n ? 1 : 0, { round: i === item.boxes - 1, mark: i === item.boxes - 1 ? item.id : 'check' }));
    const target = v.keys.has(boxKey('shed', row, Math.max(n, 0)));
    const cls = [done && 'done', n === -1 && 'gone', target && 'can', v.her.has(`shed:${row}`) && 'her-now',
      v.fresh.get(`shedcard:${row}`)].filter(Boolean).join(' ');
    return `<button type="button" class="card ${cls}" data-act="box" data-area="shed" data-row="${row}" data-box="${Math.max(n, 0)}"
        aria-label="${name}\u00a0: ${effect}, ${shedPts(item)}, ${n === -1 ? 'pris par la voisine' : `${n} case sur ${item.boxes}`}">
      <span class="card-name">${name}</span>
      <span class="card-effect">${effect}</span>
      <span class="card-foot">${n === -1 ? `<span class="box crossed">${icon('cross')}</span><span class="pts">à la voisine</span>` : `<span class="boxes">${boxes.join('')}</span><span class="pts">${shedPts(item)}</span>`}</span>
    </button>`;
  });
  return `<div class="g-shed">${cards.join('')}</div>`;
}

// ---- The garden, all six zones -----------------------------------------------

// Where each pumpkin of the ring sits: two rows of six, the ends of the rows linked by the sides.
const TOP = [[2, 1, 0], [11], [10, 9]]; // columns: zones 1, 2, 3
const BOTTOM = [[3, 4], [5], [6, 7, 8]]; // zones 6, 5, 4
const ZONE_AT = [[1, 2, 3], [6, 5, 4]];

const rectAttr = (x, y, w, h, rx) =>
  `x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${Math.max(0, w).toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" rx="${rx.toFixed(1)}"`;

// A crop as a stack of boxes, filled from the bottom; the last one (top) is round.
function stack(v, area, i, x, bottom, w, h, boxes) {
  const n = (area === 'corn' ? v.s.corn : area === 'beans' ? v.s.beans : v.s.pumpkins)[i];
  const color = COLORS[area];
  let out = '';
  for (let b = 0; b < boxes; b++) {
    const y = bottom - (b + 1) * h;
    const key = boxKey(area, i, b);
    const last = b === boxes - 1;
    const full = n > b;
    const gourd = area === 'pumpkins';
    out += `<rect class="gbox ${v.fresh.get(key) ?? ''}" ${rectAttr(x + 0.5, y + 0.5, w - 1, h - 1.5, last ? Math.min(w, h) / 2 : gourd ? Math.min(w, h) * 0.3 : 2)} fill="${full ? color : gourd ? '#ffdfba' : '#fffaea'}" stroke="${color}" stroke-width="1.2"/>`;
    if (full && last) {
      const size = Math.min(w, h) * 1.15;
      out += icon(area === 'beans' ? 'bean' : area === 'corn' ? 'corn' : 'pumpkin',
        `x="${x + (w - size) / 2}" y="${y + (h - size) / 2 - 0.5}" width="${size}" height="${size}"`);
    } else if (full) {
      out += `<circle cx="${x + w / 2}" cy="${y + h / 2 - 0.3}" r="${Math.min(w, h) * 0.14}" fill="#fff" opacity=".85"/>`;
    }
  }
  if (n === -1) {
    const top = bottom - boxes * h;
    const c = x + w / 2;
    const mid = (top + bottom) / 2;
    const r = Math.min(w, boxes * h) * 0.55 + 2;
    const d = `M${c - r} ${mid - r}L${c + r} ${mid + r}M${c + r} ${mid - r}L${c - r} ${mid + r}`;
    out += `<g class="${v.her.has(`${area}:${i}`) ? 'her-now' : ''} ${v.fresh.get(boxKey(area, i, 0)) ?? ''}">
      <path d="${d}" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none"/>
      <path class="x" d="${d}" stroke="#c4007c" stroke-width="2.6" stroke-linecap="round" fill="none"/></g>`;
  }
  return out;
}

export function gardenOverview(v, W, H) {
  const side = Math.max(19, Math.min(46, W * 0.055));
  const colW = (W - 2 * side) / 3;
  const stripH = H * 0.21;
  const bedH = H / 2 - stripH;
  const harvested = (i) => v.s.pumpkins[i] === D.PUMPKINS[i].boxes;
  const pos = [];
  [TOP, BOTTOM].forEach((strip, row) =>
    strip.forEach((ids, col) =>
      ids.forEach((id, k) => {
        pos[id] = { x: side + colW * (col + (k + 0.5) / ids.length), bottom: row ? H - 3 : stripH - 2 };
      })));
  const bh = Math.min((stripH - 8) / 4, 24);
  const pw = Math.max(8, Math.min(colW * 0.19, bh * 1.9, 44));
  const flowerSize = Math.max(11, Math.min((colW / 3 - pw - 1) / 1.12, stripH * 0.3, 32));

  let zones = '';
  ZONE_AT.forEach((ids, row) =>
    ids.forEach((z, col) => {
      const x = side + colW * col;
      const y = row ? H / 2 : 0;
      const t = v.zones?.get(z);
      const usable = t && (t.canWater || t.canPlant);
      const cls = v.zones ? (usable ? 'zone target' : 'zone dim') : 'zone';
      const bedTop = row ? y : stripH;
      let inner = `<rect class="zone-bg" ${rectAttr(x + 1.5, y + 1.5, colW - 3, H / 2 - 3, 10)}/>`;
      const fs = Math.max(11, Math.min(colW * 0.11, 18));
      const cost = v.zones && usable ? (t.cost ? `−${t.cost} compost` : 'gratuit') : '';
      inner += `<text class="zone-num" x="${x + 7}" y="${bedTop + fs + 1}" font-size="${fs}">${z}</text>`;
      if (cost) inner += `<text class="zone-cost" x="${x + colW - 5}" y="${bedTop + fs + 1}" font-size="${Math.max(11, fs * 0.85)}" text-anchor="end">${cost}</text>`;

      // Corn with its bean beside it, on a line of soil.
      const corns = D.CORN_ZONE.flatMap((cz, i) => (cz === z ? [i] : []));
      const pairW = (colW - 10) / corns.length;
      const cw = Math.min(pairW * 0.52, 30);
      const bw = Math.min(pairW * 0.36, 22);
      const ch = Math.min((bedH - fs - 10) / 4, 36);
      const soil = bedTop + bedH - 4 - Math.max(0, (bedH - fs - 10 - ch * 4) / 2);
      const pad = x + 5 + (colW - 10 - corns.length * pairW) / 2;
      inner += `<line class="soil" x1="${x + 6}" y1="${soil + 1}" x2="${x + colW - 6}" y2="${soil + 1}"/>`;
      corns.forEach((i, k) => {
        const px = pad + pairW * k + (pairW - cw - bw - 1) / 2;
        inner += stack(v, 'corn', i, px, soil, cw, ch, D.CORN_BOXES);
        inner += stack(v, 'beans', i, px + cw + 1, soil, bw, ch, D.BEAN_BOXES);
      });
      (row ? BOTTOM : TOP)[col].forEach((i) => {
        inner += stack(v, 'pumpkins', i, pos[i].x - pw / 2, pos[i].bottom, pw, bh, D.PUMPKINS[i].boxes);
      });
      const what = v.zones ? (usable ? `, ${cost}` : ', impossible') : '';
      zones += `<g class="${cls}" data-act="zone" data-zone="${z}" role="button" aria-label="Zone ${z}${what}">${inner}</g>`;
    }));

  // The vine round the ring, and the flower between neighbouring pumpkins.
  let ring = '';
  D.PUMPKINS.forEach((p, i) => {
    const j = (i + 1) % D.PUMPKINS.length;
    let x = (pos[i].x + pos[j].x) / 2;
    let y = Math.min(pos[i].bottom, pos[j].bottom) - bh * 3;
    if (i === 2 || i === 8) { // the sides of the sheet
      x = i === 2 ? side / 2 : W - side / 2;
      y = H / 2;
      const e = i === 2 ? side + 4 : W - side - 4;
      ring += `<path class="vine" d="M${e} ${stripH - bh}Q${x} ${stripH} ${x} ${y}Q${x} ${H - stripH} ${e} ${H - bh}"/>`;
    }
    const size = i === 2 || i === 8 ? Math.min(side - 3, 34) : flowerSize;
    const lit = harvested(i) && harvested(j);
    ring += `<g class="link ${lit ? 'lit' : ''}"><title>${PERENNIAL_NAMES[p.link]}</title>
      <circle cx="${x}" cy="${y}" r="${size * 0.56}"/>${icon(p.link, `x="${x - size / 2}" y="${y - size / 2}" width="${size}" height="${size}"`)}</g>`;
  });

  return `<svg class="overview" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${zones}${ring}</svg>`;
}

// ---- One zone, up close ------------------------------------------------------

export function zoneView(v, z) {
  const t = v.zones?.get(z);
  const plantable = new Set((t?.plantable ?? []).map((c) => `${c.area}:${c.i}`));
  const crop = (area, i, boxes) => {
    const n = (area === 'corn' ? v.s.corn : area === 'beans' ? v.s.beans : v.s.pumpkins)[i];
    const id = `${area}:${i}`;
    const mark = area === 'beans' ? 'bean' : area === 'corn' ? 'corn' : 'pumpkin';
    const wet = t?.canWater && n > 0 && n < boxes;
    const col = Array.from({ length: boxes }, (_, b) => {
      const last = b === boxes - 1;
      const html = box(v, boxKey(area, i, b), n === -1 ? 0 : n > b ? 1 : 0, { round: last, mark: last ? mark : 'check', hint: last && n !== -1 ? mark : null });
      return wet && b === n ? html.replace('class="box', 'class="box wet') : html;
    }).reverse().join('');
    const cross = n === -1 ? `<span class="bigx ${v.her.has(id) ? 'her-now' : ''}">${icon('cross')}</span>` : '';
    const cls = [area, plantable.has(id) && 'can', v.picks.has(id) && 'picked', n === -1 && 'gone'].filter(Boolean).join(' ');
    const name = area === 'corn' ? 'Maïs' : area === 'beans' ? 'Haricots' : 'Citrouille';
    return `<button type="button" class="crop ${cls}" data-act="crop" data-crop="${id}" aria-pressed="${v.picks.has(id)}"
      aria-label="${name}\u00a0: ${n === -1 ? 'pris par la voisine' : `${n} case sur ${boxes}`}">
      <span class="stack">${col}${cross}</span></button>`;
  };
  const pairs = D.CORN_ZONE.flatMap((cz, i) => (cz === z ? [
    `<div class="plot pair"><div class="crops">${crop('corn', i, D.CORN_BOXES)}${crop('beans', i, D.BEAN_BOXES)}</div>
      <span class="what">${D.CORN_PTS} pts · ${D.BEAN_PTS} pt</span></div>`,
  ] : []));
  const pumpkins = D.PUMPKINS.flatMap((p, i) => {
    if (p.zone !== z) return [];
    const prev = D.PUMPKINS[(i + D.PUMPKINS.length - 1) % D.PUMPKINS.length].link;
    return [`<div class="plot gourd"><div class="crops">${crop('pumpkins', i, p.boxes)}
        <span class="links" title="Avec la citrouille voisine\u00a0: ${PERENNIAL_NAMES[prev]}, ${PERENNIAL_NAMES[p.link]}">${icon(prev)}${icon(p.link)}</span></div>
      <span class="what">${icon('basket')}+${p.goods}</span></div>`];
  });
  return `<div class="zoomed">${(z <= 3 ? [...pumpkins, ...pairs] : [...pairs, ...pumpkins]).join('')}</div>`;
}

// ---- The goods, the market, the compost --------------------------------------

export function goodsSheet(s) {
  const boxes = Array.from({ length: D.GOODS_MAX }, (_, k) => {
    const p = k + 1;
    const star = p % D.STAR_EVERY === 0;
    const crossed = s.goodsX.includes(p);
    const cls = [star && 'starbox', crossed ? 'crossed' : p <= s.goods && 'filled'].filter(Boolean).join(' ');
    return `<span class="g ${cls}">${crossed ? icon('cross') : star ? icon('star') : p}</span>`;
  }).join('');
  const current = D.MARKET.findLast((r) => s.goods >= r.at);
  const rows = D.MARKET.map((r) => {
    const gets = [
      r.perennial && `${r.perennial} vivace${r.perennial > 1 ? 's' : ''}`,
      r.fruit && `${r.fruit} fruit`,
      r.bonus && `${r.bonus} bonus`,
      r.compost && `${r.compost} compost`,
    ].filter(Boolean).join(' + ');
    return `<li class="${r === current ? 'now' : ''}"><b>${r.at}+</b><span>${gets}</span></li>`;
  }).join('');
  return `<p>${icon('basket')} <b>${s.goods}</b> paniers. Une étoile = une action bonus.</p>
    <div class="goods-grid">${boxes}</div>
    <h3>Marché</h3><ul class="market">${rows}</ul>
    <h3>Compost</h3><p>${icon('compost')} <b>${L.compost(s)}</b> en main (${s.compost.got} sur ${D.COMPOST_MAX} au total depuis le début).</p>`;
}
