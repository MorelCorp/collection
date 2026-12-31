// Dés brillants: the shape of the saved record (DOM-free). Used by dice.js with
// gameStore('dice', STORE). Bump `version` and add a migration if the shape changes.
//
// v2: { sheet, games: { joyaux, cristaux, tresors } (null = never opened),
//       best: { <sheet>: n }, stats: { played } }
// v1: { game, best, stats } (Joyaux only, on an older sheet with other numbers and rules: its
// game in progress cannot go on and is dropped; record and stats are kept).

export const SHEET_IDS = ['joyaux', 'cristaux', 'tresors'];

const noGames = () => ({ joyaux: null, cristaux: null, tresors: null });

export function migrateV1(data) {
  return { sheet: 'joyaux', games: noGames(), best: data?.best ?? {}, stats: data?.stats ?? { played: 0 } };
}

export const STORE = {
  version: 2,
  defaults: () => ({ sheet: 'joyaux', games: noGames(), best: {}, stats: { played: 0 } }),
  migrations: { 1: migrateV1 },
};
