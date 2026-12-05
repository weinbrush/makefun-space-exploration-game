// STARWRECK SALVAGE — boot, game loop and state machine.
// title -> play -> extracted / lost, with pause. All rules live in the
// small modules; this file wires them together and owns the HUD.
import { CFG, zoneAt } from './config.js';
import { buildWorld, nearestDepot } from './world.js';
import { stepShip, collide, gateDistance } from './physics.js';
import { createShip, takeHit } from './ship.js';
import { createScan, firePulse, updateScan, collectCache, updateSalvage } from './scan.js';
import { draw, cameraFor } from './render.js';
import { AudioSys } from './audio.js';
import { Log, fmtClock } from './log.js';
import { createInput, setupTouchControls } from './input.js';
import { setupShots } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);

const params = new URLSearchParams(window.location.search);
const SEED = Number(params.get('seed')) || (Date.now() % 100000);

// ---- game state ---------------------------------------------------------
const game = {
  state: 'title', // title | play | paused | extracted | lost
  world: buildWorld(SEED),
  ship: null,
  scan: createScan(),
  log: new Log($('log')),
  audio: new AudioSys(),
  input: createInput(canvas),
  timeLeft: CFG.FLARE_TIME,
  elapsed: 0,
  particles: [],
  nav: null,
  lastZone: null,
  dockedDepot: null,
  alarmAt: 0,
  hitAt: -10,
  bannerUntil: 0,
  toastUntil: 0,
  best: 0,
  endReason: '',
  tally: null,
};
game.ship = createShip(game.world.spawn);

// Best salvage, persisted best-effort (never required for gameplay).
try {
  game.best = Number(window.localStorage.getItem('starwreck-best') || 0) || 0;
} catch {
  game.best = 0;
}
$('best-num').textContent = String(game.best);

// Touch controls (phones/tablets only): on-screen buttons + tap to launch.
// No-op on desktop — setupTouchControls returns false there.
const IS_TOUCH = setupTouchControls(game.input);
function syncTouchUI() {
  const ui = $('touch-ui');
  if (!ui) return;
  ui.classList.toggle('hidden', !IS_TOUCH || game.state !== 'play');
}

// ---- helpers ------------------------------------------------------------
function showBanner(b1, b2, b3) {
  const el = $('banner');
  el.innerHTML = `<div class="b1">${b1}</div><div class="b2">${b2}</div><div class="b3">${b3}</div>`;
  el.classList.remove('hidden');
  game.bannerUntil = performance.now() + 4000;
}
function showToast(text) {
  const el = $('toast');
  el.textContent = text;
  el.classList.remove('hidden');
  game.toastUntil = performance.now() + 2600;
}
function hideOverlays() {
  $('title').classList.add('hidden');
  $('end').classList.add('hidden');
  $('pause').classList.add('hidden');
  $('hud').classList.remove('hidden');
}

function startRun() {
  game.world = buildWorld(SEED);
  game.ship = createShip(game.world.spawn);
  game.scan = createScan();
  game.log = new Log($('log'));
  game.timeLeft = CFG.FLARE_TIME;
  game.elapsed = 0;
  game.particles = [];
  game.nav = null;
  game.lastZone = zoneAt(game.ship.x, game.ship.y);
  game.dockedDepot = null;
  game.alarmAt = 0;
  game.hitAt = -10;
  game.tally = null;
  game.state = 'play';
  hideOverlays();
  syncTouchUI();
  $('banner').classList.add('hidden');
  $('toast').classList.add('hidden');
  game.log.add('Launched from Depot A — Homestead. Flare in 4:00.', 'good', game.timeLeft);
  game.log.add('Salvage the wrecks. Reach the extraction gate.', '', game.timeLeft);
  game.audio.ensure();
}

// ---- end states ---------------------------------------------------------
function finishRun(won, reason) {
  game.state = won ? 'extracted' : 'lost';
  game.audio.setThrust(false);
  // The end card owns the screen now: clear transient popups.
  $('banner').classList.add('hidden');
  $('toast').classList.add('hidden');
  const ship = game.ship;
  const timeBonus = won ? Math.ceil(game.timeLeft) * CFG.TIME_BONUS_PER_SEC : 0;
  const fuelBonus = won ? Math.floor(ship.fuel) * CFG.FUEL_BONUS_PER_UNIT : 0;
  const total = ship.salvage + timeBonus + fuelBonus;
  game.tally = { salvage: ship.salvage, timeBonus, fuelBonus, total };
  game.endReason = reason;

  if (total > game.best) {
    game.best = total;
    try {
      window.localStorage.setItem('starwreck-best', String(total));
    } catch {
      // Best score is cosmetic only.
    }
  }

  const titles = {
    flare: ['LOST TO THE FLARE', 'The flare swept Veyl Reach. The Kestrel is silent.'],
    hull: ['HULL BREACH', 'The Kestrel broke apart among the rocks.'],
    adrift: ['ADRIFT', 'Out of fuel, out of time — the dark keeps the ship.'],
    extracted: ['EXTRACTED', 'The Kestrel clears the gate as the flare blooms behind her.'],
  };
  const [title, sub] = titles[won ? 'extracted' : reason] || titles.adrift;
  $('end-kicker').textContent = won ? 'MISSION COMPLETE' : 'MISSION FAILED';
  $('end-title').textContent = title;
  $('end-sub').textContent = sub;
  const rows = [
    ['Salvage recovered', ship.salvage],
    ['Wrecks salvaged', ship.salvagedCount + ' / 7'],
    won ? ['Time bonus (' + Math.ceil(game.timeLeft) + 's left)', '+' + timeBonus] : null,
    won ? ['Fuel bonus (' + Math.floor(ship.fuel) + ' left)', '+' + fuelBonus] : null,
    ['TOTAL SALVAGE', total],
  ].filter(Boolean);
  $('tally').innerHTML = rows
    .map(([k, v], i) => `<div class="tr${i === rows.length - 1 ? ' total' : ''}"><span>${k}</span><span class="tv">${v}</span></div>`)
    .join('');
  $('end').classList.remove('hidden');
  syncTouchUI();
  if (won) game.audio.fanfare();
  else game.audio.alarm();
  game.log.add(won ? 'Extracted. Run complete.' : 'Run over: ' + title.toLowerCase() + '.', won ? 'good' : 'warn', game.timeLeft);
}

// ---- the real update step (shared by the live loop and the autopilot) ---
function update(dt, input) {
  if (game.state !== 'play') return;
  const ship = game.ship;
  const world = game.world;

  game.elapsed += dt;
  game.timeLeft -= dt;
  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    finishRun(false, 'flare');
    return;
  }

  // Flare alarm in the last 30 seconds.
  if (game.timeLeft <= CFG.FLARE_WARN && game.elapsed - game.alarmAt > 1.4) {
    game.alarmAt = game.elapsed;
    game.audio.alarm();
  }

  // Scan pulse.
  if (input.scan) {
    if (firePulse(game.scan, ship)) game.audio.ping();
  }

  // Flight.
  stepShip(ship, world, input, dt);
  game.audio.setThrust(ship.thrusting);

  // Thrust particles.
  if (ship.thrusting) {
    const bx = ship.x - Math.cos(ship.angle) * 18;
    const by = ship.y - Math.sin(ship.angle) * 18;
    for (let i = 0; i < 2; i++) {
      game.particles.push({
        x: bx + (Math.random() - 0.5) * 6,
        y: by + (Math.random() - 0.5) * 6,
        ttl: 0.45,
        max: 0.45,
        r: 2.5 + Math.random() * 2,
        col: Math.random() < 0.5 ? '#ff9d2e' : '#ffd23e',
      });
    }
  }
  for (let i = game.particles.length - 1; i >= 0; i--) {
    const p = game.particles[i];
    p.ttl -= dt;
    if (p.ttl <= 0) game.particles.splice(i, 1);
  }

  // Collisions (1s of grace after a hit so one rock cannot shred the hull).
  collide(ship, world, (kind) => {
    if (game.elapsed - game.hitAt < 1) return;
    game.hitAt = game.elapsed;
    const result = takeHit(ship);
    game.audio.thud();
    if (result === 'shield') {
      game.log.add('Shield absorbed a ' + kind + ' impact.', 'warn', game.timeLeft);
      showToast('SHIELD DOWN — impact absorbed');
    } else {
      game.log.add('Hull hit by ' + kind + ' — hull ' + ship.hull + '/' + CFG.HULL_MAX + '.', 'warn', game.timeLeft);
      showToast('HULL HIT — ' + ship.hull + ' left');
      if (ship.hull <= 0) {
        finishRun(false, 'hull');
        return;
      }
    }
  });
  if (game.state !== 'play') return;

  // Scan discoveries.
  const events = [];
  updateScan(game.scan, world, dt, events);
  for (const ev of events) {
    if (ev.type === 'cache') {
      game.log.add('Scan: hidden cache detected — ' + (ev.cache.kind === 'fuel' ? 'fuel' : 'salvage') + ' stash.', 'find', game.timeLeft);
      game.audio.ping();
    }
  }

  // Cache pickup.
  const cache = collectCache(world, ship);
  if (cache) {
    if (cache.kind === 'fuel') {
      ship.fuel = Math.min(ship.fuelMax, ship.fuel + CFG.CACHE_FUEL);
      game.log.add('Cache opened: +' + CFG.CACHE_FUEL + ' fuel.', 'good', game.timeLeft);
    } else {
      ship.salvage += CFG.SCORE_CACHE;
      game.log.add('Cache opened: +' + CFG.SCORE_CACHE + ' salvage.', 'good', game.timeLeft);
    }
    game.audio.chime();
  }

  // Salvage.
  const sev = [];
  updateSalvage(ship, world, input.salvage, dt, sev);
  for (const ev of sev) {
    game.log.add('Salvaged ' + ev.derelict.name + ' (+' + ev.score + ') — ' + ev.derelict.title + '.', 'good', game.timeLeft);
    showBanner('UPGRADE INSTALLED', ev.derelict.title, ev.effect + ' — ' + ev.derelict.desc);
    game.audio.chime();
  }

  // Depot refuel.
  const depot = nearestDepot(world, ship.x, ship.y);
  if (depot) {
    if (game.dockedDepot !== depot.name) {
      game.dockedDepot = depot.name;
      game.log.add('Docked at ' + depot.name + ' — refuelling.', '', game.timeLeft);
    }
    if (ship.fuel < ship.fuelMax) {
      ship.fuel = Math.min(ship.fuelMax, ship.fuel + CFG.DEPOT_RATE * dt);
    }
  } else {
    game.dockedDepot = null;
  }

  // Zone changes.
  const zone = zoneAt(ship.x, ship.y);
  if (zone !== game.lastZone) {
    game.lastZone = zone;
    game.log.add('Entered ' + zone + ' — ' + (zone === 'FAR DARK' ? 'deep water. Rich wrecks, hard gravity.' : zone === 'THE BELT' ? 'the belt is thick with rock.' : 'shallow field, easy pickings.'), '', game.timeLeft);
  }

  // Stranded: no fuel, barely moving, nowhere to refuel.
  const speed = Math.hypot(ship.vx, ship.vy);
  if (ship.fuel <= 0 && speed < 8 && !depot && gateDistance(ship, world) > CFG.GATE_RADIUS) {
    finishRun(false, 'adrift');
    return;
  }

  // Extraction.
  if (gateDistance(ship, world) < CFG.GATE_RADIUS) {
    finishRun(true, 'extracted');
  }
}

// ---- HUD + frame --------------------------------------------------------
function syncHud() {
  const ship = game.ship;
  const fuelPct = Math.max(0, (ship.fuel / ship.fuelMax) * 100);
  const fuelFill = $('fuel-fill');
  fuelFill.style.width = fuelPct + '%';
  fuelFill.classList.toggle('low', fuelPct < 25);
  $('fuel-num').textContent = Math.floor(ship.fuel) + '/' + ship.fuelMax;
  const hullFill = $('hull-fill');
  hullFill.style.width = (ship.hull / CFG.HULL_MAX) * 100 + '%';
  $('hull-num').textContent = ship.hull + '/' + CFG.HULL_MAX;
  $('salvage-num').textContent = String(ship.salvage);
  const timer = $('timer-num');
  timer.textContent = fmtClock(game.timeLeft);
  timer.classList.toggle('danger', game.timeLeft <= CFG.FLARE_WARN);
  $('zone-num').textContent = zoneAt(ship.x, ship.y);
  $('upgrade-num').textContent = ship.upgrades.length ? ship.upgrades.join(' · ') : '—';
}

function renderFrame() {
  const time = performance.now() / 1000;
  draw(ctx, game.world, game.ship, game.scan, {
    w: canvas.width,
    h: canvas.height,
    time,
    particles: game.particles,
    nav: game.nav,
    flareLeft: game.timeLeft,
  });
  syncHud();
}

// Cosmetic motion while the title screen is up.
function tickCosmetics(dt) {
  for (const a of game.world.asteroids) a.rot += a.spin * dt;
  for (const d of game.world.derelicts) d.rot += d.spin * dt;
}

// ---- main loop ----------------------------------------------------------
let lastT = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  const input = game.input;

  if (game.state === 'title') {
    tickCosmetics(dt);
    if (input.wasPressed('enter')) startRun();
  } else if (game.state === 'play') {
    // Mouse click sets a nav marker in world coords.
    if (input.click) {
      const rect = canvas.getBoundingClientRect();
      const sx = canvas.width / rect.width;
      const sy = canvas.height / rect.height;
      const cam = cameraFor(game.ship);
      game.nav = {
        x: cam.x + input.mouseX * sx,
        y: cam.y + input.mouseY * sy,
      };
      game.audio.ensure();
    }
    if (input.wasPressed(' ')) {
      update(dt, {
        left: input.left, right: input.right, thrust: input.thrust,
        brake: input.brake, salvage: input.salvage, scan: true,
      });
    } else {
      update(dt, {
        left: input.left, right: input.right, thrust: input.thrust,
        brake: input.brake, salvage: input.salvage, scan: false,
      });
    }
    if (input.wasPressed('p')) {
      game.state = 'paused';
      $('pause').classList.remove('hidden');
      game.audio.setThrust(false);
      syncTouchUI();
    }
    if (input.wasPressed('m')) {
      game.audio.ensure();
      const muted = game.audio.toggleMute();
      showToast(muted ? 'SOUND OFF' : 'SOUND ON');
    }
    if (input.wasPressed('r')) startRun();
  } else if (game.state === 'paused') {
    tickCosmetics(dt);
    if (input.wasPressed('p')) {
      game.state = 'play';
      $('pause').classList.add('hidden');
      syncTouchUI();
    }
    if (input.wasPressed('r')) startRun();
  } else {
    // extracted / lost
    tickCosmetics(dt);
    if (input.wasPressed('r')) startRun();
  }

  // Banner / toast expiry.
  if (performance.now() > game.bannerUntil) $('banner').classList.add('hidden');
  if (performance.now() > game.toastUntil) $('toast').classList.add('hidden');

  renderFrame();
  input.endFrame();
  requestAnimationFrame(loop);
}

// Expose the game API the screenshot autopilot drives.
game.update = update;
game.startRun = startRun;
game.renderFrame = renderFrame;
game.showBanner = showBanner;
// Debug/test handle: lets a headless playtest drive the live game
// (set fuel, teleport the ship, read state) without touching the code.
window.__game = game;

// Boot: title screen over a live starfield. In ?shot= mode the autopilot
// runs instead and raises window.__shotReady when the frame is staged.
renderFrame();
if (!setupShots(game)) {
  requestAnimationFrame(loop);
}
