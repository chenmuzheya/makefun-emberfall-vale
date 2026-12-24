// render.js — drawing the valley. The static ground (grass, lake, river, roads,
// fields, plaza, bridge, dock) is baked once into an offscreen canvas, so the
// minimap and full map can show the exact same world. Each frame then draws
// water sparkle, y-sorted trees/buildings/people, particles, and the day-cycle
// tint with lantern light punched through the dark. All art is code-drawn.

import { W, H, WORLD, SY, PAL, clamp, lerp, dist, makeRng, project, darknessAt } from './config.js';
import {
  LAKE, RIVER, BRIDGE, ROADS, FORESTS, FIELDS, HOUSES, TREES, ROCKS,
  WINDMILL, LIGHTHOUSE, SHRINE, DOCK, STONES, lakeNorm, terrainAt,
} from './world.js';
import { GIVERS, drawPerson, drawSpeech } from './npcs.js';
import { drawCourier, drawParkedBike, drawMooredBoat } from './player.js';
import { currentObjective } from './quests.js';
import { spawnParticle } from './state.js';

let ground = null;
const nameLabels = [];
const overlay = document.createElement('canvas');
overlay.width = W; overlay.height = H;

const ROOFS = { red: PAL.roofRed, slate: PAL.roofSlate, thatch: PAL.roofThatch };

// ---- baked ground -----------------------------------------------------------
export function buildGround() {
  if (ground) return ground;
  const c = document.createElement('canvas');
  c.width = WORLD.w; c.height = WORLD.h;
  const g = c.getContext('2d');
  const rng = makeRng(4242);

  const base = g.createLinearGradient(0, 0, 0, WORLD.h);
  base.addColorStop(0, '#6f9c4e'); base.addColorStop(0.5, PAL.grass); base.addColorStop(1, '#86b25c');
  g.fillStyle = base; g.fillRect(0, 0, WORLD.w, WORLD.h);
  for (let i = 0; i < 850; i++) { // meadow mottling
    g.fillStyle = ['rgba(147,189,99,0.16)', 'rgba(103,150,71,0.16)', 'rgba(190,205,110,0.10)'][i % 3];
    g.beginPath();
    g.ellipse(rng() * WORLD.w, rng() * WORLD.h, 40 + rng() * 150, 26 + rng() * 80, rng() * 3, 0, Math.PI * 2);
    g.fill();
  }
  for (const f of FORESTS) { // forest floor
    for (let i = 0; i < 64; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * f.r;
      g.fillStyle = `rgba(60,96,52,${0.09 + rng() * 0.11})`;
      g.beginPath();
      g.ellipse(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r * 0.9, 46 + rng() * 80, 34 + rng() * 54, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Windmill Hill contours
  for (let i = 5; i > 0; i--) {
    g.fillStyle = `rgba(170,196,105,${0.1 + (5 - i) * 0.05})`;
    g.beginPath(); g.ellipse(WINDMILL.x, WINDMILL.y + 30, i * 74, i * 56, 0, 0, Math.PI * 2); g.fill();
  }
  // crop fields with rows
  for (const f of FIELDS) {
    g.fillStyle = f.crop === 'wheat' ? '#d9b45c' : f.crop === 'green' ? '#6f9a4a' : '#8a6b45';
    g.beginPath(); g.roundRect(f.x, f.y, f.w, f.h, 26); g.fill();
    g.strokeStyle = f.crop === 'wheat' ? 'rgba(160,120,40,0.5)' : 'rgba(50,80,35,0.45)';
    g.lineWidth = 5;
    for (let y = f.y + 18; y < f.y + f.h - 8; y += 26) {
      g.beginPath(); g.moveTo(f.x + 12, y); g.lineTo(f.x + f.w - 12, y); g.stroke();
    }
    g.strokeStyle = 'rgba(122,82,48,0.8)'; g.lineWidth = 6;
    g.beginPath(); g.roundRect(f.x, f.y, f.w, f.h, 26); g.stroke();
  }
  // northern mountains
  const peaks = [];
  for (let x = -100; x <= WORLD.w + 100; x += 190) peaks.push([x, 90 + rng() * 150]);
  g.fillStyle = PAL.rockDark;
  g.beginPath(); g.moveTo(-100, 340);
  for (const [x, y] of peaks) { g.lineTo(x + 95, y); g.lineTo(x + 190, 300 + rng() * 40); }
  g.lineTo(WORLD.w + 100, 340); g.closePath(); g.fill();
  peaks.forEach(([x, y], i) => {
    const px = x + 95;
    g.fillStyle = i % 2 ? '#7d8299' : '#9398ad';
    g.beginPath(); g.moveTo(px - 150, 330); g.lineTo(px, y); g.lineTo(px + 40, 330); g.closePath(); g.fill();
    g.fillStyle = PAL.snow;
    g.beginPath();
    g.moveTo(px - 42, y + 52); g.lineTo(px, y); g.lineTo(px + 42, y + 52);
    g.lineTo(px + 16, y + 40); g.lineTo(px, y + 56); g.lineTo(px - 18, y + 38);
    g.closePath(); g.fill();
  });
  // lake: sand rim, then water
  g.fillStyle = PAL.sand;
  g.beginPath(); g.ellipse(LAKE.x, LAKE.y, LAKE.rx * 1.045, LAKE.ry * 1.06, 0, 0, Math.PI * 2); g.fill();
  const wg = g.createRadialGradient(LAKE.x - 120, LAKE.y - 90, 80, LAKE.x, LAKE.y, LAKE.rx);
  wg.addColorStop(0, PAL.waterLight); wg.addColorStop(0.55, PAL.water); wg.addColorStop(1, PAL.waterDeep);
  g.fillStyle = wg;
  g.beginPath(); g.ellipse(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(220,245,252,0.5)'; g.lineWidth = 5;
  g.beginPath(); g.ellipse(LAKE.x, LAKE.y, LAKE.rx * 0.985, LAKE.ry * 0.98, 0, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = 4;
  for (let i = 0; i < 46; i++) { // baked wavelets so the lake is never a flat disc
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 0.9;
    const x = LAKE.x + Math.cos(a) * LAKE.rx * r, y = LAKE.y + Math.sin(a) * LAKE.ry * r;
    g.beginPath(); g.arc(x, y, 16 + rng() * 26, 0.15 * Math.PI, 0.55 * Math.PI); g.stroke();
  }
  // river: sand banks, water, bright centre
  const strokePath = (pts, width, style) => {
    g.strokeStyle = style; g.lineWidth = width; g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.stroke();
  };
  strokePath(RIVER, 96, PAL.sand);
  strokePath(RIVER, 78, PAL.water);
  strokePath(RIVER, 42, 'rgba(111,188,210,0.75)');
  // lighthouse cliff + shrine plateau + stones ring
  g.fillStyle = '#9aa0b4';
  g.beginPath(); g.ellipse(LIGHTHOUSE.x, LIGHTHOUSE.y + 46, 190, 118, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#b9bdc9';
  g.beginPath(); g.ellipse(SHRINE.x, SHRINE.y + 26, 230, 128, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(90,95,115,0.55)'; g.lineWidth = 5;
  g.beginPath(); g.ellipse(SHRINE.x, SHRINE.y + 26, 168, 92, 0, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(76,110,66,0.5)';
  g.beginPath(); g.ellipse(STONES.x, STONES.y, 190, 148, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(255,233,168,0.4)'; g.lineWidth = 4; g.setLineDash([14, 12]);
  g.beginPath(); g.ellipse(STONES.x, STONES.y, 132, 104, 0, 0, Math.PI * 2); g.stroke();
  g.setLineDash([]);
  // roads: dark edge, dirt, pale centre, scattered stones
  for (const road of ROADS) {
    strokePath(road, 62, PAL.dirtEdge);
    strokePath(road, 52, PAL.dirt);
    strokePath(road, 34, 'rgba(220,191,135,0.6)');
  }
  for (const road of ROADS) for (let i = 1; i < road.length; i++) {
    const [ax, ay] = road[i - 1], [bx, by] = road[i];
    const n = Math.floor(dist(ax, ay, bx, by) / 26);
    for (let k = 0; k < n; k++) {
      const t = k / n;
      g.fillStyle = rng() < 0.5 ? 'rgba(150,118,70,0.5)' : 'rgba(235,214,165,0.55)';
      g.beginPath();
      g.arc(lerp(ax, bx, t) + (rng() - 0.5) * 40, lerp(ay, by, t) + (rng() - 0.5) * 40, 2 + rng() * 3.4, 0, Math.PI * 2);
      g.fill();
    }
  }
  // village plaza cobbles
  g.fillStyle = '#c9b18a';
  g.beginPath(); g.ellipse(1150, 1935, 205, 142, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(140,112,70,0.5)'; g.lineWidth = 4;
  for (let r = 36; r < 205; r += 34) {
    g.beginPath(); g.ellipse(1150, 1935, r, r * 0.69, 0, 0, Math.PI * 2); g.stroke();
  }
  // dock planks reaching into the lake
  g.fillStyle = '#9a6f42'; g.fillRect(1852, 1534, 196, 52);
  g.strokeStyle = 'rgba(90,60,30,0.65)'; g.lineWidth = 3;
  for (let x = 1866; x < 2048; x += 22) { g.beginPath(); g.moveTo(x, 1534); g.lineTo(x, 1586); g.stroke(); }
  g.strokeStyle = '#6e4525'; g.lineWidth = 6; g.strokeRect(1852, 1534, 196, 52);
  // bridge deck over the river
  g.save();
  g.translate(BRIDGE.x, BRIDGE.y); g.rotate(-0.52);
  g.fillStyle = '#a9763b'; g.fillRect(-104, -34, 208, 68);
  g.strokeStyle = 'rgba(90,60,30,0.6)'; g.lineWidth = 3;
  for (let x = -96; x < 104; x += 18) { g.beginPath(); g.moveTo(x, -34); g.lineTo(x, 34); g.stroke(); }
  g.fillStyle = '#7a5230'; g.fillRect(-104, -40, 208, 9); g.fillRect(-104, 31, 208, 9);
  g.restore();
  // grass tufts and wildflowers (kept off roads and water)
  for (let i = 0; i < 3200; i++) {
    const x = rng() * WORLD.w, y = 240 + rng() * (WORLD.h - 280);
    const t = terrainAt(x, y).type;
    if (t === 'road' || t === 'deep' || t === 'shallow' || t === 'field' || t === 'plaza') continue;
    if (rng() < 0.22) {
      g.fillStyle = ['#f6d365', '#f2a7c3', '#ffffff', '#c39bd3'][i % 4];
      g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill();
    } else {
      g.strokeStyle = 'rgba(70,120,55,0.55)'; g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, y); g.lineTo(x - 3, y - 8); g.moveTo(x, y); g.lineTo(x + 3, y - 9);
      g.stroke();
    }
  }
  // reeds along the shore
  g.strokeStyle = 'rgba(74,130,80,0.8)'; g.lineWidth = 3;
  for (let i = 0; i < 130; i++) {
    const a = rng() * Math.PI * 2;
    const x = LAKE.x + Math.cos(a) * LAKE.rx * 1.01, y = LAKE.y + Math.sin(a) * LAKE.ry * 1.01;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rng() - 0.5) * 8, y - 16 - rng() * 12); g.stroke();
  }
  ground = c;
  return ground;
}

// ---- per-frame world --------------------------------------------------------
function viewRect(G) {
  const hw = W / 2 / G.zoom + 220, hh = H / 2 / (SY * G.zoom) + 260;
  return { x0: G.cam.x - hw, x1: G.cam.x + hw, y0: G.cam.y - hh, y1: G.cam.y + hh };
}
const inView = (v, x, y) => x > v.x0 && x < v.x1 && y > v.y0 && y < v.y1;

export function drawWorld(ctx, G) {
  const v = viewRect(G), z = G.zoom;
  ctx.fillStyle = '#5d8a44'; ctx.fillRect(0, 0, W, H);
  // ground slice (clamped so edges never smear)
  const sw = W / z, sh = H / (SY * z);
  const sx = G.cam.x - sw / 2, sy = G.cam.y - sh / 2;
  const cx0 = clamp(sx, 0, WORLD.w), cy0 = clamp(sy, 0, WORLD.h);
  const cx1 = clamp(sx + sw, 0, WORLD.w), cy1 = clamp(sy + sh, 0, WORLD.h);
  if (cx1 > cx0 && cy1 > cy0) {
    ctx.drawImage(buildGround(), cx0, cy0, cx1 - cx0, cy1 - cy0,
      (cx0 - sx) * z, (cy0 - sy) * SY * z, (cx1 - cx0) * z, (cy1 - cy0) * SY * z);
  }
  drawWaterSparkle(ctx, G, v);
  drawShards(ctx, G, v);
  if (G.waypoint) drawWaypoint(ctx, G);
  const obj = G.mode === 'title' ? null : currentObjective(G);
  if (obj) drawBeacon(ctx, G, obj.x, obj.y);

  // y-sorted upright things: trees, buildings, people — painter's order by base
  const items = [];
  for (const t of TREES) if (inView(v, t.x, t.y)) items.push({ y: t.y, fn: () => drawTree(ctx, G, t) });
  for (const r of ROCKS) if (inView(v, r.x, r.y)) items.push({ y: r.y, fn: () => drawRock(ctx, G, r) });
  for (const h of HOUSES) if (inView(v, h.x, h.y)) items.push({ y: h.y + h.h / 2, fn: () => drawHouse(ctx, G, h) });
  items.push({ y: WINDMILL.y + 30, fn: () => drawWindmill(ctx, G) });
  items.push({ y: LIGHTHOUSE.y + 40, fn: () => drawLighthouse(ctx, G) });
  items.push({ y: SHRINE.y + 16, fn: () => drawShrine(ctx, G) });
  items.push({ y: STONES.y + 90, fn: () => drawStones(ctx, G) });
  items.push({ y: DOCK.y + 60, fn: () => drawDockProps(ctx, G) });
  items.push({ y: G.bike.y, fn: () => drawParkedBike(ctx, G) });
  items.push({ y: G.boat.y, fn: () => drawMooredBoat(ctx, G) });
  for (const gv of GIVERS) if (inView(v, gv.x, gv.y))
    items.push({ y: gv.y, fn: () => drawGiver(ctx, G, gv, obj) });
  for (const n of G.npcs) if (inView(v, n.x, n.y))
    items.push({
      y: n.y,
      fn: () => {
        const p = project(G, n.x, n.y);
        drawPerson(ctx, p.x, p.y, {
          scale: 1.05 * z, cloak: n.cloak, hat: '#d9c9a3', face: n.face,
          walkPhase: n.walkPhase, moving: n.moving, dress: n.dress,
        });
      },
    });
  items.push({ y: G.player.y, fn: () => drawCourier(ctx, G) });
  items.sort((a, b) => a.y - b.y);
  nameLabels.length = 0;
  for (const it of items) it.fn();
  for (const lb of nameLabels) { // giver name pills ride above props, never behind crates
    ctx.font = `600 ${14 * lb.z}px system-ui, sans-serif`;
    const w = ctx.measureText(lb.text).width + 16 * lb.z;
    ctx.fillStyle = 'rgba(36,28,18,0.72)';
    ctx.beginPath(); ctx.roundRect(lb.x - w / 2, lb.y, w, 21 * lb.z, 7 * lb.z); ctx.fill();
    ctx.fillStyle = PAL.cream; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(lb.text, lb.x, lb.y + 11 * lb.z);
  }

  if (G.mode !== 'title') {
    drawLandmarkLabels(ctx, G, v);
    for (const n of G.npcs) if (inView(v, n.x, n.y)) drawSpeech(ctx, G, n);
  }
  drawParticles(ctx, G);
  drawDayTint(ctx, G);
}

// ---- scenery pieces ---------------------------------------------------------
function shadow(ctx, sx, sy, rx, ry) {
  ctx.fillStyle = 'rgba(30,45,22,0.26)';
  ctx.beginPath(); ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}

function drawTree(ctx, G, t) {
  const p = project(G, t.x, t.y), z = G.zoom, s = t.s * z;
  const sway = Math.sin(G.t * 0.9 + t.x * 0.05) * 1.6 * s;
  shadow(ctx, p.x + 8 * s, p.y + 3 * s, 26 * s, 8 * s);
  ctx.fillStyle = '#6e4a2c';
  ctx.fillRect(p.x - 3.4 * s, p.y - 26 * s, 6.8 * s, 27 * s);
  if (t.pine) {
    const cols = ['#274f33', '#2e5d3a', '#3a7048'];
    for (let i = 0; i < 3; i++) {
      const wdt = (40 - i * 9) * s, top = p.y - (58 + i * 30) * s, bot = p.y - (16 + i * 26) * s;
      ctx.fillStyle = cols[i];
      ctx.beginPath();
      ctx.moveTo(p.x + sway * (i + 1) * 0.5, top);
      ctx.lineTo(p.x + wdt, bot); ctx.lineTo(p.x - wdt, bot);
      ctx.closePath(); ctx.fill();
    }
  } else {
    const cols = ['#3f7a38', '#4d8a45', '#5da050'];
    const blobs = [[0, -58, 30], [-24, -42, 22], [24, -44, 23], [0, -38, 26]];
    blobs.forEach(([dx, dy, r], i) => {
      ctx.fillStyle = cols[i % 3];
      ctx.beginPath(); ctx.arc(p.x + dx * s + sway, p.y + dy * s, r * s, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,255,220,0.18)';
    ctx.beginPath(); ctx.arc(p.x - 10 * s + sway, p.y - 66 * s, 15 * s, 0, Math.PI * 2); ctx.fill();
    if (t.tone > 0.82) {
      ctx.fillStyle = '#d96b43';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(p.x + Math.sin(i * 2.4 + t.x) * 24 * s, p.y - (42 + (i % 3) * 12) * s, 3 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawRock(ctx, G, r) {
  const p = project(G, r.x, r.y), s = r.s * G.zoom;
  shadow(ctx, p.x + 4 * s, p.y + 2 * s, 17 * s, 5 * s);
  ctx.fillStyle = r.tone > 0.5 ? '#9398ad' : '#7d8299';
  ctx.beginPath();
  ctx.moveTo(p.x - 16 * s, p.y); ctx.lineTo(p.x - 9 * s, p.y - 15 * s);
  ctx.lineTo(p.x + 5 * s, p.y - 19 * s); ctx.lineTo(p.x + 16 * s, p.y - 6 * s);
  ctx.lineTo(p.x + 14 * s, p.y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.moveTo(p.x - 9 * s, p.y - 15 * s); ctx.lineTo(p.x + 5 * s, p.y - 19 * s);
  ctx.lineTo(p.x + 2 * s, p.y - 8 * s); ctx.lineTo(p.x - 6 * s, p.y - 7 * s);
  ctx.closePath(); ctx.fill();
}

function windowGlow(ctx, x, y, w, h, G) {
  const dark = darknessAt(G.timeOfDay);
  ctx.fillStyle = dark > 0.12 ? '#ffd98a' : '#7fa8b8';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PAL.timber; ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  if (dark > 0.12) {
    const gl = ctx.createRadialGradient(x + w / 2, y + h / 2, 2, x + w / 2, y + h / 2, w * 1.9);
    gl.addColorStop(0, 'rgba(255,200,110,0.35)'); gl.addColorStop(1, 'rgba(255,200,110,0)');
    ctx.fillStyle = gl;
    ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, w * 1.9, 0, Math.PI * 2); ctx.fill();
  }
}

function drawHouse(ctx, G, h) {
  const p = project(G, h.x, h.y + h.h / 2), z = G.zoom;
  const w = h.w * z, wallH = h.h * 0.72 * z, roofH = h.h * 0.58 * z;
  shadow(ctx, p.x + 12 * z, p.y + 4 * z, w * 0.58, 12 * z);
  ctx.fillStyle = PAL.wall;
  ctx.fillRect(p.x - w / 2, p.y - wallH, w, wallH);
  ctx.fillStyle = PAL.wallShade;
  ctx.fillRect(p.x + w * 0.22, p.y - wallH, w * 0.28, wallH);
  ctx.strokeStyle = PAL.timber; ctx.lineWidth = 3 * z;
  ctx.strokeRect(p.x - w / 2, p.y - wallH, w, wallH);
  ctx.beginPath(); // timber cross-bracing
  ctx.moveTo(p.x - w / 2, p.y - wallH); ctx.lineTo(p.x - w / 4, p.y);
  ctx.moveTo(p.x + w / 2, p.y - wallH); ctx.lineTo(p.x + w / 4, p.y);
  ctx.stroke();
  // roof prism
  ctx.fillStyle = ROOFS[h.roof];
  ctx.beginPath();
  ctx.moveTo(p.x - w / 2 - 11 * z, p.y - wallH);
  ctx.lineTo(p.x, p.y - wallH - roofH);
  ctx.lineTo(p.x + w / 2 + 11 * z, p.y - wallH);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - wallH - roofH);
  ctx.lineTo(p.x + w / 2 + 11 * z, p.y - wallH);
  ctx.lineTo(p.x, p.y - wallH);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,40,20,0.45)'; ctx.lineWidth = 2 * z;
  for (let i = 1; i <= 3; i++) {
    const yy = p.y - wallH - roofH * (i / 4), inset = (w / 2 + 11 * z) * (1 - i / 4);
    ctx.beginPath(); ctx.moveTo(p.x - inset, yy); ctx.lineTo(p.x + inset, yy); ctx.stroke();
  }
  // chimney
  ctx.fillStyle = '#9a7a63';
  ctx.fillRect(p.x + w * 0.26, p.y - wallH - roofH * 0.92, 13 * z, 26 * z);
  // door + windows
  ctx.fillStyle = '#6e4525';
  ctx.beginPath();
  ctx.roundRect(p.x - 11 * z, p.y - 40 * z, 22 * z, 40 * z, [10 * z, 10 * z, 0, 0]);
  ctx.fill();
  ctx.fillStyle = PAL.lantern;
  ctx.beginPath(); ctx.arc(p.x + 6 * z, p.y - 20 * z, 2.4 * z, 0, Math.PI * 2); ctx.fill();
  windowGlow(ctx, p.x - w / 2 + 13 * z, p.y - wallH + 14 * z, 19 * z, 23 * z, G);
  windowGlow(ctx, p.x + w / 2 - 32 * z, p.y - wallH + 14 * z, 19 * z, 23 * z, G);
  if (h.label) { // hanging sign board
    ctx.fillStyle = '#5d4526';
    const tw = ctx.measureText(h.label).width;
    ctx.font = `700 ${15 * z}px Georgia, serif`;
    const bw = Math.max(64 * z, ctx.measureText(h.label).width + 22 * z);
    ctx.beginPath(); ctx.roundRect(p.x - bw / 2, p.y - wallH - 4 * z, bw, 24 * z, 5 * z); ctx.fill();
    ctx.fillStyle = PAL.amber; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(h.label, p.x, p.y - wallH + 8 * z);
    void tw;
  }
}

function drawWindmill(ctx, G) {
  const p = project(G, WINDMILL.x, WINDMILL.y + 34), z = G.zoom;
  shadow(ctx, p.x + 26 * z, p.y + 4 * z, 72 * z, 15 * z);
  // tapered stone tower
  ctx.fillStyle = '#e6d7b8';
  ctx.beginPath();
  ctx.moveTo(p.x - 46 * z, p.y); ctx.lineTo(p.x - 30 * z, p.y - 168 * z);
  ctx.lineTo(p.x + 30 * z, p.y - 168 * z); ctx.lineTo(p.x + 46 * z, p.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(140,110,70,0.35)';
  ctx.beginPath();
  ctx.moveTo(p.x + 8 * z, p.y); ctx.lineTo(p.x + 12 * z, p.y - 168 * z);
  ctx.lineTo(p.x + 30 * z, p.y - 168 * z); ctx.lineTo(p.x + 46 * z, p.y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(140,110,70,0.5)'; ctx.lineWidth = 2.4 * z;
  for (let i = 1; i < 5; i++) {
    const yy = p.y - i * 34 * z, hw = (46 - i * 3.2) * z;
    ctx.beginPath(); ctx.moveTo(p.x - hw, yy); ctx.lineTo(p.x + hw, yy); ctx.stroke();
  }
  ctx.fillStyle = '#6e4525';
  ctx.beginPath(); ctx.roundRect(p.x - 13 * z, p.y - 46 * z, 26 * z, 46 * z, [12 * z, 12 * z, 0, 0]); ctx.fill();
  windowGlow(ctx, p.x - 10 * z, p.y - 118 * z, 20 * z, 25 * z, G);
  // cap + rotating sails
  ctx.fillStyle = PAL.roofRed;
  ctx.beginPath();
  ctx.moveTo(p.x - 40 * z, p.y - 166 * z); ctx.lineTo(p.x, p.y - 208 * z);
  ctx.lineTo(p.x + 40 * z, p.y - 166 * z); ctx.closePath(); ctx.fill();
  const hub = { x: p.x, y: p.y - 182 * z }, ang = G.t * 0.42 + 0.6;
  for (let i = 0; i < 4; i++) {
    const a = ang + i * Math.PI / 2;
    const ex = hub.x + Math.cos(a) * 108 * z, ey = hub.y + Math.sin(a) * 108 * z;
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 5 * z; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hub.x, hub.y); ctx.lineTo(ex, ey); ctx.stroke();
    // lattice sail offset to one side of the spar
    const px = Math.cos(a + Math.PI / 2), py = Math.sin(a + Math.PI / 2);
    ctx.fillStyle = 'rgba(246,238,218,0.92)';
    ctx.beginPath();
    ctx.moveTo(hub.x + Math.cos(a) * 26 * z, hub.y + Math.sin(a) * 26 * z);
    ctx.lineTo(ex, ey);
    ctx.lineTo(ex + px * 30 * z, ey + py * 30 * z);
    ctx.lineTo(hub.x + Math.cos(a) * 26 * z + px * 30 * z, hub.y + Math.sin(a) * 26 * z + py * 30 * z);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(122,82,48,0.6)'; ctx.lineWidth = 2 * z; ctx.stroke();
  }
  ctx.fillStyle = '#5d4526';
  ctx.beginPath(); ctx.arc(hub.x, hub.y, 9 * z, 0, Math.PI * 2); ctx.fill();
}

function drawLighthouse(ctx, G) {
  const p = project(G, LIGHTHOUSE.x, LIGHTHOUSE.y + 42), z = G.zoom;
  const dark = darknessAt(G.timeOfDay);
  // rotating beam after dusk (drawn under the tower, over the world)
  if (dark > 0.1) {
    const lamp = { x: p.x, y: p.y - 196 * z };
    for (const off of [0, Math.PI]) {
      const a = G.t * 0.3 + off;
      const ex = lamp.x + Math.cos(a) * 430 * z, ey = lamp.y + Math.sin(a) * 150 * z;
      const grad = ctx.createLinearGradient(lamp.x, lamp.y, ex, ey);
      grad.addColorStop(0, `rgba(255,224,150,${0.34 * dark})`);
      grad.addColorStop(1, 'rgba(255,224,150,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(lamp.x, lamp.y);
      ctx.lineTo(ex, ey - 44 * z); ctx.lineTo(ex, ey + 44 * z);
      ctx.closePath(); ctx.fill();
    }
  }
  shadow(ctx, p.x + 20 * z, p.y + 4 * z, 58 * z, 13 * z);
  const bands = ['#f4efe2', PAL.roofRed, '#f4efe2', PAL.roofRed, '#f4efe2'];
  bands.forEach((col, i) => {
    const y0 = p.y - i * 36 * z, y1 = p.y - (i + 1) * 36 * z;
    const w0 = (40 - i * 3.4) * z, w1 = (40 - (i + 1) * 3.4) * z;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(p.x - w0, y0); ctx.lineTo(p.x - w1, y1);
    ctx.lineTo(p.x + w1, y1); ctx.lineTo(p.x + w0, y0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.13)';
    ctx.beginPath();
    ctx.moveTo(p.x + w0 * 0.25, y0); ctx.lineTo(p.x + w1 * 0.25, y1);
    ctx.lineTo(p.x + w1, y1); ctx.lineTo(p.x + w0, y0);
    ctx.closePath(); ctx.fill();
  });
  ctx.fillStyle = '#6e4525';
  ctx.beginPath(); ctx.roundRect(p.x - 11 * z, p.y - 40 * z, 22 * z, 40 * z, [10 * z, 10 * z, 0, 0]); ctx.fill();
  windowGlow(ctx, p.x - 8 * z, p.y - 104 * z, 16 * z, 20 * z, G);
  // gallery + lamp room
  ctx.fillStyle = '#3c4654';
  ctx.fillRect(p.x - 30 * z, p.y - 188 * z, 60 * z, 9 * z);
  const lampGlow = ctx.createRadialGradient(p.x, p.y - 198 * z, 2, p.x, p.y - 198 * z, 54 * z);
  lampGlow.addColorStop(0, `rgba(255,220,140,${0.35 + dark * 0.6})`);
  lampGlow.addColorStop(1, 'rgba(255,220,140,0)');
  ctx.fillStyle = lampGlow;
  ctx.beginPath(); ctx.arc(p.x, p.y - 198 * z, 54 * z, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(p.x - 15 * z, p.y - 210 * z, 30 * z, 23 * z);
  ctx.strokeStyle = '#3c4654'; ctx.lineWidth = 3 * z;
  ctx.strokeRect(p.x - 15 * z, p.y - 210 * z, 30 * z, 23 * z);
  ctx.fillStyle = PAL.roofRed;
  ctx.beginPath();
  ctx.moveTo(p.x - 24 * z, p.y - 210 * z); ctx.lineTo(p.x, p.y - 238 * z);
  ctx.lineTo(p.x + 24 * z, p.y - 210 * z); ctx.closePath(); ctx.fill();
}

function drawShrine(ctx, G) {
  const p = project(G, SHRINE.x, SHRINE.y + 30), z = G.zoom;
  const lit = G.questPhase === 'done';
  shadow(ctx, p.x + 14 * z, p.y + 4 * z, 96 * z, 15 * z);
  // gate: two pillars, double lintel
  ctx.fillStyle = '#a83e2c';
  ctx.fillRect(p.x - 74 * z, p.y - 128 * z, 15 * z, 128 * z);
  ctx.fillRect(p.x + 59 * z, p.y - 128 * z, 15 * z, 128 * z);
  ctx.fillStyle = '#8c3222';
  ctx.beginPath();
  ctx.moveTo(p.x - 104 * z, p.y - 128 * z); ctx.lineTo(p.x + 104 * z, p.y - 128 * z);
  ctx.lineTo(p.x + 92 * z, p.y - 146 * z); ctx.lineTo(p.x - 92 * z, p.y - 146 * z);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(p.x - 84 * z, p.y - 108 * z, 168 * z, 11 * z);
  // the great lantern
  const lx = p.x, ly = p.y - 74 * z;
  const flicker = 0.9 + Math.sin(G.t * 7) * 0.06 + Math.sin(G.t * 13.7) * 0.04;
  const glowR = (lit ? 150 : 84) * z * flicker;
  const glow = ctx.createRadialGradient(lx, ly, 4, lx, ly, glowR);
  glow.addColorStop(0, `rgba(255,196,96,${lit ? 0.75 : 0.5})`);
  glow.addColorStop(1, 'rgba(255,196,96,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly, glowR, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5d4526'; ctx.lineWidth = 3 * z;
  ctx.beginPath(); ctx.moveTo(lx, p.y - 108 * z); ctx.lineTo(lx, ly - 26 * z); ctx.stroke();
  ctx.fillStyle = lit ? '#ffd98a' : '#ffb84d';
  ctx.beginPath(); ctx.ellipse(lx, ly, 27 * z, 33 * z, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(150,84,30,0.7)'; ctx.lineWidth = 2 * z;
  for (const k of [-0.62, -0.3, 0, 0.3, 0.62]) {
    ctx.beginPath(); ctx.ellipse(lx, ly, Math.abs(27 * k) * z + 1, 33 * z, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.fillStyle = '#5d4526';
  ctx.fillRect(lx - 12 * z, ly - 38 * z, 24 * z, 7 * z);
  ctx.fillRect(lx - 12 * z, ly + 31 * z, 24 * z, 7 * z);
  // stone side lanterns
  for (const dx of [-118, 118]) {
    const q = project(G, SHRINE.x + dx, SHRINE.y + 44);
    ctx.fillStyle = '#8b8fa3';
    ctx.fillRect(q.x - 6 * z, q.y - 44 * z, 12 * z, 44 * z);
    ctx.fillRect(q.x - 13 * z, q.y - 62 * z, 26 * z, 20 * z);
    ctx.fillStyle = PAL.lantern;
    ctx.fillRect(q.x - 7 * z, q.y - 57 * z, 14 * z, 11 * z);
    ctx.fillStyle = '#646a80';
    ctx.beginPath();
    ctx.moveTo(q.x - 18 * z, q.y - 62 * z); ctx.lineTo(q.x, q.y - 78 * z);
    ctx.lineTo(q.x + 18 * z, q.y - 62 * z); ctx.closePath(); ctx.fill();
  }
}

function drawStones(ctx, G) {
  const z = G.zoom;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3;
    const x = STONES.x + Math.cos(a) * 105, y = STONES.y + Math.sin(a) * 82;
    const p = project(G, x, y);
    const hgt = (74 + (i % 3) * 22) * z, tilt = Math.sin(i * 2.7) * 7 * z;
    shadow(ctx, p.x + 10 * z, p.y + 3 * z, 26 * z, 7 * z);
    ctx.fillStyle = i % 2 ? '#8b8fa3' : '#7d8299';
    ctx.beginPath();
    ctx.moveTo(p.x - 17 * z, p.y);
    ctx.lineTo(p.x - 13 * z + tilt, p.y - hgt);
    ctx.lineTo(p.x + 11 * z + tilt, p.y - hgt - 8 * z);
    ctx.lineTo(p.x + 17 * z, p.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.moveTo(p.x - 13 * z + tilt, p.y - hgt);
    ctx.lineTo(p.x + 11 * z + tilt, p.y - hgt - 8 * z);
    ctx.lineTo(p.x + 4 * z + tilt * 0.5, p.y - hgt * 0.4);
    ctx.lineTo(p.x - 8 * z, p.y - hgt * 0.45);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(90,140,70,0.55)'; // moss
    ctx.beginPath(); ctx.ellipse(p.x - 8 * z, p.y - 8 * z, 10 * z, 6 * z, 0, 0, Math.PI * 2); ctx.fill();
  }
  // altar stone with a faint ember glow
  const c = project(G, STONES.x, STONES.y);
  ctx.fillStyle = '#9aa0b4';
  ctx.beginPath(); ctx.ellipse(c.x, c.y - 12 * z, 40 * z, 17 * z, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b9bdc9';
  ctx.beginPath(); ctx.ellipse(c.x, c.y - 19 * z, 36 * z, 13 * z, 0, 0, Math.PI * 2); ctx.fill();
  const pulse = 0.5 + Math.sin(G.t * 2.2) * 0.2;
  const gl = ctx.createRadialGradient(c.x, c.y - 26 * z, 2, c.x, c.y - 26 * z, 44 * z);
  gl.addColorStop(0, `rgba(255,170,80,${pulse})`); gl.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = gl;
  ctx.beginPath(); ctx.arc(c.x, c.y - 26 * z, 44 * z, 0, Math.PI * 2); ctx.fill();
}

function drawDockProps(ctx, G) {
  const z = G.zoom;
  const crate = (x, y, s) => {
    const p = project(G, x, y);
    ctx.fillStyle = '#b58a54';
    ctx.fillRect(p.x - 17 * s * z, p.y - 34 * s * z, 34 * s * z, 34 * s * z);
    ctx.strokeStyle = '#7a5a30'; ctx.lineWidth = 2.6 * z;
    ctx.strokeRect(p.x - 17 * s * z, p.y - 34 * s * z, 34 * s * z, 34 * s * z);
    ctx.beginPath();
    ctx.moveTo(p.x - 17 * s * z, p.y - 34 * s * z); ctx.lineTo(p.x + 17 * s * z, p.y);
    ctx.moveTo(p.x + 17 * s * z, p.y - 34 * s * z); ctx.lineTo(p.x - 17 * s * z, p.y);
    ctx.stroke();
  };
  crate(1892, 1518, 1); crate(1892, 1484, 0.8); crate(1936, 1622, 0.9);
  for (const [x, y] of [[1972, 1636], [2010, 1644]]) { // barrels
    const p = project(G, x, y);
    ctx.fillStyle = '#8a5a34';
    ctx.beginPath(); ctx.ellipse(p.x, p.y - 17 * z, 14 * z, 18 * z, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5d4526'; ctx.lineWidth = 2.4 * z;
    ctx.beginPath(); ctx.ellipse(p.x, p.y - 24 * z, 14 * z, 5 * z, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(p.x, p.y - 10 * z, 14 * z, 5 * z, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // FERRY sign
  const p = project(G, 1844, 1652);
  ctx.fillStyle = '#6e4525';
  ctx.fillRect(p.x - 3 * z, p.y - 62 * z, 6 * z, 62 * z);
  ctx.fillStyle = '#5d4526';
  ctx.beginPath(); ctx.roundRect(p.x - 40 * z, p.y - 88 * z, 80 * z, 28 * z, 5 * z); ctx.fill();
  ctx.fillStyle = PAL.amber;
  ctx.font = `700 ${17 * z}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('FERRY', p.x, p.y - 73 * z);
}

function drawGiver(ctx, G, gv, obj) {
  const p = project(G, gv.x, gv.y), z = G.zoom;
  drawPerson(ctx, p.x, p.y, {
    scale: 1.08 * z, cloak: gv.cloak, hat: gv.hat,
    face: G.player.x < gv.x ? -1 : 1, walkPhase: G.t * 2 + gv.x, moving: 0,
  });
  const isObj = obj && obj.person.id === gv.id;
  if (isObj) {
    const bob = Math.sin(G.t * 4) * 4 * z;
    ctx.fillStyle = PAL.lantern;
    ctx.strokeStyle = '#8a5a1d'; ctx.lineWidth = 2 * z;
    ctx.beginPath(); ctx.arc(p.x, p.y - 86 * z + bob, 13 * z, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5d3a10';
    ctx.font = `900 ${19 * z}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', p.x, p.y - 85 * z + bob);
  }
  if (isObj || dist(G.player.x, G.player.y, gv.x, gv.y) < 230)
    nameLabels.push({ x: p.x, y: p.y + 8 * z, text: gv.name, z });
}

// Floating place labels so the world reads at a glance (and in screenshots).
function drawLandmarkLabels(ctx, G, v) {
  const labels = [
    ['Emberfall Village', 1150, 1568], ['Windmill Hill', WINDMILL.x, WINDMILL.y - 268],
    ['Emberwatch Light', LIGHTHOUSE.x, LIGHTHOUSE.y - 262], ['Mountain Shrine', SHRINE.x, SHRINE.y - 196],
    ['The Standing Stones', STONES.x, STONES.y - 176], ['Lakeside Dock', DOCK.x - 40, DOCK.y - 150],
  ];
  ctx.font = '700 17px Georgia, serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [name, x, y] of labels) {
    if (!inView(v, x, y + 200)) continue;
    const p = project(G, x, y);
    if (p.x < -140 || p.x > W + 140 || p.y < -30 || p.y > H + 30) continue;
    if (p.x > W - 330 && p.y < 240) continue; // would hide under the minimap
    const w = ctx.measureText(name).width + 26;
    ctx.fillStyle = 'rgba(36,28,18,0.55)';
    ctx.beginPath(); ctx.roundRect(p.x - w / 2, p.y - 15, w, 30, 15); ctx.fill();
    ctx.fillStyle = 'rgba(255,238,203,0.95)';
    ctx.fillText(name, p.x, p.y + 1);
  }
}

function drawWaterSparkle(ctx, G, v) {
  ctx.strokeStyle = 'rgba(230,248,255,0.5)';
  ctx.lineWidth = 2.4;
  const rng = makeRng(99);
  for (let i = 0; i < 150; i++) {
    const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * 0.94;
    const x = LAKE.x + Math.cos(a) * LAKE.rx * r, y = LAKE.y + Math.sin(a) * LAKE.ry * r;
    if (!inView(v, x, y)) continue;
    const tw = Math.sin(G.t * 1.8 + i * 1.7);
    if (tw < 0.25) continue;
    const p = project(G, x, y), len = (14 + tw * 16) * G.zoom;
    ctx.globalAlpha = (tw - 0.25) * 0.8;
    ctx.beginPath(); ctx.moveTo(p.x - len / 2, p.y); ctx.lineTo(p.x + len / 2, p.y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawShards(ctx, G, v) {
  for (const s of G.shards) {
    if (s.taken || !inView(v, s.x, s.y)) continue;
    const p = project(G, s.x, s.y), z = G.zoom;
    const bob = Math.sin(G.t * 2.4 + s.id * 1.3) * 6 * z;
    const gl = ctx.createRadialGradient(p.x, p.y - 30 * z + bob, 2, p.x, p.y - 30 * z + bob, 46 * z);
    gl.addColorStop(0, 'rgba(255,226,150,0.8)'); gl.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = gl;
    ctx.beginPath(); ctx.arc(p.x, p.y - 30 * z + bob, 46 * z, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.strokeStyle = '#c98f2d'; ctx.lineWidth = 2 * z;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 50 * z + bob);
    ctx.lineTo(p.x + 11 * z, p.y - 30 * z + bob);
    ctx.lineTo(p.x, p.y - 12 * z + bob);
    ctx.lineTo(p.x - 11 * z, p.y - 30 * z + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,233,168,0.55)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, 20 * z, 7 * z, 0, 0, Math.PI * 2); ctx.stroke();
  }
}

// A pillar of light on the objective so navigation reads across the valley.
function drawBeacon(ctx, G, x, y) {
  const p = project(G, x, y), z = G.zoom;
  const grad = ctx.createLinearGradient(0, p.y - 260 * z, 0, p.y);
  grad.addColorStop(0, 'rgba(255,207,122,0)');
  grad.addColorStop(1, 'rgba(255,207,122,0.4)');
  ctx.fillStyle = grad;
  ctx.fillRect(p.x - 13 * z, p.y - 260 * z, 26 * z, 260 * z);
  const pulse = 1 + Math.sin(G.t * 3.4) * 0.16;
  ctx.strokeStyle = 'rgba(255,184,77,0.9)'; ctx.lineWidth = 3.4 * z;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, 44 * z * pulse, 16 * z * pulse, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,207,122,0.45)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y, 62 * z * pulse, 22 * z * pulse, 0, 0, Math.PI * 2); ctx.stroke();
}

function drawWaypoint(ctx, G) {
  const p = project(G, G.waypoint.x, G.waypoint.y), z = G.zoom;
  ctx.strokeStyle = 'rgba(120,220,235,0.95)'; ctx.lineWidth = 3 * z;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, 26 * z, 10 * z, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#78dceb';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 52 * z); ctx.lineTo(p.x + 22 * z, p.y - 43 * z); ctx.lineTo(p.x, p.y - 34 * z);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2c6f7a'; ctx.lineWidth = 2.6 * z;
  ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - 54 * z); ctx.stroke();
}

// ---- particles + day cycle --------------------------------------------------
export function updateParticles(G, dt) {
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const p = G.particles[i];
    p.life += dt;
    if (p.life >= p.max) { G.particles.splice(i, 1); continue; }
    p.vy += (p.gravity || 0) * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  // chimney smoke over the village, drifting leaves in the forest
  if (Math.random() < dt * 7) {
    const h = HOUSES[Math.floor(Math.random() * HOUSES.length)];
    spawnParticle({
      x: h.x + h.w * 0.32, y: h.y - h.h * 1.25, vx: 9, vy: -26,
      life: 0, max: 2.6, size: 7, colour: 'rgba(240,240,245,0.4)', gravity: -6, kind: 'puff',
    });
  }
  if (Math.random() < dt * 5) {
    spawnParticle({
      x: G.player.x + (Math.random() - 0.5) * 900, y: G.player.y - 260 - Math.random() * 200,
      vx: 24, vy: 34, life: 0, max: 4, size: 3.4,
      colour: 'rgba(190,215,120,0.75)', gravity: 0, kind: 'leaf',
    });
  }
}

function drawParticles(ctx, G) {
  for (const p of G.particles) {
    const s = project(G, p.x, p.y), k = 1 - p.life / p.max;
    ctx.globalAlpha = clamp(k * 1.4, 0, 1);
    ctx.fillStyle = p.colour;
    if (p.kind === 'ring') {
      ctx.strokeStyle = p.colour; ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, p.size * (1.6 - k) * G.zoom + 8, p.size * 0.36 * (1.6 - k) * G.zoom + 3, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'puff') {
      ctx.beginPath(); ctx.arc(s.x, s.y, p.size * (1.7 - k * 0.7) * G.zoom, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(s.x, s.y, p.size * G.zoom, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // fireflies after dusk
  const dark = darknessAt(G.timeOfDay);
  if (dark > 0.22) {
    for (let i = 0; i < 42; i++) {
      const fx = G.cam.x + Math.sin(i * 12.9 + G.t * 0.24) * 560 + Math.sin(G.t * 0.7 + i * 3.1) * 60;
      const fy = G.cam.y + Math.cos(i * 7.7 + G.t * 0.19) * 380 + Math.cos(G.t * 0.9 + i * 1.7) * 40;
      if (lakeNorm(fx, fy) < 1) continue;
      const p = project(G, fx, fy);
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(G.t * 1.6 + i * 2.3));
      ctx.globalAlpha = tw * dark;
      ctx.fillStyle = '#ffe98a';
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function drawDayTint(ctx, G) {
  const tod = G.timeOfDay, dark = darknessAt(tod);
  // golden-hour warmth
  const warm = clamp(1 - Math.abs(tod - 0.68) / 0.13, 0, 1);
  if (warm > 0) {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, `rgba(255,150,70,${0.16 * warm})`);
    grad.addColorStop(1, `rgba(255,110,60,${0.05 * warm})`);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  }
  if (dark > 0.02) {
    const o = overlay.getContext('2d');
    o.clearRect(0, 0, W, H);
    o.fillStyle = `rgba(14,20,52,${dark * 0.88})`;
    o.fillRect(0, 0, W, H);
    o.globalCompositeOperation = 'destination-out';
    const punch = (x, y, r, a) => {
      const p = project(G, x, y);
      const gr = o.createRadialGradient(p.x, p.y - 26 * G.zoom, 6, p.x, p.y - 26 * G.zoom, r);
      gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      o.fillStyle = gr;
      o.beginPath(); o.arc(p.x, p.y - 26 * G.zoom, r, 0, Math.PI * 2); o.fill();
    };
    punch(G.player.x, G.player.y, 215 * G.zoom + 60, 0.96);          // the courier's lantern
    punch(SHRINE.x, SHRINE.y, 330, 0.9);
    punch(LIGHTHOUSE.x, LIGHTHOUSE.y, 300, 0.85);
    for (const h of HOUSES) punch(h.x, h.y, 105 * G.zoom, 0.55);     // lit windows
    const obj = currentObjective(G);
    if (obj) punch(obj.x, obj.y, 150, 0.6);
    o.globalCompositeOperation = 'source-over';
    ctx.drawImage(overlay, 0, 0);
    if (dark > 0.4) { // stars
      const rng = makeRng(31337);
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 130; i++) {
        const x = rng() * W, y = rng() * H * 0.62;
        ctx.globalAlpha = (dark - 0.4) * (0.4 + rng() * 0.6) * (0.7 + 0.3 * Math.sin(G.t * 2 + i));
        ctx.fillRect(x, y, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  }
  // vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.52, W / 2, H / 2, H * 0.98);
  vg.addColorStop(0, 'rgba(20,14,6,0)');
  vg.addColorStop(1, 'rgba(20,14,6,0.3)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}
