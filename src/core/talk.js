// Smooths the SDK's talking flag, which flickers on for a few frames when a mouth just moves.
// Talking = the flag was on for at least 30% of the last two seconds (quiet talking hardly moves the lips); it then holds for two more.
const WINDOW_MS = 2000;
const SHARE = 0.3;
const HOLD_MS = 2000;

class TalkGate {
  constructor() { this.recent = []; this.until = -Infinity; }

  push(t, on) {
    this.recent.push({ t, on: !!on });
    while (this.recent.length && t - this.recent[0].t > WINDOW_MS) this.recent.shift();
    const full = t - this.recent[0].t > WINDOW_MS * 0.8;
    if (full && this.recent.filter((s) => s.on).length / this.recent.length >= SHARE) this.until = t + HOLD_MS;
  }

  talking(now) { return now < this.until; }
}

module.exports = { TalkGate };
