// STARWRECK SALVAGE — all tuning numbers in one place.
// World: top-down 2D wreck field around the white dwarf Veyl-9.
export const CFG = {
  // World size (world units)
  WORLD_W: 3200,
  WORLD_H: 2400,

  // Run clock
  FLARE_TIME: 240,          // seconds until the solar flare sweeps the field
  FLARE_WARN: 30,           // last seconds: red vignette + alarm

  // Ship physics
  THRUST_ACCEL: 150,        // world units / s^2 at full thrust
  THRUST_FUEL: 1.2,         // fuel burned per second of full thrust
  ROT_SPEED: 3.4,           // radians / s
  BRAKE: 90,                // deceleration while braking
  DRAG: 0.12,               // gentle space drag per second
  MAX_SPEED: 420,
  SHIP_RADIUS: 16,
  HULL_MAX: 3,

  // Fuel & tanks
  FUEL_MAX: 100,
  FUEL_TANK_BONUS: 25,      // +25% capacity per tank upgrade
  CACHE_FUEL: 20,           // fuel found in a cache
  DEPOT_RADIUS: 130,        // refuel range
  DEPOT_RATE: 45,           // fuel per second while docked at a depot

  // Upgrades (one per derelict, applied on salvage)
  THRUST_BONUS: 0.20,       // +20% thrust per thruster upgrade
  SCAN_BASE: 420,           // scan pulse reach
  SCAN_BONUS: 260,          // +reach per scanner upgrade
  SCAN_COOLDOWN: 4,         // seconds between pulses

  // Salvage
  SALVAGE_HOLD: 1.2,        // seconds holding E beside a derelict
  SALVAGE_RADIUS: 95,
  SCORE_COMMON: 10,
  SCORE_RARE: 25,
  SCORE_LEGENDARY: 60,
  SCORE_BLACKBOX: 100,
  SCORE_CACHE: 5,

  // Collisions
  ASTEROID_HIT_SPEED: 120,  // above this speed a rock hit costs hull
  PLANET_HIT_SPEED: 90,
  BOUNCE: 0.55,             // velocity kept after a bounce

  // Camera / view
  VIEW_W: 1280,
  VIEW_H: 720,
  MINIMAP_W: 190,
  MINIMAP_H: 142,

  // Extraction gate
  GATE_RADIUS: 120,

  // Scoring bonuses at extraction
  TIME_BONUS_PER_SEC: 1,    // +1 per second left on the flare clock
  FUEL_BONUS_PER_UNIT: 1,   // +1 per fuel unit left
};

// Derelict roster: fixed layout, seeded names. Tier drives score + reward.
export const DERELICTS = [
  { id: 'D1', name: 'SS KESTREL-7', tier: 'common', zone: 'NEAR FIELD', x: 980, y: 1560, reward: 'thruster', title: 'ION THRUSTER MK II', desc: 'Thrust power +20%. The Kestrel answers faster now.' },
  { id: 'D2', name: 'MV OSTRA', tier: 'common', zone: 'NEAR FIELD', x: 620, y: 980, reward: 'tank', title: 'AUX FUEL TANK', desc: 'Fuel capacity +25%. More room to burn.' },
  { id: 'D3', name: 'RSV LONGSHOT', tier: 'rare', zone: 'NEAR FIELD', x: 1380, y: 2050, reward: 'scanner', title: 'LONG-RANGE SCANNER', desc: 'Scan reach +260. Hidden caches glow farther out.' },
  { id: 'D4', name: 'HMS AEGIS', tier: 'rare', zone: 'THE BELT', x: 2150, y: 1180, reward: 'shield', title: 'AEGIS SHIELD', desc: 'One free hit. The shield drinks the next impact.' },
  { id: 'D5', name: 'FV REACTOR-9', tier: 'legendary', zone: 'THE BELT', x: 2500, y: 2120, reward: 'core', title: 'REACTOR CORE', desc: 'Legendary salvage. Pure, humming, worth a fortune.' },
  { id: 'D6', name: 'CV MERIDIAN', tier: 'rare', zone: 'THE BELT', x: 1750, y: 420, reward: 'tank', title: 'AUX FUEL TANK', desc: 'Fuel capacity +25%. Another drum bolted on.' },
  { id: 'D7', name: 'SS MERIDIAN', tier: 'blackbox', zone: 'FAR DARK', x: 2920, y: 900, reward: 'blackbox', title: 'BLACK BOX — SS MERIDIAN', desc: 'The last words of a lost crew. Priceless.' },
];

// Hidden caches: only revealed by a scan pulse inside its radius.
export const CACHES = [
  { id: 'C1', x: 850, y: 1300, kind: 'fuel' },
  { id: 'C2', x: 1650, y: 1750, kind: 'salvage' },
  { id: 'C3', x: 2300, y: 700, kind: 'fuel' },
  { id: 'C4', x: 2700, y: 1500, kind: 'salvage' },
  { id: 'C5', x: 1150, y: 500, kind: 'fuel' },
];

// Planets: name, position, radius, gravity strength, palette.
export const PLANETS = [
  { name: 'VEYL-9', kind: 'star', x: 1600, y: 1180, r: 92, g: 26000, c1: '#fff6d8', c2: '#ffb347', c3: '#ff7b2e' },
  { name: 'RUST', kind: 'desert', x: 700, y: 640, r: 138, g: 15000, c1: '#e8a06a', c2: '#b45a2e', c3: '#7a3a1e' },
  { name: 'GLACIER', kind: 'ice', x: 2520, y: 560, r: 118, g: 13000, c1: '#d8f2ff', c2: '#6fb7e8', c3: '#2e6ea8' },
  { name: 'HALCYON', kind: 'ringed', x: 2440, y: 1860, r: 168, g: 22000, c1: '#f2d8a0', c2: '#c89a4e', c3: '#8a6a2e' },
  { name: 'EMBER', kind: 'volcanic', x: 940, y: 1980, r: 108, g: 12000, c1: '#ffb38a', c2: '#c84a2e', c3: '#5e1e10' },
  { name: 'VIOLET', kind: 'gas', x: 1520, y: 330, r: 128, g: 14000, c1: '#e0c8ff', c2: '#9a6ad8', c3: '#4e2e8a' },
];

export const DEPOTS = [
  { name: 'DEPOT A — HOMESTEAD', x: 420, y: 2050 },
  { name: 'DEPOT B — WAYFARER', x: 2780, y: 420 },
];

export const GATE = { x: 2960, y: 340, name: 'EXTRACTION GATE' };
export const SPAWN = { x: 420, y: 1980, angle: -Math.PI / 2 };

// Zone by distance from the spawn depot.
export function zoneAt(x, y) {
  const dx = x - SPAWN.x;
  const dy = y - SPAWN.y;
  const d = Math.hypot(dx, dy);
  if (d < 950) return 'NEAR FIELD';
  if (d < 1850) return 'THE BELT';
  return 'FAR DARK';
}
