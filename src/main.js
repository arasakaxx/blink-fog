'use strict';
const path = require('path');
const fs = require('fs');
const { app, BrowserWindow, session, ipcMain, systemPreferences, safeStorage, screen, globalShortcut, shell } = require('electron');

const DEMO = process.argv.includes('--demo');
const KEY_URL = 'https://physiology.presagetech.com/auth/register';
let win = null;
let fog = null;

// --- API key: encrypted with the system keychain, or read from .env / the environment ---
const keyFile = () => path.join(app.getPath('userData'), 'key.bin');
function readKey() {
  if (process.env.SMARTSPECTRA_API_KEY) return process.env.SMARTSPECTRA_API_KEY.trim();
  try { return safeStorage.decryptString(fs.readFileSync(keyFile())); } catch { /* none saved */ }
  try { return (fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').match(/^SMARTSPECTRA_API_KEY=(.+)$/m) || [])[1]?.trim() || ''; } catch { return ''; }
}
ipcMain.handle('key:get', readKey);
ipcMain.handle('key:set', (_e, k) => {
  if (!safeStorage.isEncryptionAvailable()) return false;
  fs.writeFileSync(keyFile(), safeStorage.encryptString(String(k).trim()), { mode: 0o600 });
  return true;
});
ipcMain.handle('key:forget', () => { fs.rmSync(keyFile(), { force: true }); return true; });
ipcMain.handle('key:open', () => shell.openExternal(KEY_URL));

ipcMain.handle('camera:ask', async () => (process.platform === 'darwin' ? systemPreferences.askForMediaAccess('camera') : true));
ipcMain.handle('demo:data', () => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'demo', 'session.json'), 'utf8')));
ipcMain.handle('app:mode', () => (DEMO ? 'demo' : 'live'));

// --- The fog: a see-through window over the whole screen that never takes a click ---
function openFog() {
  const { bounds } = screen.getPrimaryDisplay();
  fog = new BrowserWindow({
    ...bounds, transparent: true, frame: false, hasShadow: false, resizable: false, movable: false, focusable: false, show: false,
    skipTaskbar: true, enableLargerThanScreen: true, title: 'Blink Fog overlay',
    webPreferences: { preload: path.join(__dirname, 'overlay-preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  fog.setIgnoreMouseEvents(true);
  fog.setAlwaysOnTop(true, 'screen-saver');
  fog.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
  fog.loadFile(path.join(__dirname, 'renderer', 'overlay.html'));
  fog.once('ready-to-show', () => { fog.setBounds(bounds); fog.showInactive(); });
  fog.on('closed', () => { fog = null; });
}
ipcMain.on('fog:level', (_e, level) => fog?.webContents.send('fog:level', Number(level) || 0));
ipcMain.on('fog:wipe', (_e, level) => fog?.webContents.send('fog:wipe', Number(level) || 0));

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
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.on('closed', () => app.quit());
}

app.whenReady().then(() => {
  // Camera only, and only for our own page.
  session.defaultSession.setPermissionRequestHandler((wc, permission, done, details) => {
    const t = details?.mediaTypes || [];
    done(permission === 'media' && t.length === 1 && t[0] === 'video' && wc.getURL().startsWith('file://'));
  });
  session.defaultSession.registerPreloadScript({ type: 'frame', filePath: path.join(__dirname, 'preload.js') });
  openFog();
  openControl();
  globalShortcut.register('CommandOrControl+Shift+B', () => win?.webContents.send('pause:toggle'));
  if (process.env.BLINKFOG_TEST) require(path.resolve(process.env.BLINKFOG_TEST))({ app, win, fog: () => fog });
});
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => globalShortcut.unregisterAll());
