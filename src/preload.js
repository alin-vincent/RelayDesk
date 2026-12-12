const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('relay', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings) => ipcRenderer.invoke('settings:save', settings),
  testConnections: (settings) => ipcRenderer.invoke('connection:test', settings),
  start: (payload) => ipcRenderer.invoke('run:start', payload),
  cancel: (id) => ipcRenderer.invoke('run:cancel', id),
  chooseDirectory: () => ipcRenderer.invoke('directory:choose'),
  desktopSnapshot: () => ipcRenderer.invoke('desktop:snapshot'),
  desktopArm: (armed) => ipcRenderer.invoke('desktop:arm', armed),
  desktopAction: (action) => ipcRenderer.invoke('desktop:action', action),
  onCursor: (callback) => { const listener = (_, point) => callback(point); ipcRenderer.on('desktop:cursor', listener); return () => ipcRenderer.removeListener('desktop:cursor', listener); },
  onEvent: (callback) => { const listener = (_, event) => callback(event); ipcRenderer.on('run:event', listener); return () => ipcRenderer.removeListener('run:event', listener); }
});
