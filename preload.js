'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const on = (channel, callback) => {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld('api', {
  windowAction: (action) => ipcRenderer.invoke('window:action', action),
  importLegacy: () => ipcRenderer.invoke('profile:import'),
  favorite: (id) => ipcRenderer.invoke('servers:star', id),
  bootstrap: () => ipcRenderer.invoke('app:bootstrap'),
  addServers: (text) => ipcRenderer.invoke('servers:add', text),
  addSubscription: (payload) => ipcRenderer.invoke('sub:add', payload),
  refreshSubscription: (id) => ipcRenderer.invoke('sub:refresh', id),
  removeSubscription: (id) => ipcRenderer.invoke('sub:remove', id),
  removeServer: (id) => ipcRenderer.invoke('servers:remove', id),
  selectServer: (id) => ipcRenderer.invoke('servers:select', id),
  pingServer: (id) => ipcRenderer.invoke('ping:server', id),
  pingAll: () => ipcRenderer.invoke('ping:all'),
  pingSubscription: (id) => ipcRenderer.invoke('ping:subscription', id),
  updateSettings: (patch) => ipcRenderer.invoke('settings:set', patch),
  resetSettings: () => ipcRenderer.invoke('settings:reset'),
  regenerateHwid: () => ipcRenderer.invoke('hwid:regen'),
  getInfo: () => ipcRenderer.invoke('app:info'),
  openDataFolder: () => ipcRenderer.invoke('app:open-data'),
  installCore: () => ipcRenderer.invoke('core:install'),
  selectCore: () => ipcRenderer.invoke('core:select'),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  writeClipboard: (text) => ipcRenderer.invoke('clipboard:write', text),
  connect: () => ipcRenderer.invoke('vpn:connect'),
  disconnect: () => ipcRenderer.invoke('vpn:disconnect'),
  onState: (callback) => on('vpn:state', callback),
  onTraffic: (callback) => on('vpn:traffic', callback),
  onLog: (callback) => on('vpn:log', callback)
});
