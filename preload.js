/**
 * Preload for the war panel (top WebContentsView).
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tornAPI', {
  getApiKey: () => ipcRenderer.invoke('api-key:get'),
  setApiKey: (key) => ipcRenderer.invoke('api-key:set', key),
  clearApiKey: () => ipcRenderer.invoke('api-key:clear'),
  refreshNow: () => ipcRenderer.invoke('panel:refresh-now'),
  openSettings: () => ipcRenderer.invoke('panel:open-settings'),
  openDashboard: () => ipcRenderer.invoke('panel:open-dashboard'),
  openTornUrl: (url) => ipcRenderer.invoke('panel:open-torn', url),
  openExternal: (url) => ipcRenderer.invoke('panel:open-external', url),
  focusTorn: () => ipcRenderer.invoke('panel:focus-torn'),

  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (partial) => ipcRenderer.invoke('settings:set', partial),

  // Tab management
  listTabs: () => ipcRenderer.invoke('tabs:list'),
  createTab: (url) => ipcRenderer.invoke('tabs:create', { url }),
  closeTab: (id) => ipcRenderer.invoke('tabs:close', { id }),
  activateTab: (id) => ipcRenderer.invoke('tabs:activate', { id }),
  toggleSplit: () => ipcRenderer.invoke('tabs:toggle-split'),
  navigateTab: (url) => ipcRenderer.invoke('tabs:navigate', { url }),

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
  onTabsUpdated: (callback) => {
    const handler = (_evt, payload) => callback(payload);
    ipcRenderer.on('tabs-updated', handler);
    return () => ipcRenderer.removeListener('tabs-updated', handler);
  },
  onActiveTabUrl: (callback) => {
    const handler = (_evt, payload) => callback(payload);
    ipcRenderer.on('active-tab-url', handler);
    return () => ipcRenderer.removeListener('active-tab-url', handler);
  },
});
