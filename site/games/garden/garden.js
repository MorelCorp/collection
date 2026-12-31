// Jardinage: page controller. The rules are in logic.js, the drawings in art.js, the words in
// texts.js and the sheet's sections in views.js. Kit reference: docs/new-game.md.

import * as L from './logic.js';
import * as D from './data.js';
import { gameStore } from '../../js/store.js';
import { startShell, trackSession } from '../../js/shell.js';
import { keys } from '../../js/input.js';
import { icon } from './art.js';
import {
  EVENT_NAMES, FRUIT_NAMES, HELP, PERENNIAL_NAMES, BRANCH_NAMES, RONDEL, SHED, apiaryGain, fruitGain,
  EVENT_TEXT, herRondelText, herShort, herTarget, itemLabel, joinList, perennialGain, rank, shedPts,
} from './texts.js';
import { apiaryView, fruitView, gardenOverview, goodsSheet, perennialsView, shedView, zoneView } from './views.js';

const GAME_ID = 'garden';
const TABS = [['jardin', 'Jardin', 'pumpkin'], ['vivaces', 'Vivaces', 'tulip'], ['ruche', 'Ruche', 'bee'],
  ['fruits', 'Fruits', 'apple'], ['cabanon', 'Cabanon', 'shed']];
const AREA_TAB = { perennials: 'vivaces', apiary: 'ruche', fruit: 'fruits', shed: 'cabanon' };
const GARDEN_KINDS = ['garden', 'plantwater', 'plant', 'water', 'plantwaterAny'];
const wide = matchMedia('(min-aspect-ratio: 5/4) and (min-width: 700px) and (min-height: 600px)');

// Saved as tc:game:garden. Bump `version` and add a migration if this shape changes
// (AGENTS.md, "Saves"). Released saves must keep loading forever.
const store = gameStore(GAME_ID, {
  version: 1,
  defaults: () => ({ game: null, undo: [], best: 0, gamesPlayed: 0 }),
  migrations: {},
});

const $ = (id) => document.getElementById(id);

const save = store.load();
let state = L.isValidState(save.game) ? save.game : L.newGame();
// The states to step back through, since the last dice roll.
let undo = state === save.game && Array.isArray(save.undo) && save.undo.every((s) => L.isValidState(s)) ? save.undo : [];

// What the page is showing; none of it is saved.
const ui = { view: 'dice', tab: 'jardin', sel: null, zone: null, picks: new Set(), passer: false, hideFinal: false };
let fresh = new Map(); // boxes that just changed, for the animations

/** Save now. Call after every change: iOS can kill the app at any moment. */
function persist() {
  save.game = state;
  save.undo = undo;
  store.save(save);
}

// On a phone the dice and the sheet are two views (a wide screen shows both).
const viewFor = (s) => (s.phase === 'roll' || s.phase === 'pick' ? 'dice' : 'sheet');
let viewTimer = null;
function show(view) {
  clearTimeout(viewTimer);
  ui.view = view;
}
/** After a move: to the sheet at once, back to the dice once the last tick has been seen. */
function followView() {
  const next = viewFor(state);
  if (next === ui.view || next === 'sheet') return show(next);
  clearTimeout(viewTimer);
  viewTimer = setTimeout(() => { show(next); render(); }, 800);
}

// ---- Reading what can be done ------------------------------------------------

const groupKey = (p) => `${p.k}:${p.row ?? ''}:${p.rondel ? 1 : 0}`;
const gardenZones = (p) => L.targets(state, p.id).filter((z) => z.canWater || z.canPlant);
const actionable = (p) =>
  p.k === 'market' || p.k === 'compostGoods' ||
  (GARDEN_KINDS.includes(p.k) ? gardenZones(p).length > 0 : L.targets(state, p.id).length > 0);

function groups() {
  const map = new Map();
  for (const p of state.pending) {
    const g = map.get(groupKey(p)) ?? { key: groupKey(p), item: p, n: 0 };
    g.n++;
    map.set(g.key, g);
  }
  return [...map.values()];
}

const selected = () => groups().find((g) => g.key === ui.sel)?.item ?? null;

/** The tabs where this item has something to tap. */
function tabsOf(item) {
  if (!item) return [];
  if (GARDEN_KINDS.includes(item.k)) return gardenZones(item).length ? ['jardin'] : [];
  return [...new Set(L.targets(state, item.id).map((t) => AREA_TAB[t.area]).filter(Boolean))];
}

/** Choose a pending item: show where it can go. */
function select(key) {
  ui.sel = key;
  ui.zone = null;
  ui.picks.clear();
  ui.passer = false;
  const item = selected();
  const tabs = tabsOf(item);
  if (tabs.length && !tabs.includes(ui.tab)) ui.tab = tabs[0];
  // The second garden action of a die stays in the zone already paid for.
  if ((item?.k === 'garden' || item?.k === 'plantwater') && state.turn.zone) ui.zone = state.turn.zone;
  // Only one zone possible: open it at once.
  else if (item && GARDEN_KINDS.includes(item.k) && gardenZones(item).length === 1) ui.zone = gardenZones(item)[0].zone;
}

/** Keep the player's choice while it can be used; else the first item that can. */
function keepSelection() {
  const list = groups();
  const kept = list.find((g) => g.key === ui.sel);
  if (kept && (actionable(kept.item) || !list.some((g) => actionable(g.item)))) {
    const tabs = tabsOf(selected());
    if (tabs.length && !tabs.includes(ui.tab)) ui.tab = tabs[0];
    return;
  }
  const next = list.find((g) => actionable(g.item)) ?? list[0];
  select(next?.key ?? null);
}

// ---- Drawing -----------------------------------------------------------------

function view() {
  const item = selected();
  const keys = new Set();
  let zones = null;
  if (item && GARDEN_KINDS.includes(item.k)) zones = new Map(L.targets(state, item.id).map((z) => [z.zone, z]));
  else if (item) L.targets(state, item.id).forEach((t) => keys.add(`${t.area}:${t.row}:${t.box}`));
  const her = new Set();
  for (const { target: t } of state.log) {
    if (!t) continue;
    if (t.area === 'corn' || t.area === 'beans' || t.area === 'pumpkins') her.add(`${t.area}:${t.i}`);
    else if (t.area === 'shed') her.add(`shed:${t.row}`);
    else if (t.area !== 'goods') her.add(`${t.area}:${t.row}:${t.box}`);
  }
  return { s: state, keys, zones, her, fresh, picks: ui.picks };
}

function drawRounds() {
  $('rounds').innerHTML = D.EVENTS.map((e, i) => {
    const n = i + 1;
    const now = n === state.round && state.phase !== 'over';
    const cls = now ? 'now' : n < state.round || state.phase === 'over' ? 'past' : '';
    return `<li class="${cls}" aria-label="Manche ${n}\u00a0: ${EVENT_NAMES[e]}${now ? ', en cours' : ''}">${icon(e)}</li>`;
  }).join('');
}

function drawViews() {
  const todo = viewFor(state);
  $('views').innerHTML = [['dice', 'Dés'], ['sheet', 'Feuille']].map(([id, name]) =>
    `<button type="button" class="${ui.view === id ? 'on' : ''}" data-act="view" data-view="${id}" aria-pressed="${ui.view === id}">
      ${name}${todo === id && ui.view !== id ? '<i class="dot" aria-label="à jouer"></i>' : ''}</button>`).join('');
}

function drawRondel() {
  const pickable = L.pickable(state);
  const tiles = D.RONDEL.map((space, i) => {
    const [short, full] = RONDEL[space.k];
    const dice = state.dice.map((d, k) => ({ ...d, k })).filter((d) => d.space === i);
    const free = state.phase === 'roll' ? [] : dice.filter((d) => !d.by);
    const take = dice.find((d) => pickable.includes(d.k));
    const html = dice.map((d) => {
      const mark = d.by === 'me' ? `<i class="by me">${icon('check')}</i>` : d.by === 'her' ? `<i class="by her-mark">${icon('hat')}</i>` : '';
      return `<span class="die ${d.by ? 'taken' : ''} ${pickable.includes(d.k) ? 'pick' : ''}">${d.v}${mark}</span>`;
    }).join('');
    const label = `${full}${dice.length ? `, dé ${dice.map((d) => `${d.v}${d.by === 'me' ? ' pris par vous' : d.by === 'her' ? ' pris par la voisine' : ''}`).join(', ')}` : ''}${state.pawn === i ? ', pion ici' : ''}`;
    return `<button type="button" class="tile ${state.pawn === i ? 'pawn' : ''} ${take ? 'can' : ''}" data-act="tile" data-space="${i}" aria-label="${label}">
      <span class="dice n${dice.length}">${state.phase === 'roll' ? '' : html}</span>
      ${icon(RONDEL[space.k][3])}<span class="tile-name short">${short}</span><span class="tile-name full">${full}</span>
      <span class="tile-her">${free.length ? `${icon('hat')}<span>${herShort(i, free[0].v)}</span>` : ''}</span>
      ${state.pawn === i ? `<span class="pawn-tag">${state.phase === 'roll' ? 'Départ' : 'Prochain départ'}</span>` : ''}</button>`;
  }).join('');
  const roll = state.phase === 'roll'
    ? `<button type="button" class="btn btn-primary roll" data-act="roll">Lancer les dés</button>`
    : `<p class="event-note"><b>${icon(D.EVENTS[state.round - 1])} Fin de manche\u00a0: ${EVENT_NAMES[D.EVENTS[state.round - 1]].toLowerCase()}</b><span>${EVENT_TEXT[D.EVENTS[state.round - 1]]}</span></p>`;
  $('rondel').innerHTML = tiles + roll;
}

const HINTS = {
  shed: 'Cochez un objet du cabanon.',
  apiary: 'Cochez une case de la ruche.',
  fruit: 'Cochez une case d’un fruit.',
  fruitRow: 'Cochez la case offerte.',
  perennial: 'Cochez une case d’une vivace.',
  perennialRow: 'Cochez la case de cette fleur.',
  apiaryOrFruit: 'Cochez la ruche ou un fruit.',
  bonus: 'Bonus\u00a0: vivace, ruche, fruit ou cabanon.',
  compostGoods: 'Prenez 1 compost et 4 paniers.',
  market: 'Faites votre visite au marché.',
};

function guideText(item) {
  const s = state;
  if (s.phase === 'roll') return `Manche ${s.round}\u00a0: lancez les dés.`;
  if (s.phase === 'pick') {
    return L.pickable(s).length < s.dice.filter((d) => !d.by).length
      ? 'Prenez le plus petit dé restant.' : 'Choisissez un dé sur la rondelle.';
  }
  if (s.phase === 'end') return 'La 8e manche est finie.';
  if (s.phase === 'over') return `Partie terminée\u00a0: ${L.score(s).total} points.`;
  if (!item) return '';
  if (!actionable(item)) return 'Rien de possible ici\u00a0: passez.';
  if (GARDEN_KINDS.includes(item.k)) {
    const verb = item.k === 'plant' ? 'planter' : item.k === 'water' ? 'arroser' : 'planter ou arroser';
    const die = item.k === 'garden' || item.k === 'plantwater' ? `Dé ${s.turn.v}\u00a0: ` : '';
    if (!ui.zone) return `${die}choisissez une zone à ${verb}.`.replace(/^c/, 'C');
    const z = L.targets(s, item.id).find((t) => t.zone === ui.zone);
    if (z?.canPlant) return `Zone ${ui.zone}\u00a0: jusqu’à ${L.maxPlant(s)} cultures${z.canWater ? ', ou arrosez' : ''}.`;
    return z?.canWater ? `Zone ${ui.zone}\u00a0: arrosez.` : `Zone ${ui.zone}\u00a0: rien à faire ici.`;
  }
  return HINTS[item.k];
}

function drawGuide() {
  const item = selected();
  $('guide-text').textContent = guideText(item);
  const buttons = [];
  if (item) {
    if (item.k === 'market' || item.k === 'compostGoods') {
      buttons.push(`<button type="button" class="btn btn-small btn-primary" data-act="resolve">Prendre</button>`);
    }
    if (L.canMulch(state, item.id)) buttons.push(`<button type="button" class="btn btn-small" data-act="mulch">Paillis</button>`);
    buttons.push(`<button type="button" class="btn btn-small ${ui.passer ? 'confirm' : ''}" data-act="skip">${ui.passer ? 'Passer?' : 'Passer'}</button>`);
  }
  $('guide-actions').innerHTML = buttons.join('');

  let chips = groups().map((g) => {
    const [label, art] = itemLabel(g.item);
    return `<button type="button" class="chip ${g.key === ui.sel ? 'on' : ''} ${actionable(g.item) ? '' : 'dead'}" data-act="chip" data-key="${g.key}" aria-pressed="${g.key === ui.sel}">
      ${icon(art)}<span>${label}${g.n > 1 ? ` ×${g.n}` : ''}</span></button>`;
  }).join('');
  if (state.phase === 'end') chips = `<button type="button" class="btn btn-primary wide-btn" data-act="finish">Terminer la partie</button>`;
  if (state.phase === 'over') {
    chips = `<button type="button" class="btn btn-primary wide-btn" data-act="show-final">Voir le score</button>`;
  }
  if (state.phase === 'pick') chips = `<span class="chips-note">Chaque dé donne une action au jardin et une à la rondelle.</span>`;
  $('chips').innerHTML = chips;
  $('extra').innerHTML = L.canShovel(state)
    ? `<button type="button" class="chip shovel" data-act="shovel">${icon('shovel')}<span>Pelle\u00a0: 3 compost<br>→ 1 bonus</span></button>` : '';
}

function drawTabs() {
  const item = selected();
  const dots = new Set(tabsOf(item));
  $('tabs').innerHTML = TABS.map(([id, name, art]) =>
    `<button type="button" class="tab ${id} ${ui.tab === id ? 'on' : ''}" data-act="tab" data-tab="${id}" aria-pressed="${ui.tab === id}">
      ${icon(art)}<span>${name}</span>${dots.has(id) ? '<i class="dot" aria-label="à jouer"></i>' : ''}</button>`).join('');
  for (const [id] of TABS) {
    $(`panel-${id}`).classList.toggle('active', ui.tab === id);
    $(`panel-${id}`).classList.toggle('playable', dots.has(id));
  }
}

function drawGarden(v) {
  const el = $('garden');
  const item = selected();
  if (!ui.zone) {
    el.innerHTML = '';
    if (el.clientWidth > 150 && el.clientHeight > 100) el.innerHTML = gardenOverview(v, el.clientWidth, el.clientHeight);
    return;
  }
  const t = v.zones?.get(ui.zone);
  const buttons = [];
  if (t?.canWater) buttons.push(`<button type="button" class="btn btn-small water" data-act="water">${icon('drop')}Arroser</button>`);
  if (t?.canPlant) {
    buttons.push(`<button type="button" class="btn btn-small btn-primary" data-act="plant" ${ui.picks.size ? '' : 'disabled'}>Planter (${ui.picks.size})</button>`);
  }
  const cost = item && t && (t.canWater || t.canPlant) && t.cost ? `<small>−${t.cost} compost</small>` : '';
  el.innerHTML = `<div class="zone-head">
      <button type="button" class="btn btn-small" data-act="back">‹ Jardin</button>
      <span>Zone ${ui.zone}${cost}</span></div>
    ${zoneView(v, ui.zone)}
    <div class="zone-actions">${buttons.join('')}</div>`;
}

function herMessage() {
  const taken = state.log.map((l) => herTarget(l.target)).filter(Boolean);
  if (taken.length) return `La voisine a pris\u00a0: ${joinList(taken)}.`;
  return state.log.length ? 'La voisine n’a rien pris.' : 'La voisine n’a pas encore joué.';
}

function drawFoot() {
  $('her').innerHTML = `${icon('hat')}<span>${herMessage()}</span>`;
  let next = (Math.floor(state.goods / D.STAR_EVERY) + 1) * D.STAR_EVERY;
  while (state.goodsX.includes(next)) next += D.STAR_EVERY;
  const star = next > D.GOODS_MAX ? 'plus d’étoile' : `étoile à ${next}`;
  $('goods').innerHTML = `${icon('basket')}<span>Paniers ${state.goods}</span><i>·</i><span>${star}</span><i>·</i>${icon('compost')}<span>Compost ${L.compost(state)}</span>`;
}

function drawFinal() {
  const el = $('final');
  el.hidden = state.phase !== 'over' || ui.hideFinal;
  if (el.hidden) return;
  const sc = L.score(state);
  const rows = [['Jardin', sc.garden], ['Vivaces', sc.perennials], ['Ruche', sc.apiary], ['Fruits', sc.fruit], ['Cabanon', sc.shed]];
  el.innerHTML = `<div class="final-card">
    <h2 class="overlay-title">${rank(sc.total)}</h2>
    <dl>${rows.map(([n, p]) => `<div><dt>${n}</dt><dd>${p}</dd></div>`).join('')}
      <div class="total"><dt>Total</dt><dd>${sc.total}</dd></div></dl>
    <p>Record\u00a0: ${save.best} · Parties\u00a0: ${save.gamesPlayed}</p>
    <div class="overlay-actions">
      <button type="button" class="btn btn-primary" data-act="new">Nouvelle partie</button>
      <button type="button" class="btn" data-act="hide-final">Voir la feuille</button>
    </div></div>`;
}

function render() {
  const v = view();
  $('score').textContent = L.score(state).total;
  $('best').textContent = save.best;
  $('undo').disabled = !undo.length || state.phase === 'over';
  document.body.dataset.phase = state.phase;
  document.body.dataset.view = ui.view;
  drawViews();
  drawRounds();
  drawRondel();
  drawGuide();
  drawTabs();
  $('vivaces').innerHTML = perennialsView(v);
  $('ruche').innerHTML = apiaryView(v);
  $('fruits').innerHTML = fruitView(v);
  $('cabanon').innerHTML = shedView(v);
  drawGarden(v);
  drawFoot();
  drawFinal();
}

// ---- Messages ----------------------------------------------------------------

let toastTimer = null;
function toast(text) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), Math.min(7000, 1800 + text.length * 45));
}

function dialog(title, body, actions = `<button type="button" class="btn btn-primary" data-act="close">Fermer</button>`) {
  $('info-title').textContent = title;
  $('info-body').innerHTML = body;
  $('info-actions').innerHTML = actions;
  $('info').showModal();
  $('info').scrollTop = 0; // the focused button at the bottom must not scroll the sheet
}

// ---- Actions -----------------------------------------------------------------

// Every box and crop of the sheet, to animate what changed.
function marks(s) {
  const m = new Map();
  const crops = (area, list) => list.forEach((n, i) => {
    if (n === -1) m.set(`${area}:${i}:0`, -1);
    else for (let b = 0; b < n; b++) m.set(`${area}:${i}:${b}`, 1);
  });
  crops('corn', s.corn);
  crops('beans', s.beans);
  crops('pumpkins', s.pumpkins);
  const rows = (area, o) => Object.entries(o).forEach(([row, cells]) =>
    cells.forEach((v, i) => v && m.set(`${area}:${row}:${i}`, v)));
  rows('perennials', s.perennials);
  rows('apiary', { hive: s.hive, ...s.branches });
  rows('fruit', s.fruit);
  s.shed.forEach((n, row) => {
    if (n === -1) m.set(`shedcard:${row}`, -1);
    for (let b = 0; b < n; b++) m.set(`shed:${row}:${b}`, 1);
  });
  return m;
}

function changes(before, after) {
  const old = marks(before);
  return new Map([...marks(after)].filter(([k, v]) => old.get(k) !== v).map(([k, v]) => [k, v === 1 ? 'pop' : 'cross-in']));
}

// Actions that could not be used any more disappear: say so.
function lostNote(before, after, used) {
  const left = new Set(after.pending.map((p) => p.id));
  const gone = before.pending.filter((p) => p.id !== used && !left.has(p.id));
  const born = after.nextId - before.nextId - after.pending.filter((p) => p.id >= before.nextId).length;
  if (gone.length) return `Plus rien de possible\u00a0: ${joinList(gone.map((p) => itemLabel(p)[0]))} perdu${gone.length > 1 ? 's' : ''}.`;
  return born > 0 ? 'Une action gagnée ne pouvait servir\u00a0: elle est perdue.' : '';
}

/** Move to `next`, remembering where we were unless the dice were rolled. */
function apply(next, { used = null, rolled = false } = {}) {
  if (next === state) return false;
  const before = state;
  if (rolled) undo = [];
  else undo.push(before);
  state = next;
  fresh = changes(before, next);
  ui.passer = false;
  ui.picks.clear();
  if (rolled) ui.sel = null;
  // Stay in the zone only while the chosen item still has something to do there.
  keepSelection();
  const item = selected();
  if (ui.zone && !(item && GARDEN_KINDS.includes(item.k) && gardenZones(item).some((z) => z.zone === ui.zone))) ui.zone = null;
  followView();
  persist();
  render();
  fresh = new Map();
  const lost = lostNote(before, next, used);
  if (lost) toast(lost);
  return true;
}

function roll() {
  apply(L.roll(state), { rolled: true });
}

function undoLast() {
  if (!undo.length || state.phase === 'over') return;
  state = undo.pop();
  fresh = new Map();
  select(null);
  keepSelection();
  show(viewFor(state));
  persist();
  render();
}

function finish() {
  const next = L.finish(state);
  if (next === state) return;
  state = next;
  undo = [];
  save.gamesPlayed += 1;
  save.best = Math.max(save.best, L.score(state).total);
  ui.hideFinal = false;
  persist();
  render();
}

function newGame() {
  state = L.newGame();
  undo = [];
  ui.tab = 'jardin';
  ui.hideFinal = false;
  show('dice');
  select(null);
  persist();
  render();
}

function askNewGame() {
  const started = state.phase !== 'over' && (state.round > 1 || state.phase !== 'roll');
  if (!started) return newGame();
  dialog('Nouvelle partie?', '<p>La partie en cours sera perdue.</p>',
    `<button type="button" class="btn" data-act="close">Continuer</button>
     <button type="button" class="btn btn-primary" data-act="confirm-new">Recommencer</button>`);
}

/** Why a box of the sheet cannot be ticked now. */
function refusal(area, row, i) {
  const cells = area === 'shed' ? null
    : area === 'perennials' ? state.perennials[row] : area === 'fruit' ? state.fruit[row] : row === 'hive' ? state.hive : state.branches[row];
  if (cells) {
    if (cells[i] === 1) return 'Déjà cochée.';
    if (cells[i] === -1) return 'La voisine l’a prise.';
  }
  const item = selected();
  if (!item) return state.phase === 'pick' ? 'Choisissez d’abord un dé.' : state.phase === 'roll' ? 'Lancez d’abord les dés.' : 'Aucune action en cours.';
  if (!tabsOf(item).includes(AREA_TAB[area])) return `L’action «\u00a0${itemLabel(item)[0]}\u00a0» ne va pas ici.`;
  if (area === 'apiary' && row !== 'hive' && state.hive.some((v) => v !== 1)) return 'Remplissez d’abord la ruche.';
  if (cells && cells.slice(0, i).includes(-1)) return 'La voisine a bloqué cette rangée.';
  if (cells && cells.slice(0, i).some((v) => v !== 1)) return 'Cochez d’abord les cases précédentes.';
  return `Pas avec l’action «\u00a0${itemLabel(item)[0]}\u00a0».`;
}

function tapBox(area, row, i) {
  const item = selected();
  if (area === 'shed') row = Number(row);
  if (item && state.phase === 'act') {
    const used = item.id;
    // A card of the shed stands for its next box.
    const t = L.targets(state, item.id).find((x) => x.area === area && x.row === row && x.box === i);
    if (t && apply(L.fill(state, used, t), { used })) return;
  }
  if (area === 'shed') {
    const s = D.SHED[row];
    const [name, effect] = SHED[s.id];
    const n = state.shed[row];
    const why = n === -1 ? 'La voisine l’a pris.' : n === s.boxes ? 'Terminé.' : refusal(area, row, i);
    return toast(`${name} (${shedPts(s)}, ${s.boxes} case${s.boxes > 1 ? 's' : ''})\u00a0: ${effect}. ${why}`);
  }
  const [gain, title] = area === 'perennials' ? [perennialGain(row, i)[1], PERENNIAL_NAMES[row]]
    : area === 'fruit' ? [fruitGain(row, i)[1], FRUIT_NAMES[row]] : [apiaryGain(row, i)[1], BRANCH_NAMES[row]];
  toast(`${title}, case ${i + 1}\u00a0: ${gain}. ${refusal(area, row, i)}`);
}

function tapZone(z) {
  ui.zone = z;
  ui.picks.clear();
  render();
}

function tapCrop(id) {
  const item = selected();
  const [area, n] = id.split(':');
  const i = Number(n);
  const t = item && GARDEN_KINDS.includes(item.k) ? L.targets(state, item.id).find((x) => x.zone === ui.zone) : null;
  if (t?.plantable.some((c) => c.area === area && c.i === i)) {
    if (ui.picks.has(id)) ui.picks.delete(id);
    else if (ui.picks.size < L.maxPlant(state)) ui.picks.add(id);
    else toast(`Au plus ${L.maxPlant(state)} cultures à la fois.`);
    return render();
  }
  const list = area === 'corn' ? state.corn : area === 'beans' ? state.beans : state.pumpkins;
  const total = area === 'corn' ? D.CORN_BOXES : area === 'beans' ? D.BEAN_BOXES : D.PUMPKINS[i].boxes;
  const name = area === 'corn' ? `Maïs (${D.CORN_PTS} pts plein)` : area === 'beans' ? `Haricots (${D.BEAN_PTS} pt plein)`
    : `Citrouille (${D.PUMPKINS[i].goods} paniers à la récolte)`;
  let why;
  if (list[i] === -1) why = 'La voisine l’a prise.';
  else if (list[i] === total) why = 'Récoltée.';
  else if (list[i] > 0) why = 'Plantée\u00a0: arrosez pour la faire pousser.';
  else if (area === 'beans' && state.corn[i] < D.BEAN_NEEDS) {
    why = state.corn[i] === -1 ? 'Son maïs a été pris\u00a0: impossible.' : `Se plante quand son maïs a ${D.BEAN_NEEDS} cases.`;
  } else why = item ? 'Aucune plantation possible avec cette action.' : 'Aucune action au jardin pour l’instant.';
  toast(`${name}. ${why}`);
}

function tapTile(space) {
  const k = L.pickable(state).find((d) => state.dice[d].space === space);
  if (k !== undefined) {
    ui.sel = null;
    return void apply(L.pick(state, k));
  }
  const [, full, gets] = RONDEL[D.RONDEL[space].k];
  dialog(full, `<p><b>Vous\u00a0:</b> ${gets}.</p><p><b>La voisine\u00a0:</b> elle barre ${herRondelText(space)}.</p>
    <p class="muted">Elle prend aussi une culture dans la zone du dé.</p>`);
}

function herDetails() {
  if (!state.log.length) return dialog('La voisine', '<p>Germaine n’a pas encore joué cette manche.</p>');
  const rows = state.log.map((l) => `<li><b>Dé ${l.die}</b> · ${l.act === 'garden' ? 'jardin' : RONDEL[D.RONDEL[l.space].k][1]}\u00a0: ${herTarget(l.target) ?? 'rien'}</li>`).join('');
  dialog('La voisine, cette manche', `<ul>${rows}</ul>`);
}

const ACTIONS = {
  roll,
  undo: undoLast,
  new: askNewGame,
  'confirm-new': () => { $('info').close(); newGame(); },
  close: () => $('info').close(),
  tile: (el) => tapTile(Number(el.dataset.space)),
  chip: (el) => { select(el.dataset.key); show('sheet'); render(); },
  view: (el) => { show(el.dataset.view); render(); },
  tab: (el) => { ui.tab = el.dataset.tab; render(); },
  box: (el) => tapBox(el.dataset.area, el.dataset.row, Number(el.dataset.box)),
  zone: (el) => tapZone(Number(el.dataset.zone)),
  back: () => { ui.zone = null; ui.picks.clear(); render(); },
  crop: (el) => tapCrop(el.dataset.crop),
  water: () => {
    const item = selected();
    apply(L.water(state, item.id, ui.zone), { used: item.id });
  },
  plant: () => {
    const item = selected();
    const crops = [...ui.picks].map((id) => ({ area: id.split(':')[0], i: Number(id.split(':')[1]) }));
    apply(L.plant(state, item.id, ui.zone, crops), { used: item.id });
  },
  resolve: () => {
    const item = selected();
    apply(L.resolve(state, item.id), { used: item.id });
  },
  mulch: () => {
    const item = selected();
    ui.sel = null;
    apply(L.mulch(state, item.id), { used: item.id });
  },
  skip: () => {
    const item = selected();
    if (!ui.passer) {
      ui.passer = true;
      return drawGuide();
    }
    apply(L.skip(state, item.id), { used: item.id });
  },
  shovel: () => {
    ui.sel = 'bonus::0';
    apply(L.shovel(state));
  },
  finish,
  'show-final': () => { ui.hideFinal = false; render(); },
  'hide-final': () => { ui.hideFinal = true; render(); },
  her: herDetails,
  goods: () => dialog('Paniers et marché', goodsSheet(state)),
};

// ---- Input and start ---------------------------------------------------------

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) ACTIONS[el.dataset.act]?.(el);
  else if (e.target === $('info')) $('info').close();
});

keys({
  r: roll,
  u: undoLast,
  d: () => { show(ui.view === 'dice' ? 'sheet' : 'dice'); render(); },
  Escape: () => { if (ui.zone) ACTIONS.back(); },
  ...Object.fromEntries(TABS.map(([id], i) => [String(i + 1), () => { ui.tab = id; show('sheet'); render(); }])),
});

// The garden drawing is sized in px: draw it again when its box changes.
let size = '';
new ResizeObserver(() => {
  const el = $('garden');
  const now = `${el.clientWidth}x${el.clientHeight}`;
  if (now === size) return;
  size = now;
  if (!ui.zone) drawGarden(view());
}).observe($('garden'));
wide.addEventListener('change', render);

keepSelection();
show(viewFor(state));
persist();
render();
trackSession(GAME_ID);
startShell({ help: { title: 'Comment jouer à Jardinage', html: HELP }, beforeReload: persist });
