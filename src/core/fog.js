// Decides how foggy the screen is. Pure: give it a clock and blinks, read `level` (0 clear, 1 full).
const LIMITS = { min: 4000, max: 10000, fallback: 6000 };
const RISE_MS = 6000; // from first haze to full fog
const AWAY_CLEAR_MS = 1200;

// Fog starts once a gap is longer than three out of four of your own gaps from the warm-up.
function startGapFrom(gaps) {
  if (gaps.length < 4) return { ms: LIMITS.fallback, own: false };
  const s = [...gaps].sort((a, b) => a - b);
  const p75 = s[Math.floor((s.length - 1) * 0.75)];
  return { ms: Math.min(LIMITS.max, Math.max(LIMITS.min, p75)), own: true };
}

// The same, straight from recorded [time, openness] samples.
function rhythmOf(samples, detector) {
  const ends = []; for (const [t, o] of samples) { const e = detector.push(t, o); if (e) ends.push(e.end); }
  return startGapFrom(ends.slice(1).map((t, i) => t - ends[i]));
}

class FogEngine {
  constructor({ startGapMs = LIMITS.fallback, riseMs = RISE_MS } = {}) {
    Object.assign(this, { startGapMs, riseMs, level: 0, since: null, awayAt: null, awayLevel: 0 });
  }

  // `watching` is false when no usable face is in view: the fog lifts and waits.
  tick(now, watching = true) {
    if (!watching) {
      if (this.awayAt == null) { this.awayAt = now; this.awayLevel = this.level; }
      this.level = Math.max(0, this.awayLevel * (1 - (now - this.awayAt) / AWAY_CLEAR_MS));
      this.since = null;
      return this.level;
    }
    this.awayAt = null;
    if (this.since == null) this.since = now;
    const x = Math.min(1, Math.max(0, (now - this.since - this.startGapMs) / this.riseMs));
    this.level = x * x * (3 - 2 * x);
    return this.level;
  }

  // Returns how much fog this blink wiped away.
  blink(now) {
    const wiped = this.level;
    this.since = now;
    this.level = 0;
    return wiped;
  }
}

module.exports = { FogEngine, startGapFrom, rhythmOf, LIMITS, RISE_MS };
