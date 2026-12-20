// node tools/score-live.cjs truth.json live-test.json : accuracy and delay of the running app against hand labels.
// Delay = from the camera picture where the lids start to close, to the app acting on the blink.
const fs = require('fs'); const [truth, run] = process.argv.slice(2, 4).map((f) => JSON.parse(fs.readFileSync(f)));
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.round((s.length - 1) * p)]) : null; };
const gaps = run.frames.slice(1).map((f, i) => f[0] - run.frames[i][0]);
// find when each labelled picture arrived, in every loop of the clip
const want = new Map(truth.blinks.map((t) => [Math.round(t * 30), t])); const seen = []; let prev = -1;
const firstBlinkOk = run.blinks[0]?.at ?? Infinity;
for (const [at, n] of run.frames) { for (const [k, t] of want) if (prev < k && n >= k && n - prev < 30) seen.push({ at, t }); if (n !== prev) prev = n; }
const start = Math.min(firstBlinkOk - 2000, run.frames.at(-1)[0]); const end = run.frames.at(-1)[0] - 1500;
const T = seen.filter((s) => s.at >= start && s.at <= end); const B = run.blinks.filter((b) => !b.rest && b.at >= start && b.at <= end + 1500);
const used = new Set(); const delay = []; const missed = [];
for (const s of T) { const i = B.findIndex((b, k) => !used.has(k) && b.at - s.at > -100 && b.at - s.at < 1200); if (i < 0) missed.push(s.t); else { used.add(i); delay.push(B[i].at - s.at); s.ms = B[i].at - s.at; } }
const shown = (at) => run.frames.findLast((f) => f[0] <= at)[1] / 30; // seconds into the clip on screen at that moment
const extra = B.filter((b, i) => !used.has(i) && !truth.longClosure.some((c) => Math.abs(shown(b.at) - c) < 1)).length; // eyes shut on purpose count neither way
const min = (end - start) / 60000;
const loops = run.frames.filter((f, i) => i && f[1] < run.frames[i - 1][1] - 100).length;
console.log(`camera pictures ${run.frames.length}, gap p50/p95 ${q(gaps, 0.5)}/${q(gaps, 0.95)} ms, clip restarts ${loops}`);
console.log(`labelled blinks shown ${T.length}, caught ${T.length - missed.length} (${Math.round(100 * (T.length - missed.length) / T.length)}%), extra ${extra} in ${min.toFixed(1)} min (${(extra / min).toFixed(1)}/min), missed at ${missed.join(' ')}`);
console.log(`lids start closing -> app acts: p50 ${q(delay, 0.5)} p95 ${q(delay, 0.95)} max ${q(delay, 1)} ms`);
console.log(`first seen by: ${['flag', 'lids'].map((k) => `${k} ${B.filter((b, i) => used.has(i) && b.by === k).length}`).join(', ')}`);
const w = run.wipes.filter((x) => x[1] > 0.02).map((x) => Math.min(...run.blinks.map((b) => x[0] - b.at).filter((d) => d >= -5))); console.log(`fog wipes ${w.length}, app acts -> fog window told: p50 ${q(w, 0.5)} p95 ${q(w, 0.95)} ms; thickest fog wiped ${Math.max(0, ...run.wipes.map((x) => x[1])).toFixed(2)}`);
if (process.argv[4]) fs.writeFileSync(process.argv[4], JSON.stringify({ about: 'The running app with a recorded clip as its camera, clip repeated. For each counted blink: seconds into the clip, and ms from the picture where the lids start to close to the app acting on it (null = missed).', minutes: +min.toFixed(2), extra, blinks: T.map((s) => [s.t, s.ms ?? null]) }));
