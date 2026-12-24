// player.js — the Lantern Courier: weighted movement, stamina, terrain speeds,
// and the two vehicles (a road bicycle and a lake rowboat) with enter/exit.
// Also draws the courier in each mode.

import { PAL, WORLD, clamp, dist, project } from './config.js';
import { COLLIDERS, isDeepWater, isWater, terrainAt } from './world.js';
import { drawPerson } from './npcs.js';
import { moveVector, sprintHeld } from './input.js';
import { showToast, spawnParticle } from './state.js';
import { sfx } from './audio.js';

const SPEEDS = { foot: 238, bike: 400, boat: 372 };

function collides(x, y) {
  for (const c of COLLIDERS) {
    if (c.r) { if (dist(x, y, c.x, c.y) < c.r + 12) return true; }
    else if (Math.abs(x - c.x) < c.hw + 12 && Math.abs(y - c.y) < c.hh + 10) return true;
  }
  return false;
}

// Can the courier (in current mode) stand at x,y?
function passable(G, x, y) {
  if (x < 46 || y < 196 || x > WORLD.w - 46 || y > WORLD.h - 46) return false;
  if (G.player.mode === 'boat') return isWater(x, y) && !collides(x, y);
  if (isDeepWater(x, y)) return false;
  return !collides(x, y);
}

export function updatePlayer(G, dt) {
  const p = G.player, v = moveVector();
  const terr = terrainAt(p.x, p.y);
  p.terrain = terr.type;
  p.terrainLabel = terr.label;

  // Top speed: vehicle base × terrain factor. The bicycle loves roads and hates
  // forest; the boat ignores terrain; sprinting burns stamina on foot only.
  let top = SPEEDS[p.mode];
  if (p.mode === 'foot') top *= terr.speed;
  if (p.mode === 'bike') top *= terr.type === 'road' || terr.type === 'bridge' || terr.type === 'plaza' ? 1.18 : terr.speed * 0.82;
  const wantSprint = sprintHeld() && p.mode === 'foot' && (v.x || v.y) && p.stamina > 0.02;
  if (wantSprint) { top *= 1.42; p.stamina = clamp(p.stamina - dt * 0.3, 0, 1); }
  else p.stamina = clamp(p.stamina + dt * (v.x || v.y ? 0.1 : 0.22), 0, 1);

  // Weighted feel: accelerate toward the input, glide to a stop.
  const accel = p.mode === 'boat' ? 1.7 : 7.5;
  p.vx += (v.x * top - p.vx) * Math.min(1, accel * dt);
  p.vy += (v.y * top - p.vy) * Math.min(1, accel * dt);
  if (!v.x && !v.y && Math.hypot(p.vx, p.vy) < 4) { p.vx = 0; p.vy = 0; }

  const nx = p.x + p.vx * dt, ny = p.y + p.vy * dt;
  if (passable(G, nx, ny)) { p.x = nx; p.y = ny; }
  else if (passable(G, nx, p.y)) { p.x = nx; p.vy = 0; }
  else if (passable(G, p.x, ny)) { p.y = ny; p.vx = 0; }
  else { p.vx *= 0.4; p.vy *= 0.4; }

  const speed = Math.hypot(p.vx, p.vy);
  p.speedNow = speed;
  p.moving = clamp(speed / 200, 0, 1);
  G.stats.distance += speed * dt;
  if (speed > 24) {
    p.angle = Math.atan2(p.vy, p.vx);
    if (Math.abs(p.vx) > 18) p.face = p.vx < 0 ? -1 : 1;
    p.walkPhase += dt * (p.mode === 'bike' ? 11 : 9.5) * clamp(speed / 240, 0.5, 1.6);
  }
  if (p.mode === 'bike') { G.bike.x = p.x; G.bike.y = p.y; G.bike.angle = p.angle; }
  if (p.mode === 'boat') { G.boat.x = p.x; G.boat.y = p.y; G.boat.angle = p.angle; }

  // Footsteps, dust on roads, splashes in the shallows, wake behind the boat.
  p.stepAcc += speed * dt;
  const stride = p.mode === 'foot' ? 92 : 150;
  if (speed > 40 && p.stepAcc > stride) {
    p.stepAcc = 0;
    if (p.mode === 'foot') sfx.step(terr.type);
    if (terr.type === 'road' && wantSprint) spawnParticle({
      x: p.x, y: p.y, vx: -p.vx * 0.12, vy: -14, life: 0, max: 0.55,
      size: 5, colour: 'rgba(220,191,135,0.5)', gravity: -12, kind: 'puff',
    });
    if (terr.type === 'shallow') {
      sfx.splash();
      for (let i = 0; i < 5; i++) spawnParticle({
        x: p.x + (Math.random() - 0.5) * 26, y: p.y + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 40, vy: -50 - Math.random() * 40,
        life: 0, max: 0.45, size: 2.4, colour: 'rgba(190,230,245,0.9)', gravity: 300, kind: 'spark',
      });
    }
    if (p.mode === 'boat') spawnParticle({
      x: p.x - Math.cos(p.angle) * 34, y: p.y - Math.sin(p.angle) * 20,
      vx: -p.vx * 0.08, vy: 0, life: 0, max: 1.1, size: 13,
      colour: 'rgba(220,242,250,0.4)', gravity: 0, kind: 'ring',
    });
  }
}

// Which vehicle (if any) is in reach, for the context prompt.
export function vehicleNear(G) {
  const p = G.player;
  if (p.mode !== 'foot') return p.mode;
  if (dist(p.x, p.y, G.bike.x, G.bike.y) < 74) return 'bike';
  if (dist(p.x, p.y, G.boat.x, G.boat.y) < 92) return 'boat';
  return null;
}

// F (or E away from quest givers): mount / dismount. The boat only lets you
// step ashore where land is actually within reach.
export function toggleVehicle(G) {
  const p = G.player;
  if (p.mode === 'bike') {
    p.mode = 'foot';
    p.x += 34; p.vx = p.vy = 0;
    showToast('Bicycle', 'Parked. Roads are where she flies.');
    sfx.mount();
    return true;
  }
  if (p.mode === 'boat') {
    for (let r = 46; r <= 120; r += 18) {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r * 0.85;
        if (!isWater(x, y) && !collides(x, y) && y > 210) {
          p.mode = 'foot'; p.x = x; p.y = y; p.vx = p.vy = 0;
          showToast('Rowboat', 'Ashore. The boat waits where you left her.');
          sfx.splash();
          return true;
        }
      }
    }
    showToast('Rowboat', 'Too far from shore to step out — row closer to land.');
    return true;
  }
  const near = vehicleNear(G);
  if (near === 'bike') {
    p.mode = 'bike'; p.x = G.bike.x; p.y = G.bike.y; p.angle = G.bike.angle;
    showToast('Bicycle', 'Swift on roads, sluggish in the pines. Shift does nothing — pedal!');
    sfx.mount();
    return true;
  }
  if (near === 'boat') {
    p.mode = 'boat'; p.x = G.boat.x; p.y = G.boat.y; p.angle = G.boat.angle;
    showToast('Rowboat', 'Lake Lumen is yours. Row to a shore and press F to step out.');
    sfx.splash();
    return true;
  }
  return false;
}

// ---- drawing ----------------------------------------------------------------
export function drawCourier(ctx, G) {
  const p = G.player, s = project(G, p.x, p.y), z = G.zoom;
  if (p.mode === 'boat') return drawBoat(ctx, G, s.x, s.y, p.angle, true);
  if (p.mode === 'bike') drawBike(ctx, s.x, s.y, p, z);
  drawPerson(ctx, s.x, s.y - (p.mode === 'bike' ? 14 * z : 0), {
    scale: 1.24 * z, cloak: PAL.cloak, hat: '#e8dcc0', face: p.face,
    walkPhase: p.walkPhase, moving: p.mode === 'bike' ? 0 : p.moving,
    lantern: true, parcel: !!p.carrying, scarf: true,
  });
}

function drawBike(ctx, sx, sy, p, z) {
  const dir = p.face, wob = Math.sin(p.walkPhase * 2) * 1.2 * z;
  ctx.fillStyle = 'rgba(30,40,20,0.28)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 3 * z, 30 * z, 6 * z, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3c3430'; ctx.lineWidth = 3.4 * z;
  for (const dx of [-21, 21]) {
    ctx.beginPath(); ctx.arc(sx + dx * dir * z, sy - 11 * z, 11 * z, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx + dx * dir * z - 10 * z, sy - 11 * z); ctx.lineTo(sx + dx * dir * z + 10 * z, sy - 11 * z);
    ctx.stroke();
  }
  ctx.strokeStyle = '#b5523c'; ctx.lineWidth = 4 * z; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx - 21 * dir * z, sy - 11 * z);
  ctx.lineTo(sx - 4 * dir * z, sy - 27 * z + wob);
  ctx.lineTo(sx + 17 * dir * z, sy - 26 * z + wob);
  ctx.lineTo(sx + 21 * dir * z, sy - 11 * z);
  ctx.moveTo(sx - 4 * dir * z, sy - 27 * z + wob);
  ctx.lineTo(sx + 2 * dir * z, sy - 12 * z);
  ctx.lineTo(sx + 17 * dir * z, sy - 26 * z + wob);
  ctx.stroke();
  // pedalling legs
  ctx.strokeStyle = '#4a3a28'; ctx.lineWidth = 4.4 * z;
  const ph = p.walkPhase * 2;
  ctx.beginPath();
  ctx.moveTo(sx - 2 * z, sy - 34 * z);
  ctx.lineTo(sx + Math.cos(ph) * 10 * z, sy - 14 * z + Math.sin(ph) * 6 * z);
  ctx.moveTo(sx + 2 * z, sy - 34 * z);
  ctx.lineTo(sx + Math.cos(ph + Math.PI) * 10 * z, sy - 14 * z + Math.sin(ph + Math.PI) * 6 * z);
  ctx.stroke();
}

export function drawBoat(ctx, G, sx, sy, angle, ridden) {
  const z = G.zoom, dir = Math.cos(angle) < -0.15 ? -1 : 1;
  const bob = Math.sin(G.t * 1.7) * 2 * z;
  ctx.fillStyle = 'rgba(20,50,70,0.3)';
  ctx.beginPath(); ctx.ellipse(sx, sy + 8 * z, 46 * z, 11 * z, 0, 0, Math.PI * 2); ctx.fill();
  // hull
  ctx.fillStyle = '#8a5a34';
  ctx.beginPath();
  ctx.moveTo(sx - 44 * dir * z, sy - 4 * z + bob);
  ctx.quadraticCurveTo(sx, sy + 15 * z + bob, sx + 48 * dir * z, sy - 9 * z + bob);
  ctx.quadraticCurveTo(sx + 20 * dir * z, sy - 16 * z + bob, sx - 30 * dir * z, sy - 14 * z + bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a9763b';
  ctx.beginPath(); ctx.ellipse(sx + 2 * dir * z, sy - 11 * z + bob, 36 * z, 7.5 * z, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6e4525';
  ctx.fillRect(sx - 16 * z, sy - 14 * z + bob, 30 * z, 4.5 * z);
  // bow lantern
  const lx = sx + 42 * dir * z, ly = sy - 26 * z + bob;
  ctx.strokeStyle = '#5d4526'; ctx.lineWidth = 2.4 * z;
  ctx.beginPath(); ctx.moveTo(sx + 38 * dir * z, sy - 10 * z + bob); ctx.lineTo(lx, ly + 6 * z); ctx.stroke();
  const glow = ctx.createRadialGradient(lx, ly, 2, lx, ly, 40 * z);
  glow.addColorStop(0, 'rgba(255,190,90,0.6)'); glow.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly, 40 * z, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PAL.lantern;
  ctx.fillRect(lx - 3.4 * z, ly - 4.5 * z, 6.8 * z, 9 * z);
  if (ridden) {
    const p = G.player;
    drawPerson(ctx, sx - 4 * dir * z, sy - 8 * z + bob, {
      scale: 1.24 * z, cloak: PAL.cloak, hat: '#e8dcc0', face: dir,
      walkPhase: p.walkPhase, moving: 0, parcel: !!p.carrying, scarf: true,
    });
    // oars dipping in rhythm
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.4 * z; ctx.lineCap = 'round';
    const dip = Math.sin(p.walkPhase * 1.4) * 7 * z;
    ctx.beginPath();
    ctx.moveTo(sx - 2 * z, sy - 26 * z + bob); ctx.lineTo(sx - 34 * dir * z, sy + 2 * z + dip);
    ctx.stroke();
  }
}

export function drawParkedBike(ctx, G) {
  if (G.player.mode === 'bike') return;
  const s = project(G, G.bike.x, G.bike.y);
  drawBike(ctx, s.x, s.y, { face: Math.cos(G.bike.angle) < 0 ? -1 : 1, walkPhase: 0 }, G.zoom);
}
export function drawMooredBoat(ctx, G) {
  if (G.player.mode === 'boat') return;
  const s = project(G, G.boat.x, G.boat.y);
  drawBoat(ctx, G, s.x, s.y, G.boat.angle, false);
}
