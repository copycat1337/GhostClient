/**
 * Tampermonkey / Greasemonkey API polyfill for the Torn War Panel userscript runner.
 *
 * Injected into the Torn browser view BEFORE any user scripts run, so every
 * script that declares `@grant GM_xmlhttpRequest`, `@grant GM_setValue`, etc.
 * in its metadata block will find those globals available.
 *
 * Coverage:
 *   GM_xmlhttpRequest     - cross-origin HTTP via main process (no CORS)
 *   GM_getValue           - sync read from in-memory cache (pre-loaded at boot)
 *   GM_setValue           - sync write to cache + async persist to disk
 *   GM_deleteValue        - sync delete from cache + async persist
 *   GM_listValues         - sync list of cached keys
 *   GM_addStyle           - inject <style> into the page
 *   GM_setClipboard       - write to OS clipboard via main process
 *   GM_openInTab          - open URL in torn view (if torn.com) or OS browser
 *   GM_registerMenuCommand - no-op (we have no script menu yet)
 *   GM_unregisterMenuCommand - no-op
 *   GM_notification       - uses the page's Notification API
 *   GM_info               - script handler metadata
 *   unsafeWindow          - alias of window (we already run in the page's main world)
 *   GM.xmlHttpRequest     - promise-based GM 4+ variant
 *   GM.getValue / setValue / deleteValue / listValues - promise-based variants
 *
 * What's NOT supported:
 *   - @require / @resource (external script / asset includes) — scripts that
 *     depend on these must vendor the dependencies themselves.
 *   - @match / @include filtering — every script in `scripts/` runs on every
 *     torn.com page; scripts should self-guard with location checks.
 *   - Subresource integrity, sandbox isolation per script, etc.
 */
(function () {
  if (window.__gmPolyfillLoaded) return;
  window.__gmPolyfillLoaded = true;

  // --- Callbacks registry for in-flight xmlhttp requests ---
  const callbacks = {};
  let nextRequestId = 1;

  // --- GM_info ---
  window.GM_info = {
    scriptHandler: 'TornWarPanel',
    version: '1.0.0',
    script: {
      name: 'Userscript',
      version: '0.0.0',
      description: '',
      namespace: '',
    },
    scriptMetaStr: '',
  };

  // --- unsafeWindow: we already run in the page's main world ---
  window.unsafeWindow = window;

  // =====================================================
  // GM_xmlhttpRequest
  // =====================================================
  window.GM_xmlhttpRequest = function (details) {
    if (!details || !details.url) {
      throw new Error('GM_xmlhttpRequest: details.url is required');
    }
    const requestId = String(nextRequestId++);
    callbacks[requestId] = {
      onload: typeof details.onload === 'function' ? details.onload : null,
      onerror: typeof details.onerror === 'function' ? details.onerror : null,
      ontimeout: typeof details.ontimeout === 'function' ? details.ontimeout : null,
      onreadystatechange:
        typeof details.onreadystatechange === 'function' ? details.onreadystatechange : null,
    };
    window.__gmBridge.xmlhttpRequest(requestId, {
      method: details.method || 'GET',
      url: details.url,
      headers: details.headers || {},
      data: details.data,
      timeout: details.timeout || 30000,
      responseType: details.responseType || 'text',
    });
    return {
      abort: function () {
        window.__gmBridge.xmlhttpAbort(requestId);
      },
    };
  };

  // Listen for events from main process and dispatch to script callbacks.
  window.__gmBridge.onXmlhttpEvent(function (event) {
    const cbs = callbacks[event.requestId];
    if (!cbs) return;

    if (event.type === 'readystatechange') {
      if (cbs.onreadystatechange) cbs.onreadystatechange(event.response);
    } else if (event.type === 'load') {
      if (cbs.onreadystatechange) cbs.onreadystatechange(event.response);
      if (cbs.onload) cbs.onload(event.response);
      delete callbacks[event.requestId];
    } else if (event.type === 'error') {
      if (cbs.onerror)
        cbs.onerror(event.error || { error: 'Request failed', readyState: 4 });
      delete callbacks[event.requestId];
    } else if (event.type === 'timeout') {
      if (cbs.ontimeout) cbs.ontimeout();
      delete callbacks[event.requestId];
    }
  });

  // =====================================================
  // GM_getValue / GM_setValue / GM_deleteValue / GM_listValues
  // Synchronous via cache pre-populated by main process at injection time.
  // =====================================================
  const valueCache = window.__gmStoredValues || {};

  window.GM_getValue = function (key, defaultValue) {
    if (Object.prototype.hasOwnProperty.call(valueCache, key)) return valueCache[key];
    return defaultValue;
  };
  window.GM_setValue = function (key, value) {
    try {
      valueCache[key] = value;
      window.__gmBridge.setValue(key, value);
    } catch (e) {
      console.error('[GM_polyfill] GM_setValue failed:', e);
    }
  };
  window.GM_deleteValue = function (key) {
    delete valueCache[key];
    window.__gmBridge.deleteValue(key);
  };
  window.GM_listValues = function () {
    return Object.keys(valueCache);
  };

  // =====================================================
  // GM_addStyle
  // =====================================================
  window.GM_addStyle = function (css) {
    try {
      const style = document.createElement('style');
      style.textContent = String(css);
      (document.head || document.documentElement).appendChild(style);
      return style;
    } catch (e) {
      console.error('[GM_polyfill] GM_addStyle failed:', e);
      return null;
    }
  };

  // =====================================================
  // GM_setClipboard
  // =====================================================
  window.GM_setClipboard = function (text, type) {
    window.__gmBridge.setClipboard(String(text == null ? '' : text));
  };

  // =====================================================
  // GM_openInTab
  // =====================================================
  window.GM_openInTab = function (url, options) {
    const active = !(options && options.active === false);
    window.__gmBridge.openInTab(url, active);
    return { closed: false, close: function () {} };
  };

  // =====================================================
  // GM_registerMenuCommand / GM_unregisterMenuCommand
  // No visible UI; we accept the registration so scripts don't crash.
  // =====================================================
  const menuCommands = {};
  window.GM_registerMenuCommand = function (name, callback, accessKey) {
    const id = String(nextRequestId++);
    menuCommands[id] = { name: name, callback: callback, accessKey: accessKey };
    window.__gmBridge.registerMenuCommand(name);
    return id;
  };
  window.GM_unregisterMenuCommand = function (id) {
    delete menuCommands[id];
  };

  // =====================================================
  // GM_notification
  // =====================================================
  window.GM_notification = function (details, ondone) {
    if (typeof details === 'string') {
      details = { title: 'Notification', text: details };
    }
    try {
      if ('Notification' in window) {
        if (Notification.permission === 'granted') {
          new Notification(details.title || 'Notification', {
            body: details.text || '',
            image: details.image,
          });
        } else if (Notification.permission !== 'denied') {
          Notification.requestPermission().then(function (p) {
            if (p === 'granted') {
              new Notification(details.title || 'Notification', {
                body: details.text || '',
              });
            }
          });
        }
      }
    } catch (e) {
      // Silently ignore — Notification API may be restricted.
    }
    if (typeof ondone === 'function') ondone();
  };

  // =====================================================
  // Promise-based GM 4+ variants: GM.xmlHttpRequest, GM.getValue, etc.
  // =====================================================
  if (!window.GM) window.GM = {};
  window.GM.xmlHttpRequest = function (details) {
    return new Promise(function (resolve, reject) {
      const wrapped = Object.assign({}, details, {
        onload: function (r) {
          resolve(r);
          if (typeof details.onload === 'function') details.onload(r);
        },
        onerror: function (e) {
          reject(e);
          if (typeof details.onerror === 'function') details.onerror(e);
        },
        ontimeout: function () {
          reject(new Error('GM.xmlHttpRequest timeout'));
          if (typeof details.ontimeout === 'function') details.ontimeout();
        },
        onreadystatechange: function (r) {
          if (typeof details.onreadystatechange === 'function')
            details.onreadystatechange(r);
        },
      });
      window.GM_xmlhttpRequest(wrapped);
    });
  };
  window.GM.getValue = function (key, defaultValue) {
    return Promise.resolve(window.GM_getValue(key, defaultValue));
  };
  window.GM.setValue = function (key, value) {
    window.GM_setValue(key, value);
    return Promise.resolve();
  };
  window.GM.deleteValue = function (key) {
    window.GM_deleteValue(key);
    return Promise.resolve();
  };
  window.GM.listValues = function () {
    return Promise.resolve(window.GM_listValues());
  };
  window.GM.addStyle = function (css) {
    return Promise.resolve(window.GM_addStyle(css));
  };
  window.GM.setClipboard = function (text, type) {
    window.GM_setClipboard(text, type);
    return Promise.resolve();
  };
  window.GM.openInTab = function (url, options) {
    window.GM_openInTab(url, options);
    return Promise.resolve();
  };
  window.GM.registerMenuCommand = function (name, callback, accessKey) {
    return Promise.resolve(window.GM_registerMenuCommand(name, callback, accessKey));
  };
  window.GM.notification = function (details, ondone) {
    return new Promise(function (resolve) {
      window.GM_notification(details, function () {
        if (typeof ondone === 'function') ondone();
        resolve();
      });
    });
  };
  window.GM.info = window.GM_info;

  console.log(
    '[GM Polyfill] Tampermonkey/Greasemonkey APIs ready. Handler:',
    GM_info.scriptHandler,
    GM_info.version,
  );
})();
