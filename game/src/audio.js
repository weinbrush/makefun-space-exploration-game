// Synthetic sound: every effect is built from oscillators and noise in
// Web Audio — no audio files, no network. Created lazily on first input.
export class AudioSys {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.thrustNodes = null;
  }

  // Must be called from a user gesture at least once.
  ensure() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.4;
        this.master.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.4;
    return this.muted;
  }

  // Short sine blip, pitch slides up: the scan ping.
  ping() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(880, t);
    o.frequency.exponentialRampToValueAtTime(1320, t + 0.18);
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.55);
  }

  // Salvage chime: three rising notes.
  chime() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [523, 659, 784].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      const start = t + i * 0.09;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.22, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.5);
      o.connect(g);
      g.connect(this.master);
      o.start(start);
      o.stop(start + 0.55);
    });
  }

  // Dull thud for a hard impact.
  thud() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.2);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.35);
  }

  // Flare alarm: two alternating beeps.
  alarm() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [0, 0.22].forEach((off, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'square';
      o.frequency.value = i === 0 ? 660 : 520;
      const start = t + off;
      g.gain.setValueAtTime(0.12, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
      o.connect(g);
      g.connect(this.master);
      o.start(start);
      o.stop(start + 0.2);
    });
  }

  // Extraction fanfare: a rising fifth.
  fanfare() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [392, 523, 659, 784].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      const start = t + i * 0.11;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.2, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.6);
      o.connect(g);
      g.connect(this.master);
      o.start(start);
      o.stop(start + 0.65);
    });
  }

  // Continuous thrust rumble, started/stopped with the engine.
  setThrust(on) {
    if (!this.ctx || this.muted) {
      if (this.thrustNodes) this.stopThrust();
      return;
    }
    if (on && !this.thrustNodes) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.value = 55;
      g.gain.value = 0.0001;
      g.gain.exponentialRampToValueAtTime(0.08, this.ctx.currentTime + 0.1);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 320;
      o.connect(lp);
      lp.connect(g);
      g.connect(this.master);
      o.start();
      this.thrustNodes = { o, g };
    } else if (!on && this.thrustNodes) {
      this.stopThrust();
    }
  }

  stopThrust() {
    if (!this.thrustNodes) return;
    const { o, g } = this.thrustNodes;
    this.thrustNodes = null;
    try {
      g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.08);
      o.stop(this.ctx.currentTime + 0.1);
    } catch {
      // Oscillator already stopped.
    }
  }
}
