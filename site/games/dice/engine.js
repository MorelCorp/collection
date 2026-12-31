// Dés brillants: flow of the three sheets (DOM-free, no storage).
// The spec is docs/dice-sheets.md; the sheets' data and zone rules are in joyaux.js,
// cristaux.js and tresors.js.
//
// State is one plain JSON object. Every public function returns a NEW state (the input is
// never mutated) and throws on an illegal action.
//
// Flow (state.phase):
//   'active'  take a die into the next slot (pick), reroll, or pass (the slot stays null).
//             After pick 3, or with no die left, every die not in a slot goes to the tray.
//   'bonus'   a choice waits in state.pending[0] (resolveBonus / skipBonus).
//   'plusOne' window to spend «+1» (usePlusOne) or close it (pass), after the active turn
//             (stage 'turn') and after the tray turn (stage 'end'), every round.
//   'tray'    solo tray turn: three lowest dice in the tray, three in imaginary slots.
//   'over'    after round 6.
// state.after says where the flow goes once state.pending is empty. Dice are rolled as soon
// as a roll is due (after the choices of the pick that precedes it), so a reload never
// rerolls; hence the optional rng of most functions.

import { JOYAUX } from './joyaux.js';
import { CRISTAUX } from './cristaux.js';
import { TRESORS } from './tresors.js';

export const SHEETS = { joyaux: JOYAUX, cristaux: CRISTAUX, tresors: TRESORS };
export const ZONES = ['rubis', 'saphir', 'emeraude', 'ambre', 'amethyste'];
// Die index -> colour. Die 5 is the Diamant (wild).
export const DICE = ['rubis', 'saphir', 'emeraude', 'ambre', 'amethyste', 'diamant'];
export const SAPHIR_DIE = 1;
export const DIAMANT = 5;
export const PICKS_PER_TURN = 3;
export const TRAY_SIZE = 3;

const PHASES = ['active', 'bonus', 'plusOne', 'tray', 'over'];
const AFTER = [null, 'active', 'roll', 'window', 'window:turn', 'window:end'];

const clone = (s) => JSON.parse(JSON.stringify(s));
const sheetOf = (s) => SHEETS[s.sheetId];
const roll = (rng) => 1 + Math.floor(rng() * 6);

// ---------------------------------------------------------------- actions

const usedCount = (s, key) => (key === 'num' ? s.used.num.length : s.used[key]);
const held = (s, key) => s.got[key] - usedCount(s, key);

// The values of the «Chiffre» actions held, in the order earned.
const heldNums = (s) => sheetOf(s).nums.slice(0, s.got.num).filter((_, i) => !s.used.num.includes(i));

function pay(s, cost) {
  if (!cost) return;
  if (cost.polish) s.used.polish += cost.polish;
  else s.used.num.push(sheetOf(s).nums.findIndex((v, i) => v === cost.num && i < s.got.num && !s.used.num.includes(i)));
}

export function actions(s) {
  return Object.entries(sheetOf(s).tracks).map(([key, t]) => ({
    key,
    held: held(s, key),
    cap: t.cap,
    got: s.got[key],
    ...(key === 'num' ? { values: heldNums(s) } : {}),
  }));
}

// ---------------------------------------------------------------- bonuses

// 'write' fills a set box: no choice, but it waits its turn in the queue.
const isQueued = (b) => ['zone', 'any', 'extra', 'write'].includes(b.type);

// Applies a bonus at once, or queues it when it marks a box.
function earn(s, b) {
  if (isQueued(b)) s.pending.push(clone(b));
  else if (b.type === 'bijou') s.bijou += 1;
  else {
    const track = sheetOf(s).tracks[b.type];
    if (s.got[b.type] >= track.cap) return; // extra ones are lost
    s.got[b.type] += 1;
    if (s.got[b.type] === track.cap && track.milestone) earn(s, track.milestone);
  }
}

function applyMark(s, t, ctx) {
  sheetOf(s).zones[t.zone].mark(s.marks[t.zone], t, ctx).forEach((b) => earn(s, b));
}

const zoneChoices = (s, zone) => sheetOf(s).zones[zone]
  .bonus(s.marks[zone], s.dice[DIAMANT])
  .map((t) => ({ zone, ...t }));

function choicesFor(s, b) {
  if (b.type === 'any') return ZONES.flatMap((z) => zoneChoices(s, z));
  const list = zoneChoices(s, b.zone);
  return b.type === 'extra' ? list.filter((t) => t.value === b.value) : list;
}

// Applies forced marks and drops the choices nothing can answer, then waits in 'bonus' or
// goes on to `next`.
function settle(s, next, rng) {
  while (s.pending.length) {
    const b = s.pending[0];
    if (b.type !== 'write' && choicesFor(s, b).length) break;
    s.pending.shift();
    const t = b.type === 'write' && sheetOf(s).zones[b.zone].write(s.marks[b.zone], b.value);
    if (t) applyMark(s, { zone: b.zone, ...t }, { bonus: true, groupFaces: [] });
  }
  if (s.pending.length) {
    s.phase = 'bonus';
    s.after = next;
    return s;
  }
  s.after = null;
  return enter(s, next, rng);
}

// ---------------------------------------------------------------- flow

function enter(s, next, rng) {
  if (next === 'active') {
    s.phase = 'active';
  } else if (next === 'roll') {
    s.dice = s.dice.map((v, i) => (s.diceState[i] === 'available' ? roll(rng) : v));
    s.phase = 'active';
  } else if (next === 'window:turn' || next === 'window:end') {
    s.stage = next === 'window:turn' ? 'turn' : 'end';
    s.plusUsed = [];
    return enter(s, 'window', rng);
  } else if (next === 'window') {
    if (held(s, 'plus') > 0) s.phase = 'plusOne';
    else return closeWindow(s, rng);
  } else if (next === 'tray') {
    s.stage = null;
    s.dice = s.dice.map(() => roll(rng));
    const order = s.dice.map((_, i) => i).sort((a, b) => s.dice[a] - s.dice[b] || a - b);
    s.slots = order.slice(TRAY_SIZE); // imaginary slots 1-3, ascending
    s.diceState = s.dice.map((_, i) => (s.slots.includes(i) ? 'slot' : 'tray'));
    s.phase = 'tray';
  } else if (next === 'roundEnd') {
    s.stage = null;
    if (s.round >= sheetOf(s).rounds) s.phase = 'over';
    else return startRound(s, rng);
  }
  return s;
}

function closeWindow(s, rng) {
  return enter(s, s.stage === 'turn' ? 'tray' : 'roundEnd', rng);
}

function startRound(s, rng) {
  s.round += 1;
  s.slots = [];
  s.plusUsed = [];
  s.stage = null;
  s.dice = s.dice.map(() => roll(rng));
  s.diceState = s.dice.map(() => 'available');
  const b = sheetOf(s).roundBonuses[s.round];
  if (b) earn(s, b);
  return settle(s, 'active', rng);
}

export function newGame(sheetId, rng = Math.random) {
  const sh = SHEETS[sheetId];
  if (!sh) throw new Error('unknown sheet ' + sheetId);
  const keys = Object.keys(sh.tracks);
  return startRound({
    sheetId,
    round: 0,
    phase: 'active',
    after: null,
    stage: null,
    dice: [1, 1, 1, 1, 1, 1],
    diceState: Array(6).fill('available'),
    slots: [],
    plusUsed: [],
    marks: Object.fromEntries(ZONES.map((z) => [z, sh.zones[z].empty()])),
    got: Object.fromEntries(keys.map((k) => [k, 0])),
    used: Object.fromEntries(keys.map((k) => [k, k === 'num' ? [] : 0])),
    bijou: 0,
    pending: [],
  }, rng);
}

// ---------------------------------------------------------------- die targets

// Where the die lies: its slot number (1-3), 0 in the tray, and the other dice of its group.
function place(s, die) {
  const state = s.diceState[die];
  const inTray = state === 'tray';
  const slot = inTray ? 0 : (state === 'slot' ? s.slots.indexOf(die) : s.slots.length) + 1;
  const group = s.diceState
    .map((_, i) => i)
    .filter((i) => i !== die && s.diceState[i] === (inTray ? 'tray' : 'slot'));
  return { die, slot, groupFaces: group.map((i) => s.dice[i]) };
}

// The ways to read the dice for `zone` with this die: free first, then by rising cost.
function readings(s, die, zone) {
  const sh = sheetOf(s);
  const out = [{ faces: s.dice, rank: 0 }];
  const withFace = (faces, i, v) => faces.map((f, k) => (k === i ? v : f));
  if (sh.tracks.num) {
    const nums = heldNums(s);
    for (let v = 1; v <= 6; v++) {
      const num = nums.includes(v) ? v : nums.includes('any') ? 'any' : null;
      if (v !== s.dice[die] && num !== null) out.push({ faces: withFace(s.dice, die, v), cost: { num }, rank: num === 'any' ? 2 : 1 });
    }
  }
  if (sh.tracks.polish) {
    // Only dice lying in the tray can be polished; Saphir reads the saphir and the diamant.
    const free = (zone === 'saphir' ? [SAPHIR_DIE, DIAMANT] : [die]).filter((i) => s.diceState[i] === 'tray');
    let combos = [s.dice];
    for (const i of free) combos = combos.flatMap((f) => [1, 2, 3, 4, 5, 6].map((v) => withFace(f, i, v)));
    for (const faces of combos) {
      const n = faces.reduce((t, v, i) => t + Math.abs(v - s.dice[i]), 0);
      if (n > 0 && n <= held(s, 'polish')) out.push({ faces, cost: { polish: n }, rank: n });
    }
  }
  return out.sort((a, b) => a.rank - b.rank);
}

const keyOf = (t) => `${t.zone}:${t.box}:${t.value}:${t.mode || ''}`;

// Every mark this die could make where it lies, whatever the phase.
function rawTargets(s, die) {
  const zones = die === DIAMANT ? ZONES : [DICE[die]];
  const found = new Map();
  for (const zone of zones) {
    for (const r of readings(s, die, zone)) {
      const list = sheetOf(s).zones[zone].targets(s.marks[zone], { ...place(s, die), faces: r.faces });
      for (const t of list) {
        const target = { zone, ...t, ...(r.cost ? { cost: r.cost } : {}) };
        if (!found.has(keyOf(target))) found.set(keyOf(target), target);
      }
    }
  }
  return [...found.values()];
}

// Legal marks with that die right now: [{ zone, box, value, mode?, cost? }].
export function targets(s, die) {
  if (!Number.isInteger(die) || die < 0 || die > 5) return [];
  const state = s.diceState[die];
  if (s.phase === 'active') return state === 'available' ? rawTargets(s, die) : [];
  if (s.phase === 'plusOne') return s.plusUsed.includes(die) ? [] : rawTargets(s, die);
  if (s.phase === 'tray') {
    // An imaginary slot die only when no tray die can be marked for free.
    if (state !== 'tray' && s.diceState.some((d, i) => d === 'tray' && rawTargets(s, i).some((t) => !t.cost))) return [];
    return rawTargets(s, die);
  }
  return [];
}

// ---------------------------------------------------------------- public API

function findTarget(list, t) {
  const found = t && list.find((x) => keyOf(x) === keyOf(t));
  if (!found) throw new Error('illegal target');
  return found;
}

// Takes a die and marks it: during the active turn (slot) or on the tray turn.
export function pick(state, die, target, rng = Math.random) {
  const s = clone(state);
  if (s.phase !== 'active' && s.phase !== 'tray') throw new Error('cannot pick in phase ' + s.phase);
  const t = findTarget(targets(s, die), target);
  pay(s, t.cost);
  applyMark(s, t, place(s, die));
  if (s.phase === 'tray') return settle(s, 'window:end', rng); // the die keeps its place
  const taken = s.dice[die];
  s.diceState[die] = 'slot';
  s.slots.push(die);
  s.dice.forEach((v, i) => { if (s.diceState[i] === 'available' && v < taken) s.diceState[i] = 'tray'; });
  return afterPick(s, rng);
}

function afterPick(s, rng) {
  if (s.slots.length < PICKS_PER_TURN && s.diceState.includes('available')) return settle(s, 'roll', rng);
  s.diceState = s.diceState.map((d) => (d === 'slot' ? d : 'tray'));
  return settle(s, 'window:turn', rng);
}

// Rerolls every die still available (active turn only).
export function reroll(state, rng = Math.random) {
  const s = clone(state);
  if (s.phase !== 'active') throw new Error('cannot reroll in phase ' + s.phase);
  if (held(s, 'reroll') < 1) throw new Error('no reroll left');
  s.used.reroll += 1;
  return enter(s, 'roll', rng);
}

// Spends one «+1»: mark again with any of the 6 dice, where it lies.
export function usePlusOne(state, die, target, rng = Math.random) {
  const s = clone(state);
  if (s.phase !== 'plusOne') throw new Error('cannot use +1 in phase ' + s.phase);
  if (held(s, 'plus') < 1) throw new Error('no +1 left');
  const t = findTarget(targets(s, die), target);
  s.used.plus += 1;
  s.plusUsed.push(die);
  pay(s, t.cost);
  applyMark(s, t, place(s, die));
  return settle(s, 'window', rng);
}

// Skips the pick (the slot stays empty), the tray turn or the +1 window. Always allowed,
// except to pick nothing while a die can be marked on a `mustPick` sheet.
export function pass(state, rng = Math.random) {
  const s = clone(state);
  if (sheetOf(s).mustPick && s.phase !== 'plusOne' && s.dice.some((_, d) => targets(s, d).length)) {
    throw new Error('a die can be marked: pick one');
  }
  if (s.phase === 'active') {
    s.slots.push(null);
    return afterPick(s, rng);
  }
  if (s.phase === 'tray') return settle(s, 'window:end', rng);
  if (s.phase === 'plusOne') return closeWindow(s, rng);
  throw new Error('cannot pass in phase ' + s.phase);
}

// Choices for the bonus at the head of the queue ([] when none).
export function bonusTargets(s) {
  return s.phase === 'bonus' && s.pending.length ? choicesFor(s, s.pending[0]) : [];
}

export function resolveBonus(state, target, rng = Math.random) {
  const s = clone(state);
  if (s.phase !== 'bonus') throw new Error('no bonus to resolve');
  const t = findTarget(bonusTargets(s), target);
  s.pending.shift();
  applyMark(s, t, { bonus: true, groupFaces: [] });
  return settle(s, s.after, rng);
}

export function skipBonus(state, rng = Math.random) {
  const s = clone(state);
  if (s.phase !== 'bonus') throw new Error('no bonus to skip');
  s.pending.shift();
  return settle(s, s.after, rng);
}

export const isOver = (s) => s.phase === 'over';

export function score(s) {
  const zones = Object.fromEntries(ZONES.map((z) => [z, sheetOf(s).zones[z].score(s.marks[z])]));
  const values = Object.values(zones);
  const bijou = s.bijou * Math.max(0, Math.min(...values));
  return { ...zones, bijouCount: s.bijou, bijou, total: values.reduce((t, v) => t + v, bijou) };
}

export function isValidState(s) {
  if (!s || typeof s !== 'object' || !Object.hasOwn(SHEETS, s.sheetId)) return false;
  const sh = SHEETS[s.sheetId];
  const isArr = (a, n) => Array.isArray(a) && (n === undefined || a.length === n);
  const int = (x, lo, hi) => Number.isInteger(x) && x >= lo && x <= hi;
  const distinct = (a) => new Set(a).size === a.length;
  if (!int(s.round, 1, sh.rounds) || !PHASES.includes(s.phase)) return false;
  if (!AFTER.includes(s.after) || ![null, 'turn', 'end'].includes(s.stage)) return false;
  if (!isArr(s.dice, 6) || !s.dice.every((v) => int(v, 1, 6))) return false;
  if (!isArr(s.diceState, 6) || !s.diceState.every((d) => ['available', 'slot', 'tray'].includes(d))) return false;
  if (!isArr(s.slots) || s.slots.length > PICKS_PER_TURN) return false;
  const taken = s.slots.filter((d) => d !== null);
  if (!taken.every((d) => int(d, 0, 5)) || !distinct(taken)) return false;
  if (!isArr(s.plusUsed) || !s.plusUsed.every((d) => int(d, 0, 5)) || !distinct(s.plusUsed)) return false;
  if (!s.got || !s.used) return false;
  for (const [key, track] of Object.entries(sh.tracks)) {
    if (!int(s.got[key], 0, track.cap)) return false;
    const u = s.used[key];
    if (key === 'num') {
      if (!isArr(u) || !u.every((i) => int(i, 0, s.got.num - 1)) || !distinct(u)) return false;
    } else if (!int(u, 0, s.got[key])) return false;
  }
  if (!int(s.bijou, 0, 99) || !isArr(s.pending)) return false;
  const bonusOk = (b) => !!b && (b.type === 'any' || (ZONES.includes(b.zone) && (b.type === 'zone' || (b.type === 'extra' && int(b.value, 1, 6))
    || (b.type === 'write' && !!sh.zones[b.zone].write && (b.value === null || int(b.value, 1, 6))))));
  if (!s.pending.every(bonusOk)) return false;
  if (s.phase === 'bonus' && (!s.pending.length || !s.after)) return false;
  return !!s.marks && ZONES.every((z) => sh.zones[z].valid(s.marks[z]));
}
