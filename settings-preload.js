/**
 * Preload for the settings modal window.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('settingsAPI', {
  getApiKey: () => ipcRenderer.invoke('api-key:get'),
  saveApiKey: (key) => ipcRenderer.invoke('api-key:set', key),
  clearApiKey: () => ipcRenderer.invoke('api-key:clear'),
  close: () => ipcRenderer.invoke('settings:close'),
  openExternal: (url) => ipcRenderer.invoke('settings:open-external', url),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (partial) => ipcRenderer.invoke('settings:set', partial),
  onSettingsUpdated: (callback) => {
    const handler = (_evt, settings) => callback(settings);
    ipcRenderer.on('settings-updated', handler);
    return () => ipcRenderer.removeListener('settings-updated', handler);
  },

  // Userscript manager
  listScripts: () => ipcRenderer.invoke('scripts:list'),
  saveScript: (filename, content) =>
    ipcRenderer.invoke('scripts:save', { filename, content }),
  deleteScript: (filename) => ipcRenderer.invoke('scripts:delete', { filename }),
  readScript: (filename) => ipcRenderer.invoke('scripts:read', { filename }),
});
