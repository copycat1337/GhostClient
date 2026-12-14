/**
 * Preload for the embedded Torn browser view (tornView).
 *
 * This is the bridge between Tampermonkey-style userscripts running inside the
 * page's main world and the Electron main process. It exposes a `__gmBridge`
 * object via contextBridge that the GM_* polyfill (src/torn-view/gm-polyfill.js)
 * wraps into the standard GM_* API surface.
 *
 * Why this exists:
 *   Userscripts expect GM_xmlhttpRequest to bypass CORS and make cross-origin
 *   requests. The page's own fetch/XHR is CORS-restricted, so we proxy every
 *   GM_xmlhttpRequest through this bridge to the main process, which uses
 *   Node's https/http modules (no CORS restrictions).
 *
 * Why contextBridge:
 *   The tornView is created with contextIsolation:true and sandbox:true, so
 *   preload code runs in an isolated world. contextBridge is the only safe way
 *   to expose functions to the page's main world.
 */
const { contextBridge, ipcRenderer } = require('electron');

// Single callback for xmlhttp events (set by the polyfill once on boot).
let xmlhttpEventCallback = null;
ipcRenderer.on('gm:xmlhttp:event', (_evt, payload) => {
  if (xmlhttpEventCallback) xmlhttpEventCallback(payload);
});

contextBridge.exposeInMainWorld('__gmBridge', {
  // ----- GM_xmlhttpRequest bridge -----
  xmlhttpRequest: (requestId, details) =>
    ipcRenderer.invoke('gm:xmlhttpRequest', { requestId, details }),
  xmlhttpAbort: (requestId) =>
    ipcRenderer.invoke('gm:xmlhttpRequest:abort', { requestId }),
  onXmlhttpEvent: (callback) => {
    xmlhttpEventCallback = callback;
  },

  // ----- GM_getValue / GM_setValue / GM_deleteValue / GM_listValues -----
  // The polyfill reads window.__gmStoredValues (a snapshot injected at boot)
  // for synchronous access, then calls these to persist changes.
  getValue: (key) => ipcRenderer.invoke('gm:getValue', { key }),
  setValue: (key, value) => ipcRenderer.invoke('gm:setValue', { key, value }),
  deleteValue: (key) => ipcRenderer.invoke('gm:deleteValue', { key }),
  listValues: () => ipcRenderer.invoke('gm:listValues'),

  // ----- GM_setClipboard -----
  setClipboard: (text) => ipcRenderer.invoke('gm:setClipboard', { text }),

  // ----- GM_openInTab -----
  openInTab: (url, active) => ipcRenderer.invoke('gm:openInTab', { url, active }),

  // ----- GM_registerMenuCommand (no-op, we have no script menu yet) -----
  registerMenuCommand: (name) =>
    ipcRenderer.invoke('gm:registerMenuCommand', { name }),

  // ----- Zoom (used by page-enhancements.js wheel handler) -----
  zoomIn: () => ipcRenderer.invoke('torn:zoom-in'),
  zoomOut: () => ipcRenderer.invoke('torn:zoom-out'),
  zoomReset: () => ipcRenderer.invoke('torn:zoom-reset'),
  zoomBy: (delta) => ipcRenderer.invoke('torn:zoom-by', { delta }),
});
