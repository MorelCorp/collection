// Billes: the pictures. Everything with a glow is drawn once into a small canvas (a sprite)
// and copied each frame, so no shadow is computed while playing.

const TAU = Math.PI * 2;

// Saturated hues all around the wheel; neighbouring values jump three places.
const HUES = [350, 22, 46, 88, 142, 174, 198, 226, 268, 312];
export const hueOf = (value) => HUES[((value - 1) * 3) % HUES.length];
export const colorOf = (value, light = 60) => `hsl(${hueOf(value)} 95% ${light}%)`;

export const MARBLE_COLORS = ['#ff4d6d', '#ff9f1c', '#ffe14d', '#6cf05a', '#24e8c8', '#38bdf8', '#9b7bff', '#ff5ce1'];

const INK = '#140a2e';
const CORNERS = { tl: [1, 1], tr: [-1, 1], bl: [1, -1], br: [-1, -1] };
/** Where a block's number sits, in cell fractions from the cell's top left. */
export function labelAt(kind) {
  const s = CORNERS[kind];
  if (s) return { x: s[0] > 0 ? 0.33 : 0.67, y: s[1] > 0 ? 0.33 : 0.67, size: 0.3 };
  if (kind === 'bomb') return { x: 0.47, y: 0.57, size: 0.34 };
  if (kind === 'laserh' || kind === 'laserv') return { x: 0.5, y: 0.5, size: 0.31 };
  return { x: 0.5, y: 0.5, size: kind === 'double' ? 0.36 : 0.43 };
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** Rounded polygon. */
function poly(g, points, radius) {
  const n = points.length;
  g.beginPath();
  g.moveTo((points[n - 1][0] + points[0][0]) / 2, (points[n - 1][1] + points[0][1]) / 2);
  for (let i = 0; i < n; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[(i + 1) % n];
    g.arcTo(x, y, (x + nx) / 2, (y + ny) / 2, radius);
  }
  g.closePath();
}

const square = (u, pad) => [
  [pad, pad],
  [u - pad, pad],
  [u - pad, u - pad],
  [pad, u - pad],
];

/** Fill the current path with a bright gradient, a soft glow around and a light rim. */
function glossy(g, u, hue, { glow = 0.16, light = 68, deep = 44 } = {}) {
  const fill = g.createLinearGradient(u * 0.2, 0, u * 0.8, u);
  fill.addColorStop(0, `hsl(${hue} 100% ${light}%)`);
  fill.addColorStop(0.55, `hsl(${hue} 92% 56%)`);
  fill.addColorStop(1, `hsl(${(hue + 340) % 360} 88% ${deep}%)`);
  g.save();
  g.shadowColor = `hsl(${hue} 100% 62% / 0.95)`;
  g.shadowBlur = u * glow; // only ever while building a sprite
  g.fillStyle = fill;
  g.fill();
  g.restore();
  g.lineWidth = Math.max(1, u * 0.025);
  g.strokeStyle = `hsl(${hue} 100% 85% / 0.85)`;
  g.stroke();
}

function chevron(g, x, y, dx, dy, s) {
  g.beginPath();
  g.moveTo(x - dx * s * 0.5 - dy * s, y - dy * s * 0.5 - dx * s);
  g.lineTo(x + dx * s * 0.6, y + dy * s * 0.6);
  g.lineTo(x - dx * s * 0.5 + dy * s, y - dy * s * 0.5 + dx * s);
  g.stroke();
}

function star(g, x, y, outer, inner, points) {
  g.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points;
    const r = i % 2 ? inner : outer;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}

/** Draw a block of side `u` at the origin of `g`. */
function paintBlock(g, u, kind, hue) {
  const pad = u * 0.05;
  const corner = CORNERS[kind];
  if (corner) {
    const [sx, sy] = corner;
    const at = (X, Y) => [sx > 0 ? X : u - X, sy > 0 ? Y : u - Y];
    poly(g, [at(pad, pad), at(u - pad * 0.6, pad), at(pad, u - pad * 0.6)], u * 0.1);
    glossy(g, u, hue);
    // The long side shines: it is the one that sends marbles off at an angle.
    g.beginPath();
    g.moveTo(...at(u * 0.82, u * 0.11));
    g.lineTo(...at(u * 0.11, u * 0.82));
    g.lineCap = 'round';
    g.lineWidth = u * 0.045;
    g.strokeStyle = 'rgb(255 255 255 / 0.75)';
    g.stroke();
    return;
  }
  if (kind === 'laserh' || kind === 'laserv') {
    // A faint full tile (the whole cell is solid) under a bright diamond.
    poly(g, square(u, pad), u * 0.2);
    g.fillStyle = `hsl(${hue} 90% 60% / 0.28)`;
    g.fill();
    g.lineWidth = Math.max(1, u * 0.025);
    g.strokeStyle = `hsl(${hue} 100% 75% / 0.8)`;
    g.stroke();
    const m = u / 2;
    poly(g, [[m, pad], [u - pad, m], [m, u - pad], [pad, m]], u * 0.06);
    glossy(g, u, hue);
    g.lineCap = g.lineJoin = 'round';
    const h = kind === 'laserh';
    for (const [color, width] of [
      [INK, u * 0.12],
      ['#fff', u * 0.06],
    ]) {
      g.strokeStyle = color;
      g.lineWidth = width;
      for (const d of [-1, 1]) {
        chevron(g, m + (h ? d * u * 0.34 : 0), m + (h ? 0 : d * u * 0.34), h ? d : 0, h ? 0 : d, u * 0.09);
      }
    }
    return;
  }
  poly(g, square(u, pad), u * 0.2);
  glossy(g, u, hue);
  // A glint along the top.
  g.beginPath();
  g.moveTo(u * 0.22, u * 0.14);
  g.lineTo(u * 0.55, u * 0.14);
  g.lineCap = 'round';
  g.lineWidth = u * 0.055;
  g.strokeStyle = 'rgb(255 255 255 / 0.6)';
  g.stroke();
  if (kind === 'double') {
    for (const [inset, color, width] of [
      [0.12, '#fff', 0.045],
      [0.18, INK, 0.035],
    ]) {
      poly(g, square(u, u * inset), u * 0.12);
      g.strokeStyle = color;
      g.lineWidth = u * width;
      g.stroke();
    }
  }
  if (kind === 'bomb') {
    const cx = u * 0.47;
    const cy = u * 0.57;
    const r = u * 0.35;
    const body = g.createRadialGradient(cx - r * 0.45, cy - r * 0.5, r * 0.05, cx, cy, r);
    body.addColorStop(0, '#8d86b8');
    body.addColorStop(0.4, '#2e2752');
    body.addColorStop(1, '#0d0820');
    // Cap and fuse.
    g.save();
    g.translate(cx + r * 0.68, cy - r * 0.72);
    g.rotate(Math.PI / 4);
    g.fillStyle = '#1c1536';
    g.fillRect(-u * 0.09, -u * 0.05, u * 0.18, u * 0.11);
    g.restore();
    g.beginPath();
    g.moveTo(cx + r * 0.78, cy - r * 0.84);
    g.quadraticCurveTo(u * 0.77, u * 0.09, u * 0.86, u * 0.16);
    g.lineWidth = u * 0.045;
    g.strokeStyle = '#fff2c4';
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.fillStyle = body;
    g.fill();
    g.lineWidth = u * 0.025;
    g.strokeStyle = 'rgb(255 255 255 / 0.55)';
    g.stroke();
    star(g, u * 0.86, u * 0.16, u * 0.14, u * 0.055, 7);
    g.fillStyle = '#ffd21f';
    g.fill();
    g.lineWidth = u * 0.02;
    g.strokeStyle = '#ff5a1f';
    g.stroke();
    star(g, u * 0.86, u * 0.16, u * 0.06, u * 0.03, 5);
    g.fillStyle = '#fff';
    g.fill();
  }
}

/** Sprites for one board size. `cell` in CSS px; draw them at (size) CSS px. */
export function makeArt(cell, dpr) {
  const cache = new Map();
  const once = (key, make) => cache.get(key) ?? cache.set(key, make()).get(key);
  const margin = cell * 0.2; // room for the glow

  return {
    margin,
    block(kind, value) {
      const hue = hueOf(value);
      return once(`${kind}:${hue}`, () => {
        const c = canvas((cell + 2 * margin) * dpr, (cell + 2 * margin) * dpr);
        const g = c.getContext('2d');
        g.setTransform(dpr, 0, 0, dpr, margin * dpr, margin * dpr);
        paintBlock(g, cell, kind, hue);
        return c;
      });
    },
    /** A glass marble of the given radius with its halo. */
    marble(color, radius) {
      return once(`m:${color}:${radius}`, () => {
        const size = radius * 3.6 * dpr;
        const c = canvas(size, size);
        const g = c.getContext('2d');
        const m = c.width / 2;
        const r = radius * dpr;
        const halo = g.createRadialGradient(m, m, r * 0.7, m, m, m);
        halo.addColorStop(0, `${color}99`);
        halo.addColorStop(1, `${color}00`);
        g.fillStyle = halo;
        g.fillRect(0, 0, c.width, c.height);
        const fill = g.createRadialGradient(m - r * 0.35, m - r * 0.4, r * 0.05, m, m, r);
        fill.addColorStop(0, '#ffffff');
        fill.addColorStop(0.25, '#ffffff');
        fill.addColorStop(0.6, color);
        fill.addColorStop(1, color);
        g.fillStyle = fill;
        g.beginPath();
        g.arc(m, m, r, 0, TAU);
        g.fill();
        g.lineWidth = Math.max(1, r * 0.18);
        g.strokeStyle = 'rgb(20 10 46 / 0.35)';
        g.stroke();
        return c;
      });
    },
    /** A round soft light (flashes). */
    light(color) {
      return once(`l:${color}`, () => {
        const c = canvas(128, 128);
        const g = c.getContext('2d');
        const fill = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        fill.addColorStop(0, '#ffffff');
        fill.addColorStop(0.3, color);
        fill.addColorStop(1, 'rgb(0 0 0 / 0)');
        g.fillStyle = fill;
        g.fillRect(0, 0, 128, 128);
        return c;
      });
    },
    /** A beam running left to right: white core, coloured edges. */
    beam(hue) {
      return once(`b:${hue}`, () => {
        const c = canvas(8, 64);
        const g = c.getContext('2d');
        const fill = g.createLinearGradient(0, 0, 0, 64);
        fill.addColorStop(0, `hsl(${hue} 100% 60% / 0)`);
        fill.addColorStop(0.3, `hsl(${hue} 100% 60% / 0.85)`);
        fill.addColorStop(0.5, '#ffffff');
        fill.addColorStop(0.7, `hsl(${hue} 100% 60% / 0.85)`);
        fill.addColorStop(1, `hsl(${hue} 100% 60% / 0)`);
        g.fillStyle = fill;
        g.fillRect(0, 0, 8, 64);
        return c;
      });
    },
  };
}

/** The board's fixed background: night colours, patches of light, the launch zone. */
export function makeBackground(cell, dpr, cols, rows, zone) {
  const w = cols * cell;
  const h = (rows + zone) * cell;
  const floor = rows * cell;
  const c = canvas(w * dpr, h * dpr);
  const g = c.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const base = g.createLinearGradient(0, 0, w * 0.4, h);
  base.addColorStop(0, '#1b0f52');
  base.addColorStop(0.5, '#24105a');
  base.addColorStop(1, '#0d1f5c');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  const patch = (x, y, r, color) => {
    const fill = g.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * w);
    fill.addColorStop(0, `rgb(${color} / 0.55)`);
    fill.addColorStop(1, `rgb(${color} / 0)`);
    g.fillStyle = fill;
    g.fillRect(0, 0, w, h);
  };
  patch(0.05, 0.08, 0.75, '124 58 237'); // violet
  patch(1, 0.22, 0.7, '219 39 119'); // magenta
  patch(0.1, 0.52, 0.65, '13 148 136'); // teal
  patch(0.9, 0.68, 0.75, '37 99 235'); // blue
  patch(0.3, 0.86, 0.55, '147 51 234');
  g.fillStyle = 'rgb(255 255 255 / 0.2)';
  for (let r = 1; r < rows; r++) {
    for (let col = 1; col < cols; col++) g.fillRect(col * cell - 1, r * cell - 1, 2, 2);
  }
  // Launch zone: warmer, with slanted stripes.
  const warm = g.createLinearGradient(0, floor, 0, h);
  warm.addColorStop(0, '#5b1a72');
  warm.addColorStop(1, '#2a0c4a');
  g.fillStyle = warm;
  g.fillRect(0, floor, w, h - floor);
  g.save();
  g.beginPath();
  g.rect(0, floor, w, h - floor);
  g.clip();
  g.strokeStyle = 'rgb(255 120 220 / 0.09)';
  g.lineWidth = cell * 0.18;
  for (let x = -2 * cell; x < w + 2 * cell; x += cell * 0.55) {
    g.beginPath();
    g.moveTo(x, h);
    g.lineTo(x + (h - floor), floor);
    g.stroke();
  }
  g.restore();
  // The glowing floor line.
  const line = g.createLinearGradient(0, 0, w, 0);
  ['#22d3ee', '#a78bfa', '#ff5ce1', '#ffb020'].forEach((color, i) => line.addColorStop(i / 3, color));
  g.save();
  g.shadowColor = '#ff7ae0';
  g.shadowBlur = cell * 0.3 * dpr;
  g.fillStyle = line;
  g.fillRect(0, floor - 1, w, Math.max(3, cell * 0.06));
  g.restore();
  return c;
}
