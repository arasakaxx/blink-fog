// npm run score : works out every number in the write-up again from the files in results/.
const fs = require('fs'); const path = require('path'); const { BlinkDetector } = require('../src/core/blink.js'); const { BlinkCounter } = require('../src/core/counter.js'); const { TalkGate } = require('../src/core/talk.js');
const dir = path.join(__dirname, '..', 'results'); const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.floor((s.length - 1) * p)]) : null; };
function match(name, C, events) { // an event belongs to a counted blink if it starts 0.2 s before to 0.7 s after it, which is generous to a detector that answers late. Eyes shut on purpose count neither way.
  const used = new Set(); const miss = []; const lag = []; const minutes = (C.samples.at(-1)[0] - C.from) / 60;
  for (const t of C.truth) { const i = events.findIndex((e, k) => !used.has(k) && e.t > t - 0.2 && e.t < t + 0.7); if (i < 0) miss.push(t); else { used.add(i); if (events[i].seen) lag.push((events[i].seen - t) * 1000); } }
  const extra = events.filter((e, i) => !used.has(i) && e.t >= C.from && !(C.closedOnPurpose || []).some((c) => Math.abs(e.t - c) < 1)).map((e) => e.t); const n = C.truth.length;
  console.log(`  ${name}: ${n - miss.length} of ${n} (${Math.round(100 * (n - miss.length) / n)}%), ${extra.length} extra (${(extra.length / minutes).toFixed(1)} a minute)${lag.length ? `, lids start closing -> decided: median ${q(lag, 0.5)} ms, 95% under ${q(lag, 0.95)} ms` : ''}\n    missed at ${miss.join(' ') || '-'} s; extra at ${extra.join(' ') || '-'} s`);
}
for (const f of fs.readdirSync(dir).filter((x) => /^clip-\d+\.json$/.test(x)).sort()) {
  const C = JSON.parse(fs.readFileSync(path.join(dir, f))); const d = new BlinkDetector(); const ours = []; const c = new BlinkCounter(); const both = [];
  const flags = [...C.sdkBlinks]; const flagsTo = (t) => { while (flags.length && flags[0] <= t) { const f = flags.shift(); if (c.flag(f * 1000)) both.push({ t: f, seen: f }); } };
  for (const [t, o] of C.samples) { flagsTo(t); const e = d.push(t * 1000, o); if (!e) continue; const b = { t: e.start / 1000, seen: e.end / 1000 }; if (!e.rest) ours.push(b); if (c.lids(e)) both.push(b); }
  console.log(`${f}: ${C.truth.length} blinks counted frame by frame`); match('SmartSpectra blink flag', C, C.sdkBlinks.map((t) => ({ t }))); match('lid gap from its face points', C, ours); match('either one, as the app counts', C, both);
  if (C.talking) for (const [i, [act, from]] of C.phases.entries()) { const to = C.phases[i + 1]?.[1]; if (to == null) continue; const g = new TalkGate(); let on = 0; let n = 0; for (const [t, v] of C.talking) { if (t > to) break; g.push(t * 1000, v); if (t >= from) { n++; if (g.talking(t * 1000)) on++; } } console.log(`  talking gate, "${act}": on ${Math.round(100 * on / Math.max(1, n))}% of the time`); }
}
const live = path.join(dir, 'live-delay.json');
if (fs.existsSync(live)) { const D = JSON.parse(fs.readFileSync(live)); const ok = D.blinks.map((b) => b[1]).filter((x) => x != null); console.log(`live-delay.json: the running app caught ${ok.length} of ${D.blinks.length} (${Math.round(100 * ok.length / D.blinks.length)}%), ${D.extra} extra in ${D.minutes} min; lids start closing -> app acts: median ${q(ok, 0.5)} ms, 95% under ${q(ok, 0.95)} ms, slowest ${Math.max(...ok)} ms`); }
const test = path.join(dir, 'fog-test.json');
if (fs.existsSync(test)) { const T = JSON.parse(fs.readFileSync(test)); console.log(`fog-test.json: fog line at ${(T.startGapMs / 1000).toFixed(1)} s`);
  const sum = (fog) => { const p = T.parts.filter((x) => x.fog === fog); const b = p.reduce((s, x) => s + x.blinks.length, 0); const m = p.reduce((s, x) => s + x.watchedMs, 0) / 60000; const gaps = p.flatMap((x) => x.blinks.slice(1).map((y, i) => y - x.blinks[i])); return `${b} blinks in ${m.toFixed(1)} min = ${(b / m).toFixed(1)} a minute, longest wait ${(Math.max(0, ...p.map((x) => x.longestMs)) / 1000).toFixed(1)} s, ${gaps.filter((g) => g > T.startGapMs).length} waits past the line`; };
  T.parts.forEach((p, i) => console.log(`  part ${i + 1}, fog ${p.fog ? 'on ' : 'off'}: ${(p.blinks.length / (p.watchedMs / 60000)).toFixed(1)} a minute`)); console.log(`  fog off: ${sum(false)}\n  fog on:  ${sum(true)}`); }
