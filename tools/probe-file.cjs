// node tools/probe-file.cjs video.mp4 out.jsonl [face|all] : run a recorded clip through the SDK, log face signals.
const fs = require('fs');
const path = require('path');
const { SmartSpectraSDK, ProcessingStatus, faceMetrics, breathingMetrics, cardioMetrics } = require('@smartspectra/node-sdk');
const { decodeMetrics } = require('@smartspectra/node-sdk/messages');
const { openness } = require('../src/core/eye.js');
const [, , video, out, mode = 'face'] = process.argv;
const key = fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').match(/^SMARTSPECTRA_API_KEY=(.+)$/m)[1].trim();
const num = (t) => (t?.toNumber ? t.toNumber() : Number(t));
const sdk = new SmartSpectraSDK({ apiKey: key, enableTelemetry: false, requestedMetrics: mode === 'all' ? [...breathingMetrics, ...cardioMetrics, ...faceMetrics] : [...faceMetrics] });
const w = fs.createWriteStream(out); const log = (o) => w.write(JSON.stringify(o) + '\n');
sdk.on('metrics', (b) => {
  const f = decodeMetrics(b).face || {};
  log({ k: 'm', b: (f.blinking || []).map((d) => [num(d.timestamp), d.detected ? 1 : 0, d.stable ? 1 : 0]), lm: (f.landmarks || []).map((l) => { const p = l.value; const c = (i) => [Math.round(p[i].x), Math.round(p[i].y)]; return { t: num(l.timestamp), s: l.stable ? 1 : 0, o: openness(p), r: c(33), rr: c(133), l: c(263), ll: c(362) }; }) });
});
sdk.on('validationStatus', (c, t, h) => log({ k: 'v', c, t: num(t), h }));
sdk.on('error', (c, m) => { console.error('SDK error', c, m); log({ k: 'e', c, m }); });
let started = false;
sdk.on('processingStatus', async (s) => {
  if (s === ProcessingStatus.kRunning) started = true;
  if ((started && s === ProcessingStatus.kIdle) || s === ProcessingStatus.kError) { await sdk.destroy(); w.end(() => process.exit(0)); }
});
sdk.useFile(video, { interframeDelayMs: 10 }); sdk.start();
