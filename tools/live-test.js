// Runs the real app and the real SDK, with a recorded clip standing in for the camera, and times it.
//   tools/make-test-camera.sh clip.mp4 private/cam-marked.mjpeg      (burns the frame number into the picture)
//   BLINKFOG_CAMERA=private/cam-marked.mjpeg BLINKFOG_TEST=tools/live-test.js electron .
// Reads the burned-in number from the same camera stream the SDK gets, so every blink the app
// reports can be matched with the exact picture it came from. Windows stay invisible.
const fs = require('fs');
module.exports = async ({ app, win, fog }) => {
  const secs = Number(process.env.SECS || 250); const out = process.env.OUT || 'private/live-test.json';
  win.setOpacity(0); fog().setOpacity(0);
  const js = (c, w = win) => w.webContents.executeJavaScript(c); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const errors = []; for (const w of [win, fog()]) w.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning') errors.push(e.message); });
  await sleep(1500);
  await js(`window.__frames=[];window.__blinks=[];addEventListener('blinkfog:blink',e=>__blinks.push({at:Date.now(),ms:e.detail.ms,rest:!!e.detail.rest}));
    const gum=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia=async(c)=>{const s=await gum(c);const v=document.createElement('video');v.muted=true;v.srcObject=s.clone();v.play();
      const k=document.createElement('canvas');k.width=480;k.height=40;const g=k.getContext('2d',{willReadFrequently:true});
      const step=()=>{const at=Date.now();g.drawImage(v,0,0,480,40,0,0,480,40);const d=g.getImageData(0,20,480,1).data;let n=0;for(let i=0;i<12;i++)if(d[(i*40+20)*4]>128)n+=1<<i;__frames.push([at,n]);v.requestVideoFrameCallback(step)};v.requestVideoFrameCallback(step);return s;};0`);
  await js(`window.__wipes=[];window.__levels=[];overlay.onWipe(v=>__wipes.push([Date.now(),v]));overlay.onLevel(v=>{__levels.push([Date.now(),+v.toFixed(3)])});0`, fog());
  const began = Date.now(); await js('document.getElementById("agree").click()'); const texts = [];
  while (Date.now() - began < secs * 1000) {
    await sleep(1000);
    const t = await js('document.querySelector("main section:not([hidden])").id+" | "+document.getElementById("notice").textContent+" | "+(document.getElementById("runtext").textContent)');
    if (t !== texts.at(-1)) { texts.push(t); console.log(((Date.now() - began) / 1000).toFixed(0), t); }
    if (t.startsWith('welcome')) break;
  }
  const cpu = app.getAppMetrics().map((m) => [m.type, +m.cpu.percentCPUUsage.toFixed(1)]);
  const data = { began, frames: await js('__frames'), blinks: await js('__blinks'), wipes: await js('__wipes', fog()), levels: await js('__levels', fog()), cpu, errors };
  const { writeFileSync } = fs; writeFileSync(out, JSON.stringify(data));
  if (process.env.SHOTS) for (const [n, w] of [['live-run', win]]) writeFileSync(`out/${n}.png`, (await w.webContents.capturePage()).toPNG());
  await js('document.getElementById("stop").click()'); await sleep(1500);
  console.log('done:', await js('document.querySelector("main section:not([hidden])").innerText.replace(/\\n+/g," | ")')); console.log('cpu', JSON.stringify(cpu), 'errors', JSON.stringify(errors)); app.exit(0);
};
