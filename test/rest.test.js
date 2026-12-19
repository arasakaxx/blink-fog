const test = require('node:test'); const assert = require('node:assert');
const { BlinkDetector } = require('../src/core/blink.js'); const { FogEngine } = require('../src/core/fog.js');

// Eyes open for 10 s, shut for `shutMs`, then open again: how foggy is it on opening?
function rest(shutMs) {
  const d = new BlinkDetector(); const f = new FogEngine({ startGapMs: 5000 }); let after = 0; let t = 0;
  for (; t < 10000 + shutMs + 2000; t += 33) {
    const shut = t >= 10000 && t < 10000 + shutMs; const e = d.push(t, shut ? 0.04 : 0.3); if (e) f.blink(t);
    const level = f.tick(t, !d.shut); if (t >= 10000 + shutMs) after = Math.max(after, level);
  }
  return { after, shut: d.shut };
}
for (const s of [3, 8, 15, 50]) test(`eyes shut for ${s} s: the screen is clear on opening them`, () => { assert.deepStrictEqual(rest(s * 1000), { after: 0, shut: false }); });
test('lids that only drop halfway are not called shut', () => { const d = new BlinkDetector(); for (let t = 0; t < 8000; t += 33) d.push(t, t < 4000 ? 0.3 : 0.18); assert.ok(!d.shut); });
