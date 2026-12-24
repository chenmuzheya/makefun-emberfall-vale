// shots.js — deterministic screenshot staging (?shot=1..4). Each scene poses the
// courier, camera, quest, clock and banners, then freezes time so the capture
// is identical every run. Normal play never touches this file's paths.

import { showBanner, showToast } from './state.js';

export function applyShot(G, n) {
  G.frozen = true;
  G.t = 12.34;
  G.mode = 'play';
  const p = G.player;

  if (n === 1) { // cover: courier foreground on the shore road, village + dock + lake around
    p.x = 1520; p.y = 1720; p.face = 1; p.angle = -0.35; p.moving = 0.8;
    p.walkPhase = 2.1; p.carrying = 'a sack of festival flour'; p.terrainLabel = 'On the road — swift!';
    G.cam = { x: 1480, y: 1500 }; G.zoom = 0.78;
    G.timeOfDay = 0.665;
    G.questIdx = 1; G.questPhase = 'deliver';
    G.discovered = new Set(['village', 'windmill']);
    G.shards.forEach((s, i) => { s.taken = i < 3; });
    G.playTime = 214;
  } else if (n === 2) { // full parchment map with the dashed route across the lake
    p.x = 2260; p.y = 1470; p.mode = 'boat'; p.angle = -0.5; p.face = 1;
    p.carrying = 'a cask of lamp oil'; p.terrainLabel = 'Lake Lumen';
    G.boat = { x: p.x, y: p.y, angle: -0.5 };
    G.cam = { x: p.x, y: p.y }; G.zoom = 0.92;
    G.timeOfDay = 0.68;
    G.questIdx = 2; G.questPhase = 'deliver';
    G.discovered = new Set(['village', 'windmill', 'dock', 'lake', 'fields']);
    G.shards.forEach((s, i) => { s.taken = i < 5; });
    G.mode = 'map';
    G.playTime = 402;
  } else if (n === 3) { // rowing for Emberwatch at dusk, discovery banner up
    p.x = 2550; p.y = 1220; p.mode = 'boat'; p.angle = -0.62; p.face = 1; p.moving = 0.9;
    p.walkPhase = 3.4; p.carrying = 'a cask of lamp oil'; p.terrainLabel = 'Lake Lumen';
    G.boat = { x: p.x, y: p.y, angle: -0.62 };
    G.cam = { x: 2660, y: 1005 }; G.zoom = 0.82;
    G.timeOfDay = 0.76;
    G.questIdx = 2; G.questPhase = 'deliver';
    G.discovered = new Set(['village', 'windmill', 'dock', 'lake']);
    G.shards.forEach((s, i) => { s.taken = i < 6; });
    showBanner('Discovered · Lake Lumen', '4 of 8 landmarks found');
    G.banner.t = 1.2;
    G.playTime = 438;
  } else if (n === 4) { // night at the mountain shrine, final delivery in hand
    p.x = 1802; p.y = 468; p.face = -1; p.angle = -Math.PI / 2; p.moving = 0.55;
    p.walkPhase = 1.2; p.carrying = 'the ember crystal'; p.terrainLabel = 'Mountain rock';
    G.cam = { x: 1762, y: 452 }; G.zoom = 0.95;
    G.timeOfDay = 0.885;
    G.questIdx = 4; G.questPhase = 'deliver';
    G.discovered = new Set(['village', 'windmill', 'dock', 'lake', 'lighthouse', 'fields', 'stones', 'shrine']);
    G.shards.forEach((s, i) => { s.taken = i < 11; });
    showToast('Shrinekeeper Ana', 'You carried the ember home. Light it, Lantern Courier.');
    G.toast.t = 1.0;
    G.playTime = 721;
  }
}
