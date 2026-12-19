const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('blinkfog', {
  mode: () => ipcRenderer.invoke('app:mode'),
  getKey: () => ipcRenderer.invoke('key:get'),
  setKey: (k) => ipcRenderer.invoke('key:set', k),
  forgetKey: () => ipcRenderer.invoke('key:forget'),
  openKeyPage: () => ipcRenderer.invoke('key:open'),
  askCamera: () => ipcRenderer.invoke('camera:ask'),
  demoData: () => ipcRenderer.invoke('demo:data'),
  fog: (level) => ipcRenderer.send('fog:level', level),
  wipe: (level) => ipcRenderer.send('fog:wipe', level),
  onPause: (fn) => ipcRenderer.on('pause:toggle', () => fn()),
});
