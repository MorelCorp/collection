// Dés brillants: one adapter per sheet between the rules (engine.js) and the page, so that
// dice.js never branches on the sheet. DOM-free.

import * as E from './engine.js';

const NB = '\u00a0';
export const ZONES = E.ZONES;
export const ZN = { rubis: 'Rubis', saphir: 'Saphir', emeraude: 'Émeraude', ambre: 'Ambre', amethyste: 'Améthyste' };
export const DN = ['Rubis', 'Saphir', 'Émeraude', 'Ambre', 'Améthyste', 'Diamant'];

const trayOf = (s) => s.diceState.map((d, i) => (d === 'tray' ? i : null)).filter((i) => i !== null);

const ACTION_NAME = { num: 'Chiffre', polish: 'Polir' };

/** The imaginary player's dice are in the slots (tray turn and after it). */
const imaginary = (s) => s.phase === 'tray' || s.phase === 'over' || s.stage === 'end'
  || (s.phase === 'bonus' && s.after === 'window:end');

function engineAdapter(id) {
  const extraKey = { cristaux: 'num', tresors: 'polish' }[id]; // Joyaux has none
  return {
    id,
    isOver: E.isOver,
    score: E.score,
    bonusTargets: E.bonusTargets,
    pick: E.pick,
    usePlusOne: E.usePlusOne,
    reroll: E.reroll,
    pass: E.pass,
    resolveBonus: E.resolveBonus,
    skipBonus: E.skipBonus,
    newGame: (rng) => E.newGame(id, rng),
    isValid: (s) => s?.sheetId === id && E.isValidState(s),
    rounds: E.SHEETS[id].rounds,
    targets: E.targets,
    /** Joyaux: passing is only possible when no die can be marked (so it needs no confirm). */
    passAlways: !E.SHEETS[id].mustPick,
    actions(s) {
      const all = Object.fromEntries(E.actions(s).map((a) => [a.key, a]));
      const x = all[extraKey];
      return {
        reroll: all.reroll.held,
        plus: all.plus.held,
        extra: x ? { key: extraKey, name: ACTION_NAME[extraKey], held: x.held, values: x.values } : null,
      };
    },
    slots: (s) => [0, 1, 2].map((i) => {
      const d = s.slots[i];
      if (d === undefined) return null;
      return d === null ? { skipped: true } : { die: d, value: s.dice[d] };
    }),
    slotsLabel: (s) => (imaginary(s) ? 'Autres' : 'Choix'),
    tray: trayOf,
    trayOutlined: (s) => s.phase === 'tray' || s.phase === 'plusOne',
    prompt(s, sel) {
      const name = extraKey === 'num' ? 'un Chiffre' : 'Polir';
      const all = [0, 1, 2, 3, 4, 5].map((d) => E.targets(s, d));
      if (sel !== null && all[sel]?.length) {
        const paid = all[sel].some((t) => t.cost);
        if (all[sel].every((t) => t.cost)) return `Ce dé ne se marque qu’avec ${name}${NB}: cases pointillées.`;
        return paid ? `Case allumée. Pointillée ou à point doré${NB}: avec ${name}.` : 'Touchez une case allumée.';
      }
      const none = all.every((t) => !t.length);
      const free = all.some((t) => t.some((x) => !x.cost));
      switch (s.phase) {
        case 'active':
          if (none) return 'Aucun dé ne convient. Touchez Passer.';
          return free ? 'Choisissez un dé, puis une case.' : `Rien sans ${name}${NB}: touchez un dé, ou Passer.`;
        case 'tray':
          if (none) return 'Rien à marquer. Touchez Passer.';
          if (s.slots.some((d) => all[d].length)) return `Plateau bloqué${NB}: un dé «${NB}Autres${NB}» est permis.`;
          return free ? 'Choisissez un dé du plateau.' : `Plateau${NB}: rien sans ${name}. Ou Passer.`;
        case 'plusOne':
          return none ? '+1\u00a0: aucune case possible. Touchez Terminer.' : '+1\u00a0: un dé, puis une case. Ou Terminer.';
        case 'bonus': {
          const b = s.pending[0];
          if (b.type === 'extra') return `Encore une case ${b.value} en ${ZN[b.zone]}, ou Ignorer.`;
          if (b.type === 'zone') return `Bonus ${ZN[b.zone]}${NB}: une case${extraKey ? ', avec la valeur voulue' : ' au choix'}.`;
          if (!extraKey) return `Bonus de la manche 4${NB}: une case X ou un 6 (Ambre, Améthyste).`;
          const round4 = s.round === 4 && s.after === 'active' && !s.slots.length;
          return `${round4 ? 'Bonus de la manche 4' : 'Bonus libre'}${NB}: une case de n’importe quelle zone.`;
        }
        default:
          return '';
      }
    },
  };
}

export const ADAPTERS = { joyaux: engineAdapter('joyaux'), cristaux: engineAdapter('cristaux'), tresors: engineAdapter('tresors') };

/** The label of one choice, when a box offers several (or a paid one). */
export function targetLabel(t) {
  let text;
  if (t.mode === 'mult') text = `×${NB}= ${t.value}`;
  else if (t.mode === 'half') text = t.box ? `${t.value} + bonus` : `Moitié = ${t.value}`;
  else text = `Marquer ${t.value}`;
  if (t.cost?.polish) text += ` · Polir ${t.cost.polish}`;
  else if (t.cost) text += t.cost.num === 'any' ? ' · Chiffre libre' : ` · Chiffre ${t.cost.num}`;
  return text;
}
