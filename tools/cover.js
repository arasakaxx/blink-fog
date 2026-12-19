// BLINKFOG_TEST=tools/cover.js electron . --demo : draws docs/cover.png with the app's own fog over a page of its own code.
const { BrowserWindow } = require('electron'); const path = require('path'); const fs = require('fs');
module.exports = async ({ app, win, fog }) => {
  win.hide(); fog().hide(); const root = app.getAppPath(); const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  const w = new BrowserWindow({ width: 1000, height: 420, useContentSize: true, show: false, frame: false, webPreferences: { preload: path.join(root, 'src/overlay-preload.js') } });
  await w.loadFile(path.join(root, 'src/renderer/overlay.html')); w.setOpacity(0); w.showInactive();
  const page = read('tools/film/stage.html');
  await w.webContents.insertCSS(`html,body{background:#10181d!important}
    .text{position:absolute;left:52px;top:0;width:340px;height:420px;display:flex;flex-direction:column;justify-content:center;font-family:"Avenir Next",sans-serif;color:#fff}
    h1{margin:0;font-size:78px;line-height:.98;font-weight:700;letter-spacing:-1.5px}p{margin:22px 0 0;font-size:27px;line-height:1.28;font-weight:500;color:#c6d6da}
    .screen{position:absolute;left:424px;top:38px;width:540px;height:344px;border-radius:12px;overflow:hidden;box-shadow:0 0 0 6px #2a353c,0 18px 50px #000}
    iframe{border:0;position:absolute;width:772px;height:492px;transform:scale(.7);transform-origin:0 0}canvas{position:absolute!important;inset:0!important;width:540px!important;height:344px!important}`);
  await w.webContents.executeJavaScript(`(()=>{const s=document.createElement('div');s.className='screen';const f=document.createElement('iframe');f.srcdoc=${JSON.stringify(page)};s.append(f,canvas);
    const t=document.createElement('div');t.className='text';t.innerHTML='<h1>Blink<br>Fog</h1><p>Stop blinking, and your screen fogs over.</p>';document.body.append(t,s)})();0`);
  await new Promise((r) => setTimeout(r, 900));
  await w.webContents.mainFrame.frames[0].executeJavaScript(`${page.match(/<script>([^]*)<\/script>/)[1]};setCode(${JSON.stringify(read('src/core/fog.js'))});0`);
  await w.webContents.executeJavaScript(`Object.defineProperty(window,'innerWidth',{value:540});Object.defineProperty(window,'innerHeight',{value:344});Object.defineProperty(window,'devicePixelRatio',{value:4});
    requestAnimationFrame=()=>0;drawnAt=0;target=shown=wipeLevel=.97;running=false;wipeAt=50000-.17*WIPE_MS;frame(50000);0`);
  await new Promise((r) => setTimeout(r, 500)); await w.webContents.capturePage(); await new Promise((r) => setTimeout(r, 300));
  fs.writeFileSync(path.join(root, 'docs/cover.png'), (await w.webContents.capturePage()).toPNG()); app.exit(0);
};
