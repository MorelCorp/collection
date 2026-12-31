// Dés brillants: the save record and its migration (site/games/dice/save.js).
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { STORE, migrateV1 } from '../site/games/dice/save.js';

class MemoryStorage {
  #m = new Map();
  get length() { return this.#m.size; }
  key(i) { return [...this.#m.keys()][i] ?? null; }
  getItem(k) { return this.#m.has(k) ? this.#m.get(k) : null; }
  setItem(k, v) { this.#m.set(k, String(v)); }
  removeItem(k) { this.#m.delete(k); }
  clear() { this.#m.clear(); }
}
globalThis.localStorage = new MemoryStorage();
const S = await import('../site/js/store.js');

beforeEach(() => localStorage.clear());

test('a v1 save is migrated: record and stats are kept, the old sheet’s game is dropped', () => {
  const game = { sheetId: 'joyaux', round: 3, phase: 'active', rerolls: 1, plusOnes: 0, marks: { ambre: [3] } };
  S.gameStore('dice', { version: 1, defaults: {} }).save({ game, best: { joyaux: 123 }, stats: { played: 7 } });
  assert.deepEqual(S.gameStore('dice', STORE).load(), {
    sheet: 'joyaux',
    games: { joyaux: null, cristaux: null, tresors: null },
    best: { joyaux: 123 },
    stats: { played: 7 },
  });
  assert.equal(JSON.parse(localStorage.getItem('tc:game:dice')).v, 2);
});

test('the migration is pure, and a save without a game stays without one', () => {
  const v1 = { game: null, best: {}, stats: { played: 0 } };
  const before = JSON.stringify(v1);
  assert.deepEqual(migrateV1(v1), STORE.defaults());
  assert.equal(JSON.stringify(v1), before);
});

test('defaults have no game at all', () => {
  assert.deepEqual(S.gameStore('dice', STORE).load(), {
    sheet: 'joyaux',
    games: { joyaux: null, cristaux: null, tresors: null },
    best: {},
    stats: { played: 0 },
  });
});
