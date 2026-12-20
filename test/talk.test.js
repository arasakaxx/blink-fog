const test = require('node:test');
const assert = require('node:assert');
const { TalkGate } = require('../src/core/talk.js');
const feed = (g, from, to, on) => { for (let t = from; t < to; t += 33) g.push(t, on); };

test('a short mouth movement is not talking', () => {
  const g = new TalkGate(); feed(g, 0, 3000, false); feed(g, 3000, 3500, true); feed(g, 3500, 4000, false);
  assert.strictEqual(g.talking(4000), false);
});
test('steady talking opens the gate, pauses between words keep it open, silence closes it', () => {
  const g = new TalkGate();
  for (let t = 0; t < 4000; t += 33) g.push(t, t % 600 < 400);
  assert.strictEqual(g.talking(4000), true);
  feed(g, 4000, 5200, false); assert.strictEqual(g.talking(5200), true);
  feed(g, 5200, 8000, false); assert.strictEqual(g.talking(8000), false);
});
test('quiet talking, where the flag is on a third of the time, opens the gate', () => {
  const g = new TalkGate();
  for (let t = 0; t < 4000; t += 33) g.push(t, t % 900 < 330);
  assert.strictEqual(g.talking(4000), true);
});
test('no samples means not talking', () => {
  const g = new TalkGate(); for (let t = 0; t < 3000; t += 33) g.push(t, true);
  assert.strictEqual(g.talking(9000), false);
});
