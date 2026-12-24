// hud.js — everything drawn over the world: quest tracker with distance and
// bearing, stamina and counters, context prompt, discovery banner, dialogue
// toast, the off-screen objective arrow, and the title / pause / win screens.

import { W, H, PAL, clamp, dist, angleTo, phaseName, project } from './config.js';
import { LANDMARKS } from './world.js';
import { currentObjective, QUESTS } from './quests.js';

function panel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = PAL.panel;
  ctx.strokeStyle = PAL.panelEdge; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.stroke();
}
const COMPASS = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
const compassOf = (a) => COMPASS[Math.round(((a % (Math.PI * 2)) + Math.PI * 2) / (Math.PI / 4)) % 8];

export function drawHUD(ctx, G) {
  const p = G.player, obj = currentObjective(G);
  // quest tracker, top-left
  panel(ctx, 18, 18, 392, obj ? 122 : 76);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  if (obj) {
    const d = dist(p.x, p.y, obj.x, obj.y);
    const a = angleTo(p.x, p.y, obj.x, obj.y);
    ctx.fillStyle = PAL.amber;
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText(`✉  ${obj.title.toUpperCase()}`, 38, 40);
    ctx.fillStyle = PAL.cream;
    ctx.font = '700 19.5px system-ui, sans-serif';
    wrapText(ctx, obj.text, 38, 66, 356, 23, 2);
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,238,203,0.9)';
    ctx.fillText(`${Math.round(d / 10)} m  ${compassOf(a)}`, 38, 120);
    // bearing arrow
    ctx.save();
    ctx.translate(372, 116); ctx.rotate(a);
    ctx.fillStyle = PAL.lantern;
    ctx.beginPath();
    ctx.moveTo(15, 0); ctx.lineTo(-8, -8); ctx.lineTo(-3, 0); ctx.lineTo(-8, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = PAL.amber;
    ctx.font = '800 17px system-ui, sans-serif';
    ctx.fillText('✉  ALL DELIVERIES COMPLETE', 38, 46);
    ctx.fillStyle = PAL.cream;
    ctx.font = '600 16.5px system-ui, sans-serif';
    ctx.fillText('Free roam — shards and landmarks remain.', 38, 74);
  }

  // bottom-left: stamina, shards, discoveries, time of day, terrain
  panel(ctx, 18, H - 118, 300, 100);
  ctx.fillStyle = PAL.cream;
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.fillText('Stamina', 36, H - 96);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.roundRect(112, H - 104, 186, 15, 7); ctx.fill();
  ctx.fillStyle = p.stamina > 0.25 ? '#9ed07a' : '#e08a5a';
  ctx.beginPath(); ctx.roundRect(112, H - 104, 186 * clamp(p.stamina, 0, 1), 15, 7); ctx.fill();
  const shards = G.shards.filter((s) => s.taken).length;
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(`◆ Shards ${shards}/${G.shards.length}`, 36, H - 66);
  ctx.fillStyle = PAL.cream;
  ctx.fillText(`⌂ Found ${G.discovered.size}/${LANDMARKS.length}`, 176, H - 66);
  ctx.font = '600 15.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,238,203,0.92)';
  const mode = p.mode === 'bike' ? '🚲 Bicycle' : p.mode === 'boat' ? '⛵ Rowboat' : '🚶 On foot';
  ctx.fillText(`${mode} · ${phaseName(G.timeOfDay)} · ${p.terrainLabel || ''}`, 36, H - 38);

  // bottom-right controls reminder
  ctx.textAlign = 'right';
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,248,230,0.88)';
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 5;
  ctx.fillText('WASD move · Shift sprint · E talk · F ride / row', W - 20, H - 52);
  ctx.fillText('M map · click waypoint · N mute · P pause', W - 20, H - 30);
  ctx.shadowBlur = 0;
  ctx.textAlign = 'left';

  if (G.prompt) { // context action, bottom-centre
    ctx.font = '800 19px system-ui, sans-serif';
    const w = ctx.measureText(G.prompt).width + 44;
    panel(ctx, W / 2 - w / 2, H - 84, w, 44, 22);
    ctx.fillStyle = PAL.cream; ctx.textAlign = 'center';
    ctx.fillText(G.prompt, W / 2, H - 61);
    ctx.textAlign = 'left';
  }
  if (obj) drawOffscreenArrow(ctx, G, obj);
  drawBanner(ctx, G);
  drawToast(ctx, G);
}

// When the objective is off-screen, an amber arrow at the screen edge points to it.
function drawOffscreenArrow(ctx, G, obj) {
  const s = project(G, obj.x, obj.y);
  if (s.x > 30 && s.x < W - 30 && s.y > 30 && s.y < H - 30) return;
  const a = Math.atan2(s.y - H / 2, s.x - W / 2);
  const ex = clamp(s.x, 64, W - 64), ey = clamp(s.y, 150, H - 130);
  ctx.save();
  ctx.translate(ex, ey); ctx.rotate(a);
  ctx.fillStyle = PAL.lantern;
  ctx.strokeStyle = 'rgba(90,55,10,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(24, 0); ctx.lineTo(-12, -14); ctx.lineTo(-4, 0); ctx.lineTo(-12, 14);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillStyle = PAL.cream; ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 5;
  ctx.fillText(`${Math.round(dist(G.player.x, G.player.y, obj.x, obj.y) / 10)} m`, ex, ey + 34);
  ctx.shadowBlur = 0; ctx.textAlign = 'left';
}

function drawBanner(ctx, G) {
  if (!G.banner) return;
  const t = G.banner.t;
  const alpha = clamp(Math.min(t / 0.45, (4.2 - t) / 0.8), 0, 1);
  if (alpha <= 0) return;
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '800 42px Georgia, serif';
  const w = Math.max(ctx.measureText(G.banner.title).width, 420) + 90;
  panel(ctx, W / 2 - w / 2, 128, w, 96, 18);
  ctx.fillStyle = PAL.amber;
  ctx.fillText(G.banner.title, W / 2, 162);
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillStyle = PAL.cream;
  ctx.fillText(G.banner.sub, W / 2, 198);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawToast(ctx, G) {
  if (!G.toast) return;
  const t = G.toast.t;
  const alpha = clamp(Math.min(t / 0.3, (6.5 - t) / 0.8), 0, 1);
  if (alpha <= 0) return;
  ctx.globalAlpha = alpha;
  const w = 760, x = W / 2 - w / 2, y = H - 196;
  panel(ctx, x, y, w, 86, 16);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = PAL.amber;
  ctx.font = '800 16px system-ui, sans-serif';
  ctx.fillText(G.toast.who.toUpperCase(), x + 26, y + 24);
  ctx.fillStyle = PAL.cream;
  ctx.font = '600 18.5px system-ui, sans-serif';
  wrapText(ctx, G.toast.text, x + 26, y + 50, w - 52, 23, 2);
  ctx.globalAlpha = 1;
}

function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      line = word; lines++;
      if (lines >= maxLines) return;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineH);
}

// ---- screens ----------------------------------------------------------------
export function drawTitle(ctx, G) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(38,26,52,0.42)');
  grad.addColorStop(0.45, 'rgba(38,26,52,0.08)');
  grad.addColorStop(1, 'rgba(24,16,10,0.55)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 16;
  ctx.fillStyle = '#ffe9b8';
  ctx.font = '800 84px Georgia, serif';
  ctx.fillText('EMBERFALL VALE', W / 2, 138);
  ctx.font = 'italic 700 32px Georgia, serif';
  ctx.fillStyle = PAL.amber;
  ctx.fillText('— the Lantern Courier —', W / 2, 196);
  ctx.shadowBlur = 0;
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,248,230,0.96)';
  ctx.fillText('Cross a whole valley on foot, by bicycle and by rowboat.', W / 2, 248);
  ctx.fillText('Five deliveries. Twelve sky-lantern shards. One great lantern to light.', W / 2, 278);

  panel(ctx, W / 2 - 330, 316, 660, 196, 18);
  ctx.textAlign = 'left';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillStyle = PAL.cream;
  const rows = [
    ['WASD / Arrows', 'walk the valley        Shift — sprint (stamina)'],
    ['E', 'collect & deliver parcels'],
    ['F', 'ride the bicycle · row the boat'],
    ['M', 'full map & route        Click — set a waypoint'],
    ['Roads', 'are fastest. Forest & shallows slow you down.'],
  ];
  rows.forEach(([k, v], i) => {
    ctx.fillStyle = PAL.amber;
    ctx.fillText(k, W / 2 - 292, 352 + i * 34);
    ctx.fillStyle = PAL.cream;
    ctx.fillText(v, W / 2 - 88, 352 + i * 34);
  });
  const pulse = 1 + Math.sin(G.t * 3) * 0.03;
  ctx.save();
  ctx.translate(W / 2, 588); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#b5523c';
  ctx.strokeStyle = PAL.amber; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(-168, -34, 336, 68, 34); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff6dd';
  ctx.font = '800 27px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('▶  START DELIVERING', 0, 2);
  ctx.restore();
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,248,230,0.85)';
  ctx.fillText('or press Enter', W / 2, 648);
  ctx.textAlign = 'left';
}

export function drawPause(ctx) {
  ctx.fillStyle = 'rgba(16,12,8,0.62)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 260, H / 2 - 150, 520, 300, 20);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = PAL.amber;
  ctx.font = '800 44px Georgia, serif';
  ctx.fillText('Paused', W / 2, H / 2 - 92);
  ctx.fillStyle = PAL.cream;
  ctx.font = '600 19px system-ui, sans-serif';
  const lines = [
    'WASD move · Shift sprint · E talk · F ride / row',
    'M full map · click waypoint · N mute',
    'Roads are fastest; the boat beats the long shore.',
    '',
    'P / Esc — resume        R — restart the run',
  ];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, H / 2 - 34 + i * 36));
  ctx.textAlign = 'left';
}

export function drawWin(ctx, G) {
  ctx.fillStyle = 'rgba(20,14,26,0.58)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 360, 92, 720, 520, 22);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = PAL.amber;
  ctx.font = '800 52px Georgia, serif';
  ctx.fillText('🏮 The Great Lantern Burns', W / 2, 162);
  ctx.fillStyle = PAL.cream;
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillText('Five deliveries made, and Emberfall Vale glows from shrine to shore.', W / 2, 210);
  const shards = G.shards.filter((s) => s.taken).length;
  const mins = Math.floor(G.playTime / 60), secs = Math.floor(G.playTime % 60);
  const stats = [
    ['Deliveries', `${G.stats.deliveries} / ${QUESTS.length}`],
    ['Sky-lantern shards', `${shards} / ${G.shards.length}`],
    ['Landmarks discovered', `${G.discovered.size} / ${LANDMARKS.length}`],
    ['Distance travelled', `${(G.stats.distance / 1000).toFixed(1)} km`],
    ['Time on the road', `${mins}:${String(secs).padStart(2, '0')}`],
  ];
  ctx.font = '700 23px system-ui, sans-serif';
  stats.forEach(([k, v], i) => {
    ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,238,203,0.9)';
    ctx.fillText(k, W / 2 - 268, 276 + i * 46);
    ctx.textAlign = 'right'; ctx.fillStyle = PAL.amber;
    ctx.fillText(v, W / 2 + 268, 276 + i * 46);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#b5523c';
  ctx.strokeStyle = PAL.amber; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(W / 2 - 300, 516, 288, 60, 30); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(W / 2 + 12, 516, 288, 60, 30); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff6dd';
  ctx.font = '800 22px Georgia, serif';
  ctx.fillText('Keep exploring (Enter)', W / 2 - 156, 547);
  ctx.fillText('New run (R)', W / 2 + 156, 547);
  ctx.textAlign = 'left';
}
