'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('monoDesktop', {
  onUpdate: (callback) => ipcRenderer.on('update', (event, data) => callback(data)),
  check: () => ipcRenderer.send('update:check'),
  install: () => ipcRenderer.send('update:install'),
});
