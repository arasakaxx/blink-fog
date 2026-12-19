// Keeps one session's blink times in memory and sums them up in plain numbers.
class Session {
  constructor() { this.events = []; this.parts = []; this.part = null; }

  // A part is a stretch with one condition, e.g. { fog: true }. Time with no face in view is not counted.
  begin(now, info) { this.end(now); this.part = { ...info, start: now, watchedMs: 0, foggedMs: 0, blinks: [], gaps: [], wipes: 0, longestMs: 0 }; this.lastTick = now; this.cut(); }
  end(now) { if (this.part) { this.part.longestMs = Math.max(this.part.longestMs, this.waiting); this.part.endAt = now; this.parts.push(this.part); this.part = null; } }

  // Forget the wait in progress: one that spans an absence or a pause is not a real one.
  cut() { this.lastBlink = null; this.waiting = 0; }

  tick(now, watching, level) {
    const p = this.part; if (!p) return;
    const dt = Math.min(250, Math.max(0, now - this.lastTick)); this.lastTick = now;
    if (!watching) { this.cut(); return; }
    this.waiting += dt; p.longestMs = Math.max(p.longestMs, this.waiting); // counts even if no blink ever ends it
    p.watchedMs += dt; if (level > 0.02) p.foggedMs += dt;
  }

  blink(now, wiped = 0) {
    const p = this.part; if (!p) return;
    if (this.lastBlink != null) p.gaps.push({ at: now, ms: now - this.lastBlink });
    this.lastBlink = now; this.waiting = 0; p.blinks.push(now); if (wiped > 0.02) p.wipes++;
  }

  summary(filter = () => true) { return summarise([...this.parts, ...(this.part ? [this.part] : [])].filter(filter)); }
}

function summarise(parts) {
  const watchedMs = parts.reduce((s, p) => s + p.watchedMs, 0);
  const blinks = parts.reduce((s, p) => s + p.blinks.length, 0);
  const gaps = parts.flatMap((p) => p.gaps);
  return {
    watchedMs, blinks, gaps,
    perMinute: watchedMs >= 10000 ? blinks / (watchedMs / 60000) : null,
    longestMs: parts.reduce((m, p) => Math.max(m, p.longestMs), 0),
    wipes: parts.reduce((s, p) => s + p.wipes, 0),
    foggedMs: parts.reduce((s, p) => s + p.foggedMs, 0),
  };
}

module.exports = { Session, summarise };
