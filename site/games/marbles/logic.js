// Billes: the rules and the physics, no DOM. Units are board cells: x goes from 0 (left wall)
// to COLS, y from 0 (top wall) to ROWS (the floor); row r covers y in [r, r + 1].
//
// The state between turns is plain JSON (it is saved as is):
//   { turn, balls, x, grid, kind, shot, over }
//   grid[r][c]    0 empty, a positive integer = block with that many hits left, -1 = marble pick-up
//   kind[r][c]    '' (empty or pick-up), or the block's kind, one of KINDS:
//                 'block', 'double' (starts at twice the turn), 'tl' 'tr' 'bl' 'br' (triangle,
//                 named after its solid corner), 'laserh', 'laserv'
//   shot          the angle of the shot in progress (radians), or null
// An angle is measured from the floor: 0 points right, PI / 2 up, PI left.
//
// A shot in progress is simulated by a "flight" (createFlight): a throw-away object that
// stepFlight and recall MUTATE, for speed. It is never saved.

export const COLS = 7;
export const ROWS = 9;
export const R = 0.13; // half size of a marble (a small box for collisions)
export const MIN_ANGLE = (8 * Math.PI) / 180;
export const SPEED = 14; // cells per second, constant
export const DT = 1 / 120; // one fixed step: SPEED * DT stays under 0.12 cell
export const LAUNCH_EVERY = 0.07; // seconds between two marbles
export const PULL_AFTER = 20; // seconds of a marble's flight before it is pulled down
export const DROP_AFTER = 35; // ...and before it falls straight to the floor, through blocks
const PULL = 6; // cells/s^2; the speed stays SPEED, only the direction bends
const PICKUP_TOUCH = R + 0.25; // distance from a pick-up's centre that takes it
const BLOCK_CHANCE = 0.55;
// Special blocks: chance per block, and the first turn they can appear.
const SPECIALS = [
  { group: 'triangle', rate: 1 / 5, from: 3 },
  { group: 'double', rate: 1 / 6, from: 5 },
  { group: 'laser', rate: 1 / 14, from: 12 },
];
// Triangles: [sx, sy] = +1 when the solid corner is on the left / top, -1 on the right / bottom.
const SOLID = { tl: [1, 1], tr: [-1, 1], bl: [1, -1], br: [-1, -1] };
const TRIANGLES = Object.keys(SOLID);
export const KINDS = ['block', 'double', ...TRIANGLES, 'laserh', 'laserv'];
const AIM_TAIL = 1.5; // cells of the dotted line after the first bounce
const EPS = 1e-9;

const emptyRow = (v) => Array(COLS).fill(v);
const pick = (n, rng) => Math.min(n - 1, Math.floor(rng() * n));

/** The kind of a new block on turn `n`. */
function newKind(n, rng) {
  const roll = rng();
  let acc = 0;
  for (const { group, rate, from } of SPECIALS) {
    acc += rate;
    if (roll >= acc) continue;
    if (n < from) break;
    if (group === 'triangle') return TRIANGLES[pick(TRIANGLES.length, rng)];
    if (group === 'laser') return rng() < 0.5 ? 'laserh' : 'laserv';
    return group;
  }
  return 'block';
}

const startValue = (kind, n) =>
  kind === 'double' ? 2 * n : kind.startsWith('laser') ? Math.ceil(n / 2) : n;

/** The row that appears on turn `n`: { row, kind }. */
export function newRow(n, rng = Math.random) {
  const row = emptyRow(0);
  const kind = emptyRow('');
  const plus = pick(COLS, rng);
  row[plus] = -1;
  const others = [...row.keys()].filter((c) => c !== plus);
  let blocks = others.filter(() => rng() < BLOCK_CHANCE);
  if (!blocks.length) blocks = [others[pick(others.length, rng)]];
  if (blocks.length === others.length) blocks.splice(pick(blocks.length, rng), 1);
  for (const c of blocks) {
    kind[c] = newKind(n, rng);
    row[c] = startValue(kind[c], n);
  }
  return { row, kind };
}

export function newGame(rng = Math.random) {
  const grid = Array.from({ length: ROWS }, () => emptyRow(0));
  const kind = Array.from({ length: ROWS }, () => emptyRow(''));
  const first = newRow(1, rng);
  grid[1] = first.row;
  kind[1] = first.kind;
  return { turn: 1, balls: 1, x: COLS / 2, grid, kind, shot: null, over: false };
}

export function clampAngle(angle) {
  return Math.min(Math.PI - MIN_ANGLE, Math.max(MIN_ANGLE, angle));
}

/**
 * Aiming with a finger that is never quite still. The point follows the finger as if pulled by
 * a string of length `slack` (px): a tremble shorter than that moves nothing.
 */
export function steadyPoint(prev, to, slack) {
  if (!prev) return to;
  const dx = to.x - prev.x;
  const dy = to.y - prev.y;
  const d = Math.hypot(dx, dy);
  if (d <= slack) return prev;
  const k = (d - slack) / d;
  return { x: prev.x + dx * k, y: prev.y + dy * k };
}

const STEADY = (8 * Math.PI) / 180; // a change this big is followed at once
/** The next shown angle: small changes count for a fraction (fine aim), big ones in full. */
export function steadyAngle(prev, target) {
  if (prev === null || target === null) return target;
  const diff = target - prev;
  return prev + diff * Math.min(1, Math.max(0.2, Math.abs(diff) / STEADY));
}

/** Launch: remembers the angle, so a killed app can finish the shot. */
export function startShot(state, angle) {
  if (state.over || state.shot !== null || !Number.isFinite(angle)) return state;
  return { ...state, shot: clampAngle(angle) };
}

// ---- Physics ---------------------------------------------------------------

const newBall = (x, angle) => ({
  x,
  y: ROWS - R,
  vx: SPEED * Math.cos(angle),
  vy: -SPEED * Math.sin(angle),
  age: 0, // steps flown
  done: false,
});

/** Does the marble's box, centred on (x, y), overlap cell (r, c) at all? */
const overlapsCell = (r, c, x, y) => x + R > c + EPS && x - R < c + 1 - EPS && y + R > r + EPS && y - R < r + 1 - EPS;

/** Does it overlap the solid matter of a block of that kind there? */
function overlapsSolid(kind, r, c, x, y) {
  if (!overlapsCell(r, c, x, y)) return false;
  const s = SOLID[kind];
  if (!s) return true;
  // Distances from the solid sides: the triangle is X >= 0, Y >= 0, X + Y <= 1.
  const X = s[0] > 0 ? x - c : c + 1 - x;
  const Y = s[1] > 0 ? y - r : r + 1 - y;
  return Math.max(X - R, 0) + Math.max(Y - R, 0) < 1 - EPS;
}

/** The cells a side of the box can touch along one axis, the centre's first. */
const span = (p) => [Math.floor(p), Math.floor(p - R + EPS), Math.floor(p + R - EPS)];

/**
 * Move one marble along one axis (`axis` 'x' or 'y') to `next`, stopped by the blocks. Returns
 * the position reached and, on a bounce, changes the velocity and calls `hit(r, c)` once.
 *
 * A block entered through one of its straight sides bounces flat, the marble flush against it.
 * A triangle's long side (the marble was already in the cell's empty half, or comes in from an
 * open side) keeps the marble where it was and mirrors the velocity about the 45° line.
 */
function sweep(cells, b, axis, next, hit) {
  const prev = b[axis];
  if (!cells || next === prev) return next;
  const { grid, kind } = cells;
  const horizontal = axis === 'x';
  const dir = Math.sign(next - prev);
  const x = horizontal ? next : b.x;
  const y = horizontal ? b.y : next;
  let best = null;
  for (const across of span(horizontal ? b.y : b.x)) {
    for (const along of span(next)) {
      const r = horizontal ? across : along;
      const c = horizontal ? along : across;
      if (!(grid[r]?.[c] > 0) || !overlapsSolid(kind[r][c], r, c, x, y)) continue;
      const s = SOLID[kind[r][c]];
      const slant = !!s && (overlapsCell(r, c, b.x, b.y) || dir * s[horizontal ? 0 : 1] < 0);
      const at = slant ? prev : dir > 0 ? along - R : along + 1 + R;
      const bounce = !slant || s[0] * b.vx + s[1] * b.vy < 0;
      const moved = Math.abs(at - prev);
      // The first obstacle met wins: nothing is ever entered.
      if (!best || moved < best.moved - EPS || (moved < best.moved + EPS && bounce && !best.bounce)) {
        best = { r, c, at, moved, bounce, slant: slant ? s : null };
      }
    }
  }
  if (!best) return next;
  if (best.bounce) {
    if (best.slant) {
      const k = best.slant[0] * best.slant[1];
      [b.vx, b.vy] = [-k * b.vy, -k * b.vx];
    } else if (horizontal) b.vx = -dir * Math.abs(b.vx);
    else b.vy = -dir * Math.abs(b.vy);
    hit?.(best.r, best.c);
  }
  return best.at;
}

/**
 * Move one marble by one step: x then y, each stopped by walls and by blocks.
 * `cells` = { grid, kind }, or null to ignore the blocks. `hit(r, c)` is called for a block
 * bounced on: one per bounce, the one in front of the marble's centre when it straddles two.
 */
function moveBall(cells, b, hit) {
  // x
  let nx = b.x + b.vx * DT;
  if (nx < R) {
    nx = 2 * R - nx;
    b.vx = Math.abs(b.vx);
  } else if (nx > COLS - R) {
    nx = 2 * (COLS - R) - nx;
    b.vx = -Math.abs(b.vx);
  }
  b.x = sweep(cells, b, 'x', nx, hit);
  // y
  let ny = b.y + b.vy * DT;
  if (ny < R) {
    ny = 2 * R - ny;
    b.vy = Math.abs(b.vy);
  }
  ny = sweep(cells, b, 'y', ny, hit);
  if (b.vy > 0 && ny >= ROWS - R) {
    ny = ROWS - R;
    b.done = true;
  }
  b.y = ny;
}

/** The transient simulation of `state.shot`. Mutated by stepFlight and recall; never saved. */
export function createFlight(state) {
  return {
    angle: state.shot,
    x: state.x, // launch point
    grid: state.grid.map((row) => [...row]),
    kind: state.kind.map((row) => [...row]),
    turn: state.turn, // sets the strength of the blasts
    total: state.balls,
    balls: [], // the marbles launched so far
    landed: 0,
    firstX: null, // where the first marble came back
    picked: 0,
    steps: 0,
    // Safety net: the pull and the drop already end every shot well before this.
    maxSteps: Math.ceil((state.balls * LAUNCH_EVERY + DROP_AFTER + 5) / DT),
    done: false,
  };
}

/**
 * Take `damage` off the block at (r, c). Returns its kind when it is a laser that broke and
 * must now go off, else false. Pick-ups and empty cells are never touched.
 */
function damageCell(f, r, c, damage, events) {
  const value = f.grid[r]?.[c];
  if (!(value > 0)) return false;
  const kind = f.kind[r][c];
  const left = Math.max(0, value - damage);
  f.grid[r][c] = left;
  events.push({ type: left ? 'hit' : 'break', r, c, value, kind });
  if (left) return false;
  f.kind[r][c] = '';
  return kind === 'laserh' || kind === 'laserv' ? kind : false;
}

/** One marble hit on (r, c), with any chain of blasts it sets off. */
function strike(f, r, c, events) {
  const queue = [];
  const damage = (row, col, amount) => {
    const blast = damageCell(f, row, col, amount, events);
    // A broken block is gone, so no cell can go off twice.
    if (blast) queue.push({ r: row, c: col, kind: blast });
  };
  damage(r, c, 1);
  for (let i = 0; i < queue.length; i++) {
    const { r: br, c: bc, kind } = queue[i];
    const across = kind === 'laserh';
    events.push({ type: 'laser', r: br, c: bc, orientation: across ? 'h' : 'v' });
    const power = Math.ceil(f.turn / 2);
    for (let j = 0; j < (across ? COLS : ROWS); j++) damage(across ? br : j, across ? j : bc, power);
  }
}

/**
 * Advance the flight by one fixed step. Returns what happened: [{ type, r, c, ... }], type being
 * 'hit' | 'break' (with the value and kind before the damage), 'laser' (with
 * orientation 'h' | 'v') or 'pickup'.
 */
export function stepFlight(f) {
  const events = [];
  if (f.done) return events;
  const { grid } = f;
  if (f.balls.length < f.total && f.steps >= Math.round((f.balls.length * LAUNCH_EVERY) / DT)) {
    f.balls.push(newBall(f.x, f.angle));
  }
  const hit = (r, c) => strike(f, r, c, events);
  for (const b of f.balls) {
    if (b.done) continue;
    b.age++;
    const age = b.age * DT;
    const drop = age > DROP_AFTER;
    if (drop) {
      b.vx = 0;
      b.vy = SPEED;
    } else if (age > PULL_AFTER) {
      b.vy += PULL * DT;
      const k = SPEED / Math.hypot(b.vx, b.vy);
      b.vx *= k;
      b.vy *= k;
    }
    moveBall(drop ? null : f, b, hit);
    const r = Math.floor(b.y);
    const c = Math.floor(b.x);
    if (grid[r]?.[c] === -1 && Math.hypot(b.x - c - 0.5, b.y - r - 0.5) < PICKUP_TOUCH) {
      grid[r][c] = 0;
      f.picked++;
      events.push({ type: 'pickup', r, c, value: -1 });
    }
    if (b.done) {
      f.landed++;
      f.firstX ??= b.x;
    }
  }
  f.steps++;
  if (f.landed === f.total) f.done = true;
  else if (f.steps >= f.maxSteps) recall(f);
  return events;
}

/** Bring every marble back at once: the turn can end. */
export function recall(f) {
  for (const b of f.balls) b.done = true;
  f.landed = f.total;
  f.done = true;
}

/** The turn is over: keep the damage, move down one row, add a new one (or end the game). */
export function endTurn(state, f, rng = Math.random) {
  const grid = [emptyRow(0), ...f.grid.slice(0, ROWS - 1).map((row) => [...row])];
  const kind = [emptyRow(''), ...f.kind.slice(0, ROWS - 1).map((row) => [...row])];
  grid[ROWS - 1] = grid[ROWS - 1].map((v) => Math.max(0, v)); // a pick-up there disappears
  const over = grid[ROWS - 1].some((v) => v > 0);
  const turn = over ? state.turn : state.turn + 1;
  if (!over) {
    const next = newRow(turn, rng);
    grid[1] = next.row;
    kind[1] = next.kind;
  }
  return {
    turn,
    balls: state.balls + f.picked,
    x: f.firstX ?? state.x,
    grid,
    kind: kind.map((row, r) => row.map((k, c) => (grid[r][c] > 0 ? k : ''))),
    shot: null,
    over,
  };
}

/** Play a pending shot to its end at once (the app was killed mid-shot). */
export function resolveShot(state, rng = Math.random) {
  if (state.shot === null || state.over) return state;
  const f = createFlight(state);
  while (!f.done) stepFlight(f);
  return endTurn(state, f, rng);
}

/** Points of the aim line: the launch point, up to and a bit after the first bounce. */
export function aimPath(state, angle) {
  const b = newBall(state.x, clampAngle(angle));
  const points = [{ x: b.x, y: b.y }];
  let tail = null; // cells left to draw, once bounced
  for (let i = 0; i < 400 && !b.done; i++) {
    const { vx, vy } = b;
    moveBall(state, b);
    const bounced = b.vx !== vx || b.vy !== vy;
    if (bounced && tail !== null) {
      points.push({ x: b.x, y: b.y });
      break;
    }
    if (bounced) {
      points.push({ x: b.x, y: b.y });
      tail = AIM_TAIL;
    } else if (tail !== null) {
      tail -= SPEED * DT;
      if (tail <= 0) break;
    }
  }
  points.push({ x: b.x, y: b.y });
  return points;
}

// ---- Saves -----------------------------------------------------------------

/** Save v1 -> v2: bombs are gone (too strong); those on the board become plain blocks. */
export function dropBombs(data) {
  const kind = data.game?.kind;
  if (!Array.isArray(kind)) return data;
  const plain = (row) => (Array.isArray(row) ? row.map((k) => (k === 'bomb' ? 'block' : k)) : row);
  return { ...data, game: { ...data.game, kind: kind.map(plain) } };
}

const isGrid = (g, cell) =>
  Array.isArray(g) &&
  g.length === ROWS &&
  g.every((row) => Array.isArray(row) && row.length === COLS && row.every(cell));

export function isValidState(s) {
  return (
    !!s &&
    typeof s === 'object' &&
    Number.isInteger(s.turn) &&
    s.turn >= 1 &&
    Number.isInteger(s.balls) &&
    s.balls >= 1 &&
    s.balls <= s.turn + 1 &&
    typeof s.x === 'number' &&
    s.x >= R - EPS &&
    s.x <= COLS - R + EPS &&
    isGrid(s.grid, (v) => Number.isInteger(v) && v >= -1) &&
    isGrid(s.kind, (k) => k === '' || KINDS.includes(k)) &&
    s.grid.every((row, r) => row.every((v, c) => v > 0 === (s.kind[r][c] !== ''))) &&
    s.grid[0].every((v) => v === 0) &&
    typeof s.over === 'boolean' &&
    (s.over || s.grid[ROWS - 1].every((v) => v <= 0)) &&
    (s.shot === null ||
      (!s.over && typeof s.shot === 'number' && s.shot >= MIN_ANGLE - EPS && s.shot <= Math.PI - MIN_ANGLE + EPS))
  );
}
