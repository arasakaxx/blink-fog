'use strict';
const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, session, ipcMain, systemPreferences, safeStorage, screen, globalShortcut, shell, Menu } = require('electron');

const DEMO = process.argv.includes('--demo');
const KEY_URL = 'https://physiology.presagetech.com/auth/register';
// Development only: a recorded clip can stand in for the camera.
if (process.env.BLINKFOG_CAMERA) {
  app.commandLine.appendSwitch('use-fake-device-for-media-stream');
  app.commandLine.appendSwitch('use-file-for-fake-video-capture', path.resolve(process.env.BLINKFOG_CAMERA));
}
let win = null;
let fogs = [];

// --- API key: encrypted with the system keychain, or read from .env / the environment ---
const keyFile = () => path.join(app.getPath('userData'), 'key.bin');
function readKey() {
  try { return safeStorage.decryptString(fs.readFileSync(keyFile())); } catch { /* none saved */ }
  if (process.env.SMARTSPECTRA_API_KEY) return process.env.SMARTSPECTRA_API_KEY.trim();
  try { return (fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').match(/^SMARTSPECTRA_API_KEY=(.+)$/m) || [])[1]?.trim() || ''; } catch { return ''; }
}
ipcMain.handle('key:get', readKey);
ipcMain.handle('key:set', (_e, k) => {
  if (!safeStorage.isEncryptionAvailable()) return false;
  fs.writeFileSync(keyFile(), safeStorage.encryptString(String(k).trim()), { mode: 0o600 });
  return true;
});
ipcMain.handle('key:forget', () => { fs.rmSync(keyFile(), { force: true }); return !readKey(); }); // false: one is still set outside the app
ipcMain.handle('key:open', () => shell.openExternal(KEY_URL));

ipcMain.handle('camera:ask', async () => (process.platform === 'darwin' && !process.env.BLINKFOG_CAMERA ? systemPreferences.askForMediaAccess('camera') : true));
ipcMain.handle('demo:data', () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'demo', 'session.json'), 'utf8')));
ipcMain.handle('app:mode', () => (DEMO ? 'demo' : 'live'));

// --- The fog: one see-through window per screen that never takes a click ---
function openFog({ bounds }) {
  const fog = new BrowserWindow({
    ...bounds, transparent: true, frame: false, hasShadow: false, resizable: false, movable: false, focusable: false, show: false,
    skipTaskbar: true, enableLargerThanScreen: true, title: 'Blink Fog overlay',
    webPreferences: { preload: path.join(__dirname, 'overlay-preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  fog.setIgnoreMouseEvents(true);
  fog.setAlwaysOnTop(true, 'screen-saver');
  fog.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  fog.loadFile(path.join(__dirname, 'renderer', 'overlay.html'));
  fog.once('ready-to-show', () => { fog.setBounds(bounds); fog.showInactive(); });
  fog.on('closed', () => { fogs = fogs.filter((f) => f !== fog); });
  fogs.push(fog);
}
let layout = ''; const twins = []; // twins: extra fog windows the filming tool asks for
function openFogs() {
  const now = JSON.stringify(screen.getAllDisplays().map((d) => d.bounds));
  if (now === layout) return; // macOS also reports changes that move nothing, such as the Dock hiding
  layout = now; for (const f of fogs) f.destroy(); fogs = []; screen.getAllDisplays().forEach(openFog);
}
const tellFogs = (channel, level) => { for (const f of [...fogs, ...twins]) if (!f.isDestroyed()) f.webContents.send(channel, Number(level) || 0); };
ipcMain.on('fog:level', (_e, level) => tellFogs('fog:level', level));
ipcMain.on('fog:wipe', (_e, level) => tellFogs('fog:wipe', level));

function openControl() {
  const { workArea } = screen.getPrimaryDisplay();
  win = new BrowserWindow({
    width: 460, height: 720, x: workArea.x + workArea.width - 484, y: workArea.y + 24, minWidth: 420, minHeight: 600,
    title: 'Blink Fog', backgroundColor: '#dfe7e8',
    webPreferences: { preload: require.resolve('@smartspectra/node-sdk/preload'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  if (!DEMO) require('@smartspectra/node-sdk/main').bindSmartSpectraIpc(win); // demo never loads the SDK
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'), process.env.BLINKFOG_SPEED ? { search: `speed=${process.env.BLINKFOG_SPEED}` } : {});
  win.on('closed', () => app.quit());
}

app.whenReady().then(() => {
  // No Reload item: reloading the page would cut it off from the SDK in the middle of a session.
  Menu.setApplicationMenu(Menu.buildFromTemplate([...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []), { role: 'editMenu' }, { role: 'windowMenu' }]));
  // Camera only, and only for our own page.
  session.defaultSession.setPermissionRequestHandler((wc, permission, done, details) => {
    const t = details?.mediaTypes || [];
    done(permission === 'media' && t.length === 1 && t[0] === 'video' && wc.getURL().startsWith('file://'));
  });
  session.defaultSession.registerPreloadScript({ type: 'frame', filePath: path.join(__dirname, 'preload.js') });
  openFogs();
  for (const change of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(change, openFogs);
  openControl();
  globalShortcut.register('CommandOrControl+Shift+B', () => win?.webContents.send('pause:toggle'));
  if (process.env.BLINKFOG_TEST) require(path.resolve(process.env.BLINKFOG_TEST))({ app, win, fog: () => fogs[0], alsoTell: (w) => twins.push(w) });
});
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => globalShortcut.unregisterAll());
