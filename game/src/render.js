// Canvas rendering: parallax starfield, nebulae, planets, rocks, wrecks,
// the tug, scan rings, particles and the minimap. Everything procedural.
import { CFG, zoneAt } from './config.js';

// Deterministic film grain over the background: a fixed speckle pattern
// dithers the smooth dark gradients so JPEG compression does not band
// them into visible stripes. Same pattern every frame, so staged shots
// stay stable.
function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const grainRand = mulberry32(1337);
const grainPts = [];
for (let i = 0; i < 480; i++) {
  grainPts.push({ x: grainRand(), y: grainRand(), a: 0.02 + grainRand() * 0.04 });
}

// Skip a label when its object sits behind a HUD panel or off the
// viewport: a clamped label with no visible object reads as a glitch
// (a stray name floating at the frame edge).
function labelHidden(x, y, w, h) {
  if (x < -10 || x > w + 10 || y < -10 || y > h + 10) return true;
  if (x < 330 && y < 215) return true;         // left HUD panel
  if (x > w - 330 && y < 320) return true;     // right log panel
  if (x > w - 240 && y > h - 170) return true; // minimap
  if (y > h - 40) return true;                 // hint bar
  return false;
}

// Clamp a label's centre so its backing plate never runs off the
// viewport edge — a half-hidden label reads as a glitch (fragments
// peeking out from behind the HUD panels).
function clampLabel(x, y, halfW, w, h, yMin = 16, yMax = null) {
  const maxY = yMax === null ? h - 10 : yMax;
  return [
    Math.max(halfW + 6, Math.min(x, w - halfW - 6)),
    Math.max(yMin, Math.min(y, maxY)),
  ];
}

// Camera: follows the ship, clamped to the world. Eased follow for live
// play; snaps when the target jumps far (the single staged frame of a
// screenshot run) so staging stays pixel-exact.
let smoothCam = null;
export function cameraFor(ship) {
  const tx = Math.max(0, Math.min(CFG.WORLD_W - CFG.VIEW_W, ship.x - CFG.VIEW_W / 2));
  const ty = Math.max(0, Math.min(CFG.WORLD_H - CFG.VIEW_H, ship.y - CFG.VIEW_H / 2));
  if (!smoothCam || Math.hypot(tx - smoothCam.x, ty - smoothCam.y) > 400) {
    smoothCam = { x: tx, y: ty };
  } else {
    smoothCam.x += (tx - smoothCam.x) * 0.12;
    smoothCam.y += (ty - smoothCam.y) * 0.12;
  }
  return { x: smoothCam.x, y: smoothCam.y };
}

// Main draw. `view` carries canvas size + time + particles + nav marker.
export function draw(ctx, world, ship, scan, view) {
  const { w, h, time, particles, nav } = view;
  const cam = cameraFor(ship);
  ctx.clearRect(0, 0, w, h);

  // Deep space background: layered gradient plus two faint galactic
  // washes, so no corner of the frame stays dead black.
  const bg = ctx.createLinearGradient(0, 0, w * 0.35, h);
  bg.addColorStop(0, '#070b1d');
  bg.addColorStop(0.45, '#04060f');
  bg.addColorStop(0.8, '#0a0719');
  bg.addColorStop(1, '#0e0819');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const wash1 = ctx.createRadialGradient(w * 0.2, h * 0.15, 0, w * 0.2, h * 0.15, w * 0.55);
  wash1.addColorStop(0, 'rgba(56,80,160,0.10)');
  wash1.addColorStop(1, 'rgba(56,80,160,0)');
  ctx.fillStyle = wash1;
  ctx.fillRect(0, 0, w, h);
  const wash2 = ctx.createRadialGradient(w * 0.85, h * 0.9, 0, w * 0.85, h * 0.9, w * 0.5);
  wash2.addColorStop(0, 'rgba(96,64,150,0.09)');
  wash2.addColorStop(1, 'rgba(96,64,150,0)');
  ctx.fillStyle = wash2;
  ctx.fillRect(0, 0, w, h);

  // Fine grain to dither the background gradients.
  ctx.fillStyle = '#ffffff';
  for (const g of grainPts) {
    ctx.globalAlpha = g.a;
    ctx.fillRect(g.x * w, g.y * h, 1, 1);
  }
  ctx.globalAlpha = 1;

  // Nebulae (screen-space, slow parallax): a wide faint halo plus a
  // smaller brighter core, for a soft two-stage falloff.
  for (const n of world.nebulae) {
    const sx = n.x - cam.x * 0.25 - CFG.WORLD_W * 0.25;
    const sy = n.y - cam.y * 0.25 - CFG.WORLD_H * 0.25;
    const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r * 1.6);
    halo.addColorStop(0, `rgba(${n.col},${n.a * 0.45})`);
    halo.addColorStop(1, `rgba(${n.col},0)`);
    ctx.fillStyle = halo;
    ctx.fillRect(sx - n.r * 1.6, sy - n.r * 1.6, n.r * 3.2, n.r * 3.2);
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, n.r);
    g.addColorStop(0, `rgba(${n.col},${n.a})`);
    g.addColorStop(1, `rgba(${n.col},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(sx - n.r, sy - n.r, n.r * 2, n.r * 2);
  }

  // Star layers, parallax 0.15 / 0.35 / 0.6. Colours vary per star;
  // bright near stars get a soft glow and a 4-point sparkle.
  const par = [0.15, 0.35, 0.6];
  for (let layer = 0; layer < 3; layer++) {
    for (const s of world.stars[layer]) {
      const sx = s.x - cam.x * par[layer];
      const sy = s.y - cam.y * par[layer];
      if (sx < -6 || sx > w + 6 || sy < -6 || sy > h + 6) continue;
      const tw = 0.55 + 0.45 * Math.sin(time * s.ts + s.tw);
      const col = s.col || (layer === 2 ? '#ffe9c4' : '#cfe0ff');
      ctx.globalAlpha = tw * (0.35 + layer * 0.25);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
      ctx.fill();
      if (layer === 2) {
        ctx.globalAlpha = tw * 0.14;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      if (s.bright) {
        ctx.globalAlpha = tw * 0.75;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1;
        const L = s.r * 4.5;
        ctx.beginPath();
        ctx.moveTo(sx - L, sy);
        ctx.lineTo(sx + L, sy);
        ctx.moveTo(sx, sy - L);
        ctx.lineTo(sx, sy + L);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;

  // Planets.
  for (const p of world.planets) {
    drawPlanet(ctx, p, cam, time, w, h);
  }

  // Extraction gate: rotating dashed ring + beacon.
  drawGate(ctx, world.gate, cam, time);

  // Depots.
  for (const d of world.depots) {
    const sx = d.x - cam.x;
    const sy = d.y - cam.y;
    if (sx < -80 || sx > w + 80 || sy < -80 || sy > h + 80) continue;
    ctx.strokeStyle = '#8ef0c0';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx - 26, sy - 26, 52, 52);
    ctx.fillStyle = '#8ef0c0';
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.textAlign = 'center';
    if (!labelHidden(sx, sy, w, h)) {
      const [fx, fy] = clampLabel(sx, sy - 32, 30, w, h, 18, h - 42);
      ctx.fillText('FUEL', fx, fy);
      const [nx, ny] = clampLabel(sx, sy + 44, 80, w, h, 18, h - 42);
      ctx.fillText(d.name, nx, ny);
    }
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.4);
    ctx.globalAlpha = 0.35 + 0.4 * pulse;
    ctx.fillStyle = '#8ef0c0';
    ctx.fillRect(sx - 4, sy - 4, 8, 8);
    ctx.globalAlpha = 1;
  }

  // Asteroids.
  for (const a of world.asteroids) {
    const sx = a.x - cam.x;
    const sy = a.y - cam.y;
    if (sx < -50 || sx > w + 50 || sy < -50 || sy > h + 50) continue;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(a.rot);
    ctx.beginPath();
    for (let i = 0; i < a.verts.length; i++) {
      const ang = (i / a.verts.length) * Math.PI * 2;
      const rr = a.r * a.verts[i];
      const px = Math.cos(ang) * rr;
      const py = Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    // Lit from the white dwarf: warm gradient from the Veyl-9 side,
    // with a darker far side, so rocks read as solid, not flat.
    const lx = 1600 - a.x;
    const ly = 1180 - a.y;
    const ll = Math.hypot(lx, ly) || 1;
    const ca = Math.cos(-a.rot);
    const sa = Math.sin(-a.rot);
    const ux = (lx / ll) * ca - (ly / ll) * sa;
    const uy = (lx / ll) * sa + (ly / ll) * ca;
    const tone = a.tone === 1 ? [104, 100, 110] : a.tone === 2 ? [100, 90, 78] : [96, 88, 82];
    const g = ctx.createRadialGradient(-ux * a.r * 0.5, -uy * a.r * 0.5, a.r * 0.1, 0, 0, a.r * 1.15);
    g.addColorStop(0, `rgb(${Math.round(tone[0] * 1.4 * a.shade)},${Math.round(tone[1] * 1.4 * a.shade)},${Math.round(tone[2] * 1.35 * a.shade)})`);
    g.addColorStop(0.6, `rgb(${Math.round(tone[0] * a.shade)},${Math.round(tone[1] * a.shade)},${Math.round(tone[2] * a.shade)})`);
    g.addColorStop(1, `rgb(${Math.round(tone[0] * 0.42 * a.shade)},${Math.round(tone[1] * 0.42 * a.shade)},${Math.round(tone[2] * 0.42 * a.shade)})`);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(200,180,150,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Craters: a few dark soft dots at fixed spots on the rock.
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (let ci = 0; ci < 3; ci++) {
      const cang = ci * 2.1 + a.x * 0.01;
      const cd = a.r * (0.3 + 0.15 * ((ci * 7 + 3) % 3));
      ctx.beginPath();
      ctx.arc(Math.cos(cang) * cd, Math.sin(cang) * cd, a.r * 0.13, 0, Math.PI * 2);
      ctx.fill();
    }
    // Warm rim light on the star-facing edge.
    ctx.strokeStyle = 'rgba(255,200,140,0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, a.r * 0.98, Math.atan2(uy, ux) - 0.9, Math.atan2(uy, ux) + 0.9);
    ctx.stroke();
    ctx.restore();
  }

  // Derelicts: hull silhouettes; salvaged ones go dark and hollow.
  for (const d of world.derelicts) {
    drawDerelict(ctx, d, cam, time, w, h);
  }

  // Revealed caches: pulsing diamond + ping marker.
  for (const c of world.caches) {
    if (!c.found || c.collected) continue;
    const sx = c.x - cam.x;
    const sy = c.y - cam.y;
    if (sx < -60 || sx > w + 60 || sy < -60 || sy > h + 60) continue;
    const pulse = 0.6 + 0.4 * Math.sin(time * 4);
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 2;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-9, -9, 18, 18);
    ctx.restore();
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.textAlign = 'center';
    if (!labelHidden(sx, sy, w, h)) {
      const [cx2, cy2] = clampLabel(sx, sy - 20, 45, w, h, 18, h - 42);
      ctx.fillText(c.kind === 'fuel' ? 'FUEL CACHE' : 'SALVAGE CACHE', cx2, cy2);
    }
    ctx.globalAlpha = 1;
  }
  if (scan.ping) {
    const sx = scan.ping.x - cam.x;
    const sy = scan.ping.y - cam.y;
    ctx.strokeStyle = 'rgba(255,210,62,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 26 + 8 * Math.sin(time * 5), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Scan pulses: expanding rings.
  for (const p of scan.pulses) {
    const sx = p.x - cam.x;
    const sy = p.y - cam.y;
    const a = Math.max(0, 1 - p.r / p.max);
    ctx.fillStyle = `rgba(120,220,255,${0.05 * a})`;
    ctx.beginPath();
    ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(120,220,255,${0.75 * a})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(120,220,255,${0.35 * a})`;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(sx, sy, p.r * 0.92, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Nav marker (mouse click target).
  if (nav) {
    const sx = nav.x - cam.x;
    const sy = nav.y - cam.y;
    ctx.strokeStyle = 'rgba(142,240,192,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(sx - 20, sy);
    ctx.lineTo(sx - 8, sy);
    ctx.moveTo(sx + 8, sy);
    ctx.lineTo(sx + 20, sy);
    ctx.moveTo(sx, sy - 20);
    ctx.lineTo(sx, sy - 8);
    ctx.moveTo(sx, sy + 8);
    ctx.lineTo(sx, sy + 20);
    ctx.stroke();
  }

  // Thrust particles (behind the ship).
  for (const pt of particles) {
    const sx = pt.x - cam.x;
    const sy = pt.y - cam.y;
    ctx.globalAlpha = Math.max(0, pt.ttl / pt.max);
    ctx.fillStyle = pt.col;
    ctx.beginPath();
    ctx.arc(sx, sy, pt.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The tug KV-9 "Kestrel".
  drawShip(ctx, ship, cam, time);

  // Salvage progress ring around a derelict in range.
  if (ship.salvageTarget && ship.salvageHold > 0) {
    const d = ship.salvageTarget;
    const sx = d.x - cam.x;
    const sy = d.y - cam.y;
    ctx.strokeStyle = '#8ef0c0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sx, sy, 46, -Math.PI / 2, -Math.PI / 2 + (ship.salvageHold / CFG.SALVAGE_HOLD) * Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#8ef0c0';
    ctx.font = 'bold 12px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SALVAGING…', sx, sy - 56);
  }

  // Gentle vignette: frames the view without dimming the HUD.
  const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.85);
  vg.addColorStop(0, 'rgba(2,4,10,0)');
  vg.addColorStop(1, 'rgba(2,4,10,0.26)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);

  drawMinimap(ctx, world, ship, w, h);

  // Flare warning vignette in the last 30 seconds.
  if (view.flareLeft <= CFG.FLARE_WARN && view.flareLeft > 0) {
    const k = 0.5 + 0.5 * Math.sin(time * 6);
    const vg = ctx.createRadialGradient(w / 2, h / 2, h * 0.32, w / 2, h / 2, h * 0.75);
    vg.addColorStop(0, 'rgba(255,40,20,0)');
    vg.addColorStop(1, `rgba(255,40,20,${0.22 + 0.18 * k})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }
}

function drawPlanet(ctx, p, cam, time, w, h) {
  const sx = p.x - cam.x;
  const sy = p.y - cam.y;
  if (sx < -p.r * 3 || sx > w + p.r * 3 || sy < -p.r * 3 || sy > h + p.r * 3) return;

  if (p.kind === 'star') {
    // White dwarf: blazing core + corona + slow flare flicker.
    const flick = 0.9 + 0.1 * Math.sin(time * 1.7);
    const corona = ctx.createRadialGradient(sx, sy, p.r * 0.4, sx, sy, p.r * 2.6 * flick);
    corona.addColorStop(0, 'rgba(255,220,140,0.5)');
    corona.addColorStop(0.5, 'rgba(255,140,50,0.14)');
    corona.addColorStop(1, 'rgba(255,140,50,0)');
    ctx.fillStyle = corona;
    ctx.fillRect(sx - p.r * 3, sy - p.r * 3, p.r * 6, p.r * 6);
    const core = ctx.createRadialGradient(sx - p.r * 0.2, sy - p.r * 0.2, 4, sx, sy, p.r);
    core.addColorStop(0, p.c1);
    core.addColorStop(0.6, p.c2);
    core.addColorStop(1, p.c3);
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Atmosphere halo: soft glow hugging the limb.
    const halo = ctx.createRadialGradient(sx, sy, p.r * 0.8, sx, sy, p.r * 1.35);
    halo.addColorStop(0, p.c2 + '44');
    halo.addColorStop(1, p.c2 + '00');
    ctx.fillStyle = halo;
    ctx.fillRect(sx - p.r * 1.4, sy - p.r * 1.4, p.r * 2.8, p.r * 2.8);
    // Ring back half (behind the planet) for ringed giants.
    if (p.kind === 'ringed') drawRing(ctx, sx, sy, p, Math.PI, Math.PI * 2, 0.55, 0.3);
    // Body: diagonal gradient with a soft atmosphere bloom.
    const body = ctx.createLinearGradient(sx - p.r, sy - p.r, sx + p.r, sy + p.r);
    body.addColorStop(0, p.c1);
    body.addColorStop(0.5, p.c2);
    body.addColorStop(1, p.c3);
    ctx.save();
    ctx.shadowColor = p.c2;
    ctx.shadowBlur = p.r * 0.35;
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Surface: palette-tinted bands + soft blotches, clipped to the disc.
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
    ctx.clip();
    const bandH = p.r * 0.28;
    for (let i = -2; i <= 2; i++) {
      ctx.globalAlpha = i % 2 === 0 ? 0.12 : 0.18;
      ctx.fillStyle = i % 2 === 0 ? p.c1 : p.c3;
      ctx.fillRect(sx - p.r, sy + i * bandH - bandH * 0.25, p.r * 2, bandH * 0.4);
    }
    for (let i = 0; i < 4; i++) {
      const bx = sx + Math.sin(p.x * 0.7 + i * 2.1) * p.r * 0.5;
      const by = sy + Math.cos(p.y * 0.5 + i * 1.7) * p.r * 0.45;
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = i % 2 === 0 ? p.c3 : p.c1;
      ctx.beginPath();
      ctx.arc(bx, by, p.r * (0.12 + 0.05 * ((i * 37) % 3)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    // Ring front half (in front of the planet) for ringed giants.
    if (p.kind === 'ringed') drawRing(ctx, sx, sy, p, 0, Math.PI, 0.8, 0.45);
    // Terminator shadow.
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
    ctx.clip();
    const sh = ctx.createLinearGradient(sx - p.r, sy - p.r, sx + p.r, sy + p.r);
    sh.addColorStop(0, 'rgba(0,0,0,0)');
    sh.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = sh;
    ctx.fillRect(sx - p.r, sy - p.r, p.r * 2, p.r * 2);
    ctx.restore();
  }

  // Label with a soft drop shadow so it reads over bright limbs.
  // Skipped when the planet itself is behind a HUD panel or off-frame.
  if (!labelHidden(sx, sy, w, h)) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.85)';
    ctx.shadowBlur = 5;
    ctx.fillStyle = 'rgba(255,233,196,0.9)';
    ctx.font = 'bold 12px "Courier New", monospace';
    ctx.textAlign = 'center';
    const [lx, ly] = clampLabel(sx, sy - p.r - 12, 55, w, h, 18, h - 42);
    ctx.fillText(p.name, lx, ly);
    ctx.restore();
  }
}

// One arc of a ringed giant's ring: a0..a1 in local ellipse angles
// (PI..2PI = far side behind the planet, 0..PI = near side in front).
function drawRing(ctx, sx, sy, p, a0, a1, alphaMain, alphaThin) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(-0.42);
  ctx.strokeStyle = `rgba(240,210,150,${alphaMain})`;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.ellipse(0, 0, p.r * 1.75, p.r * 0.42, 0, a0, a1);
  ctx.stroke();
  ctx.strokeStyle = `rgba(240,210,150,${alphaThin})`;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(0, 0, p.r * 2.05, p.r * 0.52, 0, a0, a1);
  ctx.stroke();
  ctx.restore();
}

function drawGate(ctx, gate, cam, time) {
  const sx = gate.x - cam.x;
  const sy = gate.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  // Soft beacon glow so the gate reads from across the field.
  const glow = ctx.createRadialGradient(0, 0, CFG.GATE_RADIUS * 0.7, 0, 0, CFG.GATE_RADIUS * 1.4);
  glow.addColorStop(0, 'rgba(142,240,192,0.10)');
  glow.addColorStop(1, 'rgba(142,240,192,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, CFG.GATE_RADIUS * 1.4, 0, Math.PI * 2);
  ctx.fill();
  const pulse = 0.6 + 0.4 * Math.sin(time * 2);
  ctx.globalAlpha = 0.5 + 0.5 * pulse;
  ctx.strokeStyle = '#8ef0c0';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.lineDashOffset = -time * 30;
  ctx.beginPath();
  ctx.arc(0, 0, CFG.GATE_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#8ef0c0';
  ctx.font = 'bold 12px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('EXTRACTION GATE', 0, -CFG.GATE_RADIUS - 10);
  ctx.restore();
}

// Dark backing plate behind a canvas label so it reads over bright
// planets, panels and rings instead of vanishing into them.
function labelPlate(ctx, text, x, y, color, vw, vh) {
  const w = ctx.measureText(text).width;
  const [cx, cy] = clampLabel(x, y, w / 2 + 5, vw, vh, 16, vh - 42);
  ctx.fillStyle = 'rgba(3,8,16,0.62)';
  ctx.beginPath();
  ctx.roundRect(cx - w / 2 - 5, cy - 11, w + 10, 16, 4);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, cx, cy);
}

function drawDerelict(ctx, d, cam, time, w, h) {
  const sx = d.x - cam.x;
  const sy = d.y - cam.y;
  if (sx < -90 || sx > w + 90 || sy < -90 || sy > h + 90) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(d.rot + time * d.spin * 0.2);
  if (d.salvaged) {
    // Stripped hulk: dark outline only.
    ctx.strokeStyle = 'rgba(140,140,150,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-30, -9, 60, 18);
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.lineTo(44, -7);
    ctx.lineTo(44, 7);
    ctx.closePath();
    ctx.stroke();
  } else {
    // Intact wreck: amber hull, broken mast, blinking beacon.
    ctx.fillStyle = '#8a6a3a';
    ctx.fillRect(-30, -9, 60, 18);
    ctx.fillStyle = '#c89a4e';
    ctx.fillRect(-22, -13, 34, 5);
    ctx.strokeStyle = '#5e4423';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(6, -9);
    ctx.lineTo(16, -26);
    ctx.stroke();
    const blink = 0.5 + 0.5 * Math.sin(time * 3 + d.x);
    ctx.globalAlpha = blink;
    ctx.fillStyle = '#ff5a4a';
    ctx.beginPath();
    ctx.arc(16, -27, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // Salvage glow: gold shimmer around the wreck.
    ctx.strokeStyle = 'rgba(255,210,62,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 40 + 3 * Math.sin(time * 2 + d.y), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
  // Labels stay upright (readable) even while the wreck tumbles.
  // Each line sits on a dark plate so it reads over bright planets
  // and HUD panels instead of vanishing into them. Skipped when the
  // wreck itself is behind a HUD panel or off-frame.
  if (!labelHidden(sx, sy, w, h)) {
    ctx.font = 'bold 11px "Courier New", monospace';
    ctx.textAlign = 'center';
    if (d.salvaged) {
      labelPlate(ctx, 'STRIPPED', sx, sy + 30, 'rgba(140,140,150,0.85)', w, h);
    } else {
      labelPlate(ctx, d.name, sx, sy - 46, '#ffd23e', w, h);
      ctx.font = '10px "Courier New", monospace';
      labelPlate(ctx, d.tier.toUpperCase() + ' — HOLD E TO SALVAGE', sx, sy + 34, 'rgba(255,233,196,0.9)', w, h);
    }
  }
}

function drawShip(ctx, ship, cam, time) {
  const sx = ship.x - cam.x;
  const sy = ship.y - cam.y;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle + Math.PI / 2);
  // Shield bubble.
  if (ship.shield) {
    ctx.strokeStyle = 'rgba(120,220,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Crane arms (the tug's signature silhouette).
  ctx.strokeStyle = '#d8c090';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-8, 6);
  ctx.lineTo(-20, 16);
  ctx.moveTo(8, 6);
  ctx.lineTo(20, 16);
  ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(-20, 16, 3, 0, Math.PI * 2);
  ctx.arc(20, 16, 3, 0, Math.PI * 2);
  ctx.fill();
  // Hull: angular tug body.
  ctx.fillStyle = '#e8b64c';
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(11, 4);
  ctx.lineTo(8, 14);
  ctx.lineTo(-8, 14);
  ctx.lineTo(-11, 4);
  ctx.closePath();
  ctx.fill();
  // Clean silhouette edge + a lit nose edge.
  ctx.strokeStyle = 'rgba(20,10,0,0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,230,160,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(7, 2);
  ctx.stroke();
  ctx.fillStyle = '#2e4a5e';
  ctx.fillRect(-6, -8, 12, 12);
  // Cockpit glass.
  ctx.fillStyle = '#bfefff';
  ctx.beginPath();
  ctx.arc(0, -10, 4, 0, Math.PI * 2);
  ctx.fill();
  // Engine glow + flame while thrusting.
  if (ship.thrusting) {
    const glow = ctx.createRadialGradient(0, 18, 0, 0, 18, 26);
    glow.addColorStop(0, 'rgba(255,170,60,0.5)');
    glow.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 18, 26, 0, Math.PI * 2);
    ctx.fill();
    const f = 14 + 8 * Math.sin(time * 40);
    const grad = ctx.createLinearGradient(0, 14, 0, 14 + f);
    grad.addColorStop(0, '#fff2b0');
    grad.addColorStop(0.5, '#ff9d2e');
    grad.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(-6, 14);
    ctx.lineTo(0, 14 + f);
    ctx.lineTo(6, 14);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// Minimap: whole field shrunk into the top-right corner.
function drawMinimap(ctx, world, ship, w, h) {
  const mw = CFG.MINIMAP_W;
  const mh = CFG.MINIMAP_H;
  const mx = w - mw - 14;
  const my = h - mh - 14;
  const kx = mw / CFG.WORLD_W;
  const ky = mh / CFG.WORLD_H;
  ctx.fillStyle = 'rgba(4,10,20,0.72)';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = 'rgba(255,190,90,0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(mx, my, mw, mh);
  // Planets.
  for (const p of world.planets) {
    ctx.fillStyle = p.kind === 'star' ? '#ffd23e' : p.c2;
    ctx.beginPath();
    ctx.arc(mx + p.x * kx, my + p.y * ky, Math.max(2, p.r * kx), 0, Math.PI * 2);
    ctx.fill();
  }
  // Derelicts: gold dots, grey when stripped.
  for (const d of world.derelicts) {
    ctx.fillStyle = d.salvaged ? '#666' : '#ffd23e';
    ctx.fillRect(mx + d.x * kx - 2, my + d.y * ky - 2, 4, 4);
  }
  // Depots: green squares. Gate: green ring.
  ctx.fillStyle = '#8ef0c0';
  for (const d of world.depots) {
    ctx.fillRect(mx + d.x * kx - 2, my + d.y * ky - 2, 4, 4);
  }
  ctx.strokeStyle = '#8ef0c0';
  ctx.beginPath();
  ctx.arc(mx + world.gate.x * kx, my + world.gate.y * ky, 5, 0, Math.PI * 2);
  ctx.stroke();
  // Ship: white triangle.
  const sx = mx + ship.x * kx;
  const sy = my + ship.y * ky;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle + Math.PI / 2);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(4, 4);
  ctx.lineTo(-4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,233,196,0.8)';
  ctx.font = '10px "Courier New", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('VEYL REACH', mx + 4, my + 12);
}

export { zoneAt };
