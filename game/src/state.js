// state.js — the one shared game-state object G and how a fresh run is built.
// Modules read/write G; nobody keeps a private copy of run state.

import { makeShardList } from './world.js';
import { makeVillagers } from './npcs.js';

export const G = {};

export function resetGame() {
  G.mode = 'title';            // title | play | map | pause | win
  G.t = 0;                     // animation clock (seconds, always runs unless frozen for shots)
  G.playTime = 0;              // seconds spent actually playing (win-screen stat)
  G.timeOfDay = 0.64;          // start in late golden afternoon
  G.zoom = 0.92;
  G.cam = { x: 1150, y: 1780 };
  G.player = {
    x: 1150, y: 1990, vx: 0, vy: 0, angle: -Math.PI / 2, face: 1,
    walkPhase: 0, moving: 0, stamina: 1, mode: 'foot', // foot | bike | boat
    carrying: null, stepAcc: 0, terrain: 'grass', speedNow: 0,
  };
  G.bike = { x: 1215, y: 1965, angle: 0.4 };           // parked by the village plaza
  G.boat = { x: 2025, y: 1560, angle: 0 };             // moored at the Lakeside dock
  G.questIdx = 0;
  G.questPhase = 'pickup';     // pickup | deliver | done
  G.shards = makeShardList();
  G.discovered = new Set();
  G.banner = null;             // {title, sub, t} discovery banner
  G.toast = null;              // {who, text, t} dialogue / notices
  G.prompt = null;             // context action line, e.g. "E — Pick up the parcel"
  G.waypoint = null;           // click-set navigation marker {x, y}
  G.npcs = makeVillagers();
  G.particles = [];
  G.stats = { deliveries: 0, distance: 0 };
  G.muted = false;
  G.frozen = false;            // screenshot staging: render one posed frame
  G.winAt = 0;
  G.freeRoam = false;
  return G;
}

export function showBanner(title, sub) {
  G.banner = { title, sub, t: 0 };
}
export function showToast(who, text) {
  G.toast = { who, text, t: 0 };
}
export function spawnParticle(p) {
  if (G.particles.length < 420) G.particles.push(p);
}
