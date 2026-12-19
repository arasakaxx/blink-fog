const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('overlay', {
  onLevel: (fn) => ipcRenderer.on('fog:level', (_e, v) => fn(v)),
  onWipe: (fn) => ipcRenderer.on('fog:wipe', (_e, v) => fn(v)),
});
