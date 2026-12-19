const test = require('node:test');
const assert = require('node:assert');
const { BlinkDetector } = require('../src/core/blink.js');

// Synthetic eye openness at 30 fps: `at(t)` gives openness at t ms.
function run(at, ms) {
  const d = new BlinkDetector(); const out = [];
  for (let t = 0; t < ms; t += 33) { const e = d.push(t, at(t) + 0.008 * Math.sin(t * 0.7)); if (e) out.push(e); }
  return out;
}
const dip = (t, c, half, low = 0.06, open = 0.3) => (Math.abs(t - c) < half ? low : open);

test('counts short blinks', () => {
  const r = run((t) => Math.min(dip(t, 2000, 80), dip(t, 5000, 80), dip(t, 7000, 120)), 9000);
  assert.strictEqual(r.length, 3);
});
test('looking down is not a blink', () => {
  assert.strictEqual(run((t) => (t > 3000 && t < 7000 ? 0.16 : 0.3), 10000).length, 0);
});
test('a blink while looking down still counts', () => {
  assert.strictEqual(run((t) => (t > 3000 ? dip(t, 8000, 80, 0.04, 0.17) : 0.3), 10000).length, 1);
});
test('eyes held shut is one rest, not a blink', () => {
  const r = run((t) => dip(t, 5000, 1000), 9000);
  assert.deepStrictEqual(r.map((e) => !!e.rest), [true]);
});
test('losing the face gives no blink', () => {
  const d = new BlinkDetector(); let n = 0;
  for (let t = 0; t < 6000; t += 33) if (d.push(t, t > 2500 && t < 3500 ? null : 0.3)) n++;
  assert.strictEqual(n, 0);
});
