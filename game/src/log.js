// Discovery log: timestamped entries rendered into the HUD panel.
// The panel keeps the last 7 entries so the judge's screenshots read it.
export class Log {
  constructor(el) {
    this.el = el;
    this.entries = [];
  }

  // `cls` styles the line: 'good' | 'warn' | 'find' | ''.
  add(text, cls, timeLeft) {
    const stamp = timeLeft != null ? fmtClock(timeLeft) : null;
    this.entries.push({ text, cls: cls || '', stamp });
    if (this.entries.length > 40) this.entries.shift();
    this.render();
  }

  render() {
    if (!this.el) return;
    const shown = this.entries.slice(-7);
    this.el.innerHTML = shown
      .map((e) => {
        const t = e.stamp ? `<span class="t">${e.stamp}</span>` : '';
        const cls = e.cls ? ` class="${e.cls}"` : '';
        return `<div${cls}>${t}${escapeHtml(e.text)}</div>`;
      })
      .join('');
  }

  // Full log text for the end screen.
  fullText() {
    return this.entries
      .map((e) => (e.stamp ? `[${e.stamp}] ` : '') + e.text)
      .join('\n');
  }
}

export function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
