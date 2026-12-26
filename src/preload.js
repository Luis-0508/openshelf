'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const call = (channel) => (...args) => ipcRenderer.invoke(channel, ...args);
contextBridge.exposeInMainWorld('shelf', {
  state: call('state'), refresh: call('refresh'), add: call('add'), override: call('override'), configure: call('configure'),
  setKey: call('set-key'), openBackups: call('open-backups'), openLauncher: call('open-launcher'), downloadLauncher: call('download-launcher'), openKeyPage: call('open-key-page'),
  onState: (fn) => ipcRenderer.on('state', (_e, state) => fn(state)),
});
