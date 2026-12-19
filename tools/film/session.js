// The filming and measuring session, run inside the real app. Development only.
//   BLINKFOG_TEST=tools/film/session.js electron .            with the real camera
//   TRIAL=1 BLINKFOG_CAMERA=clip.mjpeg ... electron .         invisible rehearsal on a recorded clip
// Everything is saved in private/, which git ignores. Nothing is uploaded.
const fs = require('fs'); const path = require('path');
const { BrowserWindow, ipcMain, screen, session: sessions } = require('electron');
const TRIAL = !!process.env.TRIAL; const K = TRIAL ? Number(process.env.BLINKFOG_SPEED) || 4 : 1;
const READ = '夜市收攤以後，巷子裡只剩下一盞燈。老闆把最後一鍋湯倒進保溫桶，慢慢擦乾淨桌面。他說做生意沒有什麼祕訣，就是每天同一個時間開火，同一個時間關燈。下雨天客人少，他就坐在門口聽雨，順便把明天要用的蔥切好。隔壁的貓會過來，坐在他腳邊，等他丟一小塊魚。';

module.exports = async (ctx) => { try { await run(ctx); } catch (e) { console.log('FAILED', e?.stack || e); ctx.app.exit(1); } };

async function run({ app, win, fog, alsoTell }) {
  const dir = path.join(app.getAppPath(), 'private', `session-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}${TRIAL ? '-trial' : ''}`);
  fs.mkdirSync(dir, { recursive: true });
  const log = (k, v) => fs.appendFileSync(path.join(dir, 'events.jsonl'), `${JSON.stringify({ a: Date.now(), k, v })}\n`);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const js = (c, w = win) => w.webContents.executeJavaScript(c, true);
  const { bounds } = screen.getPrimaryDisplay(); const W = bounds.width; const H = bounds.height;
  const ses = sessions.fromPartition('film'); ses.setPermissionRequestHandler((_w, _p, ok) => ok(true)); ses.setPermissionCheckHandler(() => true);
  const prefs = { preload: path.join(__dirname, 'film-preload.js'), partition: 'film', backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' };
  const hide = (w) => { if (TRIAL) { w.setOpacity(0); w.setIgnoreMouseEvents(true); } return w; };

  // the three things on screen: something to read, the app, the fog; plus a cue card that is not filmed
  const stage = hide(new BrowserWindow({ ...bounds, frame: false, show: false, focusable: !TRIAL, enableLargerThanScreen: true, backgroundColor: '#1b1e24', webPreferences: prefs }));
  await stage.loadFile(path.join(__dirname, 'stage.html')); if (TRIAL) stage.showInactive(); else stage.show(); stage.setBounds(bounds);
  await js(`setCode(${JSON.stringify(fs.readFileSync(path.join(app.getAppPath(), 'src/core/fog.js'), 'utf8'))})`, stage);
  hide(win); hide(fog()); if (!TRIAL) win.setAlwaysOnTop(true, 'floating'); win.setBounds({ x: bounds.x + W - 484, y: bounds.y + 40, width: 460, height: 600 });
  const cueWin = hide(new BrowserWindow({ ...bounds, frame: false, transparent: true, hasShadow: false, show: false, enableLargerThanScreen: true, webPreferences: prefs }));
  await cueWin.loadFile(path.join(__dirname, 'cue.html')); cueWin.setAlwaysOnTop(true, 'screen-saver', 2); cueWin.setBounds(bounds); cueWin.showInactive();
  const cue = (t) => { log('cue', t); if (!TRIAL) cueWin.setIgnoreMouseEvents(true); return js(`cue(${JSON.stringify(t)})`, cueWin); };
  const beep = (f = 880) => { log('beep', f); return TRIAL ? 0 : js(`beep(${f})`, cueWin); };
  const card = async (h, ps, btn) => {
    log('card', h); await js(`card(${JSON.stringify(h)},${JSON.stringify(ps)},${JSON.stringify(btn === undefined ? '開始' : btn)})`, cueWin);
    if (process.env.SHOTS) { await sleep(300); fs.writeFileSync(path.join(dir, `card-${Date.now()}.png`), (await cueWin.webContents.capturePage()).toPNG()); }
    if (btn === null) return;
    const next = new Promise((r) => ipcMain.once('film:next', r)); if (TRIAL) js('document.getElementById("go").click()', cueWin); else { cueWin.setIgnoreMouseEvents(false); cueWin.focus(); }
    return next;
  };

  // camera recording and signal log, from the same stream the SDK reads
  win.webContents.on('console-message', (e) => { if (e.message.startsWith('@@')) { const [k, v] = JSON.parse(e.message.slice(2)); if (k === 'cam') fs.appendFileSync(path.join(dir, `cam-${v[0]}.mp4`), Buffer.from(v[1], 'base64')); else log(k, v); } else if (e.level === 'error') log('error', e.message); });
  await sleep(1500);
  await js(`(()=>{const say=(k,v)=>console.log('@@'+JSON.stringify([k,v]));
    if(window.__tapped)return;window.__tapped=1;for(const n of ['sample','blink','flag','talk','done'])addEventListener('blinkfog:'+n,e=>say(n,e.detail));
    const gum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);let cam;
    navigator.mediaDevices.getUserMedia=async c=>{cam=await gum(c);const t=cam.getVideoTracks()[0];say('camset',t.getSettings());for(const n of ['mute','unmute','ended'])t.addEventListener(n,()=>say('track',n));return cam};
    // Only for the labelled clip. Recording it next to the film starves the camera of buffers.
    window.__startCam=()=>new Promise(go=>{const r=new MediaRecorder(cam,{mimeType:'video/mp4;codecs=avc1.42E01F',videoBitsPerSecond:5e6});let chain=Promise.resolve();
      r.ondataavailable=e=>{if(e.data.size)chain=chain.then(()=>new Promise(ok=>{const f=new FileReader();f.onload=()=>{say('cam',[1,f.result.split(',')[1]]);ok()};f.readAsDataURL(e.data)}))};
      r.onstart=()=>{say('camstart',1);go()};r.start(2000);window.__stopCam=()=>new Promise(ok=>{r.onstop=()=>setTimeout(()=>chain.then(ok),200);r.stop()})})})();0`);
  fog().webContents.on('console-message', (e) => { if (e.message.startsWith('@@')) { const [k, v] = JSON.parse(e.message.slice(2)); log(k, v); } });
  await js(`window.__lv=0;overlay.onLevel(v=>{window.__lv=v});overlay.onWipe(v=>console.log('@@'+JSON.stringify(['wipe',v])));setInterval(()=>console.log('@@'+JSON.stringify(['level',+window.__lv.toFixed(3)])),100);0`, fog());
  win.webContents.on('did-finish-load', () => log('reloaded', 1));
  const level = () => js('window.__lv', fog()); const section = () => js('document.querySelector("main section:not([hidden])").id');
  const notice = () => js('document.getElementById("notice").textContent');
  const stop = async (why) => { log('stopped', why); await card('沒有成功', [why, '關掉這個視窗，把這句話告訴 Claude 就好。'], '關閉'); app.exit(1); };

  // 1. start the app for real
  await card('錄製：約 14 分鐘，一次做完', ['會開鏡頭。錄下來的東西只存在這台 Mac 的 Presage/app/private，不會上傳，也不會放進公開程式碼。', '影片裡只會出現你的臉部網格點，不會出現你的真實畫面。', '坐在平常用電腦的位置，燈開在臉的前面，開喇叭。手機先放旁邊。', '先把 Ollama、Chrome 和其他大程式關掉：這台 Mac 記憶體小，SDK 跟不上會中斷。想停隨時按 ⌘Q。'], '開始，並開啟鏡頭');
  await js('document.getElementById("' + (process.env.FILM_ONLY && !process.env.BLINKFOG_CAMERA ? 'demo' : 'agree') + '").click()'); await cue('正在準備鏡頭和訊號，請等一下');
  const t0 = Date.now();
  while (Date.now() - t0 < 90000) { if (await section() === 'welcome' && await notice()) return stop(await notice()); if (await section() === 'warm' && !(await notice())) break; await sleep(200); }
  if (await section() !== 'warm' || await notice()) return stop(`等了 90 秒訊號還沒好：${await notice()}`);

  const alive = async () => { if (!['run', 'warm'].includes(await section())) await stop(await notice() || 'app 中途停了'); };
  if (!process.env.SKIP_FILM) {
  // 2. film
  const rec = hide(new BrowserWindow({ width: 640, height: 400, show: false, webPreferences: prefs })); await rec.loadFile(path.join(__dirname, 'recorder.html'));
  ipcMain.handle('film:chunk', (_e, b) => fs.appendFileSync(path.join(dir, 'film.mp4'), Buffer.from(b)));
  const s = 1920 / W; const [cw, ch] = win.getContentSize(); const b = win.getBounds(); const d = 2;
  // Capturing a see-through window loses its transparency, so film a twin of the fog on black and add it as light.
  const twin = hide(new BrowserWindow({ width: W * 0.75, height: H * 0.75, useContentSize: true, show: false, frame: false, backgroundColor: '#000000', webPreferences: { preload: path.join(app.getAppPath(), 'src/overlay-preload.js'), contextIsolation: true, backgroundThrottling: false } }));
  await twin.loadFile(path.join(app.getAppPath(), 'src/renderer/overlay.html')); await twin.webContents.insertCSS('html,body{background:#000!important}'); alsoTell(twin);
  const targets = [win, twin]; // the page being read never changes, so one picture of it is enough
  const still = (await stage.webContents.capturePage()).toDataURL(); ses.setDisplayMediaRequestHandler((_r, ok) => ok({ video: targets.shift().webContents.mainFrame }));
  await cue('照平常的樣子讀左邊的程式碼，自然眨眼（app 正在學你的節奏）');
  const started = await js(`begin(${JSON.stringify([
    { still, x: 0, y: 0, w: W * s, h: H * s },
    { x: (b.x - bounds.x) * s, y: (b.y - bounds.y) * s, w: cw * s, h: ch * s, cw: cw * d, ch: ch * d, frame: true },
    { x: 0, y: 0, w: W * s, h: H * s, cw: W * 1.5, ch: H * 1.5, fog: true }])})`, rec); log('film', started);
  while (await section() === 'warm') await sleep(200);
  if (await section() !== 'run') return stop(await notice());
  const stare = async (to, hold = 900) => { const t = Date.now(); while (Date.now() - t < 26000 && await level() < to) await sleep(50); await sleep(hold); };
  for (let i = 1; i <= 3; i++) {
    await alive();
    await cue(`第 ${i}／3 次：讀程式碼，忍住不眨眼，讓霧變濃。聽到「嗶」眨一下`); await stare(0.97); await beep(); await sleep(3500);
  }
  await cue('再忍住一次不眨眼，聽到「嗶」把頭轉去看旁邊，別看螢幕'); await stare(0.6, 0); await beep(); await sleep(6000); await beep(1320);
  await cue('看螢幕，隨便講話講 12 秒（講什麼都可以，聲音不會錄）'); await sleep(12000);
  await cue('安靜，照平常讀程式碼、自然眨眼 20 秒'); await sleep(20000);
  await alive(); log('filmend', await js('finish()', rec)); rec.destroy(); twin.destroy();
  if (process.env.FILM_ONLY) return app.exit(0);

  }
  while (await section() === 'warm') await sleep(100);
  await alive();

  // 3. a fresh clip to check the detector against, with the fog paused
  await js('document.getElementById("pause").click()'); await js('window.__startCam()');
  for (const [act, title, lines, sec] of [
    ['read', '正常看下面這段文字，照平常眨眼', [READ], 30], ['beep', '聽到「嗶」就眨一下眼，共 10 次', [], 31],
    ['down', '低頭看鍵盤，不要閉眼', [], 6], ['up', '抬頭看螢幕', [], 4], ['down', '低頭看鍵盤，不要閉眼', [], 6], ['up', '抬頭看螢幕', [], 4],
    ['close', '閉上眼睛，聽到聲音再張開', [], 3], ['open', '張開眼睛', [], 4], ['aloud', '把這段文字唸出聲音', [READ], 15]]) {
    log('phase', act); await card(title, lines, null); if (act === 'open') await beep(1320);
    if (act === 'beep') { await sleep(1500 / K); for (let i = 0; i < 10; i++) { await beep(); await sleep(2900 / K); } } else await sleep(sec * 1000 / K);
  }
  log('phase', 'end'); await js('window.__stopCam()'); await js('document.getElementById("stop").click()'); await sleep(1500);

  // 4. fog off, on, on, off
  await card('最後一段：8 分鐘，做你平常的事', ['請讀東西（網頁、小說、漫畫都可以），8 分鐘都做同一件事。', '畫面有時候會起霧，有時候不會，照平常眨眼就好，不用特別配合。', '準備好要讀的東西再按。臉要在鏡頭裡。'], '開始 8 分鐘');
  stage.hide(); cueWin.hide(); win.setAlwaysOnTop(false); const doneLine = new Promise((r) => { win.webContents.on('console-message', (e) => { if (e.message.startsWith('@@["done",{"test":true')) r(); }); });
  await js('document.getElementById("selftest").click()'); await doneLine; await sleep(800);
  fs.writeFileSync(path.join(dir, 'result.png'), (await win.webContents.capturePage()).toPNG());
  log('complete', await js('document.querySelector("main section:not([hidden])").innerText')); console.log('saved in', dir);
  if (TRIAL) return app.exit(0);
  cueWin.show(); await card('全部錄完了，謝謝', ['回去跟 Claude 說「錄好了」就可以。'], '關閉'); app.exit(0);
}
