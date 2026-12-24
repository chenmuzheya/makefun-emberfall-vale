// world.js — the valley itself: landmark positions, the road network, river, lake,
// forests, fields, houses, trees, collectible shards, colliders, and terrainAt(),
// which answers "what am I standing on, and how fast does it let me move?".
// Route choice matters here: roads are swift, forest and shallow water are slow.

import { WORLD, clamp, dist, makeRng } from './config.js';

export const LAKE = { x: 2600, y: 1500, rx: 620, ry: 430 };
export const RIVER = [[1880, -40], [1980, 320], [2060, 640], [2130, 950], [2200, 1180], [2330, 1330], [2460, 1440]];
export const BRIDGE = { x: 2135, y: 1010, angle: Math.atan2(950 - 1180, 2130 - 2200) };

export const LANDMARKS = [
  { id: 'village',   name: 'Emberfall Village', x: 1150, y: 1900, r: 330, icon: '⌂' },
  { id: 'windmill',  name: 'Windmill Hill',     x: 900,  y: 950,  r: 300, icon: '✦' },
  { id: 'dock',      name: 'Lakeside Dock',     x: 1960, y: 1560, r: 240, icon: '⚓' },
  { id: 'lake',      name: 'Lake Lumen',        x: 2600, y: 1500, r: 560, icon: '≈' },
  { id: 'lighthouse',name: 'Emberwatch Light',  x: 3050, y: 820,  r: 300, icon: '☀' },
  { id: 'fields',    name: 'Sunfield Farms',    x: 1750, y: 2220, r: 340, icon: '♧' },
  { id: 'stones',    name: 'The Standing Stones', x: 3150, y: 2250, r: 300, icon: '◆' },
  { id: 'shrine',    name: 'Mountain Shrine',   x: 1750, y: 340,  r: 320, icon: '⛰' },
];
export const landmark = (id) => LANDMARKS.find((l) => l.id === id);

// Dirt roads: the route network. Every landmark is reachable by road; shortcuts exist
// (forest, wading, the rowboat) and each one trades speed against distance.
export const ROADS = [
  [[1150, 1900], [1060, 1620], [985, 1330], [925, 1080], [900, 970]],                    // village -> windmill
  [[1150, 1900], [1420, 1810], [1700, 1700], [1960, 1570]],                              // village -> dock
  [[1150, 1900], [1400, 1560], [1750, 1280], [2135, 1010], [2520, 900], [2900, 845], [3030, 850]], // village -> bridge -> lighthouse
  [[900, 950], [1180, 700], [1480, 500], [1720, 380]],                                   // windmill -> mountain pass -> shrine
  [[1150, 2050], [1450, 2190], [1750, 2240], [2250, 2330], [2750, 2300], [3130, 2260]],  // village -> fields -> stones
  [[1960, 1570], [2130, 1900], [2380, 2140], [2750, 2300]],                              // dock -> south shore -> stones road
  [[3030, 850], [3220, 1250], [3260, 1750], [3160, 2220]],                               // lighthouse -> east shore -> stones
  [[1750, 380], [1980, 640], [2135, 1010]],                                              // shrine -> river ford path -> bridge
];

export const FORESTS = [
  { x: 380, y: 1150, r: 520 }, { x: 520, y: 560, r: 420 }, { x: 300, y: 1850, r: 380 },
  { x: 1300, y: 420, r: 300 }, { x: 3050, y: 2450, r: 360 }, { x: 3350, y: 1450, r: 300 },
  { x: 2450, y: 620, r: 280 }, { x: 700, y: 2380, r: 320 },
];
export const FIELDS = [
  { x: 1520, y: 2070, w: 460, h: 300, crop: 'wheat' },
  { x: 1520, y: 2400, w: 380, h: 180, crop: 'green' },
  { x: 2050, y: 2120, w: 330, h: 240, crop: 'plough' },
];

// Village houses ring the plaza; the post office and bakery are quest anchors.
export const HOUSES = [
  { x: 1150, y: 1760, w: 150, h: 104, roof: 'red',   label: 'POST',   kind: 'post' },
  { x: 965,  y: 1835, w: 118, h: 92,  roof: 'slate', label: 'BAKERY', kind: 'bakery' },
  { x: 1345, y: 1840, w: 124, h: 94,  roof: 'thatch', label: 'INN',   kind: 'inn' },
  { x: 920,  y: 2010, w: 108, h: 86,  roof: 'red' },
  { x: 1385, y: 2025, w: 112, h: 88,  roof: 'slate' },
  { x: 1030, y: 2145, w: 104, h: 82,  roof: 'thatch' },
  { x: 1280, y: 2155, w: 108, h: 84,  roof: 'red' },
  { x: 820,  y: 1905, w: 96,  h: 78,  roof: 'slate' },
  { x: 1490, y: 1950, w: 100, h: 80,  roof: 'red' },
  { x: 1090, y: 1645, w: 100, h: 80,  roof: 'thatch' },
  { x: 1265, y: 1655, w: 96,  h: 78,  roof: 'slate' },
];
export const POST_DOOR = { x: 1150, y: 1835 };
export const WINDMILL = { x: 900, y: 930 };
export const LIGHTHOUSE = { x: 3050, y: 800 };
export const SHRINE = { x: 1750, y: 330 };
export const DOCK = { x: 1960, y: 1560 };
export const STONES = { x: 3150, y: 2250 };

// Twelve sky-lantern shards, tucked off the beaten path to reward detours.
const SHARD_SPOTS = [
  [420, 1080], [1330, 620], [2600, 1500], [3220, 1080], [700, 2320], [2380, 2280],
  [1750, 205], [560, 420], [2960, 1960], [1620, 1180], [880, 760], [3300, 2380],
];
export function makeShardList() {
  return SHARD_SPOTS.map(([x, y], i) => ({ id: i, x, y, taken: false }));
}

// ---- distance helpers -------------------------------------------------------
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return dist(px, py, ax + dx * t, ay + dy * t);
}
function polyDist(px, py, pts) {
  let m = Infinity;
  for (let i = 1; i < pts.length; i++) m = Math.min(m, segDist(px, py, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]));
  return m;
}
export const roadDistAt = (x, y) => Math.min(...ROADS.map((r) => polyDist(x, y, r)));
export const riverDistAt = (x, y) => polyDist(x, y, RIVER);
export const lakeNorm = (x, y) => Math.hypot((x - LAKE.x) / LAKE.rx, (y - LAKE.y) / LAKE.ry);

// Coarse grid cache so terrainAt() stays cheap every frame.
const CELL = 40, GW = Math.ceil(WORLD.w / CELL), GH = Math.ceil(WORLD.h / CELL);
const grid = new Float32Array(GW * GH * 2);
for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
  const x = gx * CELL + CELL / 2, y = gy * CELL + CELL / 2, i = (gy * GW + gx) * 2;
  grid[i] = roadDistAt(x, y);
  grid[i + 1] = riverDistAt(x, y);
}
function gridAt(x, y, k) {
  const gx = clamp(Math.floor(x / CELL), 0, GW - 1), gy = clamp(Math.floor(y / CELL), 0, GH - 1);
  return grid[(gy * GW + gx) * 2 + k];
}

export function inForest(x, y) {
  return FORESTS.some((f) => dist(x, y, f.x, f.y) < f.r);
}
export function isDeepWater(x, y) {
  return lakeNorm(x, y) < 0.8 || (gridAt(x, y, 1) < 20 && lakeNorm(x, y) >= 1);
}
export function isWater(x, y) {
  return lakeNorm(x, y) < 1 || gridAt(x, y, 1) < 42;
}

// What the ground does to your speed. This is the route-choice system in one table.
export function terrainAt(x, y) {
  const ln = lakeNorm(x, y), rd = gridAt(x, y, 0), rv = gridAt(x, y, 1);
  if (dist(x, y, BRIDGE.x, BRIDGE.y) < 78) return { type: 'bridge', speed: 1.22, label: 'On the bridge' };
  if (ln < 0.8) return { type: 'deep', speed: 0, label: 'Deep water' };
  if (ln < 1) return { type: 'shallow', speed: 0.42, label: 'Wading — slow going' };
  if (rv < 20) return { type: 'deep', speed: 0, label: 'The river runs deep here' };
  if (rv < 44) return { type: 'shallow', speed: 0.45, label: 'Wading the river' };
  if (rd < 34) return { type: 'road', speed: 1.28, label: 'On the road — swift!' };
  if (dist(x, y, 1150, 1930) < 190) return { type: 'plaza', speed: 1.15, label: 'Village plaza' };
  if (y < 240) return { type: 'rock', speed: 0.68, label: 'Mountain rock' };
  if (dist(x, y, WINDMILL.x, WINDMILL.y) < 300) return { type: 'hill', speed: 0.86, label: 'Windmill Hill' };
  for (const f of FIELDS) if (x > f.x && x < f.x + f.w && y > f.y && y < f.y + f.h)
    return { type: 'field', speed: 0.88, label: 'Through the crops' };
  if (inForest(x, y)) return { type: 'forest', speed: 0.72, label: 'Pine forest — slow off-road' };
  if (ln < 1.09) return { type: 'sand', speed: 0.9, label: 'Lakeshore sand' };
  return { type: 'grass', speed: 1, label: 'Open meadow' };
}

// ---- scenery generation (seeded, same valley every visit) -------------------
function clearOf(x, y) {
  if (lakeNorm(x, y) < 1.12 || gridAt(x, y, 0) < 62 || gridAt(x, y, 1) < 70) return false;
  if (dist(x, y, 1150, 1930) < 400 || dist(x, y, WINDMILL.x, WINDMILL.y) < 190) return false;
  if (dist(x, y, LIGHTHOUSE.x, LIGHTHOUSE.y) < 170 || dist(x, y, SHRINE.x, SHRINE.y) < 210) return false;
  if (dist(x, y, STONES.x, STONES.y) < 200 || dist(x, y, DOCK.x, DOCK.y) < 150) return false;
  for (const f of FIELDS) if (x > f.x - 30 && x < f.x + f.w + 30 && y > f.y - 30 && y < f.y + f.h + 30) return false;
  for (const h of HOUSES) if (Math.abs(x - h.x) < h.w / 2 + 46 && Math.abs(y - h.y) < h.h / 2 + 60) return false;
  return true;
}

export const TREES = (() => {
  const rng = makeRng(20261224), trees = [];
  for (const f of FORESTS) {
    const n = Math.floor(f.r * 0.55);
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * f.r;
      const x = f.x + Math.cos(a) * r, y = f.y + Math.sin(a) * r * 0.9;
      if (x > 40 && x < WORLD.w - 40 && y > 200 && y < WORLD.h - 40 && clearOf(x, y))
        trees.push({ x, y, s: 0.8 + rng() * 0.55, pine: rng() < 0.78, tone: rng() });
    }
  }
  for (let i = 0; i < 260; i++) { // scattered singles and copses
    const x = 60 + rng() * (WORLD.w - 120), y = 260 + rng() * (WORLD.h - 340);
    if (clearOf(x, y)) trees.push({ x, y, s: 0.75 + rng() * 0.5, pine: rng() < 0.45, tone: rng() });
  }
  // a ceremonial pine avenue up Windmill Hill and around the shrine
  for (let i = 0; i < 7; i++) {
    trees.push({ x: 800 - i * 6, y: 1080 - i * 46, s: 1.05, pine: true, tone: 0.3 });
    trees.push({ x: 1005 + i * 6, y: 1080 - i * 46, s: 1.05, pine: true, tone: 0.6 });
  }
  return trees.sort((a, b) => a.y - b.y);
})();

export const ROCKS = (() => {
  const rng = makeRng(777), rocks = [];
  for (let i = 0; i < 130; i++) {
    const x = 60 + rng() * (WORLD.w - 120), y = 200 + rng() * (WORLD.h - 280);
    if (clearOf(x, y) && lakeNorm(x, y) > 1.02) rocks.push({ x, y, s: 0.5 + rng(), tone: rng() });
  }
  return rocks;
})();

// Solid things the courier walks around (rects for houses, circles for the rest).
export const COLLIDERS = [
  ...HOUSES.map((h) => ({ x: h.x, y: h.y + 6, hw: h.w / 2 - 4, hh: h.h / 2 - 2 })),
  { x: WINDMILL.x, y: WINDMILL.y + 18, r: 52 },
  { x: LIGHTHOUSE.x, y: LIGHTHOUSE.y + 16, r: 44 },
  { x: SHRINE.x, y: SHRINE.y, r: 40 },
  ...Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2;
    return { x: STONES.x + Math.cos(a) * 105, y: STONES.y + Math.sin(a) * 82, r: 24 };
  }),
];
