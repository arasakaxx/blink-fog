// Cuts the demo video from one filming session: SESSION=private/session-… RESULTS=results.json BLINKFOG_TEST=tools/film/edit.js electron . --demo
// Finds its own cut points in events.jsonl. Draws every frame in edit.html and pipes it to ffmpeg.
const fs = require('fs'); const path = require('path'); const { spawn, execFileSync } = require('child_process'); const { BrowserWindow } = require('electron');
module.exports = async (ctx) => { try { await run(ctx); } catch (e) { console.log('FAILED', e?.stack || e); ctx.app.exit(1); } };
async function run({ app, win, fog }) {
  win.hide(); fog().hide(); const root = app.getAppPath(); const dir = path.resolve(process.env.SESSION); const out = path.resolve(process.env.OUT || 'out/demo.mp4');
  const R = JSON.parse(fs.readFileSync(process.env.RESULTS || 'results/results.json')); const work = path.join(root, 'out/edit'); fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(work, { recursive: true });
  const L = fs.readFileSync(path.join(dir, 'events.jsonl'), 'utf8').trim().split('\n').map(JSON.parse); const zero = L.find((l) => l.k === 'film').v; const at = (l) => (l.a - zero) / 1000;
  const wipes = L.filter((l) => l.k === 'wipe' && l.v > 0.3).map((l) => ({ t: at(l), v: l.v })); const end = at(L.find((l) => l.k === 'filmend'));
  const cueAt = (s) => { const l = L.find((x) => x.k === 'cue' && x.v.includes(s)); return l ? at(l) : null; }; const beepAfter = (t) => at(L.find((l) => l.k === 'beep' && at(l) > t));
  const hero = wipes.filter((w) => w.t > 12 && w.t < end - 3).sort((a, b) => b.v - a.v)[Number(process.env.HERO || 0)];
  const look = beepAfter(cueAt('再忍住')); const talk = cueAt('隨便講話');
  // sample times are on the SDK's clock; arrival times line them up with the film
  const samples = L.filter((l) => l.k === 'sample'); const shift = samples.map((l) => l.a - l.v[0]).sort((a, b) => a - b)[Math.floor(samples.length / 2)];
  const sdkT = (ms) => (ms + shift - zero) / 1000; const S = samples.map((l) => [sdkT(l.v[0]), l.v[1]]);
  const B = L.filter((l) => l.k === 'blink' && !l.v.rest).map((l) => ({ a: sdkT(l.v.start), b: sdkT(l.v.end) }));
  // the liveliest nine seconds of ordinary blinking for the signal scene
  let sig = 0; let best = -1; const len = 15; for (let t = 2; t < end - len; t += 0.5) { const n = B.filter((b) => b.b > t && b.b < t + len).length; const ok = S.filter((s) => s[0] > t && s[0] < t + len).length / len; const clear = !L.some((l) => l.k === 'level' && l.v > 0.02 && at(l) > t && at(l) < t + len); const score = ok > 12 && clear ? -Math.abs(n - 7) : -99; if (score > best || best === -1) { best = score; sig = t; } }
  const cut = (name, from, dur) => { const d = path.join(work, name); fs.mkdirSync(d); execFileSync('ffmpeg', ['-v', 'error', '-ss', String(Math.max(0, from)), '-t', String(dur + 0.2), '-i', path.join(dir, 'film.mp4'), '-vf', 'fps=25', '-q:v', '2', path.join(d, '%05d.jpg')]); return { frames: `file://${d}`, count: fs.readdirSync(d).length }; };
  const welcome = path.join(work, 'welcome.png'); win.setSize(460, 800); fs.writeFileSync(welcome, await (async () => { win.setOpacity(0); win.showInactive(); await win.loadFile(path.join(root, 'src/renderer/index.html')); await new Promise((r) => setTimeout(r, 900)); await win.webContents.executeJavaScript('document.getElementById("welcome").hidden=false;document.getElementById("warm").hidden=true;document.getElementById("run").hidden=true;0'); await new Promise((r) => setTimeout(r, 200)); return (await win.webContents.capturePage()).toPNG(); })());
  const hi = [...S.map((s) => s[1]).filter(Boolean)].sort((a, b) => a - b)[Math.floor(S.length * 0.98)] * 1.1; const pane = [Math.round((1440 - 484) * 4 / 3), Math.round(40 * 4 / 3), 613, 280];
  const heroFrom = Math.max(hero.t - 9.4, 0); const pre = hero.t - heroFrom;
  const plan = [
    { kind: 'film', dur: pre + 2.6, ...cut('hero', heroFrom, pre + 2.6), caps: [[0.3, 'I’m reading code, and I’ve stopped blinking.'], [pre * 0.55, 'So my screen fogs over.'], [pre + 0.25, 'One blink wipes it clear.']] },
    { kind: 'title', dur: 3.6, head: 'Blink Fog', sub: 'Your screen fogs over when you forget to blink.' },
    { kind: 'consent', dur: 6.5, skip: 210 / win.getContentSize()[1], src: `file://${welcome}`, caps: [[0.2, 'It asks first. No picture is saved, and no picture leaves this computer.']] },
    { kind: 'film', dur: 6, ...cut('warm', 0.6, 6), caps: [[0.2, 'For 40 seconds it learns how long I usually wait between blinks.']] },
    { kind: 'signal', dur: len, ...cut('sig', sig, len), pane, t0: sig, samples: S.filter((s) => s[0] > sig - 10 && s[0] < sig + len + 1), blinks: B, hi,
      code: ['// SmartSpectra, live, on this computer', "sdk.on('metrics', (buf) => {", '  const { face } = decodeMetrics(buf);', '  for (const p of face.landmarks)', '    detector.push(p.timestamp,', '      lidGap(p) / eyeWidth(p));', '  for (const b of face.blinking)', '    if (b.detected) counter.flag(b.timestamp);', '});'],
      caps: [[0.2, 'SmartSpectra finds 478 points on my face, live.'], [4.8, 'I use them to measure the gap between my eyelids.'], [9.8, 'A quick dip is a blink. Lids that stay low mean I’m looking down.']] },
    ...(look ? [{ kind: 'film', dur: 6.4, ...cut('look', look - 1.6, 6.4), caps: [[0.2, 'I look away, and the fog waits for me.']] }] : []),
    ...(talk && R.talkWorked ? [{ kind: 'film', dur: 7, ...cut('talk', talk + 6, 7), caps: [[0.2, 'Talk and it waits. Nobody wants fog on a video call.']] }] : []),
    ...R.charts.map((c) => ({ kind: 'bars', dur: c.dur || 7, ...c })),
    { kind: 'title', dur: 4.5, head: 'Blink Fog', sub: 'Built with Presage SmartSpectra. Face points only, no picture kept.', sub2: 'A reminder, not a medical tool.' },
  ];
  let t = 0; for (const s of plan) { s.at = t; t += s.dur; } console.log('length', t.toFixed(1), 'hero', hero, 'signal from', sig, 'look', look, 'talk', talk);
  const w = new BrowserWindow({ show: false, width: 800, height: 500, webPreferences: { backgroundThrottling: false, webSecurity: false } }); await w.loadFile(path.join(__dirname, 'edit.html')); await w.webContents.executeJavaScript(`setup(${JSON.stringify(plan)})`);
  fs.writeFileSync(path.join(work, 'sound.pcm'), Buffer.from(await w.webContents.executeJavaScript(`sound(${t},[${pre}])`)));
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', '25', '-c:v', 'mjpeg', '-i', '-', '-f', 's16le', '-ar', '48000', '-ac', '1', '-i', path.join(work, 'sound.pcm'), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < t * 25; i++) { const b = Buffer.from(await w.webContents.executeJavaScript(`frame(${i / 25})`)); if (!ff.stdin.write(b)) await new Promise((r) => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r)); console.log('wrote', out); app.exit(0);
}
