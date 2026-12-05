// Keyboard + mouse input. Keys are tracked as a live set; edge-triggered
// actions (scan, pause, restart) are consumed once per press via `pressed`.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  let mouse = { x: 0, y: 0, clicked: false, worldX: 0, worldY: 0 };
  // Touch controls (phone): held flags + one-shot presses injected by the
  // on-screen buttons. Same flags the keyboard sets; desktop is untouched.
  const touch = { left: false, right: false, up: false, down: false, salvage: false };
  const touchPressed = new Set();

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }
    if (!e.repeat) pressed.add(e.key.toLowerCase());
    keys.add(e.key.toLowerCase());
  }
  function onKeyUp(e) {
    keys.delete(e.key.toLowerCase());
  }
  function onMouse(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
    mouse.clicked = true;
  }
  function onBlur() {
    keys.clear();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousedown', onMouse);

  return {
    // Held keys (keyboard OR touch buttons).
    get up() { return keys.has('w') || keys.has('arrowup') || touch.up; },
    get down() { return keys.has('s') || keys.has('arrowdown') || touch.down; },
    get left() { return keys.has('a') || keys.has('arrowleft') || touch.left; },
    get right() { return keys.has('d') || keys.has('arrowright') || touch.right; },
    get salvage() { return keys.has('e') || touch.salvage; },
    get thrust() { return this.up; },
    get brake() { return this.down; },

    // One-shot: true once per physical key press (or touch button tap).
    wasPressed(name) {
      const n = name.toLowerCase();
      return pressed.has(n) || touchPressed.has(n);
    },
    // Touch buttons call these: hold a direction/action, or inject a
    // one-shot press ('enter', ' ', 'p', 'r').
    setHold(name, on) {
      if (name in touch) touch[name] = !!on;
    },
    press(name) {
      touchPressed.add(name.toLowerCase());
    },
    // Mouse click this frame (world coords filled in by main).
    get click() { return mouse.clicked; },
    get mouseX() { return mouse.x; },
    get mouseY() { return mouse.y; },

    // Called at the end of each frame: clears edge triggers.
    endFrame() {
      pressed.clear();
      touchPressed.clear();
      mouse.clicked = false;
    },
  };
}

// On-screen touch controls (phones/tablets only). Call once after
// createInput. Returns true when the touch UI is active. Desktop
// (fine pointer, no touch) is untouched: no buttons, no handlers.
export function setupTouchControls(input) {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  if (!coarse && !hasTouch) return false;
  document.body.classList.add('touch');
  const $ = (id) => document.getElementById(id);

  function hold(id, name) {
    const el = $(id);
    if (!el) return;
    const on = (e) => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      input.setHold(name, true);
    };
    const off = (e) => {
      e.preventDefault();
      input.setHold(name, false);
    };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('pointerleave', off);
  }
  function tap(id, name) {
    const el = $(id);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      input.press(name);
    });
  }

  hold('btn-left', 'left');
  hold('btn-right', 'right');
  hold('btn-thrust', 'up');
  hold('btn-brake', 'down');
  hold('btn-salvage', 'salvage');
  tap('btn-scan', ' ');
  tap('btn-pause', 'p');

  // Tap anywhere on an overlay to trigger its action (launch / fly again /
  // resume). The main loop only reads each press in the matching state,
  // so injecting them here is safe.
  const title = $('title');
  if (title) title.addEventListener('pointerdown', () => input.press('enter'));
  const end = $('end');
  if (end) end.addEventListener('pointerdown', () => input.press('r'));
  const pause = $('pause');
  if (pause) pause.addEventListener('pointerdown', () => input.press('p'));

  // A long press must not pop up a context menu over the controls.
  const ui = $('touch-ui');
  if (ui) ui.addEventListener('contextmenu', (e) => e.preventDefault());
  return true;
}
