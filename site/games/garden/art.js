// Jardinage: our own little drawings, as inline SVG (24×24 unless said otherwise).

const INK = '#3b2c1c';
const line = (d, color = INK, w = 1.6) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d, fill, stroke = INK, w = 1.2) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${w}" stroke-linejoin="round"/>`;
const dot = (x, y, r, fill, stroke = 'none', w = 1.2) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${w}"/>`;
const rect = (x, y, w, h, fill, rx = 1.5) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${INK}" stroke-width="1.2"/>`;
const ring = (n, f) => Array.from({ length: n }, (_, i) => f((360 / n) * i)).join('');

const flower = (petal, heart) =>
  ring(6, (a) => `<ellipse cx="12" cy="6.4" rx="3.2" ry="4.6" fill="${petal}" stroke="${INK}" stroke-width=".9" transform="rotate(${a} 12 12)"/>`) +
  dot(12, 12, 3, heart, INK, 0.9);

export const ICONS = {
  corn:
    shape('M12 2c3.4 1.6 5 5.4 5 9.5S15.4 19 12 20c-3.4-1-5-4.4-5-8.5S8.6 3.6 12 2z', '#f2c14e') +
    line('M10 5.5v12M14 5.5v12M7.6 9.5h8.8M7.4 13.5h9.2', '#a86f12', 0.9) +
    shape('M12 22c-5.5-.6-8-5-7.6-10.5C7.5 14 10.5 17 12 22zM12 22c5.5-.6 8-5 7.6-10.5C16.5 14 13.5 17 12 22z', '#6f9e3d'),
  bean:
    shape('M17.5 2.5c3 5 1.6 12-3 16s-9.5 3.8-11 1.6c-1-1.8 1.200-2.400 4-4.600 4.500-3.500 6-7 6.500-11.5.200-1.8 2.200-2.7 3.5-1.5z', '#5f9e4a') +
    dot(14.6, 8.4, 1.5, '#b6dc8e') + dot(12.4, 12.8, 1.5, '#b6dc8e') + dot(8.6, 16.6, 1.5, '#b6dc8e'),
  pumpkin:
    shape('M12 7c2-1.800 9-1.500 9.5 5.5.400 6-3.5 8.500-6 8-1.5 1.200-5.5 1.200-7 0-2.5.500-6.400-2-6-8C3 5.500 10 5.200 12 7z', '#e8762c') +
    line('M12 7.5c-3 2.500-3 10 0 13M12 7.5c3 2.500 3 10 0 13', '#9c4310', 1) +
    line('M12 7c0-2.5 1-4 3.5-4.500', '#4f7a2a', 2.2),
  tulip:
    line('M12 13v9M12 21c-4 0-5.5-3-6-5 3 0 5.5 1.500 6 5', '#4f7a2a') +
    shape('M5.500 3.500 9 7l3-4.500L15 7l3.500-3.500c1 6-1.5 10.500-6.5 10.500S4.500 9.500 5.500 3.500z', '#d8453f'),
  hydrangea:
    [[8, 8], [15.5, 7.5], [12, 12.5], [6.5, 14], [17.5, 14], [12, 18.5]]
      .map(([x, y]) => dot(x, y, 3.8, '#6fa3e0', INK, 0.9) + dot(x, y, 1, '#eef4ff')).join(''),
  iris:
    line('M12 13v9', '#4f7a2a') +
    shape('M12 2c3 2.500 3.500 6 0 9.500C8.500 8 9 4.500 12 2z', '#8a63d2') +
    shape('M11.5 12C9 8 3.500 8 2.500 13c3-1 6 0 9-1zM12.5 12c2.5-4 8-4 9 1-3-1-6 0-9-1z', '#6b46c1') +
    dot(12, 12.200, 1.6, '#f2c14e'),
  hyacinth:
    line('M12 14v8M12 22c-3.500-1-5-4-5-6M12 22c3.500-1 5-4 5-6', '#4f7a2a') +
    [[12, 3.6], [9.2, 6.8], [14.8, 6.8], [12, 9.4], [8.8, 12], [15.2, 12], [12, 14.2]]
      .map(([x, y]) => dot(x, y, 2.6, '#d65f9d', INK, 0.8)).join(''),
  crocus:
    line('M12 14v8M8 22l-3-8M16 22l3-8', '#4f7a2a') +
    shape('M5.500 6c4 1 5 4 6.5 8C8 14.500 5 11 5.500 6zM18.5 6c-4 1-5 4-6.5 8 4 .5 7-3 6.500-8z', '#a98ae6') +
    shape('M12 2.500c3.500 4 3.500 8 0 11.500-3.500-3.500-3.500-7.500 0-11.500z', '#8a63d2') +
    line('M12 8v5', '#f2a62c'),
  daffodil: flower('#f7d354', '#e8762c'),
  apiary:
    shape('M12 2.500 20 7v10l-8 4.500L4 17V7z', '#f2c14e') +
    shape('M12 7.500 16 10v5l-4 2.500L8 15v-5z', '#fbe29a', '#a86f12'),
  bee:
    `<ellipse cx="8.500" cy="8" rx="3.500" ry="4.500" fill="#e6f0fa" stroke="${INK}" transform="rotate(-30 8.5 8)"/>` +
    `<ellipse cx="14.500" cy="7" rx="3.500" ry="4.500" fill="#e6f0fa" stroke="${INK}" transform="rotate(20 14.5 7)"/>` +
    `<ellipse cx="12" cy="15" rx="8" ry="6" fill="#f2c14e" stroke="${INK}" stroke-width="1.2"/>` +
    line('M10 9.500v11M14 9.500v11', INK, 2) + dot(17.5, 14, 0.9, INK),
  apple:
    shape('M12 7.500c1.500-1.500 8-2 8 5 0 5-3 9.500-5.500 9.500-1 0-1.5-.8-2.500-.8s-1.500.8-2.500.8C7 22 4 17.500 4 12.500c0-7 6.500-6.500 8-5z', '#d8453f') +
    line('M12 7c0-2.500 1-4 2.500-5') + shape('M13 5c1-2.500 4-3 6-2-1 2.500-3.500 3.500-6 2z', '#6f9e3d'),
  peach:
    shape('M12 7c2.500-2.500 9-1.5 9 5.5s-5.500 9.500-9 9.500-9-2.500-9-9.500S9.500 4.500 12 7z', '#f5a25d') +
    line('M12 7.500c-2.500 3.500-2.500 8 0 13', '#b85a1e') + shape('M12 6.500C12 3 15 1.500 18.500 2.500 17 5.500 15 6.800 12 6.500z', '#6f9e3d'),
  blackberry:
    [[9, 9], [15, 9], [6.8, 13.5], [12, 13], [17.2, 13.5], [9, 17.5], [15, 17.5], [12, 20.5]]
      .map(([x, y]) => dot(x, y, 3, '#4a2e6b', '#241238', 0.8) + dot(x - 0.8, y - 0.9, 0.7, '#b69bd9')).join('') +
    shape('M12 7C9 3 6 3.5 5 5c2 2.500 5 3 7 2zm0 0c3-4 6-3.500 7-2-2 2.500-5 3-7 2z', '#6f9e3d'),
  raspberry:
    [[9, 9.5], [15, 9.5], [7.5, 13.5], [12, 13], [16.500, 13.500], [9.5, 17], [14.500, 17], [12, 20]]
      .map(([x, y]) => dot(x, y, 2.9, '#d6416b', '#7a1f3b', 0.8) + dot(x - 0.8, y - 0.9, 0.7, '#ffd0dd')).join('') +
    shape('M12 8 6 5l4-.5L12 2l2 2.500 4 .5z', '#6f9e3d'),
  jars:
    rect(5, 7, 14, 14, '#bfe0ea', 3) + rect(6.500, 3, 11, 3.500, '#c9a15a') + line('M8 12h8M8 16h8', '#3d7f93'),
  pantry:
    rect(3, 3, 18, 18, '#c9a15a') + line('M3 10h18M3 16h18M12 3v18') + dot(10, 7, 0.9, INK) + dot(14, 7, 0.9, INK),
  shovel:
    line('M12 3v10M8.500 3h7', '#8a5a2b', 2.4) + shape('M7 13h10v4c0 3-2.500 5-5 5s-5-2-5-5z', '#a9b4bd'),
  bowl:
    dot(8, 9, 3.500, '#d8453f', INK) + dot(15, 8.500, 3.500, '#f5a25d', INK) + dot(12, 10.500, 3, '#6b46c1', INK) +
    shape('M2.500 11.500h19c-.5 6-4.500 9.500-9.5 9.500s-9-3.500-9.5-9.500z', '#7fb3c9'),
  barrel:
    shape('M6 4h12c2.500 4.500 2.500 11.500 0 16H6c-2.500-4.500-2.500-11.500 0-16z', '#b9824a') +
    line('M5 9h14M5 15h14', '#4a3320', 1.8) + line('M10 4v16M14 4v16', '#7a5030', 0.9),
  casserole:
    shape('M4 10h16v7c0 2.500-2 4-4 4H8c-2 0-4-1.500-4-4z', '#c4553d') + line('M2 11h2M20 11h2') +
    shape('M4 10c0-5 16-5 16 0z', '#e07a5f') + dot(12, 5, 1.500, INK),
  labels:
    shape('M3 4h9l9 9-8 8-10-10z', '#f3e2b3') + dot(7.500, 8.500, 1.500, '#8a6a3a') + line('M10 13l5 5M12.500 10.500l4.500 4.500'),
  hivetool:
    shape('M15 2l5 3-9 14-5 3-1-5z', '#a9b4bd') + line('M8 16l4 2.500'),
  pitchfork:
    line('M12 22V11M6 3v5c0 2 2.500 3 6 3s6-1 6-3V3M12 3v8', '#59636b', 2.2) + line('M12 15v7', '#8a5a2b', 2.6),
  trimmer:
    line('M5 3l10 12M19 3 9 15', '#59636b', 2.4) + dot(7, 18.500, 3, 'none', '#c4553d', 2.2) + dot(17, 18.500, 3, 'none', '#c4553d', 2.2),
  wheelbarrow:
    shape('M4 7h16l-4 9H8z', '#6f9e3d') + line('M2 4l2 3M14 16l3 5M8 16l-1 3') + dot(7, 19.500, 2.800, '#59636b', INK),
  mulch:
    shape('M2 20c3-8 6-11 10-11s7 3 10 11z', '#8a5a2b') + line('M6 18l3-2M11 14l3 2M15 18l3-1M9 19h4', '#e0b878', 1.4) +
    line('M12 9V4M12 6c2-3 4-3 5-2', '#4f7a2a'),
  tractor:
    rect(3, 9, 12, 7, '#d8453f') + rect(9, 3, 7, 7, '#bfe0ea') + line('M5 9V5') +
    dot(7, 17.500, 4, '#4a4a4a', INK) + dot(18, 18.500, 3, '#4a4a4a', INK) + dot(7, 17.500, 1.500, '#f2c14e') + dot(18, 18.500, 1.100, '#f2c14e'),
  carving:
    shape('M3 21l6-6 3 3c-3 3-6 3.500-9 3z', '#8a5a2b') + shape('M9 15 21 3c1 6-3 12-9 15z', '#cfd8de'),
  seeder:
    shape('M6 3h12l-3 9H9z', '#7fb3c9') + line('M9 12l-2 4M15 12l2 4M12 12v3') +
    dot(7, 19.500, 1.800, '#8a5a2b') + dot(12, 19, 1.800, '#8a5a2b') + dot(17, 19.500, 1.800, '#8a5a2b'),
  shed:
    shape('M3 10 12 3l9 7v11H3z', '#c98e5a') + rect(9, 13, 6, 8, '#6b4423', 0.5) + line('M2 11l10-8 10 8', '#8a3b2a', 2.200),
  rain:
    shape('M7 13a4.500 4.500 0 0 1 .5-9 5.500 5.500 0 0 1 10.200 1.500A3.800 3.800 0 0 1 17 13z', '#cfe0ee') +
    line('M8 16l-1.500 4M13 16l-1.500 5M18 16l-1.500 4', '#2b6cb0', 2),
  drop: shape('M12 2.500c4 5.500 7 9 7 12.500a7 7 0 0 1-14 0c0-3.500 3-7 7-12.500z', '#5b9bd5'),
  market:
    rect(5, 11, 14, 10, '#e9d3a0', 0.5) + shape('M3 4h18l1 6c-1.500 1.800-3.500 1.800-5 0-1.500 1.800-3.500 1.800-5 0-1.500 1.800-3.500 1.800-5 0-1.500 1.800-3.500 1.800-5 0z', '#d8453f') +
    line('M8 4.500v5M16 4.500v5', '#fff', 1.6) + rect(9, 15, 6, 6, '#8a5a2b', 0.5),
  basket:
    line('M7 10c0-9 10-9 10 0', '#8a5a2b', 2) + shape('M3 10h18l-2.500 10.500h-13z', '#d9a45b') + line('M6 14h12M7 17.500h10M10 10l.5 10M14 10l-.5 10', '#8a5a2b', 1),
  compost:
    shape('M3 21c2-6 5-9 9-9s7 3 9 9z', '#6b4a2e') + line('M12 12V6', '#4f7a2a', 2) +
    shape('M12 8C8 9 6 7 5.500 4 9 3 11.5 4.500 12 8zM12 7c3 1 6-.5 6.500-4C15 2 12.500 3.500 12 7z', '#7cb342'),
  star: shape('M12 2.500l2.900 6 6.600.9-4.800 4.600 1.200 6.500L12 17.400l-5.900 3.100 1.200-6.500L2.500 9.400l6.600-.9z', '#f2c14e'),
  hat:
    `<ellipse cx="12" cy="15" rx="11" ry="4.800" fill="#e8c170" stroke="${INK}" stroke-width="1.2"/>` +
    shape('M6.500 14.500C6 8 8.500 5.500 12 5.500s6 2.500 5.500 9c-2.500 1.800-8.500 1.800-11 0z', '#f2d48f') +
    line('M6.600 12c2.800 1.600 8 1.600 10.800 0', '#d9009b', 2.200),
  check: line('M5 12.500l4.500 4.500L19 7.500', '#fff', 3.6),
  cross: line('M5.500 5.500l13 13M18.500 5.500l-13 13', '#fff', 6) + line('M5.500 5.500l13 13M18.500 5.500l-13 13', '#c4007c', 3.400),
  undo: line('M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12h-2', 'currentColor', 2.200),
};

/** An inline <svg> of a drawing. `attrs` go on the svg tag (x, y, width inside another svg). */
export const icon = (name, attrs = '') =>
  `<svg class="i" viewBox="0 0 24 24" aria-hidden="true" ${attrs}>${ICONS[name]}</svg>`;
