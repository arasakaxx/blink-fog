// node tools/score.cjs truth.json file-face.jsonl [live.jsonl] : score blink sources against hand labels.
const fs = require('fs'); const { BlinkDetector } = require('../src/core/blink.js');
const truth = JSON.parse(fs.readFileSync(process.argv[2])); const T = truth.blinks;
const load = (f) => fs.readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse);
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.floor((s.length - 1) * p)]) : null; };
function score(name, ev, minutes, from) {
  const used = new Set(), miss = [], lag = [], tt = T.filter((t) => t >= from);
  for (const t of tt) { const i = ev.findIndex((e, k) => !used.has(k) && e.t > t - 0.2 && e.t < t + 0.45); if (i < 0) miss.push(t); else { used.add(i); lag.push((ev[i].seen - t) * 1000); } }
  const extra = ev.filter((e, i) => !used.has(i) && e.t >= from).map((e) => e.t.toFixed(2));
  console.log(`${name}: caught ${tt.length - miss.length}/${tt.length} (${Math.round(100 * (tt.length - miss.length) / tt.length)}%), extra ${extra.length} (${(extra.length / minutes).toFixed(1)}/min), seen after lid starts closing p50 ${q(lag, 0.5)} p95 ${q(lag, 0.95)} ms\n   missed ${miss.join(' ')}\n   extra ${extra.join(' ')}`);
}
const edges = (pairs) => { let p = 0; const out = []; for (const x of pairs) { if (x.on && !p) out.push(x); p = x.on; } return out; };
const f = load(process.argv[3]).filter((r) => r.k === 'm');
const flag = edges(f.flatMap((r) => r.b.map(([t, on]) => ({ t: t / 1e6, on, seen: t / 1e6 }))));
const opts = process.env.OPT ? JSON.parse(process.env.OPT) : {};
const d = new BlinkDetector(opts); const ours = [];
for (const r of f) for (const l of r.lm) { const e = d.push(l.t / 1000, l.o); if (e && !e.rest) ours.push({ t: e.start / 1000, seen: e.end / 1000 }); }
score('SDK blink flag (file)', flag, 97 / 60, 3.2); score('eye openness (file)', ours, 97 / 60, 3.2);
if (process.argv[4]) {
  const L = load(process.argv[4]); const t0 = L.find((r) => r.k === 'rec').a;
  const live = edges(L.filter((r) => r.k === 'm').flatMap((r) => r.b.map(([, on]) => ({ t: (r.a - t0) / 1000, on, seen: (r.a - t0) / 1000 })))).filter((e) => e.t > 0);
  // the live stamps are not comparable with the video clock, so match on arrival time
  score('SDK blink flag (live, by arrival)', live.map((e) => ({ t: e.t - 0.1, seen: e.seen })), 97 / 60, 1);
}
