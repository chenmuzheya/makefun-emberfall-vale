// npcs.js — the valley's people: quest givers who wait at their posts, villagers
// who wander the plaza and fields with things to say, and drawPerson(), the little
// upright figure renderer shared by NPCs and the courier.

import { PAL, clamp, dist, project } from './config.js';

// Quest anchors. quests.js chains deliveries between these people.
export const GIVERS = [
  { id: 'postmaster', name: 'Postmaster Wren', x: 1150, y: 1862, cloak: '#8a4b6e', hat: '#5d3550' },
  { id: 'miller',     name: 'Miller Bram',     x: 968,  y: 1012, cloak: '#a9763b', hat: '#e8dcc0' },
  { id: 'ferryman',   name: 'Ferryman Old Tam',x: 1928, y: 1492, cloak: '#3d6b8a', hat: '#2c4a61' },
  { id: 'keeper',     name: 'Keeper Sella',    x: 2992, y: 892,  cloak: '#b5523c', hat: '#7c3626' },
  { id: 'warden',     name: 'Warden Ivo',      x: 3150, y: 2188, cloak: '#4a5d3a', hat: '#33402a' },
  { id: 'shrine',     name: 'Shrinekeeper Ana',x: 1662, y: 392,  cloak: '#7a5aa0', hat: '#543d73' },
];
export const giver = (id) => GIVERS.find((g) => g.id === id);

const VILLAGER_DEFS = [
  { x: 1080, y: 1960, cloak: '#c46a4a', line: 'Roads are quicker than the forest, mind.', home: [1150, 1930], range: 170 },
  { x: 1240, y: 1905, cloak: '#5a7fa6', line: 'Twelve sky-lantern shards fell last autumn…', home: [1150, 1930], range: 180 },
  { x: 1010, y: 2050, cloak: '#7a9a4d', line: 'The lake boat? Tam lends it to couriers.', home: [1100, 2000], range: 150 },
  { x: 1330, y: 1980, cloak: '#b58a3c', line: 'Windmill flour makes the best festival buns.', home: [1250, 1960], range: 150 },
  { x: 1150, y: 2060, cloak: '#9a5a7a', line: 'Press M — my cousin drew that whole map.', home: [1150, 2000], range: 160, dress: true },
  { x: 1700, y: 2180, cloak: '#8a6b45', line: 'Cut through my wheat and you will be slow.', home: [1750, 2220], range: 190 },
  { x: 2050, y: 1620, cloak: '#4d8a7a', line: 'Fish bite best at golden hour.', home: [1980, 1600], range: 90 },
  { x: 950,  y: 1120, cloak: '#a65a5a', line: 'Hill wind never stops. Neither does Bram.', home: [930, 1060], range: 110, dress: true },
];

export function makeVillagers() {
  return VILLAGER_DEFS.map((d, i) => ({
    ...d, tx: d.x, ty: d.y, wait: i * 1.7, face: 1, walkPhase: i, moving: 0, vx: 0, vy: 0,
  }));
}

// Villagers amble between random nearby spots, pause, and amble on.
export function updateVillagers(G, dt) {
  for (const n of G.npcs) {
    const d = dist(n.x, n.y, n.tx, n.ty);
    if (d < 8) {
      n.moving = 0;
      n.wait -= dt;
      if (n.wait <= 0) {
        n.wait = 2 + Math.random() * 4;
        const a = Math.random() * Math.PI * 2, r = Math.random() * n.range;
        n.tx = clamp(n.home[0] + Math.cos(a) * r, 60, 3540);
        n.ty = clamp(n.home[1] + Math.sin(a) * r * 0.8, 260, 2540);
      }
    } else {
      const sp = 52, ux = (n.tx - n.x) / d, uy = (n.ty - n.y) / d;
      n.x += ux * sp * dt; n.y += uy * sp * dt;
      n.face = ux < -0.1 ? -1 : ux > 0.1 ? 1 : n.face;
      n.moving = 1; n.walkPhase += dt * 7;
    }
  }
}

// One little person, drawn upright from their ground point (sx, sy).
// opts: scale, cloak, hat, face (+1/-1), walkPhase, moving 0..1, dress, lantern, parcel, scarf
export function drawPerson(ctx, sx, sy, o) {
  const s = o.scale || 1, bob = o.moving ? Math.abs(Math.sin(o.walkPhase)) * 3.2 * s : Math.sin(o.walkPhase * 0.4) * 0.7 * s;
  const hipY = sy - 20 * s - bob, shY = sy - 36 * s - bob;
  ctx.fillStyle = 'rgba(30,40,20,0.28)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 2 * s, 13 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.fill();
  // legs
  ctx.strokeStyle = '#4a3a28'; ctx.lineWidth = 4.4 * s; ctx.lineCap = 'round';
  const swing = o.moving ? Math.sin(o.walkPhase) * 8 * s : 0;
  ctx.beginPath();
  ctx.moveTo(sx - 3.5 * s, hipY); ctx.lineTo(sx - 3.5 * s + swing, sy - 1 * s);
  ctx.moveTo(sx + 3.5 * s, hipY); ctx.lineTo(sx + 3.5 * s - swing, sy - 1 * s);
  ctx.stroke();
  // cloak / dress body
  ctx.fillStyle = o.cloak;
  ctx.beginPath();
  if (o.dress) {
    ctx.moveTo(sx - 6 * s, shY); ctx.lineTo(sx + 6 * s, shY);
    ctx.lineTo(sx + 12 * s, sy - 6 * s); ctx.lineTo(sx - 12 * s, sy - 6 * s);
  } else {
    ctx.moveTo(sx - 8 * s, shY); ctx.quadraticCurveTo(sx, shY - 5 * s, sx + 8 * s, shY);
    ctx.lineTo(sx + 9.5 * s, hipY + 7 * s); ctx.quadraticCurveTo(sx, hipY + 11 * s, sx - 9.5 * s, hipY + 7 * s);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(sx - 8 * s, shY + 2 * s, 4 * s, 15 * s);
  // arms
  ctx.strokeStyle = o.cloak; ctx.lineWidth = 4.6 * s;
  const armSwing = o.moving ? Math.sin(o.walkPhase) * 6 * s : 0;
  ctx.beginPath();
  ctx.moveTo(sx - 7 * s, shY + 3 * s); ctx.lineTo(sx - 11 * s - armSwing * 0.5, hipY + 3 * s);
  ctx.moveTo(sx + 7 * s, shY + 3 * s);
  ctx.lineTo(sx + (o.lantern ? 15 : 11) * s + armSwing * 0.5, hipY + (o.lantern ? -1 : 3) * s);
  ctx.stroke();
  // parcel on the back
  if (o.parcel) {
    ctx.fillStyle = '#c9a86a';
    ctx.fillRect(sx - 9 * s, shY + 1 * s, 18 * s, 15 * s);
    ctx.strokeStyle = '#8a6b3d'; ctx.lineWidth = 1.6 * s;
    ctx.strokeRect(sx - 9 * s, shY + 1 * s, 18 * s, 15 * s);
    ctx.beginPath(); ctx.moveTo(sx, shY + 1 * s); ctx.lineTo(sx, shY + 16 * s); ctx.stroke();
  }
  // head + hat
  ctx.fillStyle = o.skin || '#e8b48c';
  ctx.beginPath(); ctx.arc(sx, shY - 7 * s, 7.2 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2a1c';
  ctx.beginPath(); ctx.arc(sx + o.face * 3.4 * s, shY - 7.5 * s, 1.15 * s, 0, Math.PI * 2); ctx.fill();
  if (o.scarf) {
    ctx.fillStyle = PAL.scarf;
    ctx.fillRect(sx - 7 * s, shY - 2.5 * s, 14 * s, 4.5 * s);
    ctx.beginPath();
    ctx.moveTo(sx - o.face * 6 * s, shY);
    ctx.quadraticCurveTo(sx - o.face * 15 * s, shY + 4 * s + Math.sin(o.walkPhase * 0.7) * 2 * s, sx - o.face * 13 * s, shY + 11 * s);
    ctx.lineTo(sx - o.face * 6 * s, shY + 6 * s); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = o.hat || '#7a5230';
  ctx.beginPath(); ctx.ellipse(sx, shY - 12.5 * s, 11.5 * s, 3.4 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(sx, shY - 12.5 * s, 6.4 * s, Math.PI, 0); ctx.fill();
  // hand lantern with a warm halo
  if (o.lantern) {
    const lx = sx + 16 * s, ly = hipY + 2 * s;
    const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 34 * s);
    glow.addColorStop(0, 'rgba(255,190,90,0.55)');
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(lx, ly, 34 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5d4526'; ctx.lineWidth = 1.8 * s;
    ctx.strokeRect(lx - 4.5 * s, ly - 6 * s, 9 * s, 12 * s);
    ctx.fillStyle = PAL.lantern;
    ctx.fillRect(lx - 3 * s, ly - 4 * s, 6 * s, 8 * s);
  }
}

// Speech bubble when the courier is close enough to hear a villager.
export function drawSpeech(ctx, G, n) {
  if (dist(G.player.x, G.player.y, n.x, n.y) > 150) return;
  const p = project(G, n.x, n.y);
  ctx.font = '600 13px system-ui, sans-serif';
  const w = ctx.measureText(n.line).width + 20;
  const x = clamp(p.x - w / 2, 8, 1280 - w - 8), y = p.y - 108 * G.zoom;
  ctx.fillStyle = 'rgba(255,248,230,0.95)';
  ctx.strokeStyle = 'rgba(90,64,32,0.5)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, 27, 9); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(p.x - 6, y + 27); ctx.lineTo(p.x + 6, y + 27); ctx.lineTo(p.x, y + 36);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PAL.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(n.line, x + w / 2, y + 14);
}
