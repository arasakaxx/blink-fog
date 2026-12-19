const { BlinkDetector } = require('../core/blink.js');
const { FogEngine, startGapFrom, rhythmOf } = require('../core/fog.js');
const { Session } = require('../core/session.js');
const { TalkGate } = require('../core/talk.js');
const { LiveSource, ReplaySource } = require('./signals.js');
const { drawEye, drawFace, drawGaps } = require('./draw.js');

const $ = (id) => document.getElementById(id);
const api = window.blinkfog;
const speed = Number(new URLSearchParams(location.search).get('speed')) || 1;
const WARM_MS = 40000 / speed;
const SESSION_MS = 25 * 60000 / speed;
const TEST_PART_MS = 120000 / speed;
const TEST_ORDER = [false, true, true, false]; // fog off, on, on, off: evens out getting tired
const secs = (ms) => `${Math.round(ms / 1000)} s`;
const clock = (ms) => `${Math.floor(Math.max(0, ms) / 60000)}:${String(Math.floor(Math.max(0, ms) / 1000) % 60).padStart(2, '0')}`;

let source = null; let kind = 'live'; // live, demo, or timer (no camera)
let phase = 'welcome'; let phaseAt = 0; let paused = false; let pausedAt = 0;
let detector; let talk = new TalkGate(); let talkAt = -Infinity; let engine; let session; let start = { ms: 6000, own: false };
let eye = { open: 1, points: null, at: 0 }; let status = { ok: false, text: '' };
let test = null; let flagTimes = []; let showCamera = false;

function show(name) {
  for (const s of document.querySelectorAll('main section')) s.hidden = s.id !== name;
  phase = name; phaseAt = performance.now();
}
const notice = (text) => { if ($('notice').textContent !== text) $('notice').textContent = text; };
const talking = (now) => now - talkAt < 300;
const watching = (now) => kind === 'timer' || (status.ok && now - eye.at < 700);

// The test tools in tools/ listen to these. Nothing in the app does.
const tell = (name, detail) => window.dispatchEvent(new CustomEvent(`blinkfog:${name}`, { detail }));

const on = {
  sample(s) {
    const now = performance.now();
    const event = detector.push(s.t, s.o);
    const level = detector.openLevel();
    eye = { open: s.o == null || !level ? 1 : Math.min(1.15, s.o / level), points: s.points || null, at: now }; tell('sample', [s.t, s.o]);
    if (event) { blinked(now); tell('blink', event); }
  },
  flag() {
    const now = performance.now(); flagTimes.push(now); tell('flag', now);
    // If the lid points ever drop out, the SDK's own flag still works the wiper.
    if (status.ok && now - eye.at > 700) blinked(now);
  },
  talk(t, flag) { tell('talk', [t, flag]); talk.push(t, flag); if (talk.talking(t)) talkAt = performance.now(); },
  status(s) { status = s; },
  restart() { tell('restart', performance.now()); },
  error(text) { fail(text); },
};

function blinked(now) {
  if (paused) return;
  const wiped = phase === 'run' && engine ? engine.blink(now) : 0;
  session?.blink(now, wiped);
  if (wiped > 0.02) api.wipe(wiped);
}

async function fail(text) { await halt(); show('welcome'); notice(text); }
async function halt() {
  api.wipe(0); api.fog(0);
  const s = source; source = null; await s?.stop();
  $('cam').srcObject = null; $('cam').hidden = true; $('view').hidden = true; status = { ok: false, text: '' }; eye.points = null;
}

async function begin(which) {
  notice(''); kind = which; detector = new BlinkDetector(); talk = new TalkGate(); talkAt = -Infinity; session = new Session(); flagTimes = []; paused = false;
  eye = { open: 1, points: null, at: 0 };
  if (kind === 'timer') { start = { ms: 6000, own: false }; return run(); }
  if (kind === 'demo') { // the recording's own first thirty seconds stand in for the learning step
    const data = await api.demoData(); start = rhythmOf(data.samples.filter(([t]) => t < 30000), new BlinkDetector());
    source = new ReplaySource(data, on); run(); return source.start();
  }
  const key = await api.getKey();
  if (!key) return show('key');
  if (!(await api.askCamera())) return notice('Camera access is off. Turn it on in System Settings, Privacy & Security, Camera, or use the app without a camera.');
  source = new LiveSource(key, on);
  status = { ok: false, text: 'Getting the eye reader ready…' };
  show('warm'); warmLeft = WARM_MS; session.begin(performance.now(), { warm: true });
  try {
    await source.start();
    if (source?.stream) { $('cam').srcObject = source.stream; $('view').hidden = false; $('cam').hidden = !showCamera; }
  } catch (e) { fail(e.name === 'NotAllowedError' ? 'The camera is blocked for this app.' : e.name === 'NotFoundError' ? 'No camera found.' : String(e.message || e)); }
}
let warmLeft = WARM_MS;

function run() {
  engine = new FogEngine({ startGapMs: start.ms });
  session.begin(performance.now(), { fog: true });
  $('runtitle').textContent = kind === 'demo' ? 'Playing a recorded session.' : 'Carry on with your work.';
  $('runtext').textContent = kind === 'demo' ? `These are numbers from a real session; the fog on your screen is live. It starts after ${secs(start.ms)} without a blink.`
    : kind === 'timer' ? 'Fog will drift past every few seconds. Blink when you see it.'
    : start.own ? `Fog starts when you go ${secs(start.ms)} without blinking. That is longer than most of your own pauses.`
      : `I saw too few blinks to learn your rhythm, so fog starts after ${secs(start.ms)}.`;
  show('run');
}

function runTest() {
  test = { i: 0 }; engine = new FogEngine({ startGapMs: start.ms }); session = new Session();
  session.begin(performance.now(), { fog: TEST_ORDER[0], test: true });
  $('runtitle').textContent = 'Carry on with your work.';
  $('runtext').textContent = 'Four parts of two minutes: fog off, on, on, off. Keep doing the same thing, such as reading.';
  show('run');
}

async function finish() {
  const now = performance.now(); session.end(now); const wasTest = test; test = null;
  await halt(); notice(''); render(wasTest); show('done'); tell('done', { test: !!wasTest, startGapMs: start.ms, parts: session.parts });
}

function facts(rows) {
  $('donefacts').replaceChildren(...rows.map(([k, v]) => { const d = document.createElement('div'); const t = document.createElement('dt'); const b = document.createElement('dd'); t.textContent = k; b.textContent = v; d.append(t, b); return d; }));
}
const per = (s) => (s.perMinute == null ? null : Math.round(s.perMinute));

function render(wasTest) {
  $('chartbox').hidden = kind === 'timer'; $('selftest').hidden = kind !== 'live'; // recorded blinks cannot react to fog
  if (kind === 'timer') { $('donetitle').textContent = 'Session finished.'; $('donetext').textContent = 'Without a camera there is nothing to count.'; return facts([]); }
  if (wasTest) {
    const off = session.summary((p) => !p.fog); const onn = session.summary((p) => p.fog); const a = per(off); const b = per(onn);
    if (a == null || b == null) { $('donetitle').textContent = 'Not enough to compare.'; $('donetext').textContent = 'I need at least ten seconds of your eyes with the fog on and with it off.'; }
    else {
      $('donetitle').textContent = Math.abs(b - a) < Math.max(3, a * 0.25) ? `About the same: ${b} blinks a minute with the fog, ${a} without.`
        : b > a ? `You blinked more with the fog: ${b} times a minute instead of ${a}.` : `The fog didn’t help this time: ${b} blinks a minute with it, ${a} without.`;
      $('donetext').textContent = 'One short test on one person can be luck. Run it on another day to see if it holds.';
    }
    facts([['Longest wait, fog off', secs(off.longestMs)], ['Longest wait, fog on', secs(onn.longestMs)]]);
  } else {
    const s = session.summary((p) => !p.warm); const r = per(s);
    $('donetitle').textContent = r == null ? 'That was too short to measure.' : kind === 'demo' ? `In this recording: about ${r} blinks a minute.` : `You blinked about ${r} times a minute.`;
    $('donetext').textContent = r == null ? 'Keep a session going for a minute or more.' : s.wipes === 0 ? 'The fog never had to come.' : s.wipes === 1 ? 'The fog came once, and a blink wiped it away.' : `The fog came ${s.wipes} times, and a blink wiped it away each time.`;
    facts([['Longest wait between blinks', secs(s.longestMs)], ['Time with your eyes in view', clock(s.watchedMs)]]);
  }
  const all = session.summary((p) => !p.warm);
  $('chartbox').hidden = !all.gaps.length;
  $('chartcap').textContent = `Each bar is one wait between blinks; taller is longer. Orange bars went past ${secs(start.ms)}, ${wasTest ? 'your fog line' : 'when the fog starts'}.`;
  requestAnimationFrame(() => drawGaps($('chart'), all.gaps, start.ms));
}

// One loop drives everything. setInterval, not rAF, so it keeps running behind other windows.
let last = performance.now();
setInterval(() => {
  const now = performance.now(); const dt = now - last; last = now;
  if (phase !== 'warm' && phase !== 'run') return;
  const w = watching(now);
  notice(paused ? 'Paused. The fog is off.' : !w ? status.text || 'Looking for your eyes…' : phase === 'run' && talking(now) ? 'You’re talking, so the fog is waiting.' : '');
  if (phase === 'warm') {
    session.tick(now, w, 0); if (w) warmLeft -= dt;
    $('warmbar').style.width = `${Math.min(100, 100 * (1 - warmLeft / WARM_MS))}%`;
    $('warmtext').textContent = `${Math.max(0, Math.ceil(warmLeft / 1000))} seconds left, ${session.summary().blinks} blinks so far`;
    if (warmLeft <= 0) { start = startGapFrom(session.summary().gaps.map((g) => g.ms)); run(); }
    return;
  }
  if (paused) return;
  const fogOn = session.part?.fog;
  if (kind === 'timer') {
    const x = (now - phaseAt) % 10000; const level = x > 6000 ? Math.min(1, (x - 6000) / 2500) * 0.8 : 0;
    if (x < 200 && engine.level > 0) api.wipe(engine.level); else api.fog(level);
    engine.level = level; session.tick(now, true, level);
    $('since').textContent = '–'; $('count').textContent = '–';
  } else {
    const level = engine.tick(now, w && !talking(now)); // nobody wants fog over the person they are talking to
    session.tick(now, w, fogOn ? level : 0);
    if (!fogOn) engine.level = 0;
    api.fog(fogOn ? level : 0);
    $('since').textContent = w && engine.since != null ? secs(now - engine.since) : '–';
    $('count').textContent = session.summary((p) => !p.warm).blinks;
  }
  const total = test ? TEST_PART_MS * TEST_ORDER.length : SESSION_MS; const spent = now - phaseAt;
  $('left').textContent = clock(total - spent);
  if (test) {
    const i = Math.min(TEST_ORDER.length - 1, Math.floor(spent / TEST_PART_MS));
    if (i !== test.i) { test.i = i; session.begin(now, { fog: TEST_ORDER[i], test: true }); engine.since = now; }
  }
  if (spent >= total) finish();
}, 33);

let painted = 0;
(function paint(now = 0) {
  requestAnimationFrame(paint);
  if (now - painted < 30) return; painted = now;
  const c = $('eye');
  if (eye.points && !showCamera) drawFace(c, eye.points, eye.open); else if (!showCamera) drawEye(c, phase === 'welcome' || phase === 'key' || phase === 'done' || kind === 'timer' ? 1 : eye.open, engine && phase === 'run' ? engine.level : 0);
})();

function togglePause() {
  if (phase !== 'run') return;
  paused = !paused; const now = performance.now();
  if (paused) { pausedAt = now; api.wipe(engine.level); api.fog(0); } else { phaseAt += now - pausedAt; engine.since = now; session.lastTick = now; session.lastBlink = null; }
  $('pause').textContent = paused ? 'Resume' : 'Pause';
}

$('agree').onclick = () => begin('live');
$('nocam').onclick = () => begin('timer');
$('demo').onclick = () => begin('demo');
$('again').onclick = () => begin(kind);
$('selftest').onclick = async () => { const keep = start; await begin(kind); if (phase === 'warm') { start = keep; afterReady(runTest); } };
function afterReady(fn) { const id = setInterval(() => { if (phase !== 'warm') clearInterval(id); else if (watching(performance.now())) { clearInterval(id); fn(); } }, 100); }
$('pause').onclick = togglePause; api.onPause(togglePause);
$('stop').onclick = finish;
$('view').onclick = () => { showCamera = !showCamera; $('cam').hidden = !showCamera; $('view').textContent = showCamera ? 'Hide camera' : 'Show camera'; };
$('getkey').onclick = () => api.openKeyPage();
$('keyback').onclick = () => show('welcome');
$('keyform').onsubmit = async (e) => { e.preventDefault(); const k = $('keybox').value.trim(); if (!k) return; $('keybox').value = ''; if (await api.setKey(k)) begin('live'); else notice('This computer can’t store the key safely. Set SMARTSPECTRA_API_KEY instead.'); };
$('forget').onclick = async () => { await api.forgetKey(); notice('Your API key has been deleted from this computer.'); };
window.addEventListener('pagehide', () => { source?.stop(); });

api.mode().then((m) => { if (m === 'demo') begin('demo'); });
show('welcome');
