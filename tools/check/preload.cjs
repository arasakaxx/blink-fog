const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('check', {
  getKey: () => ipcRenderer.invoke('key:get'),
  setKey: (k) => ipcRenderer.invoke('key:set', k),
  open: (mode) => ipcRenderer.invoke('rec:open', mode),
  video: (ext, buf) => ipcRenderer.invoke('rec:video', ext, buf),
  log: (text) => ipcRenderer.invoke('rec:log', text),
});
