// Signal check tool (development only). Records the camera and the SDK's output side by side,
// into private/ which git ignores. Nothing is uploaded by this tool.
const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, session, ipcMain, systemPreferences } = require('electron');
const { bindSmartSpectraIpc } = require('@smartspectra/node-sdk/main');
const ROOT = path.join(__dirname, '..', '..');
const ENV = path.join(ROOT, '.env');
const OUT = path.join(ROOT, 'private');
fs.mkdirSync(OUT, { recursive: true });

function readKey() {
  try { return (fs.readFileSync(ENV, 'utf8').match(/^SMARTSPECTRA_API_KEY=(.+)$/m) || [])[1]?.trim() || ''; } catch { return ''; }
}
ipcMain.handle('key:get', () => readKey());
ipcMain.handle('key:set', (_e, k) => {
  fs.writeFileSync(ENV, `SMARTSPECTRA_API_KEY=${String(k).trim()}\n`, { mode: 0o600 });
  return true;
});
let base = null;
ipcMain.handle('rec:open', (_e, mode) => {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  base = path.join(OUT, `${String(mode).replace(/\W/g, '')}-${stamp}`);
  return path.basename(base);
});
ipcMain.handle('rec:video', (_e, ext, buf) => fs.appendFileSync(`${base}.${ext === 'mp4' ? 'mp4' : 'webm'}`, Buffer.from(buf)));
ipcMain.handle('rec:log', (_e, text) => fs.appendFileSync(`${base}.jsonl`, text));

if (process.env.DRY) { app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); }
app.whenReady().then(async () => {
  if (process.platform === 'darwin' && !process.env.DRY) await systemPreferences.askForMediaAccess('camera').catch(() => {});
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, d) => {
    const t = d?.mediaTypes || [];
    cb(perm === 'media' && t.length === 1 && t[0] === 'video' && wc.getURL().startsWith('file://'));
  });
  session.defaultSession.registerPreloadScript({ type: 'frame', filePath: path.join(__dirname, 'preload.cjs') });
  const win = new BrowserWindow({
    width: 1180, height: 800, backgroundColor: '#f6f3ec', title: '訊號檢查',
    webPreferences: { preload: require.resolve('@smartspectra/node-sdk/preload'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  bindSmartSpectraIpc(win);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  if (process.env.SHOT) {
    win.webContents.once('did-finish-load', () => setTimeout(async () => {
      fs.writeFileSync(process.env.SHOT, (await win.webContents.capturePage()).toPNG()); app.quit();
    }, 1200));
  }
  win.loadFile(path.join(__dirname, 'index.html'), process.env.DRY ? { search: 'dry' } : {});
  if (process.env.DRY) setTimeout(() => app.quit(), 112000);
});
app.on('window-all-closed', () => app.quit());
