// Turns a stream of eye-openness samples into blink events, using only past samples.
// Compares each sample with how open the eyes were just before, so a lowered gaze
// (lids half down, and staying there) is not counted as a blink.
const DEFAULTS = {
  closeRatio: 0.68, // below this share of the recent open level = closing
  reopen: 0.5, // lids have come back this share of the way = open again
  shutRatio: 0.45, // below this share for longer than maxMs = eyes resting shut
  minMs: 50,
  maxMs: 700, // longer than this is not a blink: eyes shut or looking down
  restMs: 60000, // after a minute "shut" is taken to be the new normal
  windowMs: 2500,
};

class BlinkDetector {
  constructor(options = {}) {
    this.o = { ...DEFAULTS, ...options };
    this.recent = [];
    this.down = null;
    this.shut = false; // true from the moment the eyes count as resting until they open again
  }

  openLevel() {
    if (this.recent.length < 8) return null;
    const v = this.recent.map((s) => s.v).sort((a, b) => a - b);
    return v[Math.floor(v.length * 0.7)];
  }

  // Returns { start, end, ms, depth } when a blink has just finished,
  // { rest: true, ... } when the eyes have been held shut past maxMs, otherwise null.
  push(t, value) {
    if (value == null || !Number.isFinite(value)) { this.down = null; return null; }
    if (this.lastT != null && t - this.lastT > 500) { this.recent = []; this.down = null; this.shut = false; } // face was lost
    this.lastT = t;
    if (this.shut) {
      this.shutMin = Math.min(this.shutMin, value);
      if (value - this.shutMin < (this.shutFrom - this.shutMin) * this.o.reopen && t - this.shutAt < this.o.restMs) return null;
      this.shut = false;
    }
    const level = this.openLevel();
    let event = null;
    if (level != null) {
      if (!this.down && value < level * this.o.closeRatio) {
        this.down = { start: t, level, min: value };
      } else if (this.down) {
        this.down.min = Math.min(this.down.min, value);
        const ms = t - this.down.start;
        const back = (value - this.down.min) / (this.down.level - this.down.min);
        if (back >= this.o.reopen) {
          if (ms >= this.o.minMs && ms <= this.o.maxMs) {
            event = { start: this.down.start, end: t, ms, depth: 1 - this.down.min / this.down.level };
          }
          this.down = null;
        } else if (ms > this.o.maxMs) {
          if (value < this.down.level * this.o.shutRatio) {
            event = { rest: true, start: this.down.start, end: t, ms };
            this.shut = true; this.shutAt = t; this.shutFrom = this.down.level; this.shutMin = this.down.min;
          }
          this.down = null; // settle on the new, lower level
          this.recent = [];
        }
      }
    }
    if (!this.down) {
      this.recent.push({ t, v: value });
      while (this.recent.length && t - this.recent[0].t > this.o.windowMs) this.recent.shift();
    }
    return event;
  }
}

module.exports = { BlinkDetector, DEFAULTS };
