/**
 * Preload for the Dashboard HQ window.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dashAPI', {
  getData: () => ipcRenderer.invoke('dashboard:getData'),
  openTornUrl: (url) => ipcRenderer.invoke('panel:open-torn', url),
  openExternal: (url) => ipcRenderer.invoke('settings:open-external', url),
});
