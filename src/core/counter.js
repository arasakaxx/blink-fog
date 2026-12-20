// Puts two blink readings together: the SDK's own flag, and the lid gap from its face points.
// Each misses blinks the other sees, so either one is enough, and a blink both report counts once.
const FLICKER_MS = 300; // the flag can switch on twice inside one blink
const EARLY_MS = 200; // the flag may come a little before the lid gap starts to drop

class BlinkCounter {
  constructor() { this.last = -Infinity; }

  flag(t) { if (t - this.last < FLICKER_MS) return false; this.last = t; return true; }

  lids(event) { // { start, end } from BlinkDetector, a blink or eyes held shut
    if (this.last > event.start - EARLY_MS) return false;
    this.last = event.end; return true;
  }
}

module.exports = { BlinkCounter };
