/**
 * Preload for the war panel (top WebContentsView).
 * Exposes a small, safe bridge to the main process via contextBridge.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tornAPI', {
  getApiKey: () => ipcRenderer.invoke('api-key:get'),
  setApiKey: (key) => ipcRenderer.invoke('api-key:set', key),
  clearApiKey: () => ipcRenderer.invoke('api-key:clear'),
  refreshNow: () => ipcRenderer.invoke('panel:refresh-now'),
  openSettings: () => ipcRenderer.invoke('panel:open-settings'),
  openTornUrl: (url) => ipcRenderer.invoke('panel:open-torn', url),
  focusTorn: () => ipcRenderer.invoke('panel:focus-torn'),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (partial) => ipcRenderer.invoke('settings:set', partial),

  onDataUpdate: (callback) => {
    const handler = (_evt, payload) => callback(payload);
    ipcRenderer.on('war-data-update', handler);
    return () => ipcRenderer.removeListener('war-data-update', handler);
  },
  onSettingsUpdated: (callback) => {
    const handler = (_evt, settings) => callback(settings);
    ipcRenderer.on('settings-updated', handler);
    return () => ipcRenderer.removeListener('settings-updated', handler);
  },
  onChainAlarm: (callback) => {
    const handler = (_evt, payload) => callback(payload);
    ipcRenderer.on('chain-alarm', handler);
    return () => ipcRenderer.removeListener('chain-alarm', handler);
  },
});
