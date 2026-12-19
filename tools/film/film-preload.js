const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('film', { chunk: (b) => ipcRenderer.invoke('film:chunk', b), next: () => ipcRenderer.send('film:next') });
