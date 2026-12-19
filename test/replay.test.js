const test = require('node:test');
const assert = require('node:assert');
const data = require('../demo/session.json');
const { rhythmOf } = require('../src/core/fog.js');
const { BlinkDetector } = require('../src/core/blink.js');

test('the recorded session has a rhythm of its own', () => {
  const r = rhythmOf(data.samples.filter(([t]) => t < 30000), new BlinkDetector());
  assert.strictEqual(r.own, true); assert.ok(r.ms >= 4000 && r.ms <= 6000, String(r.ms));
});
