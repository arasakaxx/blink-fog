const test = require('node:test');
const assert = require('node:assert');
const { FogEngine, startGapFrom, LIMITS } = require('../src/core/fog.js');
const { Session } = require('../src/core/session.js');

test('stays clear until the start gap, then builds to full', () => {
  const f = new FogEngine({ startGapMs: 5000, riseMs: 10000 });
  f.tick(0); assert.strictEqual(f.tick(4900), 0);
  assert.ok(f.tick(10000) > 0.4 && f.level < 0.6); assert.strictEqual(f.tick(16000), 1);
});
test('a blink wipes it and reports how much', () => {
  const f = new FogEngine({ startGapMs: 5000, riseMs: 10000 });
  f.tick(0); f.tick(15000); assert.strictEqual(f.blink(15000), 1); assert.strictEqual(f.tick(15100), 0); assert.strictEqual(f.blink(15200), 0);
});
test('fog lifts when nobody is in view and starts over on return', () => {
  const f = new FogEngine({ startGapMs: 5000, riseMs: 10000 });
  f.tick(0); f.tick(20000); f.tick(20100, false); assert.strictEqual(f.tick(22000, false), 0);
  assert.strictEqual(f.tick(60000), 0); assert.strictEqual(f.tick(64000), 0);
});
test('start gap comes from your own gaps, inside limits', () => {
  assert.deepStrictEqual(startGapFrom([1000, 2000]), { ms: LIMITS.fallback, own: false });
  assert.deepStrictEqual(startGapFrom([3000, 4000, 5000, 6000, 7000]), { ms: 6000, own: true });
  assert.strictEqual(startGapFrom([500, 600, 700, 800]).ms, LIMITS.min);
  assert.strictEqual(startGapFrom([20000, 21000, 22000, 23000]).ms, LIMITS.max);
});
test('session counts blinks per watched minute and skips absences', () => {
  const s = new Session(); s.begin(0, { fog: true });
  for (let t = 0; t <= 60000; t += 100) { s.tick(t, t < 30000, 0); if (t % 5000 === 0 && t < 30000) s.blink(t, 0.5); }
  s.end(60000); const r = s.summary();
  assert.strictEqual(r.blinks, 6); assert.ok(Math.abs(r.perMinute - 12) < 0.3); assert.strictEqual(r.longestMs, 5000); assert.strictEqual(r.wipes, 6);
});
test('no rate is given for less than ten seconds of data', () => {
  const s = new Session(); s.begin(0, {}); s.tick(5000, true, 0); s.blink(5000); assert.strictEqual(s.summary().perMinute, null);
});
test('the longest wait counts one that never ended in a blink', () => {
  const s = new Session(); s.begin(0, { fog: false });
  for (let t = 0; t <= 60000; t += 100) { s.tick(t, true, 0); if (t === 5000 || t === 8000) s.blink(t); }
  s.end(60000); assert.strictEqual(s.summary().longestMs, 52000); assert.strictEqual(s.summary().gaps.length, 1);
});
test('a wait is cut off when the eyes leave the picture', () => {
  const s = new Session(); s.begin(0, {});
  for (let t = 0; t <= 60000; t += 100) s.tick(t, t < 4000 || t > 50000, 0);
  s.end(60000); assert.ok(s.summary().longestMs >= 9800 && s.summary().longestMs <= 10100, String(s.summary().longestMs));
});
