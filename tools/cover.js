// BLINKFOG_TEST=tools/cover.js electron . --demo : draws docs/cover.png with the app's own fog.
const { BrowserWindow } = require('electron'); const path = require('path'); const fs = require('fs');
module.exports = async ({ app, win, fog }) => {
  win.hide(); fog().hide(); const root = app.getAppPath();
  const w = new BrowserWindow({ width: 1000, height: 420, useContentSize: true, show: false, frame: false, webPreferences: { preload: path.join(root, 'src/overlay-preload.js') } });
  await w.loadFile(path.join(root, 'src/renderer/overlay.html')); w.setOpacity(0); w.showInactive();
  const code = fs.readFileSync(path.join(root, 'src/core/fog.js'), 'utf8').split('\n').slice(0, 24).join('\n').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  await w.webContents.insertCSS('html,body{background:#17212a!important}pre{position:absolute;left:24px;top:8px;margin:0;font:14px/19px Menlo;color:#2b3b45}canvas{position:absolute;inset:0}h1{position:absolute;inset:0;margin:0;display:grid;place-content:center;text-align:center;font:700 92px/1 "Avenir Next",sans-serif;color:#fff}h1 span{font-size:27px;font-weight:600;line-height:1.3;margin-top:14px;color:#cfdde0}');
  await w.webContents.executeJavaScript(`document.body.insertAdjacentHTML('afterbegin',${JSON.stringify(`<pre>${code}</pre>`)});document.body.insertAdjacentHTML('beforeend','<h1>Blink Fog<span>Your screen fogs over when you forget to blink.</span></h1>');requestAnimationFrame=()=>0;drawnAt=0;target=shown=wipeLevel=.95;running=false;wipeAt=50000-.2*WIPE_MS;frame(50000);0`);
  await new Promise((r) => setTimeout(r, 500)); await w.webContents.capturePage(); await new Promise((r) => setTimeout(r, 300));
  fs.writeFileSync(path.join(root, 'docs/cover.png'), (await w.webContents.capturePage()).toPNG()); app.exit(0);
};
