const { SmartSpectraSDK, ProcessingStatus, breathingMetrics, cardioMetrics, faceMetrics } = require('@smartspectra/node-sdk/renderer');
const { decodeMetrics } = require('@smartspectra/node-sdk/messages');
const { openness, USED_POINTS } = require('../../src/core/eye.js');
const $ = (id) => document.getElementById(id);
const KEEP = [...new Set([...USED_POINTS, 1, 10, 152, 468, 473])];
const num = (t) => (t == null ? null : typeof t === 'number' ? t : t.toNumber ? t.toNumber() : Number(t));
const TEXT = '夜市收攤以後，巷子裡只剩下一盞燈。老闆把最後一鍋湯倒進保溫桶，慢慢擦乾淨桌面。他說做生意沒有什麼祕訣，就是每天同一個時間開火，同一個時間關燈。下雨天客人少，他就坐在門口聽雨，順便把明天要用的蔥切好。隔壁的貓會過來，坐在他腳邊，等他丟一小塊魚。有人問他為什麼不休息幾天，他想了想，說休息的時候反而不知道要做什麼。';
// [label, seconds, action]
const SCRIPT = [
  ['正常看下面這段文字，照平常眨眼', 30, 'read'],
  ['聽到「嗶」就眨一下眼（共 10 次）', 31, 'beep'],
  ['低頭看鍵盤，不要閉眼', 6, 'down'], ['抬頭看螢幕', 4, 'up'],
  ['低頭看鍵盤，不要閉眼', 6, 'down'], ['抬頭看螢幕', 4, 'up'],
  ['閉上眼睛，聽到聲音再張開', 3, 'close'], ['張開眼睛', 4, 'open'],
  ['盯著這行字，盡量忍住不要眨眼', 12, 'stare'],
];
let buf = [];
const log = (o) => buf.push(JSON.stringify({ a: Date.now(), ...o }));
const flush = () => { if (buf.length) { const t = buf.join('\n') + '\n'; buf = []; return window.check.log(t); } };
let ctx;
function beep(f = 880) {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.frequency.value = f; g.gain.setValueAtTime(0.25, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
  o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.2);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function init() {
  const has = !!(await window.check.getKey());
  $('keyrow').classList.toggle('hide', has); $('keyok').classList.toggle('hide', !has); $('go').disabled = !has;
}
$('savekey').onclick = async () => { if ($('key').value.trim()) { await window.check.setKey($('key').value); $('key').value = ''; init(); } };

$('go').onclick = async () => {
  $('go').disabled = true; $('err').textContent = ''; ctx = new AudioContext();
  let sdk, rec, stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    $('v').srcObject = stream;
    await window.check.open('check');
    log({ k: 'cam', s: stream.getVideoTracks()[0].getSettings() });
    const dry = new URLSearchParams(location.search).has('dry');
    sdk = dry ? { on() {}, useMediaStream() {}, async start() {}, async stop() {}, destroy() {} } : new SmartSpectraSDK({ apiKey: await window.check.getKey(), requestedMetrics: [...breathingMetrics, ...cardioMetrics, ...faceMetrics], enableTelemetry: false });
    let running = dry, valid = dry ? 0 : null, failed = null, gotFace = dry;
    sdk.on('processingStatus', (s) => { log({ k: 'p', s }); running = s === ProcessingStatus.kRunning; });
    sdk.on('validationStatus', (c, ts, hint) => { valid = c; log({ k: 'v', c, t: num(ts), hint }); $('stat').textContent = c === 0 ? '位置和光線可以' : hint; });
    sdk.on('error', (c, m, r) => { failed = `${c} ${m}`; log({ k: 'e', c, m, r }); });
    sdk.on('metrics', (b) => {
      const m = decodeMetrics(b); const f = m.face || {};
      const lm = (f.landmarks || []).map((l) => ({ t: num(l.timestamp), s: l.stable, n: l.value.length, p: Object.fromEntries(KEEP.filter((i) => l.value[i]).map((i) => [i, [l.value[i].x, l.value[i].y]])), o: openness(l.value) }));
      const flag = (x) => (x || []).map((d) => [num(d.timestamp), d.detected ? 1 : 0, d.stable ? 1 : 0]);
      const val = (x) => (x || []).map((d) => [num(d.timestamp), d.value, d.confidence, d.stable ? 1 : 0]);
      log({ k: 'm', b: flag(f.blinking), tk: flag(f.talking), lm, ch: val(m.breathing?.upperTrace), br: val(m.breathing?.rate), pr: val(m.cardio?.pulseRate) });
      if (lm.length) { gotFace = true; $('sig').textContent = `眼睛張開程度 ${lm.at(-1).o?.toFixed(2) ?? '—'}`; }
    });
    sdk.useMediaStream(stream);
    $('stat').textContent = '連線中，第一次要下載模型，請等一下';
    await sdk.start();
    const t0 = Date.now();
    while (!(running && valid === 0 && gotFace)) {
      if (failed) throw new Error(failed);
      if (Date.now() - t0 > 90000) throw new Error('等了 90 秒訊號還沒準備好：' + $('stat').textContent);
      await sleep(200);
    }
    const ext = MediaRecorder.isTypeSupported('video/mp4;codecs=avc1.42E01F') ? 'mp4' : 'webm';
    rec = new MediaRecorder(stream, { mimeType: ext === 'mp4' ? 'video/mp4;codecs=avc1.42E01F' : 'video/webm;codecs=vp8', videoBitsPerSecond: 8e6 });
    const writes = [];
    rec.ondataavailable = (e) => { if (e.data.size) writes.push(e.data.arrayBuffer().then((x) => window.check.video(ext, x))); };
    rec.onstart = () => log({ k: 'rec' });
    rec.start();
    $('setup').classList.add('hide'); $('run').classList.remove('hide');
    for (const [label, sec, act] of SCRIPT) {
      $('big').textContent = label; $('read').textContent = act === 'read' ? TEXT : '';
      log({ k: 'ph', act, sec });
      if (act === 'open') beep(1320);
      const end = Date.now() + sec * 1000; let next = Date.now() + 2000, n = 0;
      while (Date.now() < end) {
        $('left').textContent = `這一段還有 ${Math.ceil((end - Date.now()) / 1000)} 秒`;
        if (act === 'beep' && n < 10 && Date.now() >= next) { beep(); log({ k: 'beep', n: ++n }); next += 2900; }
        await sleep(20);
      }
      if (failed) throw new Error(failed);
      await flush();
    }
    await new Promise((r) => { rec.onstop = r; rec.stop(); });
    await Promise.all(writes); await sleep(300); await Promise.all(writes);
    $('big').textContent = '完成，謝謝。可以關掉這個視窗了。'; $('left').textContent = ''; $('read').textContent = ''; beep(660);
  } catch (e) {
    log({ k: 'x', m: String(e.message || e) });
    $('setup').classList.remove('hide'); $('run').classList.add('hide');
    $('err').textContent = '沒有成功：' + (e.message || e); $('go').disabled = false;
    if (rec?.state === 'recording') rec.stop();
  }
  await flush();
  try { await sdk?.stop(); sdk?.destroy(); } catch {}
  stream?.getTracks().forEach((t) => t.stop()); $('stat').textContent = '鏡頭已關';
};
init().then(() => { if (new URLSearchParams(location.search).has('dry')) $('go').onclick(); });
