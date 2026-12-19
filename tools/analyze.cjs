// node tools/analyze.cjs private/check-….jsonl : how well do the SDK flag and our detector see blinks?
const fs = require('fs');
const { BlinkDetector } = require('../src/core/blink.js');
const rows = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse);
const phases = rows.filter((r) => r.k === 'ph'); const beeps = rows.filter((r) => r.k === 'beep').map((r) => r.a);
const det = new BlinkDetector(); const ours = [], sdk = []; let prev = 0, lags = [], lmTs = [];
for (const r of rows.filter((x) => x.k === 'm')) {
  for (const [us, on] of r.b) { if (on && !prev) sdk.push({ t: us / 1000, seen: r.a }); prev = on; }
  for (const l of r.lm) { const t = l.t / 1000; lmTs.push(t); lags.push(r.a - t); const e = det.push(t, l.o); if (e) ours.push({ t: e.start, seen: r.a, ms: e.ms }); }
}
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.floor((s.length - 1) * p)]) : null; };
console.log('metrics packets', rows.filter((r) => r.k === 'm').length, '| landmark samples', lmTs.length, '| sample gap ms p50/p95', q(lmTs.slice(1).map((t, i) => t - lmTs[i]), 0.5), q(lmTs.slice(1).map((t, i) => t - lmTs[i]), 0.95));
console.log('delivery lag ms p50/p95', q(lags, 0.5), q(lags, 0.95));
for (const [name, ev] of [['SDK flag', sdk], ['eye openness', ours]]) {
  console.log(`\n${name}: ${ev.length} events, shown after start p50/p95 ms`, q(ev.map((e) => e.seen - e.t), 0.5), q(ev.map((e) => e.seen - e.t), 0.95));
  phases.forEach((p) => console.log('  ', p.act.padEnd(6), `${p.sec}s`, ev.filter((e) => e.t >= p.a && e.t < p.a + p.sec * 1000).length));
  console.log('   beeps answered', beeps.filter((b) => ev.some((e) => e.t > b && e.t < b + 1500)).length, '/', beeps.length);
}
console.log('\nerrors', rows.filter((r) => r.k === 'e' || r.k === 'x'));
