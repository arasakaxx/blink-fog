// BLINKFOG_TEST=tools/walk.js electron . --demo : runs the real app on recorded data, invisibly, and saves pictures.
const fs = require('fs'); const path = require('path');
module.exports = async ({ app, win, fog }) => {
  const out = process.env.OUT || 'out'; fs.mkdirSync(out, { recursive: true });
  win.setOpacity(0); fog().setOpacity(0);
  const bail = (e) => { console.log('FAILED', e?.message || e); app.exit(1); };
  process.on('unhandledRejection', bail); setTimeout(() => bail('timed out'), 120000);
  const errors = []; for (const w of [win, fog()]) w.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') errors.push(e.message); });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const js = (c, w = win) => w.webContents.executeJavaScript(c);
  const shot = async (n, w = win) => { try { fs.writeFileSync(path.join(out, `${n}.png`), (await w.webContents.capturePage()).toPNG()); } catch (e) { console.log('no picture', n, e.message || e); } }; // fails while the display sleeps
  const text = () => js('document.querySelector("main section:not([hidden])").innerText.replace(/\\n+/g," | ")');
  win.loadFile(path.join(app.getAppPath(), 'src/renderer/index.html'), { search: 'speed=4' });
  await sleep(3000); await shot('start');
  for (let i = 0; i < 200 && await js('document.getElementById("run").hidden'); i++) await sleep(100);
  console.log('run:', await text());
  // catch the fog at its thickest and mid-wipe
  let best = 0; const t0 = Date.now();
  while (Date.now() - t0 < 55000) {
    const l = await js('target', fog()).catch(() => 0);
    if (l > best + 0.12) { best = l; await shot('fog', fog()); await shot('run'); }
    if (best > 0.35 && await js('wipeAt', fog()) > 0) { await shot('wipe', fog()); break; }
    await sleep(25);
  }
  console.log('thickest fog seen', best.toFixed(2));
  await js('document.getElementById("pause").click()'); await sleep(300); console.log('paused notice:', await js('document.getElementById("notice").textContent'), '| fog target', await js('target', fog())); await js('document.getElementById("pause").click()');
  await sleep(6000); await js('document.getElementById("stop").click()'); await sleep(600); await shot('done'); console.log('done:', await text());
  console.log('fog comparison hidden on recorded data:', await js('document.getElementById("selftest").hidden'));
  console.log('errors:', JSON.stringify(errors)); app.exit(0);
};
