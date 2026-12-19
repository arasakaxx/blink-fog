// Turns private recordings into number-only files that can be published and re-scored.
//   node tools/make-data.cjs clip  probe.jsonl truth.json results/clip-1.json          (a clip run through the SDK as a file)
//   node tools/make-data.cjs live  private/session-… truth.json results/clip-2.json    (the labelled part of a live session)
//   node tools/make-data.cjs test  private/session-… results/fog-test.json             (the off, on, on, off test)
const fs = require('fs'); const path = require('path'); const read = (f) => fs.readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse);
const [, , kind, src, ...rest] = process.argv; const r3 = (x) => (x == null ? null : Math.round(x * 1000) / 1000);
const edges = (pairs) => { let was = 0; const out = []; for (const [t, on] of pairs) { if (on && !was) out.push(r3(t)); was = on; } return out; };
if (kind === 'clip') {
  const rows = read(src).filter((x) => x.k === 'm'); const truth = JSON.parse(fs.readFileSync(rest[0]));
  fs.writeFileSync(rest[1], JSON.stringify({ about: 'Seconds into the clip. samples = [time, eye openness]; sdkBlinks = the SDK\'s own blink flag switching on; truth = blinks counted frame by frame from the video.', truth: truth.blinks.filter((t) => t > 3.2), closedOnPurpose: truth.longClosure, from: 3.2, samples: rows.flatMap((x) => x.lm.map((l) => [r3(l.t / 1e6), r3(l.o)])), sdkBlinks: edges(rows.flatMap((x) => x.b.map(([t, on]) => [t / 1e6, on]))) }));
} else if (kind === 'live') {
  const L = read(path.join(src, 'events.jsonl')); const truth = JSON.parse(fs.readFileSync(rest[0])); const zero = L.findLast((x) => x.k === 'camstart').a; const end = L.find((x) => x.k === 'phase' && x.v === 'end').a;
  const In = (x) => x.a > zero && x.a < end; const s = L.filter((x) => x.k === 'sample' && In(x)); const lag = s.map((x) => x.a - x.v[0]).sort((a, b) => a - b)[Math.floor(s.length / 2)]; const T = (ms) => r3((ms + lag - zero) / 1000);
  fs.writeFileSync(rest[1], JSON.stringify({ about: 'Same format, from the running app with a live camera.', truth: truth.blinks, closedOnPurpose: truth.longClosure || [], from: truth.from || 0, samples: s.map((x) => [T(x.v[0]), r3(x.v[1])]), sdkBlinks: L.filter((x) => x.k === 'flag' && In(x)).map((x) => r3((x.a - zero) / 1000)), phases: L.filter((x) => x.k === 'phase').map((x) => [x.v, r3((x.a - zero) / 1000)]), talking: L.filter((x) => x.k === 'talk' && In(x)).map((x) => [T(x.v[0]), x.v[1] ? 1 : 0]) }));
} else {
  const d = read(path.join(src, 'events.jsonl')).findLast((x) => x.k === 'done' && x.v.test).v;
  fs.writeFileSync(rest[0], JSON.stringify({ about: 'Milliseconds from the start of each two-minute part. One person, one sitting.', startGapMs: d.startGapMs, parts: d.parts.map((p) => ({ fog: p.fog, watchedMs: Math.round(p.watchedMs), foggedMs: Math.round(p.foggedMs), longestMs: Math.round(p.longestMs), wipes: p.wipes, blinks: p.blinks.map((b) => Math.round(b - p.start)) })) }, null, 1));
}
