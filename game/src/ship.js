// Ship state: fuel, hull, shield, cargo and the upgrades a run installs.
// Upgrades are permanent for the run and change how the ship flies.
import { CFG } from './config.js';

export function createShip(spawn) {
  return {
    x: spawn.x,
    y: spawn.y,
    vx: 0,
    vy: 0,
    angle: spawn.angle,
    fuel: CFG.FUEL_MAX,
    fuelMax: CFG.FUEL_MAX,
    hull: CFG.HULL_MAX,
    shield: false,
    thrusting: false,
    // Upgrade multipliers / bonuses.
    thrustMul: 1,
    scanBonus: 0,
    upgrades: [],        // list of installed upgrade titles
    salvage: 0,          // score from salvage + caches
    salvagedCount: 0,
    // Salvage progress while holding E.
    salvageTarget: null,
    salvageHold: 0,
  };
}

// Score value of a derelict tier.
export function tierScore(tier) {
  if (tier === 'common') return CFG.SCORE_COMMON;
  if (tier === 'rare') return CFG.SCORE_RARE;
  if (tier === 'legendary') return CFG.SCORE_LEGENDARY;
  if (tier === 'blackbox') return CFG.SCORE_BLACKBOX;
  return CFG.SCORE_COMMON;
}

// Apply a derelict's reward to the ship. Returns a short effect line.
export function applyReward(ship, reward) {
  if (reward === 'thruster') {
    ship.thrustMul += CFG.THRUST_BONUS;
    return 'Thrust +20%';
  }
  if (reward === 'tank') {
    ship.fuelMax = Math.round(ship.fuelMax * (1 + CFG.FUEL_TANK_BONUS / 100));
    ship.fuel = ship.fuelMax;
    return 'Fuel capacity +' + CFG.FUEL_TANK_BONUS + '% — tank filled';
  }
  if (reward === 'scanner') {
    ship.scanBonus += CFG.SCAN_BONUS;
    return 'Scan reach +' + CFG.SCAN_BONUS;
  }
  if (reward === 'shield') {
    ship.shield = true;
    return 'Shield armed — absorbs one hit';
  }
  if (reward === 'core') {
    ship.fuelMax = Math.round(ship.fuelMax * 1.25);
    ship.fuel = ship.fuelMax;
    ship.thrustMul += 0.1;
    return 'Reactor core — tank +25%, thrust +10%';
  }
  if (reward === 'blackbox') {
    return 'Black box secured — the crew is remembered';
  }
  return '';
}

// Current scan reach with upgrades.
export function scanReach(ship) {
  return CFG.SCAN_BASE + ship.scanBonus;
}

// A hard hit: shield drinks it once, otherwise hull loses one.
export function takeHit(ship) {
  if (ship.shield) {
    ship.shield = false;
    return 'shield';
  }
  ship.hull = Math.max(0, ship.hull - 1);
  return 'hull';
}
