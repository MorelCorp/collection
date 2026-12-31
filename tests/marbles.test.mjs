// Billes: rules (site/games/marbles/logic.js). Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../site/games/marbles/logic.js';

const UP = Math.PI / 2;

/** Seeded generator, so random boards are the same on every run. */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A state with the given items: [[row, col, value, kind = 'block'], ...]. */
function board(items = [], extra = {}) {
  const grid = Array.from({ length: L.ROWS }, () => Array(L.COLS).fill(0));
  const kind = Array.from({ length: L.ROWS }, () => Array(L.COLS).fill(''));
  for (const [r, c, v, k = 'block'] of items) {
    grid[r][c] = v;
    if (v > 0) kind[r][c] = k;
  }
  return { turn: 10, balls: 1, x: 3.5, grid, kind, shot: null, over: false, ...extra };
}

function fly(state, angle) {
  const f = L.createFlight(L.startShot(state, angle));
  const events = [];
  while (!f.done) events.push(...L.stepFlight(f));
  return { f, events };
}

/** Step until the first marble's direction changes; returns { before, ball, events }. */
function untilBounce(f) {
  for (let i = 0; i < 2000; i++) {
    const before = f.balls[0] && { ...f.balls[0] };
    const events = L.stepFlight(f);
    const b = f.balls[0];
    if (before && (b.vx !== before.vx || b.vy !== before.vy)) return { before, ball: b, events };
  }
  throw new Error('no bounce');
}

test('a new game is valid and resumable', () => {
  const s = L.newGame(seeded(1));
  assert.ok(L.isValidState(s));
  assert.ok(L.isValidState(JSON.parse(JSON.stringify(s))), 'state survives a save');
  assert.equal(s.turn, 1);
  assert.equal(s.balls, 1);
  assert.ok(s.grid[1].includes(-1));
});

test('the step never exceeds 0.12 cell', () => {
  assert.ok(L.SPEED * L.DT <= 0.12);
});

test('angles are clamped to 8° above the floor', () => {
  assert.equal(L.clampAngle(0), L.MIN_ANGLE);
  assert.equal(L.clampAngle(-1), L.MIN_ANGLE);
  assert.equal(L.clampAngle(Math.PI), Math.PI - L.MIN_ANGLE);
  assert.equal(L.clampAngle(1), 1);
});

test('bounces on the top, left and right walls', () => {
  const top = untilBounce(L.createFlight(L.startShot(board(), UP)));
  assert.ok(top.ball.vy > 0 && top.ball.y >= L.R);
  const left = untilBounce(L.createFlight(L.startShot(board([], { x: 1 }), Math.PI * 0.75)));
  assert.ok(left.before.vx < 0 && left.ball.vx > 0 && left.ball.x >= L.R);
  const right = untilBounce(L.createFlight(L.startShot(board([], { x: 6 }), Math.PI / 4)));
  assert.ok(right.before.vx > 0 && right.ball.vx < 0 && right.ball.x <= L.COLS - L.R);
});

test('a hit takes 1 off a block, and it breaks at 0', () => {
  const two = fly(board([[3, 3, 2]]), UP);
  assert.equal(two.f.grid[3][3], 1);
  assert.deepEqual(two.events.map((e) => e.type), ['hit']);
  const one = fly(board([[3, 3, 1]]), UP);
  assert.equal(one.f.grid[3][3], 0);
  assert.deepEqual(one.events.map((e) => e.type), ['break']);
});

test('the seam of two side-by-side blocks bounces cleanly, once', () => {
  const s = board([[3, 2, 5], [3, 3, 5]], { x: 3 });
  const { ball, events } = untilBounce(L.createFlight(L.startShot(s, UP)));
  assert.equal(events.length, 1);
  assert.ok(ball.vy > 0);
  assert.ok(Math.abs(ball.x - 3) < 1e-9, 'not deflected sideways');
});

test('a wall of stacked blocks has no snag at its seams', () => {
  const s = board([1, 2, 3, 4, 5, 6, 7].map((r) => [r, 5, 50]), { x: 2 });
  for (let a = 0.5; a < 1.2; a += 0.01) {
    const { before, ball } = untilBounce(L.createFlight(L.startShot(s, a)));
    assert.ok(before.vx > 0 && ball.vx < 0 && ball.vy < 0, `angle ${a}`);
    assert.ok(ball.x <= 5 - L.R + 1e-9);
  }
});

test('a picked-up marble joins on the next turn only, and does not deflect', () => {
  const start = L.startShot(board([[4, 3, -1]]), UP);
  const f = L.createFlight(start);
  while (!f.done) L.stepFlight(f);
  assert.equal(f.picked, 1);
  assert.equal(f.total, 1);
  assert.equal(f.balls.length, 1);
  assert.ok(Math.abs(f.firstX - 3.5) < 1e-6);
  assert.equal(L.endTurn(start, f, seeded(1)).balls, 2);
});

test('the first marble back sets the next launch point', () => {
  const s = L.startShot(board([], { balls: 5 }), 1);
  const f = L.createFlight(s);
  while (f.landed === 0) L.stepFlight(f);
  const x = f.balls.find((b) => b.done).x;
  while (!f.done) L.stepFlight(f);
  assert.notEqual(x, s.x);
  assert.equal(f.firstX, x);
  assert.equal(L.endTurn(s, f, seeded(1)).x, x);
});

test('recall brings everything back and keeps the launch point if none returned', () => {
  const s = L.startShot(board([], { balls: 5 }), UP);
  const f = L.createFlight(s);
  L.stepFlight(f);
  L.recall(f);
  assert.ok(f.done);
  const next = L.endTurn(s, f, seeded(1));
  assert.equal(next.x, 3.5);
  assert.equal(next.turn, 11);
  assert.equal(next.shot, null);
});

test('rows move down; a block reaching the last row ends the game', () => {
  const s = L.startShot(board([[6, 0, 3]]), UP);
  const f = L.createFlight(s);
  L.recall(f);
  const next = L.endTurn(s, f, seeded(2));
  assert.equal(next.grid[7][0], 3);
  assert.equal(next.over, false);
  assert.ok(next.grid[1].some((v) => v > 0));

  const low = L.startShot(board([[7, 0, 3]]), UP);
  const g = L.createFlight(low);
  L.recall(g);
  const end = L.endTurn(low, g, seeded(2));
  assert.equal(end.over, true);
  assert.equal(end.grid[8][0], 3);
  assert.equal(end.turn, 10, 'the score is the turn reached');
  assert.ok(L.isValidState(end));
  assert.equal(L.startShot(end, UP), end);
});

test('a pick-up reaching the last row just disappears', () => {
  const s = L.startShot(board([[7, 0, -1]]), UP);
  const f = L.createFlight(s);
  L.recall(f);
  const next = L.endTurn(s, f, seeded(3));
  assert.equal(next.over, false);
  assert.equal(next.grid[8][0], 0);
  assert.equal(next.balls, 1);
});

test('new rows follow the constraints', () => {
  const rng = seeded(4);
  const from = { block: 1, tl: 3, tr: 3, bl: 3, br: 3, double: 5, bomb: 8, laserh: 12, laserv: 12 };
  const count = {};
  let blocks = 0;
  for (let i = 0; i < 6000; i++) {
    const n = 1 + (i % 60);
    const { row, kind } = L.newRow(n, rng);
    assert.equal(row.filter((v) => v === -1).length, 1);
    assert.ok(row.filter((v) => v > 0).length >= 1);
    assert.ok(row.filter((v) => v === 0).length >= 1);
    row.forEach((v, c) => {
      const k = kind[c];
      if (v <= 0) return assert.equal(k, '');
      assert.ok(n >= from[k], `${k} on turn ${n}`);
      const value = k === 'double' ? 2 * n : k === 'bomb' || k.startsWith('laser') ? Math.ceil(n / 2) : n;
      assert.equal(v, value);
      if (n >= 12) {
        blocks++;
        const group = /^[tb][lr]$/.test(k) ? 'triangle' : k.startsWith('laser') ? 'laser' : k;
        count[group] = (count[group] || 0) + 1;
        count[k] = count[k] || 1;
      }
    });
  }
  for (const [group, rate] of [['triangle', 1 / 5], ['double', 1 / 6], ['bomb', 1 / 14], ['laser', 1 / 14]]) {
    assert.ok(Math.abs(count[group] / blocks - rate) < 0.015, `${group}: ${count[group] / blocks}`);
  }
  for (const k of L.KINDS) assert.ok(count[k], k);
  for (const rngEdge of [() => 0, () => 0.999999]) {
    const { row } = L.newRow(3, rngEdge);
    assert.ok(row.includes(0) && row.includes(-1) && row.some((v) => v > 0));
  }
});

test('kinds follow their block down and go away with it', () => {
  const s = board([[2, 1, 8, 'double'], [2, 2, 1, 'tl'], [2, 4, 3, 'bomb']]);
  const shot = L.startShot(s, UP);
  const f = L.createFlight(shot);
  L.recall(f);
  f.grid[2][2] = 0;
  const next = L.endTurn(shot, f, () => 0.999999);
  assert.equal(next.kind[3][1], 'double');
  assert.equal(next.kind[3][2], '');
  assert.equal(next.kind[3][4], 'bomb');
  assert.ok(L.isValidState(next));
});

// ---- Triangles --------------------------------------------------------------

// sx, sy: +1 when the solid corner is on the left / top.
const CORNERS = { tl: [1, 1], tr: [-1, 1], bl: [1, -1], br: [-1, -1] };

/** Does the marble's box overlap solid matter? (Written apart from the code under test.) */
function inSolid(grid, kind, x, y) {
  const e = 1e-7;
  for (let r = 0; r < L.ROWS; r++) {
    for (let c = 0; c < L.COLS; c++) {
      if (!(grid[r][c] > 0)) continue;
      const x0 = Math.max(x - L.R, c);
      const x1 = Math.min(x + L.R, c + 1);
      const y0 = Math.max(y - L.R, r);
      const y1 = Math.min(y + L.R, r + 1);
      if (x1 - x0 <= e || y1 - y0 <= e) continue;
      const s = CORNERS[kind[r][c]];
      if (!s) return true;
      const X = s[0] > 0 ? x0 - c : c + 1 - x1;
      const Y = s[1] > 0 ? y0 - r : r + 1 - y1;
      if (X + Y < 1 - e) return true;
    }
  }
  return false;
}

/** One marble placed by hand, stepped until its velocity changes. */
function bounceOff(kind, x, y, vx, vy) {
  const f = L.createFlight(L.startShot(board([[4, 3, 50, kind]]), UP));
  L.stepFlight(f);
  Object.assign(f.balls[0], { x, y, vx, vy });
  for (let i = 0; i < 300; i++) {
    const events = L.stepFlight(f);
    const b = f.balls[0];
    assert.ok(!inSolid(f.grid, f.kind, b.x, b.y), `inside ${kind} at ${b.x} ${b.y}`);
    if (b.vx !== vx || b.vy !== vy) return { b, events };
  }
  throw new Error(`no bounce on ${kind}`);
}

const V = L.SPEED;
const near = (a, b) => Math.abs(a - b) < 1e-9;

test('the long side of each triangle reflects at 45°', () => {
  for (const [kind, [sx, sy]] of Object.entries(CORNERS)) {
    // Come at it from the open half: straight along x, then straight along y.
    const x = sx > 0 ? 5.5 : 1.5;
    const y = sy > 0 ? 4.4 : 4.6; // the solid half of the row
    const across = bounceOff(kind, x, y, -sx * V, 0);
    assert.ok(near(across.b.vx, 0) && near(across.b.vy, sy * V), `${kind} x: ${across.b.vx} ${across.b.vy}`);
    assert.equal(across.events.length, 1);
    const along = bounceOff(kind, sx > 0 ? 3.4 : 3.6, sy > 0 ? 6.5 : 2.5, 0, -sy * V);
    assert.ok(near(along.b.vx, sx * V) && near(along.b.vy, 0), `${kind} y: ${along.b.vx} ${along.b.vy}`);
    assert.equal(along.events.length, 1);
    // Perpendicular to the long side: straight back.
    const d = V / Math.SQRT2;
    const head = bounceOff(kind, 3.5 + sx * 1.2, 4.5 + sy * 1.2, -sx * d, -sy * d);
    assert.ok(near(head.b.vx, sx * d) && near(head.b.vy, sy * d), `${kind} head on`);
  }
});

test('the two straight sides of each triangle bounce flat', () => {
  for (const [kind, [sx, sy]] of Object.entries(CORNERS)) {
    const vx = 0.6 * V * sx;
    const vy = 0.8 * V * sy;
    // Toward the vertical leg, from outside it.
    const side = bounceOff(kind, sx > 0 ? 2.6 : 4.4, 4.5 - sy * 0.3, vx, vy);
    assert.ok(near(side.b.vx, -vx) && near(side.b.vy, vy), `${kind} side leg`);
    assert.ok(Math.abs(side.b.x - (sx > 0 ? 3 - L.R : 4 + L.R)) < 0.12);
    // Toward the horizontal leg.
    const flat = bounceOff(kind, 3.5 - sx * 0.3, sy > 0 ? 3.6 : 5.4, vx, vy);
    assert.ok(near(flat.b.vx, vx) && near(flat.b.vy, -vy), `${kind} flat leg`);
  }
});

test('a marble can move freely in the empty half of a triangle', () => {
  const f = L.createFlight(L.startShot(board([[4, 3, 5, 'tl']]), UP));
  L.stepFlight(f);
  Object.assign(f.balls[0], { x: 3.8, y: 6, vx: 0, vy: -V });
  while (f.balls[0].y > 4.6) {
    assert.deepEqual(L.stepFlight(f), []);
    assert.equal(f.balls[0].vy, -V);
  }
});

test('a marble never overlaps solid matter', () => {
  const rng = seeded(8);
  const kinds = [...Object.keys(CORNERS), ...Object.keys(CORNERS), 'block'];
  let steps = 0;
  for (let i = 0; i < 250; i++) {
    const s = board([], { turn: 60, balls: 4, x: L.R + rng() * (L.COLS - 2 * L.R) });
    const density = 0.15 + rng() * 0.75;
    for (let r = 1; r < L.ROWS - 1; r++) {
      for (let c = 0; c < L.COLS; c++) {
        if (rng() >= density) continue;
        s.grid[r][c] = 1 + Math.floor(rng() * 30);
        s.kind[r][c] = kinds[Math.floor(rng() * kinds.length)];
      }
    }
    const f = L.createFlight(L.startShot(s, rng() * Math.PI));
    while (!f.done) {
      L.stepFlight(f);
      steps++;
      for (const b of f.balls) {
        if (b.done || b.age * L.DT > L.DROP_AFTER) continue;
        if (inSolid(f.grid, f.kind, b.x, b.y)) assert.fail(`board ${i}: inside a block at ${b.x} ${b.y}`);
      }
    }
    assert.ok(f.steps < f.maxSteps);
  }
  assert.ok(steps > 10000);
});

test('the aim line reflects on a triangle', () => {
  const path = L.aimPath(board([[4, 3, 5, 'tl']], { x: 3.4 }), UP);
  assert.ok(path.at(-1).x > path[1].x + 1, 'turned to the right');
  assert.ok(Math.abs(path.at(-1).y - path[1].y) < 0.2);
});

// ---- Blasts -----------------------------------------------------------------

/** Break the block at (r, c) with a marble coming straight up. */
function setOff(items, extra) {
  return fly(board(items, extra), UP);
}

test('a bomb takes the turn number off the 8 cells around it', () => {
  const around = [];
  for (let r = 2; r <= 4; r++) for (let c = 2; c <= 4; c++) if (r !== 3 || c !== 3) around.push([r, c, 25]);
  // The block under the bomb is left out so the marble reaches the bomb.
  const items = [...around.filter(([r, c]) => !(r === 4 && c === 3)), [3, 3, 1, 'bomb'], [3, 5, 25], [2, 0, -1]];
  const { f, events } = setOff(items, { turn: 10 });
  assert.equal(events.filter((e) => e.type === 'bomb').length, 1);
  assert.equal(f.grid[3][3], 0);
  assert.equal(f.kind[3][3], '');
  for (const [r, c] of around) if (!(r === 4 && c === 3)) assert.ok(f.grid[r][c] <= 15, `${r},${c}`);
  assert.equal(f.grid[2][2], 15);
  assert.equal(f.grid[3][5], 25, 'two cells away');
  assert.equal(f.grid[2][0], -1);
});

test('bombs on the border stay on the board, and pick-ups survive', () => {
  const s = board([[1, 0, 1, 'bomb'], [1, 1, -1], [2, 1, 4]], { x: 0.5 });
  const { f } = fly(s, UP);
  assert.equal(f.grid[2][1], 0);
  assert.ok(f.grid[1][1] === -1 || f.picked === 1);
  assert.equal(f.grid.length, L.ROWS);
  assert.ok(f.grid.every((row) => row.length === L.COLS));
});

test('a laser hits its whole row or column with half the turn number', () => {
  const h = setOff([[3, 3, 1, 'laserh'], [3, 0, 9], [3, 6, 3], [2, 3, 9], [3, 1, -1]], { turn: 11 });
  assert.deepEqual(h.events.find((e) => e.type === 'laser'), { type: 'laser', r: 3, c: 3, orientation: 'h' });
  assert.equal(h.f.grid[3][0], 3);
  assert.equal(h.f.grid[3][6], 0);
  assert.equal(h.f.grid[2][3], 9);
  assert.equal(h.f.grid[3][1], -1);
  const v = setOff([[3, 3, 1, 'laserv'], [1, 3, 9], [3, 0, 9]], { turn: 11 });
  assert.equal(v.events.find((e) => e.type === 'laser').orientation, 'v');
  assert.equal(v.f.grid[1][3], 3);
  assert.equal(v.f.grid[3][0], 9);
});

test('blasts chain, each block going off once', () => {
  const { f, events } = setOff([[5, 3, 1, 'laserh'], [5, 0, 2, 'laserv'], [1, 0, 2, 'bomb'], [1, 1, 3, 'bomb'], [2, 0, 4, 'laserh'], [2, 6, 7]], {
    turn: 20,
  });
  assert.equal(events.filter((e) => e.type === 'bomb').length, 2);
  assert.equal(events.filter((e) => e.type === 'laser').length, 3);
  assert.ok(f.grid.every((row) => row.every((v) => v === 0)));
  assert.ok(f.kind.every((row) => row.every((k) => k === '')));
});

/** A board part way through a game, with random blocks. */
function randomBoard(rng) {
  const s = board([], { turn: 60, balls: 1 + Math.floor(rng() * 40), x: L.R + rng() * (L.COLS - 2 * L.R) });
  const density = rng();
  for (let r = 1; r < L.ROWS - 1; r++) {
    for (let c = 0; c < L.COLS; c++) {
      if (rng() < density) {
        s.grid[r][c] = 1 + Math.floor(rng() * 100);
        s.kind[r][c] = L.KINDS[Math.floor(rng() * L.KINDS.length)];
      } else if (rng() < 0.1) s.grid[r][c] = -1;
    }
  }
  return s;
}

test('the same shot gives the same result', () => {
  const rng = seeded(5);
  for (let i = 0; i < 20; i++) {
    const s = L.startShot(randomBoard(rng), rng() * Math.PI);
    assert.deepEqual(L.resolveShot(s, seeded(i)), L.resolveShot(s, seeded(i)));
  }
});

test('every shot ends, at any angle, without leaving the board', () => {
  const rng = seeded(6);
  const angles = [L.MIN_ANGLE, Math.PI - L.MIN_ANGLE, UP, Math.PI / 4];
  for (let i = 0; i < 80; i++) {
    const s = L.startShot(randomBoard(rng), i < 40 ? angles[i % 4] : rng() * Math.PI);
    const f = L.createFlight(s);
    while (!f.done) {
      L.stepFlight(f);
      for (const b of f.balls) {
        if (!(b.x >= L.R - 1e-9 && b.x <= L.COLS - L.R + 1e-9 && b.y >= L.R - 1e-9 && b.y <= L.ROWS))
          assert.fail(`marble out: ${b.x} ${b.y}`);
      }
    }
    assert.ok(f.steps < f.maxSteps, 'ended by itself, not by the safety net');
  }
});

test('a perfectly horizontal or endlessly bouncing marble still comes down', () => {
  for (const [vx, vy, x, y] of [
    [L.SPEED, 0, 3, 4.5], // between the side walls
    [0, -L.SPEED, 3.5, 6], // between two unbreakable blocks
  ]) {
    const s = L.startShot(board([[4, 3, 1e9], [7, 3, 1e9]].filter(() => vx === 0)), UP);
    const f = L.createFlight(s);
    L.stepFlight(f);
    Object.assign(f.balls[0], { vx, vy, x, y });
    while (!f.done) {
      L.stepFlight(f);
      const b = f.balls[0];
      assert.ok(Math.hypot(b.vx, b.vy) <= L.SPEED + 1e-9, 'bounded speed');
    }
    assert.ok(f.steps * L.DT < L.DROP_AFTER + 2);
    assert.ok(f.steps < f.maxSteps);
  }
});

test('160 marbles all come back', () => {
  const s = board([[2, 1, 500], [4, 4, 500]], { turn: 200, balls: 160 });
  const { f } = fly(s, 1.1);
  assert.equal(f.landed, 160);
});

test('resolveShot plays a pending shot to the next turn', () => {
  const s = board([[3, 3, 4]], { shot: UP });
  const next = L.resolveShot(s, seeded(7));
  assert.equal(next.turn, 11);
  assert.equal(next.grid[4][3], 3);
  assert.equal(next.shot, null);
  assert.ok(L.isValidState(next));
  const idle = board();
  assert.equal(L.resolveShot(idle), idle);
});

test('the aim line stops shortly after the first bounce and leaves the board alone', () => {
  const s = board([[3, 3, 1]]);
  const path = L.aimPath(s, UP);
  assert.equal(s.grid[3][3], 1);
  assert.ok(Math.abs(path[1].y - (4 + L.R)) < 1e-9);
  const last = path.at(-1);
  assert.ok(last.y > path[1].y + 1 && last.y < path[1].y + 2);
});

test('isValidState rejects bad shapes', () => {
  const good = board([[2, 2, 4]]);
  assert.ok(L.isValidState(good));
  const bad = [
    null,
    {},
    { ...good, turn: 0 },
    { ...good, balls: 0 },
    { ...good, balls: 1.5 },
    { ...good, x: 0 },
    { ...good, x: 7 },
    { ...good, x: NaN },
    { ...good, grid: good.grid.slice(1) },
    { ...good, grid: good.grid.map((r) => r.slice(1)) },
    board([[2, 2, 1.5]]),
    board([[2, 2, -2]]),
    board([[0, 2, 3]]),
    board([[8, 2, 3]]),
    { ...good, kind: undefined },
    { ...good, kind: undefined, double: good.grid.map((r) => r.map(() => false)) }, // the old shape
    { ...good, kind: good.kind.map((r) => r.map(() => '')) }, // a block without a kind
    { ...good, kind: good.kind.map((r) => r.map(() => 'block')) }, // a kind without a block
    board([[2, 2, 4, 'square']]),
    { ...good, shot: 0 },
    { ...good, shot: Math.PI },
    { ...good, shot: 'up' },
    { ...good, over: 1 },
    { ...good, over: true, shot: 1 },
  ];
  bad.forEach((s, i) => assert.ok(!L.isValidState(s), `case ${i}`));
});
