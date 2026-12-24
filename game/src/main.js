// main.js — boot, the frame loop, camera, and the mode machine
// (title -> play <-> map / pause -> win -> free roam). Gameplay lives in the
// sibling modules; this file only wires them together each frame.

import { W, H, WORLD, DAY_LENGTH, clamp, lerp, unproject } from './config.js';
import { G, resetGame, showToast } from './state.js';
import { attachInput, pressed, clicks, hit } from './input.js';
import { initAudio, setMuted, sfx, updateAmbient } from './audio.js';
import { buildGround, drawWorld, updateParticles } from './render.js';
import { updatePlayer, vehicleNear, toggleVehicle } from './player.js';
import { updateVillagers } from './npcs.js';
import { currentObjective, nearObjective, interactQuest, updateTriggers } from './quests.js';
import { drawMinimap, drawFullMap } from './minimap.js';
import { drawHUD, drawTitle, drawPause, drawWin } from './hud.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') ? Number(params.get('shot')) : 0;

window.addEventListener('error', (e) => { document.title = `ERROR: ${e.message}`; });

resetGame();
buildGround(); // bake the valley up front so the title backdrop is instant
attachInput(canvas, initAudio);
if (SHOT) applyShot(G, SHOT);
if (params.get('test')) runSelfTest();

function startRun() {
  const keepMuted = G.muted;
  resetGame();
  G.muted = keepMuted;
  G.mode = 'play';
  G.cam = { x: G.player.x, y: G.player.y - 60 };
  showToast('Postmaster Wren', 'Morning, courier! Come to the post office — first parcel of the season.');
  sfx.click();
  status.textContent = 'Emberfall Vale. Collect the parcel from Postmaster Wren in the village.';
}

function contextPrompt() {
  const obj = nearObjective(G);
  if (obj) return G.questPhase === 'pickup'
    ? `E — Collect ${'the parcel'} from ${obj.person.name}`
    : `E — Deliver to ${obj.person.name}`;
  const v = vehicleNear(G);
  if (G.player.mode === 'bike') return 'F — Hop off the bicycle';
  if (G.player.mode === 'boat') return 'F — Step ashore (near land)';
  if (v === 'bike') return 'F — Ride the bicycle (fast on roads)';
  if (v === 'boat') return 'F — Row the boat across Lake Lumen';
  return null;
}

function handleClicks() {
  for (const c of clicks.splice(0)) {
    if (G.mode === 'title') {
      if (Math.abs(c.x - W / 2) < 190 && Math.abs(c.y - 588) < 44) startRun();
    } else if (G.mode === 'win') {
      if (c.y > 510 && c.y < 582) {
        if (c.x < W / 2) { G.mode = 'play'; G.freeRoam = true; }
        else startRun();
      }
    } else if (G.mode === 'play') {
      if (c.button === 2) { G.waypoint = null; continue; }
      const w = unproject(G, c.x, c.y);
      G.waypoint = { x: clamp(w.x, 50, WORLD.w - 50), y: clamp(w.y, 210, WORLD.h - 50) };
      sfx.click();
    }
  }
}

function update(dt) {
  G.t += dt;
  if (G.banner) { G.banner.t += dt; if (G.banner.t > 4.4) G.banner = null; }
  if (G.toast) { G.toast.t += dt; if (G.toast.t > 6.8) G.toast = null; }
  handleClicks();

  if (G.mode === 'title') {
    // slow establishing pan: village -> shore road -> lake
    const k = (Math.sin(G.t * 0.07) + 1) / 2;
    G.cam.x = lerp(1250, 2050, k);
    G.cam.y = lerp(1720, 1450, k);
    G.zoom = 0.72;
    G.timeOfDay = 0.665;
    updateVillagers(G, dt);
    updateParticles(G, dt);
    if (hit('Enter', 'Space')) startRun();
    return;
  }
  if (G.mode === 'win') {
    updateParticles(G, dt);
    if (hit('Enter')) { G.mode = 'play'; G.freeRoam = true; }
    if (hit('KeyR')) startRun();
    return;
  }
  if (hit('KeyN')) { G.muted = !G.muted; setMuted(G.muted); showToast('Sound', G.muted ? 'Muted.' : 'Sound on.'); }
  if (G.mode === 'map') {
    if (hit('KeyM', 'Tab', 'Escape')) G.mode = 'play';
    return;
  }
  if (G.mode === 'pause') {
    if (hit('KeyP', 'Escape')) G.mode = 'play';
    if (hit('KeyR')) startRun();
    return;
  }
  // play
  if (hit('KeyM', 'Tab')) { G.mode = 'map'; sfx.click(); return; }
  if (hit('KeyP', 'Escape')) { G.mode = 'pause'; return; }
  if (hit('KeyE')) { if (!interactQuest(G)) toggleVehicle(G); }
  if (hit('KeyF')) toggleVehicle(G);

  G.playTime += dt;
  G.timeOfDay = (G.timeOfDay + dt / DAY_LENGTH) % 1;
  updatePlayer(G, dt);
  updateVillagers(G, dt);
  updateTriggers(G);
  updateParticles(G, dt);
  updateAmbient(G, dt);
  G.prompt = contextPrompt();

  // camera: eased follow with velocity lookahead; eases out a touch at speed
  const p = G.player;
  const tx = clamp(p.x + p.vx * 0.42, 420, WORLD.w - 420);
  const ty = clamp(p.y + p.vy * 0.42, 330, WORLD.h - 330);
  const ease = Math.min(1, dt * 3.4);
  G.cam.x += (tx - G.cam.x) * ease;
  G.cam.y += (ty - G.cam.y) * ease;
  const targetZoom = p.mode === 'boat' ? 0.84 : p.speedNow > 330 ? 0.86 : 0.92;
  G.zoom += (targetZoom - G.zoom) * Math.min(1, dt * 1.6);

  if (G.questPhase === 'done' && !G.freeRoam && G.winAt && G.t >= G.winAt) {
    G.mode = 'win';
    G.winAt = 0;
    status.textContent = 'All deliveries complete. The great lantern burns.';
  }
}

function draw() {
  drawWorld(ctx, G);
  if (G.mode === 'title') { drawTitle(ctx, G); return; }
  if (G.mode === 'map') { drawFullMap(ctx, G); return; }
  drawMinimap(ctx, G);
  drawHUD(ctx, G);
  if (G.mode === 'pause') drawPause(ctx);
  if (G.mode === 'win') drawWin(ctx, G);
}

let last = performance.now();
function frame(now) {
  const dt = G.frozen ? 0 : clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!G.frozen) update(dt);
  draw();
  pressed.clear();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ?test=1 — headless self-check: drives the quest chain, both vehicles, a shard
// and the map, then reports through document.title. Not used in normal play.
function runSelfTest() {
  try {
    startRun();
    const log = [];
    const teleport = (x, y) => { G.player.x = x; G.player.y = y; G.player.vx = G.player.vy = 0; };
    for (let leg = 0; leg < 5; leg++) {
      let o = currentObjective(G);
      teleport(o.x + 30, o.y + 30);
      if (!interactQuest(G)) throw new Error(`pickup leg ${leg} failed`);
      o = currentObjective(G);
      teleport(o.x + 30, o.y + 30);
      if (!interactQuest(G)) throw new Error(`deliver leg ${leg} failed`);
      log.push(`leg${leg + 1}`);
    }
    if (G.questPhase !== 'done') throw new Error('quest chain not done');
    teleport(G.bike.x + 20, G.bike.y);
    if (!toggleVehicle(G) || G.player.mode !== 'bike') throw new Error('bike mount failed');
    toggleVehicle(G);
    teleport(G.boat.x - 60, G.boat.y);
    if (!toggleVehicle(G) || G.player.mode !== 'boat') throw new Error('boat mount failed');
    teleport(2260, 1470); G.player.x = 2260; G.player.y = 1470;
    toggleVehicle(G); // mid-lake: must refuse to step out
    if (G.player.mode !== 'boat') throw new Error('boat let player out mid-lake');
    teleport(1985, 1560);
    toggleVehicle(G);
    if (G.player.mode !== 'foot') throw new Error('boat dismount at shore failed');
    const shard = G.shards[0];
    teleport(shard.x, shard.y);
    updateTriggers(G);
    if (!shard.taken) throw new Error('shard pickup failed');
    G.mode = 'map';
    draw(); // full map render path
    G.mode = 'win';
    draw(); // win screen render path
    G.mode = 'pause';
    draw();
    G.mode = 'title';
    draw();
    G.mode = 'play';
    draw();
    teleport(1150, 1930); // discovery trigger in the village
    updateTriggers(G);
    if (!G.discovered.has('village')) throw new Error('discovery failed');
    document.title = `TEST OK ${log.join(' ')} deliveries=${G.stats.deliveries} shards=1 discovered=${G.discovered.size}`;
    status.textContent = document.title;
  } catch (err) {
    document.title = `TEST FAIL: ${err.message}`;
  }
}
