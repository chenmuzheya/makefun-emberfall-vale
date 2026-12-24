// config.js — screen/world constants, palette, small math helpers, projection.
// One job: the numbers and colours every other module agrees on.

export const W = 1280;            // logical canvas width  (CSS scales it to the window)
export const H = 720;             // logical canvas height
export const WORLD = { w: 3600, h: 2600 };  // the valley, in world units — far bigger than a screen
export const SY = 0.86;           // vertical squash: the angled top-down tilt of the ground plane
export const DAY_LENGTH = 420;    // seconds for one full day cycle (slow; dusk lingers)

export const PAL = {
  grass: '#7fae56', grassLight: '#93bd63', grassDark: '#679647',
  forestFloor: '#4c7740', pine: '#2e5d3a', pineLight: '#3f7a4c', oak: '#4d8a45',
  dirt: '#c9a86a', dirtEdge: '#a9854e', dirtLight: '#dcbf87',
  water: '#3e8fb8', waterLight: '#6fbcd2', waterDeep: '#2c6f96', sand: '#e3cf9e',
  rock: '#8b8fa3', rockDark: '#646a80', snow: '#f4f7fb',
  wall: '#f2e3c2', wallShade: '#e0c99c', timber: '#7a5230',
  roofRed: '#b5523c', roofSlate: '#5a6b7d', roofThatch: '#c49a4e',
  lantern: '#ffb84d', amber: '#ffcf7a', cream: '#ffeecb',
  ink: '#2c2114', panel: 'rgba(36,28,18,0.86)', panelEdge: 'rgba(255,207,122,0.55)',
  cloak: '#2f7f7a', scarf: '#d96b43',
};

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const angleTo = (ax, ay, bx, by) => Math.atan2(by - ay, bx - ax);

// Deterministic seeded RNG so the valley (trees, speckles) is identical every visit.
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// World -> screen. Objects stand upright from their ground point; only the ground tilts.
export function project(G, x, y) {
  return {
    x: (x - G.cam.x) * G.zoom + W / 2,
    y: (y - G.cam.y) * SY * G.zoom + H / 2,
  };
}
export function unproject(G, sx, sy) {
  return {
    x: (sx - W / 2) / G.zoom + G.cam.x,
    y: (sy - H / 2) / (SY * G.zoom) + G.cam.y,
  };
}

// 0 = midnight, 0.25 = dawn, 0.5 = noon, 0.68 = golden hour, 0.8 = dusk, 0.9 = night.
export function darknessAt(tod) {
  // Piecewise: how dark the overlay is at each phase of the day.
  const pts = [[0, 0.72], [0.2, 0.72], [0.28, 0.28], [0.36, 0.02], [0.62, 0.0], [0.7, 0.1], [0.78, 0.4], [0.86, 0.7], [1, 0.72]];
  for (let i = 1; i < pts.length; i++) {
    if (tod <= pts[i][0]) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      return lerp(y0, y1, (tod - x0) / (x1 - x0));
    }
  }
  return 0.62;
}
export function phaseName(tod) {
  if (tod < 0.22 || tod > 0.88) return 'Night';
  if (tod < 0.32) return 'Dawn';
  if (tod < 0.58) return 'Daytime';
  if (tod < 0.72) return 'Golden hour';
  return 'Dusk';
}
