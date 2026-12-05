// Procedural world: starfield, nebulae, asteroid belt and the fixed
// points of interest from config (planets, derelicts, depots, caches, gate).
// The layout is fixed by design; only the cosmetic scatter is seeded.
import { CFG, PLANETS, DERELICTS, CACHES, DEPOTS, GATE, SPAWN } from './config.js';
import { RNG } from './random.js';

export function buildWorld(seed) {
  const rng = new RNG(seed);

  // Three parallax star layers: far (dim, slow), mid, near (bright, fast).
  // Colours vary per star; a few near stars are bright with a sparkle.
  const stars = [[], [], []];
  const counts = [280, 170, 90];
  const starCols = ['#cfe0ff', '#cfe0ff', '#cfe0ff', '#ffe9c4', '#ffe9c4', '#ffb38a', '#9fc4ff'];
  for (let layer = 0; layer < 3; layer++) {
    for (let i = 0; i < counts[layer]; i++) {
      stars[layer].push({
        x: rng.range(0, CFG.WORLD_W),
        y: rng.range(0, CFG.WORLD_H),
        r: rng.range(0.5, 0.9 + layer * 0.5),
        tw: rng.range(0, Math.PI * 2),
        ts: rng.range(0.5, 2.2),
        col: starCols[Math.floor(rng.range(0, starCols.length))],
        bright: layer === 2 && rng.range(0, 1) < 0.08,
      });
    }
  }

  // Soft procedural nebulae: big translucent colour blobs.
  const nebulae = [];
  const nebCols = ['90,60,140', '40,90,130', '150,70,60', '60,110,90', '70,80,160', '160,90,120'];
  for (let i = 0; i < 14; i++) {
    nebulae.push({
      x: rng.range(0, CFG.WORLD_W),
      y: rng.range(0, CFG.WORLD_H),
      r: rng.range(320, 620),
      col: nebCols[i % nebCols.length],
      a: rng.range(0.07, 0.13),
    });
  }

  // Asteroid belt: a rough ring around Veyl-9, plus scattered rocks.
  const asteroids = [];
  const beltCx = 1600;
  const beltCy = 1180;
  for (let i = 0; i < 64; i++) {
    const a = rng.angle();
    const d = rng.range(560, 980);
    asteroids.push({
      x: beltCx + Math.cos(a) * d * 1.15,
      y: beltCy + Math.sin(a) * d * 0.85,
      r: rng.range(9, 30),
      rot: rng.angle(),
      spin: rng.range(-0.4, 0.4),
      verts: makeRock(rng),
      shade: rng.range(0.55, 1),
      tone: Math.floor(rng.range(0, 3)),
    });
  }
  for (let i = 0; i < 26; i++) {
    asteroids.push({
      x: rng.range(80, CFG.WORLD_W - 80),
      y: rng.range(80, CFG.WORLD_H - 80),
      r: rng.range(8, 22),
      rot: rng.angle(),
      spin: rng.range(-0.5, 0.5),
      verts: makeRock(rng),
      shade: rng.range(0.55, 1),
      tone: Math.floor(rng.range(0, 3)),
    });
  }

  // Derelicts, caches, depots and the gate come from the design tables.
  const derelicts = DERELICTS.map((d) => ({
    ...d,
    salvaged: false,
    rot: rng.angle(),
    spin: rng.range(-0.08, 0.08),
  }));
  const caches = CACHES.map((c) => ({ ...c, found: false, collected: false }));
  const depots = DEPOTS.map((d) => ({ ...d }));
  const gate = { ...GATE };

  return {
    seed,
    stars,
    nebulae,
    asteroids,
    planets: PLANETS.map((p) => ({ ...p })),
    derelicts,
    caches,
    depots,
    gate,
    spawn: { ...SPAWN },
  };
}

// A jagged rock outline: 9 vertices, radius jittered around 1.
function makeRock(rng) {
  const verts = [];
  const n = 9;
  for (let i = 0; i < n; i++) {
    verts.push(rng.range(0.68, 1.18));
  }
  return verts;
}

// Nearest derelict within salvage range of a point, if any.
export function nearestDerelict(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const d of world.derelicts) {
    if (d.salvaged) continue;
    const dist = Math.hypot(d.x - x, d.y - y);
    if (dist < bestD) {
      bestD = dist;
      best = d;
    }
  }
  return best && bestD < CFG.SALVAGE_RADIUS + 40 ? { derelict: best, dist: bestD } : null;
}

// Nearest depot within refuel range of a point, if any.
export function nearestDepot(world, x, y) {
  for (const d of world.depots) {
    if (Math.hypot(d.x - x, d.y - y) < CFG.DEPOT_RADIUS) return d;
  }
  return null;
}
