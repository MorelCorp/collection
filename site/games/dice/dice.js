// Dés brillants: page controller. Input, drawing of the dice and saving. The rules of each
// sheet are behind an adapter (adapters.js); each sheet draws itself (sheet-*.js).
// Kit reference: docs/new-game.md.

import { ADAPTERS, ZONES, ZN, DN, targetLabel } from './adapters.js';
import { STORE, SHEET_IDS } from './save.js';
import { el } from './sheet-kit.js';
import { CRISTAUX } from './cristaux.js';
import { buildJoyaux } from './sheet-joyaux.js';
import { buildCristaux } from './sheet-cristaux.js';
import { buildTresors } from './sheet-tresors.js';
import { HELP } from './help-text.js';
import { gameStore } from '../../js/store.js';
import { startShell, trackSession } from '../../js/shell.js';
import { keys } from '../../js/input.js';

const GAME_ID = 'dice';
const NEAR = 14; // px: a tap that misses a lit box goes to the closest one within this

const SHEETS = {
  joyaux: { name: 'Joyaux', about: 'La feuille classique', build: buildJoyaux },
  cristaux: {
    name: 'Cristaux', about: 'Changez le chiffre d’un dé', build: buildCristaux,
    multiplier: (box) => CRISTAUX.zones.amethyste.multipliers[box],
  },
  tresors: { name: 'Trésors', about: 'Polissez les dés du plateau', build: buildTresors },
};

// Saved as tc:game:dice (shape and migrations in save.js). Every action is saved.
const store = gameStore(GAME_ID, STORE);

const $ = (id) => document.getElementById(id);

const save = store.load();
save.games = { joyaux: null, cristaux: null, tresors: null, ...save.games };
save.best ||= {};
save.stats ||= { played: 0 };

let id; // current sheet
let rules; // its adapter
let view; // its drawing
let state;
let sel = null; // selected die (index)
let armed = null; // timer of the pending «Confirmer?» of Passer

function startGame() {
  save.stats.played += 1;
  return rules.newGame();
}

function validGame(game) {
  try {
    return rules.isValid(game);
  } catch {
    return false;
  }
}

/** Save now. Call after every action: iOS can kill the app at any moment. */
function persist() {
  save.sheet = id;
  save.games[id] = state;
  if (rules.isOver(state)) save.best[id] = Math.max(save.best[id] ?? 0, rules.score(state).total);
  store.save(save);
}

/** Show a sheet, keeping every other sheet's game as it is. */
function openSheet(next) {
  disarm();
  id = next;
  rules = ADAPTERS[id];
  sel = null;
  shown = null;
  lastTotal = null;
  state = validGame(save.games[id]) ? save.games[id] : startGame();
  document.body.dataset.sheet = id;
  document.body.classList.toggle('v2', rules.passAlways);
  const card = $('card');
  card.textContent = '';
  card.setAttribute('aria-label', `Feuille ${SHEETS[id].name}`);
  view = SHEETS[id].build(card);
  $('sheet-btn').textContent = `${SHEETS[id].name} ▾`;
  const help = document.querySelector('.help-sheet .help-body');
  if (help) help.innerHTML = HELP[id];
  persist();
  render();
}

// ---- Dice ---------------------------------------------------------------------
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

function setPips(die, v) {
  die.dataset.v = v;
  const on = PIPS[v] ?? [];
  die.querySelectorAll('.pip').forEach((p, i) => p.classList.toggle('on', on.includes(i)));
}

function makeDie(tag, d, v) {
  const die = el(tag, 'die d' + d);
  for (let i = 0; i < 9; i++) die.append(el('i', 'pip'));
  setPips(die, v);
  return die;
}

const diceEls = [];
for (let d = 0; d < 6; d++) {
  const die = makeDie('button', d, 1);
  die.type = 'button';
  die.dataset.die = d;
  diceEls.push(die);
  $('dice').append(die);
}

let shown = null; // dice values on screen, to animate rerolls
function renderDice() {
  const phase = state.phase;
  const picking = phase === 'active' || phase === 'tray' || phase === 'plusOne';
  const ghosting = phase === 'active' || (phase === 'bonus' && state.after === 'active');
  diceEls.forEach((die, d) => {
    const v = state.dice[d];
    if (shown && shown[d] !== v) {
      die.classList.remove('roll');
      void die.offsetWidth;
      die.classList.add('roll');
    }
    setPips(die, v);
    const ds = state.diceState[d];
    const targets = picking ? rules.targets(state, d) : [];
    die.classList.toggle('ghost', ghosting && ds !== 'available');
    die.classList.toggle('sel', sel === d);
    die.classList.toggle('can', targets.length > 0 && sel !== d);
    die.classList.toggle('costly', targets.length > 0 && sel !== d && targets.every((t) => t.cost));
    die.classList.toggle('dead', picking && !targets.length);
    die.classList.toggle('intray', rules.trayOutlined(state) && ds === 'tray');
    die.setAttribute('aria-label', `Dé ${DN[d]}, ${v}`);
    die.disabled = !picking;
  });
  shown = state.dice.slice();
}

function mini(d, v) {
  const m = makeDie('span', d, v);
  m.classList.add('mini');
  m.setAttribute('aria-label', `Dé ${DN[d]}, ${v}`);
  return m;
}

function renderStrips() {
  const slots = $('slots');
  slots.textContent = '';
  $('slots-label').textContent = rules.slotsLabel(state);
  for (const s of rules.slots(state)) {
    if (!s) slots.append(el('span', 'mini empty'));
    else if (s.skipped) {
      const skip = el('span', 'mini empty skipped', '×');
      skip.setAttribute('aria-label', 'Passé');
      slots.append(skip);
    } else slots.append(mini(s.die, s.value));
  }
  const tray = $('tray');
  tray.textContent = '';
  const inTray = rules.tray(state);
  for (let i = 0; i < Math.max(3, inTray.length); i++) {
    const d = inTray[i];
    tray.append(d === undefined ? el('span', 'mini empty') : mini(d, state.dice[d]));
  }
  tray.classList.toggle('crowd', inTray.length > 3);
}

// ---- Sheet ------------------------------------------------------------------

/** The marks on offer now: the bonus choices, or those of the selected die. */
function offered() {
  if (state.phase === 'bonus') return rules.bonusTargets(state);
  return sel === null ? [] : rules.targets(state, sel);
}

const targetsAt = (zone, box) => offered().filter((t) => t.zone === zone && t.box === box);

function renderSheet() {
  view.paint(state);
  const legal = new Map(); // "zone:box" -> targets
  for (const t of offered()) {
    const key = t.zone + ':' + t.box;
    legal.set(key, [...(legal.get(key) || []), t]);
  }
  for (const zone of ZONES) {
    view.boxes[zone].forEach((els, i) => {
      const list = legal.get(zone + ':' + i);
      const paid = !!list && list.every((t) => t.cost);
      const cost = list?.find((t) => t.cost)?.cost;
      els.forEach((b) => {
        b.classList.toggle('legal', !!list);
        b.classList.toggle('paid', paid);
        b.classList.toggle('more', !!cost && !paid);
        if (cost) b.dataset.cost = cost.polish ? `±${cost.polish}` : cost.num === 'any' ? '?' : String(cost.num);
        else delete b.dataset.cost;
        b.disabled = !list;
      });
    });
  }
  document.body.classList.toggle('picking', legal.size > 0);
  view.chips.forEach((c) => c.el.classList.toggle('got', !!c.done(state)));
  const sc = rules.score(state);
  for (const z of ZONES) view.scores[z].textContent = sc[z];
}

// ---- Prompt, buttons, overlay ---------------------------------------------------

const anyMove = () => [0, 1, 2, 3, 4, 5].some((d) => rules.targets(state, d).length > 0);

const passPhase = () => state.phase === 'active' || state.phase === 'tray';

function disarm() {
  clearTimeout(armed);
  armed = null;
}

function renderMain() {
  const p = state.phase;
  const main = $('b-main');
  main.classList.toggle('confirm', armed !== null);
  if (p === 'bonus') {
    main.textContent = 'Ignorer';
    main.disabled = false;
  } else if (p === 'plusOne') {
    main.textContent = 'Terminer';
    main.disabled = false;
  } else {
    main.textContent = armed !== null ? 'Confirmer?' : 'Passer';
    main.disabled = !(passPhase() && (rules.passAlways || !anyMove()));
  }
  main.classList.toggle('hot', !main.disabled && !(rules.passAlways && passPhase() && anyMove() && armed === null));
}

function renderControls() {
  const p = state.phase;
  const a = rules.actions(state);
  $('n-reroll').textContent = a.reroll;
  $('n-plus').textContent = a.plus;
  $('b-reroll').disabled = !(p === 'active' && a.reroll > 0);
  $('b-plus').disabled = !(p === 'plusOne' && a.plus > 0);
  $('b-plus').classList.toggle('hot', p === 'plusOne');
  const extra = $('b-extra');
  extra.hidden = !a.extra;
  if (a.extra) {
    $('extra-name').textContent = a.extra.name;
    const held = a.extra.values ? a.extra.values.map((v) => (v === 'any' ? '?' : v)) : [a.extra.held];
    $('extra-held').textContent = held.length ? held.join(' ') : '0';
    extra.classList.toggle('none', !a.extra.held);
    extra.setAttribute('aria-label', `${a.extra.name}${'\u00a0'}: ${held.join(' ') || 0}`);
  }
  renderMain();
  $('prompt').textContent = rules.prompt(state, sel);
}

function renderOverlay() {
  const ov = $('overlay');
  if (!rules.isOver(state)) return (ov.hidden = true);
  const s = rules.score(state);
  const best = save.best[id] ?? s.total;
  const low = Math.max(0, Math.min(...ZONES.map((z) => s[z])));
  $('overlay-title').textContent = 'Partie terminée';
  $('overlay-text').innerHTML =
    '<table class="sum">' +
    ZONES.map((z) => `<tr class="z-${z}"><th>${ZN[z]}</th><td>${s[z]}</td></tr>`).join('') +
    `<tr class="bij"><th>${s.bijouCount}\u00a0◆\u00a0×\u00a0${low}</th><td>${s.bijou}</td></tr>` +
    `<tr class="tot"><th>Total</th><td>${s.total}</td></tr></table>` +
    `<p class="rec">${s.total >= best && s.total > 0 ? 'Nouveau record!' : 'Record\u00a0: ' + best}</p>`;
  $('overlay-actions').innerHTML = '<button class="btn btn-primary" data-act="new" type="button">Nouvelle partie</button>';
  ov.hidden = false;
}

let lastTotal = null;
function render() {
  const s = rules.score(state);
  $('round').textContent = `${state.round}/${rules.rounds}`;
  $('score').textContent = s.total;
  $('best').textContent = Math.max(save.best[id] ?? 0, s.total);
  renderDice();
  renderStrips();
  renderSheet();
  renderControls();
  renderOverlay();
  if (lastTotal !== null && s.total > lastTotal) showGain(s.total - lastTotal);
  lastTotal = s.total;
}

function showGain(n) {
  const add = el('span', 'score-add', `+${n}`);
  add.addEventListener('animationend', () => add.remove());
  $('score-box').append(add);
}

// ---- Actions -----------------------------------------------------------------

function act(next) {
  disarm();
  state = next;
  sel = null;
  persist();
  render();
}

function tapDie(d) {
  disarm();
  const t = rules.targets(state, d);
  if (!t.length) {
    const e = diceEls[d];
    e.classList.remove('shake');
    void e.offsetWidth;
    e.classList.add('shake');
    renderMain();
    return;
  }
  if (sel === d && t.length === 1 && !t[0].cost) return markWith(d, t[0]);
  sel = sel === d ? null : d;
  render();
}

function markWith(d, target) {
  act(state.phase === 'plusOne' ? rules.usePlusOne(state, d, target) : rules.pick(state, d, target));
}

function mark(target) {
  if (state.phase === 'bonus') act(rules.resolveBonus(state, target));
  else markWith(sel, target);
}

function tapBox(zone, box) {
  disarm();
  renderMain();
  const list = targetsAt(zone, box);
  if (!list.length) return;
  // One free mark: at once. Several, or a paid one: the player chooses.
  if (list.length === 1 && !list[0].cost) return mark(list[0]);
  choose(zone, list);
}

function choose(zone, list) {
  const rank = (t) => (t.cost ? (t.cost.polish ?? (t.cost.num === 'any' ? 2 : 1)) : 0);
  const sorted = list.slice().sort((a, b) => rank(a) - rank(b) || (a.mode === 'half' ? -1 : 0) - (b.mode === 'half' ? -1 : 0) || a.value - b.value);
  $('choose-title').textContent = ZN[zone];
  const box = $('choose-list');
  box.textContent = '';
  box.classList.toggle('one', sorted.length < 4);
  for (const t of sorted) {
    let label = targetLabel(t);
    if (zone === 'saphir' && id === 'tresors') label = label.replace(/^Marquer \d/, `Saphir ${Math.floor(t.box / 6) + 1} + Diamant ${(t.box % 6) + 1}`);
    if (t.mode === 'mult') label = label.replace(/^×\u00a0/, `×${SHEETS[id].multiplier(t.box)}\u00a0`);
    const b = el('button', 'btn' + (t.cost ? ' costs' : ''), label);
    b.type = 'button';
    b.addEventListener('click', () => {
      $('choose').close();
      mark(t);
    });
    box.append(b);
  }
  $('choose').showModal();
}

/** A tap on the sheet: the box under it, else the closest lit box nearby. */
function tapSheet(e) {
  let b = e.target.closest('.box.legal');
  if (!b) {
    let best = NEAR;
    for (const c of $('card').querySelectorAll('.box.legal')) {
      const r = c.getBoundingClientRect();
      const d = Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom));
      if (d <= best) {
        best = d;
        b = c;
      }
    }
  }
  if (b) tapBox(b.dataset.zone, Number(b.dataset.box));
}

function reroll() {
  if (state.phase === 'active' && rules.actions(state).reroll > 0) act(rules.reroll(state));
}

function mainButton() {
  if (state.phase === 'bonus') return act(rules.skipBonus(state));
  if (state.phase === 'plusOne') return act(rules.pass(state));
  if (!passPhase()) return;
  const marked = anyMove();
  if (marked && !rules.passAlways) return;
  // A pass that would give up a mark needs a second tap.
  if (marked && armed === null) {
    armed = setTimeout(() => {
      armed = null;
      renderMain();
    }, 3000);
    return renderMain();
  }
  act(rules.pass(state));
}

function newGame(ask = true) {
  disarm();
  const started = state.round > 1 || state.slots.length > 0;
  if (ask && started && !rules.isOver(state) && !confirm('Commencer une nouvelle partie? Celle-ci sera perdue.')) return;
  state = startGame();
  sel = null;
  shown = null;
  lastTotal = null;
  persist();
  render();
}

function openPicker() {
  disarm();
  renderMain();
  const list = $('sheet-list');
  list.textContent = '';
  for (const sheetId of SHEET_IDS) {
    const b = el('button', 'btn sheet-choice');
    b.type = 'button';
    b.dataset.sheet = sheetId;
    if (sheetId === id) b.setAttribute('aria-current', 'true');
    b.append(
      el('span', 'sc-name', SHEETS[sheetId].name),
      el('span', 'sc-about', SHEETS[sheetId].about),
      el('span', 'sc-best', `Record\u00a0: ${save.best[sheetId] ?? 0}`),
    );
    b.addEventListener('click', () => {
      $('sheets-dialog').close();
      if (sheetId !== id) openSheet(sheetId);
    });
    list.append(b);
  }
  $('sheets-dialog').showModal();
}

// ---- Input -------------------------------------------------------------------

$('dice').addEventListener('click', (e) => {
  const b = e.target.closest('.die');
  if (b) tapDie(Number(b.dataset.die));
});
$('card').addEventListener('click', tapSheet);
$('b-reroll').addEventListener('click', reroll);
$('b-main').addEventListener('click', mainButton);
$('b-extra').addEventListener('click', () => {
  disarm();
  renderMain();
  const a = rules.actions(state).extra;
  $('prompt').textContent = a.key === 'num'
    ? 'Chiffre\u00a0: choisissez un dé, puis une case pointillée.'
    : 'Polir\u00a0: choisissez un dé du plateau, puis une case pointillée.';
});
$('new').addEventListener('click', () => newGame());
$('sheet-btn').addEventListener('click', openPicker);
for (const d of [$('sheets-dialog'), $('choose')]) {
  d.addEventListener('click', (e) => {
    if (e.target === d || e.target.closest('[data-close]')) d.close();
  });
}
$('overlay-actions').addEventListener('click', (e) => {
  if (e.target.closest('button')?.dataset.act === 'new') newGame(false);
});
keys({
  1: () => tapDie(0), 2: () => tapDie(1), 3: () => tapDie(2),
  4: () => tapDie(3), 5: () => tapDie(4), 6: () => tapDie(5),
  r: reroll,
  p: mainButton,
  Escape: () => {
    disarm();
    sel = null;
    render();
  },
});

// ---- Start -------------------------------------------------------------------

openSheet(SHEET_IDS.includes(save.sheet) ? save.sheet : 'joyaux');
trackSession(GAME_ID);
startShell({
  help: { title: 'Comment jouer à Dés brillants', html: HELP[id] },
  beforeReload: persist,
});
