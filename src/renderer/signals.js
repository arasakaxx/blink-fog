// Three interchangeable sources. Each calls back with:
//   sample({ t, o, points })  eye openness at t (ms), points = face landmarks when live
//   flag(t)                   the SDK's own blink flag switched on (only the measuring tools use it)
//   talk(t, on)               the SDK's talking flag, every frame
//   status({ ok, text })      can we see the eyes right now, and if not, what to do
//   error(text, badKey)       it has stopped for good
const { SmartSpectraSDK, ProcessingStatus, SmartSpectraErrorCode: E, ValidationCode: V, faceMetrics } = require('@smartspectra/node-sdk/renderer');
const { decodeMetrics } = require('@smartspectra/node-sdk/messages');
const { openness } = require('../core/eye.js');

const num = (t) => (t == null ? 0 : t.toNumber ? t.toNumber() : Number(t));
const ERRORS = {
  [E.kAuthenticationFailed]: 'Presage did not accept this API key. Check it, or paste a new one.',
  [E.kCreditExhausted]: 'This Presage account is out of scanning credits.',
  [E.kNetworkError]: 'Could not reach Presage to check the API key. Check your internet connection.',
  [E.kServerError]: 'Presage’s server had a problem. Try again in a minute.',
  [E.kInputUnavailable]: 'The camera is not available. Another app may be using it.',
  [E.kMetricNotAuthorized]: 'This API key is not allowed to read face signals.',
  [E.kSustainedLowFrameRate]: 'The camera is running too slowly. Turn on more light and close other camera apps.',
};
const HINTS = {
  [V.kNoFaceFound]: 'I can’t see your face.',
  [V.kMultipleFacesFound]: 'There is more than one face in view.',
  [V.kFaceNotCentered]: 'Move your face closer to the middle.',
  [V.kTooDark]: 'It’s too dark to see your eyes. Turn on a light in front of you.',
  [V.kTooBright]: 'It’s too bright. Move away from the strong light.',
  [V.kFaceTooClose]: 'Sit back a little.',
  [V.kFaceTooFar]: 'Come a little closer.',
  [V.kFrameRateTooLow]: 'The picture is too slow to see a blink. Turn on more light, or close busy programs.',
  [V.kFaceNotForward]: 'You’re looking away, so the fog is waiting.',
};
const BLOCKING = new Set([V.kNoFaceFound, V.kMultipleFacesFound, V.kTooDark, V.kFaceNotForward]);

class LiveSource {
  constructor(apiKey, on) { this.apiKey = apiKey; this.on = on; }

  async start() {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: 'user' } });
    if (this.stopped) return stream.getTracks().forEach((t) => t.stop()); // Finish was pressed while the camera was opening
    this.stream = stream;
    for (const t of this.stream.getVideoTracks()) t.addEventListener('ended', () => { if (!this.stopped) this.on.error('The camera stopped. Plug it back in or close the app that took it, then start again.'); });
    this.restarts = 0;
    await this.open();
  }

  async open() {
    // Face signals only. Asking for breathing or pulse as well makes the SDK hold back
    // the landmarks until the chest is in view, which most desk setups never manage.
    const sdk = this.sdk = new SmartSpectraSDK({ apiKey: this.apiKey, requestedMetrics: [...faceMetrics], enableTelemetry: false });
    let flagOn = false;
    sdk.on('metrics', (buf) => {
      const face = decodeMetrics(buf).face; if (!face) return;
      for (const b of face.blinking || []) { if (b.detected && !flagOn) this.on.flag(num(b.timestamp) / 1000); flagOn = b.detected; }
      for (const k of face.talking || []) this.on.talk(num(k.timestamp) / 1000, k.detected);
      for (const l of face.landmarks || []) this.on.sample({ t: num(l.timestamp) / 1000, o: openness(l.value), points: l.value });
    });
    sdk.on('validationStatus', (code, _t, hint) => this.on.status({ ok: !BLOCKING.has(code), text: code === V.kOk ? '' : HINTS[code] || hint }));
    sdk.on('error', (code, message) => {
      if (sdk !== this.sdk) return;
      if ((code === E.kSustainedLowFrameRate || code === E.kNetworkError) && (this.restarts < 3 || Date.now() - this.restartedAt > 60000)) this.reopen(code); else this.on.error(ERRORS[code] || `SmartSpectra stopped: ${message}`, code === E.kAuthenticationFailed);
    });
    sdk.on('processingStatus', (s) => { if (s === ProcessingStatus.kStarting) this.on.status({ ok: false, text: 'Getting the eye reader ready…' }); });
    sdk.useMediaStream(this.stream);
    try { await sdk.start(); } catch (e) { if (!this.stopped && sdk === this.sdk) throw e; }
  }

  // A busy computer or a dropped connection stops the SDK for good. Start it again, three times at most.
  async reopen(code) {
    if (Date.now() - this.restartedAt > 60000) this.restarts = 0; // it recovered, so start counting afresh
    this.restarts++; this.restartedAt = Date.now(); this.on.restart?.(); const old = this.sdk; this.sdk = null;
    this.on.status({ ok: false, text: code === E.kNetworkError ? 'Lost the connection to Presage. Trying again…' : 'This computer is busy, so I lost your eyes for a moment. Starting again…' });
    try { await old.stop(); } catch { /* already stopped */ }
    old.destroy(); await new Promise((r) => setTimeout(r, 1500));
    if (this.stopped) return;
    try { await this.open(); } catch (e) { this.on.error(String(e.message || e)); }
  }

  async stop() {
    this.stopped = true; const sdk = this.sdk; this.sdk = null;
    this.stream?.getTracks().forEach((t) => t.stop()); // camera off first: the SDK can take seconds to close
    try { await sdk?.stop(); } catch { /* already stopped */ }
    sdk?.destroy();
  }
}

// Plays back eye-openness numbers recorded from a real SmartSpectra session. No camera, key or network.
class ReplaySource {
  constructor(data, on) { this.data = data; this.on = on; }

  async start() {
    const { samples, flags } = this.data; const t0 = performance.now() - samples[0][0]; let i = 0; let f = 0; let base = 0; // goes round and round
    const length = samples.at(-1)[0] + 33;
    this.on.status({ ok: true, text: '' });
    this.timer = setInterval(() => {
      const now = performance.now() - t0;
      for (;;) {
        if (i >= samples.length) { i = 0; f = 0; base += length; }
        if (base + samples[i][0] > now) break;
        this.on.sample({ t: base + samples[i][0], o: samples[i][1] }); i++;
        while (f < flags.length && i < samples.length && flags[f] <= samples[i][0]) { this.on.flag(base + flags[f]); f++; }
      }
    }, 16);
  }

  async stop() { clearInterval(this.timer); }
}

module.exports = { LiveSource, ReplaySource };
