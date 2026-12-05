// Newtonian flight: thrust along the nose, full drift, gravity wells from
// every planet, and bounce-or-damage collisions with rocks and planets.
import { CFG } from './config.js';

// One physics step. `input` carries {left, right, thrust, brake} booleans
// and the ship's current upgrade multipliers. Mutates `ship` in place.
export function stepShip(ship, world, input, dt) {
  // Steering.
  if (input.left) ship.angle -= CFG.ROT_SPEED * dt;
  if (input.right) ship.angle += CFG.ROT_SPEED * dt;

  // Main thrust: burns fuel, accelerates along the nose.
  ship.thrusting = false;
  if (input.thrust && ship.fuel > 0) {
    const power = CFG.THRUST_ACCEL * ship.thrustMul;
    ship.vx += Math.cos(ship.angle) * power * dt;
    ship.vy += Math.sin(ship.angle) * power * dt;
    ship.fuel = Math.max(0, ship.fuel - CFG.THRUST_FUEL * dt);
    ship.thrusting = true;
  }

  // Brake: gentle retro burn, free (no fuel) but weak.
  if (input.brake) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 1) {
      const k = Math.min(1, (CFG.BRAKE * dt) / speed);
      ship.vx -= ship.vx * k;
      ship.vy -= ship.vy * k;
    }
  }

  // Gravity: every planet pulls the ship, stronger up close.
  for (const p of world.planets) {
    const dx = p.x - ship.x;
    const dy = p.y - ship.y;
    const d2 = dx * dx + dy * dy;
    const d = Math.sqrt(d2) || 1;
    // Softened inverse-square so the ship never slingshots to infinity.
    const pull = p.g / (d2 + p.r * p.r * 4);
    ship.vx += (dx / d) * pull * dt;
    ship.vy += (dy / d) * pull * dt;
  }

  // Light drag keeps top speed sane without killing drift feel.
  const dragK = 1 - CFG.DRAG * dt;
  ship.vx *= dragK;
  ship.vy *= dragK;

  // Clamp speed.
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > CFG.MAX_SPEED) {
    ship.vx = (ship.vx / speed) * CFG.MAX_SPEED;
    ship.vy = (ship.vy / speed) * CFG.MAX_SPEED;
  }

  // Integrate.
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // World bounds: soft bounce off the edge of the mapped field.
  if (ship.x < 20) { ship.x = 20; ship.vx = Math.abs(ship.vx) * CFG.BOUNCE; }
  if (ship.x > CFG.WORLD_W - 20) { ship.x = CFG.WORLD_W - 20; ship.vx = -Math.abs(ship.vx) * CFG.BOUNCE; }
  if (ship.y < 20) { ship.y = 20; ship.vy = Math.abs(ship.vy) * CFG.BOUNCE; }
  if (ship.y > CFG.WORLD_H - 20) { ship.y = CFG.WORLD_H - 20; ship.vy = -Math.abs(ship.vy) * CFG.BOUNCE; }

  return ship;
}

// Collisions. Returns 'rock' | 'planet' | null and bounces the ship.
// `onHardHit` is called only when the impact speed is over the damage line.
export function collide(ship, world, onHardHit) {
  // Asteroids.
  for (const a of world.asteroids) {
    const dx = ship.x - a.x;
    const dy = ship.y - a.y;
    const d = Math.hypot(dx, dy);
    const min = a.r + CFG.SHIP_RADIUS;
    if (d < min && d > 0.01) {
      const nx = dx / d;
      const ny = dy / d;
      const into = ship.vx * nx + ship.vy * ny;
      const impact = Math.abs(into);
      // Push out and reflect the inward velocity.
      ship.x = a.x + nx * min;
      ship.y = a.y + ny * min;
      if (into < 0) {
        ship.vx -= (1 + CFG.BOUNCE) * into * nx;
        ship.vy -= (1 + CFG.BOUNCE) * into * ny;
      }
      if (impact > CFG.ASTEROID_HIT_SPEED) onHardHit('rock', impact);
      return 'rock';
    }
  }
  // Planets (and the star): hard surface, bounce off.
  for (const p of world.planets) {
    const dx = ship.x - p.x;
    const dy = ship.y - p.y;
    const d = Math.hypot(dx, dy);
    const min = p.r + CFG.SHIP_RADIUS - 2;
    if (d < min && d > 0.01) {
      const nx = dx / d;
      const ny = dy / d;
      const into = ship.vx * nx + ship.vy * ny;
      const impact = Math.abs(into);
      ship.x = p.x + nx * min;
      ship.y = p.y + ny * min;
      if (into < 0) {
        ship.vx -= (1 + CFG.BOUNCE) * into * nx;
        ship.vy -= (1 + CFG.BOUNCE) * into * ny;
      }
      if (impact > CFG.PLANET_HIT_SPEED) onHardHit('planet', impact);
      return 'planet';
    }
  }
  return null;
}

// Distance from the ship to the extraction gate.
export function gateDistance(ship, world) {
  return Math.hypot(ship.x - world.gate.x, ship.y - world.gate.y);
}
