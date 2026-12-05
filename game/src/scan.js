// Scan pulse + discovery: the pulse expands, reveals hidden caches inside
// its reach, and holding E beside a derelict salvages it for an upgrade.
import { CFG } from './config.js';
import { tierScore, applyReward } from './ship.js';

export function createScan() {
  return {
    pulses: [],          // {x, y, r, max, speed}
    cooldown: 0,         // seconds until the next pulse is allowed
    ping: null,          // {x, y, ttl} marker drawn where a cache was revealed
  };
}

// Fire a scan pulse from the ship. Returns false while cooling down.
export function firePulse(scan, ship) {
  if (scan.cooldown > 0) return false;
  const reach = CFG.SCAN_BASE + ship.scanBonus;
  scan.pulses.push({ x: ship.x, y: ship.y, r: 10, max: reach, speed: reach * 1.15 });
  scan.cooldown = CFG.SCAN_COOLDOWN;
  return true;
}

// Advance pulses; reveal caches the wavefront passes. `events` collects
// {type:'cache', cache} for the caller to score and log.
export function updateScan(scan, world, dt, events) {
  scan.cooldown = Math.max(0, scan.cooldown - dt);
  if (scan.ping) {
    scan.ping.ttl -= dt;
    if (scan.ping.ttl <= 0) scan.ping = null;
  }
  for (let i = scan.pulses.length - 1; i >= 0; i--) {
    const p = scan.pulses[i];
    p.r += p.speed * dt;
    for (const c of world.caches) {
      if (!c.found && !c.collected) {
        const d = Math.hypot(c.x - p.x, c.y - p.y);
        if (d <= p.r) {
          c.found = true;
          scan.ping = { x: c.x, y: c.y, ttl: 3 };
          events.push({ type: 'cache', cache: c });
        }
      }
    }
    if (p.r >= p.max) scan.pulses.splice(i, 1);
  }
}

// Collect a revealed cache the ship flies over. Returns the cache or null.
export function collectCache(world, ship) {
  for (const c of world.caches) {
    if (c.found && !c.collected && Math.hypot(c.x - ship.x, c.y - ship.y) < 46) {
      c.collected = true;
      return c;
    }
  }
  return null;
}

// Salvage progress while E is held near a derelict. `events` collects
// {type:'salvaged', derelict, effect, score} when the hold completes.
// Returns the derelict currently in range (or null).
export function updateSalvage(ship, world, holdingE, dt, events) {
  let near = null;
  let nearD = Infinity;
  for (const d of world.derelicts) {
    if (d.salvaged) continue;
    const dist = Math.hypot(d.x - ship.x, d.y - ship.y);
    if (dist < nearD) {
      nearD = dist;
      near = d;
    }
  }
  if (near && nearD < CFG.SALVAGE_RADIUS) {
    ship.salvageTarget = near;
    if (holdingE) {
      ship.salvageHold += dt;
      if (ship.salvageHold >= CFG.SALVAGE_HOLD) {
        near.salvaged = true;
        const score = tierScore(near.tier);
        const effect = applyReward(ship, near.reward);
        ship.salvage += score;
        ship.salvagedCount += 1;
        ship.upgrades.push(near.title);
        ship.salvageHold = 0;
        ship.salvageTarget = null;
        events.push({ type: 'salvaged', derelict: near, effect, score });
      }
    } else {
      ship.salvageHold = Math.max(0, ship.salvageHold - dt * 2);
    }
  } else {
    ship.salvageTarget = null;
    ship.salvageHold = 0;
  }
  return near && nearD < CFG.SALVAGE_RADIUS ? near : null;
}
