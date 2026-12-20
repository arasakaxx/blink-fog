const test = require('node:test');
const assert = require('node:assert');
const { BlinkCounter } = require('../src/core/counter.js');

test('the flag and the lids reporting one blink count it once', () => {
  const c = new BlinkCounter();
  assert.strictEqual(c.flag(1050), true);
  assert.strictEqual(c.lids({ start: 1000, end: 1250 }), false);
});
test('a blink only one of them sees still counts', () => {
  const c = new BlinkCounter();
  assert.strictEqual(c.lids({ start: 1000, end: 1250 }), true);
  assert.strictEqual(c.flag(3000), true);
  assert.strictEqual(c.lids({ start: 5000, end: 5200 }), true);
});
test('a flag that flickers during one blink counts once, a quick second blink counts', () => {
  const c = new BlinkCounter();
  assert.strictEqual(c.flag(1000), true);
  assert.strictEqual(c.flag(1067), false);
  assert.strictEqual(c.flag(1600), true);
});
test('a flag arriving after the lids already reported the same blink is not a second one', () => {
  const c = new BlinkCounter();
  assert.strictEqual(c.lids({ start: 1000, end: 1250 }), true);
  assert.strictEqual(c.flag(1300), false);
});
test('eyes held shut count once, not at the flag and again at the rest', () => {
  const c = new BlinkCounter(); assert.strictEqual(c.flag(1050), true);
  assert.strictEqual(c.lids({ rest: true, start: 1000, end: 1700 }), false);
  assert.strictEqual(new BlinkCounter().lids({ rest: true, start: 1000, end: 1700 }), true);
});
