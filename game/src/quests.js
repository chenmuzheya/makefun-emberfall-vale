// quests.js — the delivery chain that pulls the courier across the whole valley:
// five parcels, each leg teaching a new route (road, shore path, rowboat, east
// shore, mountain pass). Also discovery banners and shard pickups.

import { dist } from './config.js';
import { LANDMARKS } from './world.js';
import { giver } from './npcs.js';
import { showBanner, showToast, spawnParticle } from './state.js';
import { sfx } from './audio.js';

export const QUESTS = [
  {
    item: 'a sealed parcel', from: 'postmaster', to: 'miller',
    pickupLine: 'First run of the season! This parcel goes up to Miller Bram at the windmill. The road west is quickest.',
    deliverLine: 'Ah, my new millstone fittings! You came up the hill road — good legs, courier.',
  },
  {
    item: 'a sack of festival flour', from: 'miller', to: 'ferryman',
    pickupLine: 'Take this flour down to Old Tam at the Lakeside Dock. Shore road, mind — the forest will slow you.',
    deliverLine: 'Flour for the festival buns! And courier — my rowboat is yours whenever the lake is in your way.',
  },
  {
    item: 'a cask of lamp oil', from: 'ferryman', to: 'keeper',
    pickupLine: 'Lamp oil for Keeper Sella at Emberwatch. Row straight across Lake Lumen, or walk the long north shore. Your choice.',
    deliverLine: 'Oil, just before dusk. The light will burn bright tonight thanks to you.',
  },
  {
    item: 'a rolled star chart', from: 'keeper', to: 'warden',
    pickupLine: 'Carry this star chart south to Warden Ivo at the Standing Stones. East shore road, or back across the lake.',
    deliverLine: 'The chart matches the stones’ alignment. One last errand, courier — the important one.',
  },
  {
    item: 'the ember crystal', from: 'warden', to: 'shrine',
    pickupLine: 'Take the ember crystal north to the Mountain Shrine. Light the great lantern and the whole valley will see it.',
    deliverLine: 'You carried the ember home. Light it, Lantern Courier — Emberfall Vale is yours tonight.',
  },
];

export function currentObjective(G) {
  if (G.questPhase === 'done' || G.questIdx >= QUESTS.length) return null;
  const q = QUESTS[G.questIdx];
  const person = giver(G.questPhase === 'pickup' ? q.from : q.to);
  return {
    x: person.x, y: person.y, person,
    title: `Delivery ${G.questIdx + 1} of ${QUESTS.length}`,
    text: G.questPhase === 'pickup'
      ? `Collect ${q.item} from ${person.name}`
      : `Deliver ${q.item} to ${person.name}`,
  };
}

// Is the courier close enough to talk to the objective person?
export function nearObjective(G) {
  const o = currentObjective(G);
  return o && dist(G.player.x, G.player.y, o.x, o.y) < 78 ? o : null;
}

// E key at the objective person: pick up, deliver, advance the chain.
export function interactQuest(G) {
  const o = nearObjective(G);
  if (!o) return false;
  const q = QUESTS[G.questIdx];
  if (G.questPhase === 'pickup') {
    G.questPhase = 'deliver';
    G.player.carrying = q.item;
    showToast(o.person.name, q.pickupLine);
    sfx.pickup();
  } else {
    G.stats.deliveries++;
    G.player.carrying = null;
    showToast(o.person.name, q.deliverLine);
    sfx.deliver();
    burst(G, G.player.x, G.player.y - 30, '#ffcf7a', 26);
    G.questIdx++;
    if (G.questIdx >= QUESTS.length) {
      G.questPhase = 'done';
      G.winAt = G.t + 1.6; // let the celebration play, then the win screen (main.js)
      sfx.bell();
    } else {
      G.questPhase = 'pickup';
    }
  }
  return true;
}

export function burst(G, x, y, colour, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 130;
    spawnParticle({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60,
      life: 0, max: 0.7 + Math.random() * 0.7, size: 2.5 + Math.random() * 3,
      colour, gravity: 160, kind: 'spark',
    });
  }
}

// Per-frame world triggers: landmark discovery, shard collection, waypoint arrival.
export function updateTriggers(G) {
  const p = G.player;
  for (const lm of LANDMARKS) {
    if (!G.discovered.has(lm.id) && dist(p.x, p.y, lm.x, lm.y) < lm.r) {
      G.discovered.add(lm.id);
      showBanner(`Discovered · ${lm.name}`, `${G.discovered.size} of ${LANDMARKS.length} landmarks found`);
      sfx.discover();
    }
  }
  for (const s of G.shards) {
    if (!s.taken && dist(p.x, p.y, s.x, s.y) < 46) {
      s.taken = true;
      const got = G.shards.filter((v) => v.taken).length;
      showToast('Sky-lantern shard', `${got} of ${G.shards.length} shards gathered${got === G.shards.length ? ' — the whole sky, mended!' : ''}`);
      sfx.shard();
      burst(G, s.x, s.y - 24, '#ffe9a8', 18);
    }
  }
  if (G.waypoint && dist(p.x, p.y, G.waypoint.x, G.waypoint.y) < 50) {
    G.waypoint = null;
    showToast('Waypoint', 'You have arrived.');
    sfx.click();
  }
}
