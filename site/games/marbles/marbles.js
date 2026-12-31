// Billes: page controller. Input, drawing and saving; the rules and physics are in logic.js.
// Kit reference: docs/new-game.md.

import * as L from './logic.js';
import { MARBLE_COLORS, colorOf, hueOf, labelAt, makeArt, makeBackground } from './art.js';
import { gameStore } from '../../js/store.js';
import { startShell, trackSession } from '../../js/shell.js';
import { keys } from '../../js/input.js';
import { loop } from '../../js/loop.js';

const GAME_ID = 'marbles';

// Saved as tc:game:marbles. Bump `version` and add a migration if this shape changes
// (AGENTS.md, "Saves"). Released saves must keep loading forever.
const store = gameStore(GAME_ID, {
  version: 1,
  defaults: () => ({ game: null, best: 0, gamesPlayed: 0 }),
  migrations: {},
});

const $ = (id) => document.getElementById(id);

let save = store.load();
// A shot left in the save (the app was killed mid-flight) is played to its end at once.
let state = L.isValidState(save.game) ? L.resolveShot(save.game) : startGame();

let flight = null; // the shot in progress (never saved)
let paused = false;
let elapsed = 0; // ms the current shot has been watched: sets its speed
let backlog = 0; // seconds of simulation owed
let slide = 0; // ms left of the rows moving down
let trails = []; // per marble: its last positions [x1, y1, x2, y2]
let flashes = []; // a block just hit: { r, c, t }
let sparks = []; // { x, y, vx, vy, t, life, color, size } in cells
let rings = []; // { x, y, t, life, from, to, color }
let beams = []; // { r, c, across, t, hue }
let blasts = []; // bomb light: { x, y, t }
let shake = 0; // ms left of the board shaking
let keyAim = null; // angle chosen with the keys, while it is shown
let keyAngle = Math.PI / 2;
let mouse = null; // { x, y } in client px, while a mouse is over the play area
let drag = null; // the press in progress: { id, x, y, mouse, moved }

const ZONE = 1.25; // cells below the floor: the launch zone
const SLIDE_MS = 200;
const FLASH_MS = 130;
const SPARK_MS = 480;
const RING_MS = 320;
const BEAM_MS = 420;
const BLAST_MS = 380;
const SHAKE_MS = 260;
const MAX_SPARKS = 260;
const MAX_RINGS = 40;
const MAX_BEAMS = 14;
const MAX_BLASTS = 8;
const AIM_STEP = (2 * Math.PI) / 180;
const DRAG_MIN = 24; // px: a shorter drag, or one that barely goes down, cancels
const DRAG_DOWN_MIN = 10;
const CLICK_MOVE = 8; // px: a mouse press that stays this close is a click

function startGame() {
  save.gamesPlayed += 1;
  return L.newGame();
}

/** Save now. Call after every change: iOS can kill the app at any moment. */
function persist() {
  save.game = state;
  save.best = Math.max(save.best, state.turn);
  store.save(save);
}

// ---- Drawing -----------------------------------------------------------------

const canvas = $('canvas');
const ctx = canvas.getContext('2d');
let cell = 0; // CSS px per cell
let dpr = 1;
let art = null;
let background = null;

function resize() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width) return;
  cell = rect.width / L.COLS;
  dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  art = makeArt(cell, dpr);
  background = makeBackground(cell, dpr, L.COLS, L.ROWS, ZONE);
  draw();
}

/** Copy a sprite centred on (x, y) in cells, `scale` times its own size. */
function stamp(sprite, x, y, scale = 1) {
  const size = (sprite.width / dpr) * scale;
  ctx.drawImage(sprite, x * cell - size / 2, y * cell - size / 2, size, size);
}

const marbleSprite = (i) => art.marble(MARBLE_COLORS[i % MARBLE_COLORS.length], cell * L.R);

/** White text with a dark outline: legible on every colour. */
function text(str, x, y, size, maxWidth) {
  ctx.font = `900 ${size}px -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2.5, size * 0.22);
  ctx.strokeStyle = '#140a2e';
  ctx.strokeText(str, x, y, maxWidth);
  ctx.fillStyle = '#fff';
  ctx.fillText(str, x, y, maxWidth);
}

function drawBlock(r, c, value, kind, y) {
  const size = cell + 2 * art.margin;
  ctx.drawImage(art.block(kind, value), c * cell - art.margin, y * cell - art.margin, size, size);
  const flash = flashes.find((f) => f.r === r && f.c === c);
  if (flash) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.6 * (flash.t / FLASH_MS);
    stamp(art.light('#ffffff'), c + 0.5, y + 0.5, (cell * 0.95 * dpr) / 128);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
  const at = labelAt(kind);
  const digits = String(value).length;
  const font = cell * at.size * (digits <= 2 ? 1 : digits === 3 ? 0.78 : 0.62);
  text(value, (c + at.x) * cell, (y + at.y) * cell + font * 0.05, font);
}

function drawPickup(c, y, time) {
  // Pulses while the screen is animated; still when nothing moves.
  const pulse = anim.running ? Math.sin(time / 180 + c) : 0;
  ctx.globalAlpha = 0.55 + 0.15 * pulse;
  stamp(art.light('#ffd9fb'), c + 0.5, y + 0.5, (cell * (0.8 + 0.08 * pulse) * dpr) / 128);
  ctx.globalAlpha = 1;
  ring((c + 0.5) * cell, (y + 0.5) * cell, cell * (0.3 + 0.03 * pulse), Math.max(1.5, cell * 0.04), '#ffffff');
  stamp(art.marble('#ff5ce1', cell * 0.19), c + 0.5, y + 0.5);
}

function ring(x, y, radius, width, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

/** The angle the dotted line shows, or null. */
function aimAngle() {
  if (flight || state.over || paused) return null;
  if (drag?.moved) return dragAngle(drag);
  return mouse ? pointerAngle(mouse) : keyAim;
}

function draw() {
  if (!cell) return;
  const time = performance.now();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(background, 0, 0);
  const quake = shake > 0 ? (shake / SHAKE_MS) * cell * 0.09 : 0;
  ctx.setTransform(dpr, 0, 0, dpr, quake * dpr * Math.sin(time / 17), quake * dpr * Math.cos(time / 13));

  const grid = flight ? flight.grid : state.grid;
  const kind = flight ? flight.kind : state.kind;
  const up = slide > 0 ? (slide / SLIDE_MS) ** 2 : 0; // rows still that much above their place
  grid.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v === -1) drawPickup(c, r - up, time);
      else if (v > 0) drawBlock(r, c, v, kind[r][c], r - up);
    }),
  );

  drawBeams();
  drawAim();
  drawMarbles();
  drawEffects();
}

function drawBeams() {
  if (!beams.length) return;
  ctx.globalCompositeOperation = 'lighter';
  for (const b of beams) {
    const k = Math.max(0, b.t / BEAM_MS);
    const thick = cell * (0.25 + 0.6 * k);
    const length = (b.across ? L.COLS : L.ROWS) * cell;
    ctx.save();
    ctx.globalAlpha = Math.min(1, k * 1.6);
    if (b.across) ctx.translate(0, (b.r + 0.5) * cell);
    else {
      ctx.translate((b.c + 0.5) * cell, 0);
      ctx.rotate(Math.PI / 2);
    }
    ctx.drawImage(art.beam(b.hue), 0, -thick / 2, length, thick);
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'source-over';
}

function drawAim() {
  const angle = aimAngle();
  if (angle === null) return;
  const path = L.aimPath(state, angle);
  const gap = 0.3;
  let next = gap;
  let n = 0;
  const dot = art.marble(MARBLE_COLORS[0], cell * 0.055);
  const pale = art.marble('#8ff4ff', cell * 0.06);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let d = next;
    for (; d <= len; d += gap) {
      const k = d / len;
      stamp(n++ % 2 ? dot : pale, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k);
    }
    next = d - len;
  }
}

function drawMarbles() {
  if (state.over && !flight) return;
  const floor = L.ROWS - L.R;
  let waiting = state.balls;
  if (flight) {
    waiting = flight.total - flight.balls.length;
    drawTrails();
    flight.balls.forEach((b, i) => !b.done && stamp(marbleSprite(i), b.x, b.y));
    if (flight.firstX !== null) stamp(marbleSprite(0), flight.firstX, floor);
  }
  if (!waiting) return;
  const x = flight ? flight.x : state.x;
  ring(x * cell, floor * cell, cell * 0.25, Math.max(1.5, cell * 0.045), '#8ff4ff');
  stamp(marbleSprite(flight ? flight.balls.length : 0), x, floor);
  const tx = Math.min(L.COLS - 0.6, Math.max(0.6, x));
  text(`×${waiting}`, tx * cell, (L.ROWS + 0.62) * cell, cell * 0.44);
}

/** Short fading tails, one path per colour. */
function drawTrails() {
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const flying = flight.balls;
  for (let k = 0; k < MARBLE_COLORS.length; k++) {
    ctx.strokeStyle = MARBLE_COLORS[k];
    for (const [from, width, alpha] of [
      [4, 0.1, 0.25],
      [2, 0.18, 0.4],
    ]) {
      ctx.beginPath();
      for (let i = k; i < flying.length; i += MARBLE_COLORS.length) {
        const t = trails[i];
        if (flying[i].done || !t) continue;
        ctx.moveTo(t[from - 2] * cell, t[from - 1] * cell);
        if (from === 4) ctx.lineTo(t[0] * cell, t[1] * cell);
        ctx.lineTo(flying[i].x * cell, flying[i].y * cell);
      }
      ctx.lineWidth = cell * width;
      ctx.globalAlpha = alpha;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

function drawEffects() {
  ctx.globalCompositeOperation = 'lighter';
  for (const b of blasts) {
    const k = Math.max(0, b.t / BLAST_MS);
    ctx.globalAlpha = 0.3 * k * k * k; // the whole board flashes for an instant
    ctx.fillStyle = '#ff9a3c';
    ctx.fillRect(0, 0, L.COLS * cell, (L.ROWS + ZONE) * cell);
    ctx.globalAlpha = k;
    stamp(art.light('#ff8a1f'), b.x, b.y, (cell * (2.2 + 2.2 * (1 - k)) * dpr) / 128);
  }
  for (const o of rings) {
    const k = Math.max(0, o.t / o.life);
    const radius = o.from + (o.to - o.from) * (1 - k * k);
    ctx.globalAlpha = k;
    ring(o.x * cell, o.y * cell, radius * cell, Math.max(1.5, cell * 0.09 * k), o.color);
  }
  for (const s of sparks) {
    ctx.globalAlpha = Math.max(0, s.t / s.life);
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.arc(s.x * cell, s.y * cell, (cell * s.size) / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

function renderStatus() {
  $('score').textContent = state.turn;
  $('best').textContent = Math.max(save.best, state.turn);
  $('recall').disabled = !flight || paused;
}

function renderOverlay() {
  const ov = $('overlay');
  const showOver = state.over && !flight && slide <= 0;
  if (!paused && !showOver) return (ov.hidden = true);
  $('overlay-title').textContent = paused ? 'Pause' : 'Partie terminée';
  $('overlay-text').textContent = paused ? 'Les billes vous attendent.' : `Tour ${state.turn} · record\u00a0: ${save.best}`;
  $('overlay-actions').innerHTML = paused
    ? '<button type="button" class="btn btn-primary" data-act="resume">Reprendre</button>'
    : '<button type="button" class="btn btn-primary" data-act="new">Nouvelle partie</button>';
  ov.hidden = false;
}

function render() {
  renderStatus();
  renderOverlay();
  draw();
}

// ---- Animation ---------------------------------------------------------------

function add(list, item, max) {
  if (list.length >= max) list.shift();
  list.push(item);
}

function burst(x, y, count, speed, color, size = 0.09, life = SPARK_MS) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.65);
    add(sparks, { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: life, life, color, size }, MAX_SPARKS);
  }
}

const circle = (x, y, from, to, color, life = RING_MS) => add(rings, { x, y, from, to, color, t: life, life }, MAX_RINGS);

function addEffects(events) {
  for (const e of events) {
    const x = e.c + 0.5;
    const y = e.r + 0.5;
    if (e.type === 'hit') {
      const old = flashes.find((f) => f.r === e.r && f.c === e.c);
      if (old) old.t = FLASH_MS;
      else {
        flashes.push({ r: e.r, c: e.c, t: FLASH_MS });
        circle(x, y, 0.3, 0.62, colorOf(e.value, 70), 220);
        burst(x, y, 3, 2.5, colorOf(e.value, 75), 0.07, 300);
      }
    } else if (e.type === 'break') {
      circle(x, y, 0.2, 1, colorOf(e.value, 70));
      burst(x, y, 14, 4, colorOf(e.value, 65), 0.12);
    } else if (e.type === 'bomb') {
      add(blasts, { x, y, t: BLAST_MS }, MAX_BLASTS);
      circle(x, y, 0.4, 2.3, '#ffd23f', 460);
      circle(x, y, 0.2, 1.8, '#ff5a3c', 380);
      for (const color of ['#ffd23f', '#ff7a1f', '#ffffff']) burst(x, y, 16, 7, color, 0.13, 560);
      shake = SHAKE_MS;
    } else if (e.type === 'laser') {
      const across = e.orientation === 'h';
      const hue = hueOf(Math.ceil(flight.turn / 2)); // the colour a new laser has
      add(beams, { r: e.r, c: e.c, across, hue, t: BEAM_MS }, MAX_BEAMS);
      for (let j = 0; j < (across ? L.COLS : L.ROWS); j++) {
        burst(across ? j + 0.5 : x, across ? y : j + 0.5, 3, 2.5, `hsl(${hue} 100% 75%)`, 0.08);
      }
    } else {
      circle(x, y, 0.15, 0.7, '#ff9df0');
      burst(x, y, 10, 3, '#ffc4f6', 0.08);
    }
  }
}

function clearEffects() {
  trails = [];
  flashes = [];
  sparks = [];
  rings = [];
  beams = [];
  blasts = [];
  shake = 0;
}

const age = (list, dt) => {
  for (const o of list) o.t -= dt;
  return list.filter((o) => o.t > 0);
};

function tick(dt) {
  flashes = age(flashes, dt);
  rings = age(rings, dt);
  beams = age(beams, dt);
  blasts = age(blasts, dt);
  sparks = age(sparks, dt);
  for (const s of sparks) {
    s.x += (s.vx * dt) / 1000;
    s.y += (s.vy * dt) / 1000;
  }
  if (shake > 0) shake -= dt;
  if (slide > 0) {
    slide -= dt;
    if (slide <= 0) renderOverlay();
  }

  if (flight) {
    elapsed += dt;
    const speed = elapsed < 5000 ? 1 : elapsed < 12000 ? 2 : 3; // same path, faster
    backlog += (dt / 1000) * speed;
    flight.balls.forEach((b, i) => {
      const t = trails[i];
      trails[i] = [b.x, b.y, t ? t[0] : b.x, t ? t[1] : b.y];
    });
    while (backlog >= L.DT && !flight.done) {
      addEffects(L.stepFlight(flight));
      backlog -= L.DT;
    }
    if (flight.done) finishTurn();
  }

  draw();
  const busy = flashes.length || sparks.length || rings.length || beams.length || blasts.length || shake > 0;
  if (!flight && slide <= 0 && !busy) {
    anim.stop();
    draw(); // at rest: the pick-ups stop mid-pulse otherwise
  }
}

const anim = loop(tick, {
  onHide() {
    slide = 0;
    clearEffects();
    drag = null;
    if (flight) paused = true;
    persist();
    render();
  },
});

// ---- Actions -----------------------------------------------------------------

function launch(angle) {
  if (paused) return resume();
  if (flight || state.over) return;
  state = L.startShot(state, angle);
  if (state.shot === null) return;
  persist(); // with `shot`: killing the app now is no free retry
  flight = L.createFlight(state);
  elapsed = 0;
  backlog = 0;
  slide = 0;
  keyAim = null;
  trails = [];
  render();
  anim.start();
}

function finishTurn() {
  state = L.endTurn(state, flight);
  flight = null;
  flashes = [];
  trails = [];
  slide = SLIDE_MS;
  persist();
  renderStatus();
  renderOverlay();
}

function recall() {
  if (!flight || paused) return;
  L.recall(flight);
  finishTurn();
  draw();
  anim.start();
}

function resume() {
  paused = false;
  render();
  anim.start();
}

function newGame(ask = true) {
  if (ask && !state.over && (state.turn > 1 || flight) && !confirm('Commencer une nouvelle partie? Celle-ci sera perdue.'))
    return;
  anim.stop();
  flight = null;
  paused = false;
  slide = 0;
  clearEffects();
  drag = null;
  keyAim = null;
  keyAngle = Math.PI / 2;
  state = startGame();
  persist();
  render();
}

// ---- Input -------------------------------------------------------------------

// Slingshot: drag down from anywhere on the play area, the marbles go the opposite way.
// Mouse: the line also follows the pointer, and a click launches there.
const play = $('play');
const onControl = (e) => e.target.closest('button, a, dialog, .overlay');

function dragAngle({ x, y, to }) {
  const dx = to.x - x;
  const dy = to.y - y;
  if (dy < DRAG_DOWN_MIN || Math.hypot(dx, dy) < DRAG_MIN) return null;
  return L.clampAngle(Math.atan2(dy, -dx));
}

/** From the launch point towards a pointer; null below the floor. */
function pointerAngle({ x, y }) {
  const rect = canvas.getBoundingClientRect();
  const px = (x - rect.left) / cell;
  const py = (y - rect.top) / cell;
  if (py >= L.ROWS) return null;
  return L.clampAngle(Math.atan2(Math.max(0, L.ROWS - L.R - py), px - state.x));
}

const redraw = () => anim.running || draw();

play.addEventListener('pointerdown', (e) => {
  if (drag || e.button !== 0 || onControl(e)) return;
  if (flight || state.over) return;
  const at = { x: e.clientX, y: e.clientY };
  drag = { id: e.pointerId, ...at, to: at, mouse: e.pointerType === 'mouse', moved: false };
  keyAim = null;
  mouse = drag.mouse ? at : null;
  try {
    play.setPointerCapture(e.pointerId);
  } catch {
    /* pointer already gone */
  }
  redraw();
});

play.addEventListener('pointermove', (e) => {
  const at = { x: e.clientX, y: e.clientY };
  if (e.pointerId === drag?.id) {
    drag.to = at;
    drag.moved ||= Math.hypot(at.x - drag.x, at.y - drag.y) > CLICK_MOVE;
  } else if (drag || e.pointerType !== 'mouse' || e.buttons) return;
  if (e.pointerType === 'mouse') {
    mouse = onControl(e) && !drag ? null : at;
    keyAim = null;
  }
  redraw();
});

play.addEventListener('pointerup', (e) => {
  if (e.pointerId !== drag?.id) return;
  drag.to = { x: e.clientX, y: e.clientY };
  const done = drag;
  drag = null;
  const moved = done.moved || Math.hypot(done.to.x - done.x, done.to.y - done.y) > CLICK_MOVE;
  const angle = moved ? dragAngle(done) : done.mouse ? pointerAngle(done.to) : null;
  if (angle === null) redraw();
  else launch(angle);
});

play.addEventListener('pointercancel', (e) => {
  if (e.pointerId !== drag?.id) return;
  drag = null;
  redraw();
});

play.addEventListener('pointerleave', (e) => {
  if (e.pointerType !== 'mouse' || drag) return;
  mouse = null;
  redraw();
});

play.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

function turnAim(d) {
  if (flight || state.over) return;
  keyAngle = L.clampAngle(keyAngle + d);
  keyAim = keyAngle;
  mouse = null;
  redraw();
}

keys({
  ArrowLeft: () => turnAim(AIM_STEP),
  ArrowRight: () => turnAim(-AIM_STEP),
  ' ': (e) => !e.repeat && launch(keyAngle),
  ArrowUp: (e) => !e.repeat && launch(keyAngle),
  n: () => newGame(),
  N: () => newGame(),
});

$('recall').addEventListener('click', recall);
$('new').addEventListener('click', () => newGame());
$('overlay-actions').addEventListener('click', (e) => {
  const act = e.target.closest('button')?.dataset.act;
  if (act === 'new') newGame(false);
  else if (act === 'resume') resume();
});
addEventListener('resize', resize);

// ---- Start -------------------------------------------------------------------

persist();
render();
resize();
new ResizeObserver(resize).observe(canvas);
trackSession(GAME_ID);
startShell({
  help: {
    title: 'Comment jouer à Billes',
    html: `<p>Lancez vos billes pour casser les blocs avant qu’ils atteignent le bas.</p>
      <ul>
        <li><strong>Viser\u00a0:</strong> glissez vers le bas, comme un lance-pierre. Les billes partent dans le sens opposé et les pointillés montrent leur trajet.</li>
        <li><strong>Lancer\u00a0:</strong> relâchez. Pour annuler, remontez avant de relâcher.</li>
        <li><strong>À la souris\u00a0:</strong> les pointillés suivent le pointeur\u00a0; cliquez pour lancer. Le lance-pierre fonctionne aussi.</li>
        <li><strong>Au clavier\u00a0:</strong> ← et → pour viser, Espace ou ↑ pour lancer, N pour une nouvelle partie.</li>
        <li><strong>Blocs\u00a0:</strong> chaque coup enlève 1 au nombre\u00a0; à zéro, le bloc se brise. Les blocs à double cadre commencent avec le double.</li>
        <li><strong>Triangles\u00a0:</strong> leur long côté renvoie les billes en angle.</li>
        <li><strong>Bombes\u00a0:</strong> en se brisant, elles enlèvent le numéro du tour aux blocs tout autour.</li>
        <li><strong>Lasers\u00a0:</strong> les losanges fléchés tirent sur leur rangée ou leur colonne et enlèvent la moitié du numéro du tour. Les explosions peuvent s’enchaîner.</li>
        <li><strong>Billes à ramasser\u00a0:</strong> touchez-les pour ajouter une bille au tour suivant.</li>
        <li><strong>Rappeler\u00a0:</strong> ramène toutes les billes d’un coup et termine le tour.</li>
        <li><strong>Tour suivant\u00a0:</strong> on repart d’où la première bille est revenue, les blocs descendent d’une rangée et une nouvelle rangée apparaît.</li>
        <li><strong>Fin\u00a0:</strong> la partie se termine quand un bloc atteint la dernière rangée. Votre score est le tour atteint.</li>
      </ul>
      <p>La partie est enregistrée à chaque lancer. Si l’application se ferme pendant un tir, il est joué jusqu’au bout.</p>`,
  },
  beforeReload: persist,
});
