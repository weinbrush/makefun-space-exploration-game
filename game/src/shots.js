// Deterministic screenshot staging (?shot=<name>&seed=1).
// The autopilot plays the REAL rules from a fresh world — it steers the
// ship with the same inputs a player would give, through the same update
// step — then freezes the frame and raises window.__shotReady. No fake poses.
import { CFG } from './config.js';

const DT = 1 / 60;

// Steer toward a point using real inputs. Rocks and planets push the
// heading away (collision avoidance), and the autopilot caps its speed so
// it never slams into the belt at full burn. Returns true when arrived.
function steerTo(game, tx, ty, arriveR) {
  const ship = game.ship;
  const world = game.world;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (dist < arriveR && speed < 70) return true;

  // Desired heading: toward the target, repelled by hazards that lie
  // roughly ahead of the nose. Repulsion fades near the target so the
  // tug can close in and dock instead of orbiting the wreck forever.
  const fade = Math.min(1, dist / 300);
  const nx = Math.cos(ship.angle);
  const ny = Math.sin(ship.angle);
  let hx = dx / (dist || 1);
  let hy = dy / (dist || 1);
  for (const a of world.asteroids) {
    const ax = a.x - ship.x;
    const ay = a.y - ship.y;
    const ad = Math.hypot(ax, ay);
    const range = a.r + 180;
    if (ad < range && ad > 0.01) {
      // Skip rocks behind the ship: they are not in the way.
      const ahead = (ax * nx + ay * ny) / ad;
      if (ahead < -0.3) continue;
      const w = ((range - ad) / range) * 2.6 * fade;
      hx -= (ax / ad) * w;
      hy -= (ay / ad) * w;
    }
  }
  for (const p of world.planets) {
    const px = p.x - ship.x;
    const py = p.y - ship.y;
    const pd = Math.hypot(px, py);
    const range = p.r + 200;
    if (pd < range && pd > 0.01) {
      const ahead = (px * nx + py * ny) / pd;
      if (ahead < -0.3) continue;
      const w = ((range - pd) / range) * 3.0 * fade;
      hx -= (px / pd) * w;
      hy -= (py / pd) * w;
    }
  }
  const want = Math.atan2(hy, hx);
  let diff = want - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  const input = { left: false, right: false, thrust: false, brake: false, salvage: false };
  if (diff > 0.12) input.right = true;
  else if (diff < -0.12) input.left = true;
  // Coast or brake when fast; only burn when roughly aligned and slow.
  // Impacts under 120 u/s cost no hull, so the autopilot stays under 170.
  if (dist < 160 && speed > 90) input.brake = true;
  else if (speed > 170) input.brake = true;
  else if (Math.abs(diff) < 0.55 && dist > 50 && speed < 160) input.thrust = true;
  game.update(DT, input);
  return false;
}

// Fly a waypoint list, then stop. Each leg gets at most `maxSec` of sim time.
function flyPath(game, points, maxSec) {
  for (const [tx, ty] of points) {
    const arriveR = 70;
    let steps = 0;
    const maxSteps = Math.round(maxSec * 60);
    while (steps < maxSteps) {
      if (steerTo(game, tx, ty, arriveR)) break;
      steps++;
      if (game.state !== 'play') return;
    }
    // Settle: brake to a near stop before the next leg.
    let settle = 0;
    while (settle < 120) {
      const speed = Math.hypot(game.ship.vx, game.ship.vy);
      if (speed < 25) break;
      game.update(DT, { left: false, right: false, thrust: false, brake: true, salvage: false });
      settle++;
      if (game.state !== 'play') return;
    }
  }
}

// Hold E beside a derelict until the salvage completes (real rule).
// If the tug drifted out of range, it nudges back in while holding E.
function salvageHere(game, maxSec) {
  let steps = 0;
  const maxSteps = Math.round(maxSec * 60);
  while (steps < maxSteps) {
    const before = game.ship.salvagedCount;
    // Nearest wreck not yet stripped, wherever it is.
    let target = null;
    let targetD = Infinity;
    for (const d of game.world.derelicts) {
      if (d.salvaged) continue;
      const dd = Math.hypot(d.x - game.ship.x, d.y - game.ship.y);
      if (dd < targetD) {
        targetD = dd;
        target = d;
      }
    }
    if (target && targetD > 55) {
      // Close in on the wreck, still holding E.
      steerTo(game, target.x, target.y, 45);
      steps++;
      if (game.ship.salvagedCount > before) return true;
      if (game.state !== 'play') return false;
      continue;
    }
    game.update(DT, { left: false, right: false, thrust: false, brake: true, salvage: true });
    steps++;
    if (game.ship.salvagedCount > before) return true;
    if (game.state !== 'play') return false;
  }
  return false;
}

// Let the sim run idle for `sec` seconds (pulses expand, banner shows).
function idle(game, sec) {
  const steps = Math.round(sec * 60);
  for (let i = 0; i < steps; i++) {
    game.update(DT, { left: false, right: false, thrust: false, brake: false, salvage: false });
    if (game.state !== 'play') break;
  }
}

function shotCover(game) {
  game.startRun();
  // Log the launch (real event) and fly past the ringed giant HALCYON
  // toward derelict D5, detouring north of volcanic EMBER.
  flyPath(game, [[900, 1500], [2050, 2050], [2360, 2100]], 60);
  // Fire a scan pulse and let it bloom while thrusting onward.
  game.update(DT, { left: false, right: false, thrust: true, brake: false, salvage: false, scan: true });
  idle(game, 0.35);
  game.update(DT, { left: false, right: false, thrust: true, brake: false, salvage: false });
}

function shotScan(game) {
  game.startRun();
  // Fly to the hidden fuel cache C1 and scan it out of hiding.
  flyPath(game, [[850, 1240]], 30);
  game.update(DT, { left: false, right: false, thrust: false, brake: false, salvage: false, scan: true });
  // Wait until the pulse wavefront reaches the cache.
  let steps = 0;
  while (steps < 240) {
    game.update(DT, { left: false, right: false, thrust: false, brake: true, salvage: false });
    steps++;
    if (game.world.caches[0].found) break;
  }
  idle(game, 0.4);
  // The first ring has faded by the time the cache is found; wait out
  // the 4 s scan cooldown, fire a fresh pulse, and freeze while it is
  // mid-flight so the scan reads in the frame.
  idle(game, 3.6);
  game.update(DT, { left: false, right: false, thrust: false, brake: false, salvage: false, scan: true });
  idle(game, 0.5);
}

function shotSalvage(game) {
  game.startRun();
  // Dock at derelict D1 (SS KESTREL-7) and salvage it for real.
  flyPath(game, [[980, 1560]], 40);
  salvageHere(game, 12);
  // Re-show the install banner so it is up at screenshot time.
  const d = game.world.derelicts[0];
  game.showBanner('UPGRADE INSTALLED', d.title, d.desc);
  idle(game, 0.2);
}

function shotExtract(game) {
  game.startRun();
  // Salvage two wrecks on the way, then fly to the gate and extract.
  flyPath(game, [[980, 1560]], 40);
  salvageHere(game, 12);
  flyPath(game, [[700, 1150], [620, 980]], 40);
  salvageHere(game, 12);
  flyPath(game, [[1400, 560], [2650, 380], [2900, 360]], 70);
  // Wait for the real extraction to trigger at the gate.
  let steps = 0;
  while (steps < 600 && game.state === 'play') {
    game.update(DT, { left: false, right: false, thrust: false, brake: true, salvage: false });
    steps++;
  }
}

const SHOTS = { cover: shotCover, scan: shotScan, salvage: shotSalvage, extract: shotExtract };

// Entry point, called once from main after boot. Reads ?shot= & ?seed=.
export function setupShots(game) {
  const params = new URLSearchParams(window.location.search);
  const name = params.get('shot');
  if (!name || !SHOTS[name]) return false;
  try {
    SHOTS[name](game);
  } catch (err) {
    // Staging must never hide a real bug: surface it in the page title.
    document.title = 'SHOT ERROR: ' + err.message;
    console.error('shot failed', err);
  }
  // Transient toast (e.g. a hull-hit warning from the flight in) is not
  // part of the staged frame; the banner stays where a shot wants it.
  document.getElementById('toast').classList.add('hidden');
  game.renderFrame();
  window.__shotReady = true;
  return true;
}
