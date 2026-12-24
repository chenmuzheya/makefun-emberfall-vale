// minimap.js — navigation aids: the corner minimap and the full parchment map
// (M / Tab). Both draw the baked ground canvas itself, so the map always matches
// the world; landmarks, the dashed route to the objective and shard dots ride on top.

import { W, H, WORLD, PAL, clamp, dist } from './config.js';
import { LANDMARKS } from './world.js';
import { buildGround } from './render.js';
import { currentObjective } from './quests.js';

function marker(ctx, x, y, r, colour) {
  ctx.fillStyle = colour;
  ctx.strokeStyle = 'rgba(40,26,10,0.8)'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.72, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.72, y);
  ctx.closePath(); ctx.fill(); ctx.stroke();
}

function playerArrow(ctx, x, y, angle, s) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(angle);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(40,26,10,0.85)'; ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(11 * s, 0); ctx.lineTo(-7 * s, -6.5 * s); ctx.lineTo(-3.4 * s, 0); ctx.lineTo(-7 * s, 6.5 * s);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// Corner minimap: whole valley, north up, big enough to read at a glance.
export function drawMinimap(ctx, G) {
  const mw = 238, mh = 172, x0 = W - mw - 18, y0 = 18;
  ctx.fillStyle = PAL.panel;
  ctx.strokeStyle = PAL.panelEdge; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x0 - 6, y0 - 6, mw + 12, mh + 36, 14); ctx.fill(); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x0, y0, mw, mh, 9); ctx.clip();
  ctx.drawImage(buildGround(), x0, y0, mw, mh);
  ctx.fillStyle = 'rgba(255,240,205,0.10)'; ctx.fillRect(x0, y0, mw, mh);
  const mx = (x) => x0 + x / WORLD.w * mw, my = (y) => y0 + y / WORLD.h * mh;
  for (const lm of LANDMARKS) {
    ctx.fillStyle = G.discovered.has(lm.id) ? '#ffe9a8' : 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.arc(mx(lm.x), my(lm.y), 3.4, 0, Math.PI * 2); ctx.fill();
  }
  if (G.waypoint) marker(ctx, mx(G.waypoint.x), my(G.waypoint.y), 7, '#78dceb');
  const obj = currentObjective(G);
  if (obj) {
    const pulse = 8 + Math.sin(G.t * 4) * 2;
    marker(ctx, mx(obj.x), my(obj.y), pulse, PAL.lantern);
  }
  playerArrow(ctx, mx(G.player.x), my(G.player.y), G.player.angle, 1);
  ctx.restore();
  ctx.fillStyle = PAL.cream;
  ctx.font = '800 15px Georgia, serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('N ↑', x0 + 4, y0 + mh + 15);
  ctx.font = '600 12.5px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(255,238,203,0.85)';
  ctx.fillText('M — full map', x0 + mw - 2, y0 + mh + 15);
}

// Full map screen: parchment valley, named landmarks, dashed route, legend.
export function drawFullMap(ctx, G) {
  ctx.fillStyle = 'rgba(18,14,8,0.72)';
  ctx.fillRect(0, 0, W, H);
  const mw = 1010, mh = 556, x0 = (W - mw) / 2, y0 = 34;
  // parchment sheet
  ctx.fillStyle = '#e9d9ae';
  ctx.strokeStyle = '#8a6b3d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(x0 - 16, y0 - 16, mw + 32, mh + 92, 18); ctx.fill(); ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x0, y0, mw, mh, 10); ctx.clip();
  ctx.drawImage(buildGround(), x0, y0, mw, mh);
  ctx.fillStyle = 'rgba(214,178,106,0.28)'; ctx.fillRect(x0, y0, mw, mh); // aged tint
  const mx = (x) => x0 + x / WORLD.w * mw, my = (y) => y0 + y / WORLD.h * mh;
  const obj = currentObjective(G);
  // dashed route: courier -> objective (straight-line bearing; roads are drawn under it)
  if (obj) {
    ctx.strokeStyle = 'rgba(255,150,40,0.95)';
    ctx.lineWidth = 4.5; ctx.setLineDash([13, 10]); ctx.lineDashOffset = -G.t * 26;
    ctx.beginPath();
    ctx.moveTo(mx(G.player.x), my(G.player.y));
    ctx.lineTo(mx(obj.x), my(obj.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (G.waypoint) {
    ctx.strokeStyle = 'rgba(40,160,185,0.9)'; ctx.lineWidth = 3.4; ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(mx(G.player.x), my(G.player.y));
    ctx.lineTo(mx(G.waypoint.x), my(G.waypoint.y));
    ctx.stroke(); ctx.setLineDash([]);
    marker(ctx, mx(G.waypoint.x), my(G.waypoint.y), 11, '#78dceb');
  }
  for (const s of G.shards) if (!s.taken) {
    ctx.fillStyle = 'rgba(255,220,130,0.95)';
    ctx.beginPath(); ctx.arc(mx(s.x), my(s.y), 4.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(150,100,20,0.8)'; ctx.lineWidth = 1.2; ctx.stroke();
  }
  // named landmarks
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const lm of LANDMARKS) {
    const found = G.discovered.has(lm.id);
    const x = mx(lm.x), y = my(lm.y);
    ctx.fillStyle = found ? '#8a4b1d' : 'rgba(90,70,45,0.55)';
    ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff6dd';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.fillText(found ? '✓' : '?', x, y + 0.5);
    ctx.font = '700 19px Georgia, serif';
    const label = found ? lm.name : 'Undiscovered';
    const w = ctx.measureText(label).width + 20;
    const ly = clamp(y - 27, y0 + 16, y0 + mh - 16);
    ctx.fillStyle = 'rgba(255,248,226,0.88)';
    ctx.beginPath(); ctx.roundRect(clamp(x - w / 2, x0 + 4, x0 + mw - w - 4), ly - 14, w, 28, 9); ctx.fill();
    ctx.fillStyle = found ? '#4a3418' : 'rgba(90,70,45,0.8)';
    ctx.fillText(label, clamp(x, x0 + w / 2 + 4, x0 + mw - w / 2 - 4), ly + 1);
  }
  if (obj) marker(ctx, mx(obj.x), my(obj.y), 15 + Math.sin(G.t * 4) * 2.5, PAL.lantern);
  playerArrow(ctx, mx(G.player.x), my(G.player.y), G.player.angle, 1.7);
  ctx.fillStyle = '#4a3418';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('YOU', mx(G.player.x), my(G.player.y) + 24);
  ctx.restore();

  // title + legend strip
  ctx.fillStyle = '#4a3418';
  ctx.font = '800 30px Georgia, serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText('Emberfall Vale', x0, y0 + mh + 34);
  ctx.font = '600 16.5px system-ui, sans-serif';
  const objDist = obj ? Math.round(dist(G.player.x, G.player.y, obj.x, obj.y) / 10) : 0;
  const legend = obj
    ? `◆ objective ${objDist} m   ·   ● sky-lantern shard   ·   ✓ discovered   ·   roads are fastest — forest & shallows slow you`
    : 'All deliveries complete — free roam.   ● sky-lantern shard   ·   ✓ discovered';
  ctx.fillText(legend, x0, y0 + mh + 64);
  ctx.textAlign = 'right';
  ctx.fillText('M / Esc — close', x0 + mw, y0 + mh + 34);
}
