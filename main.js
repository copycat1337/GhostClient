const {
  app,
  BrowserWindow,
  WebContentsView,
  ipcMain,
  Notification,
  shell,
  clipboard,
  Menu,
} = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const https = require('https');
const { URL } = require('url');
const Store = require('electron-store');

const store = new Store();
// Separate store for userscript GM_getValue/GM_setValue persistence so
// userscript data doesn't collide with app settings.
const gmStore = new Store({ name: 'gm-storage' });
const isDev = process.argv.includes('--dev');

const TORN_URL = 'https://www.torn.com/';
const PANEL_HEIGHT = 145; // 100px cells + 20px ticker + 25px tab bar
const REFRESH_INTERVAL_MS = 30 * 1000;
const DEFAULT_CHAIN_ALARM_SECONDS = 60;

// ---- Multi-tab browser state ----
let tabs = []; // [{ id, view, title, url, favicon }]
let activeTabId = null;
let splitView = false;
let splitTabId = null;
let tabCounter = 0;

function nextTabId() {
  tabCounter++;
  return 'tab-' + tabCounter;
}

let settings = null;

function loadSettings() {
  settings = {
    show: {
      player: true,
      travel: true,
      faction: true,
      chain: true,
      war: true,
      news: true,
      urlBar: true,
    },
    chainAlarm: {
      enabled: true,
      secondsLeft: DEFAULT_CHAIN_ALARM_SECONDS,
      sound: true,
      visual: true,
      volume: 50,
    },
    travelAlerts: true,
  };
  const saved = store.get('settings', null);
  if (saved && typeof saved === 'object') {
    settings = {
      show: { ...settings.show, ...(saved.show || {}) },
      chainAlarm: { ...settings.chainAlarm, ...(saved.chainAlarm || {}) },
      travelAlerts:
        typeof saved.travelAlerts === 'boolean' ? saved.travelAlerts : settings.travelAlerts,
    };
    // Backward compat: rename show.onlineMembers -> show.faction
    if (saved.show && !('faction' in saved.show) && 'onlineMembers' in saved.show) {
      settings.show.faction = saved.show.onlineMembers;
      delete settings.show.onlineMembers;
    }
    if (saved.show && !('player' in saved.show)) {
      const oldAnyOn =
        saved.show.energy !== false ||
        saved.show.nerve !== false ||
        saved.show.life !== false;
      settings.show.player = oldAnyOn;
      delete settings.show.energy;
      delete settings.show.nerve;
      delete settings.show.life;
      delete settings.show.cooldown;
    }
  }
  return settings;
}

function saveSettings() {
  store.set('settings', settings);
}

let mainWindow = null;
let panelView = null;
// No separate settings/dashboard windows — they open as tabs now.

let apiKey = null;
let userFactionId = null;
let userFactionName = null;
let refreshTimer = null;
let lastChainCount = null;
let lastWarEndedNotified = false;
let chainWindowWarned = false;
let chainDiedNotified = false;
let travelInProgress = false;
let lastTravelEndedNotified = false;

const USER_SCRIPTS_DIR = app.isPackaged
  ? path.join(process.resourcesPath, 'scripts')
  : path.join(__dirname, 'scripts');
let userScripts = [];

function loadUserScripts() {
  try {
    if (!app.isPackaged) {
      fs.mkdirSync(USER_SCRIPTS_DIR, { recursive: true });
    }
    userScripts = fs
      .readdirSync(USER_SCRIPTS_DIR)
      .filter((f) => f.endsWith('.js'))
      .sort();
    console.log('[user-scripts] loaded', userScripts.length, 'from', USER_SCRIPTS_DIR);
  } catch (e) {
    console.error('[user-scripts] failed to load from', USER_SCRIPTS_DIR, ':', e.message);
    userScripts = [];
  }
}

/** Sanitize a user-supplied filename for safe storage under scripts/. */
function sanitizeScriptFilename(name) {
  let safe = String(name || '').trim().replace(/[^a-zA-Z0-9_\-\.]/g, '_');
  if (!safe) safe = 'script';
  if (!safe.endsWith('.js')) safe += '.js';
  if (safe.length > 100) safe = safe.slice(0, 96) + '.js';
  return safe;
}

/**
 * Inject the GM polyfill + every user script into the Torn view.
 *
 * Order is critical:
 *   1. Snapshot of GM_getValue storage (so GM_getValue is synchronous)
 *   2. GM polyfill (defines all GM_* globals)
 *   3. Each user script, wrapped in its own try/catch IIFE so one bad script
 *      doesn't kill the rest.
 *
 * We await each executeJavaScript call so scripts run in order.
 */
async function injectUserScripts(webContents) {
  if (!webContents || webContents.isDestroyed()) return;

  // ----- 1. Pre-loaded GM storage snapshot -----
  // Inject this as a global so GM_getValue can be truly synchronous.
  let valuesJson;
  try {
    valuesJson = JSON.stringify(gmStore.store || {});
  } catch (e) {
    valuesJson = '{}';
  }
  const valuesScript = `window.__gmStoredValues = ${valuesJson};`;

  // ----- 2. GM polyfill -----
  let polyfillCode = '';
  try {
    polyfillCode = fs.readFileSync(
      path.join(__dirname, 'src', 'torn-view', 'gm-polyfill.js'),
      'utf8',
    );
  } catch (e) {
    console.error('[gm-polyfill] could not read file:', e.message);
  }

  if (polyfillCode) {
    try {
      await webContents.executeJavaScript(valuesScript + '\n' + polyfillCode, true);
    } catch (e) {
      console.error('[gm-polyfill] injection failed:', e.message);
    }
  }

  // ----- 2b. Page enhancements (Ctrl+wheel zoom, etc.) -----
  let enhancementsCode = '';
  try {
    enhancementsCode = fs.readFileSync(
      path.join(__dirname, 'src', 'torn-view', 'page-enhancements.js'),
      'utf8',
    );
  } catch (e) {
    console.error('[page-enhancements] could not read file:', e.message);
  }
  if (enhancementsCode) {
    try {
      await webContents.executeJavaScript(enhancementsCode, true);
    } catch (e) {
      console.error('[page-enhancements] injection failed:', e.message);
    }
  }

  // ----- 3. User scripts -----
  for (const f of userScripts) {
    let code;
    try {
      code = fs.readFileSync(path.join(USER_SCRIPTS_DIR, f), 'utf8');
    } catch (e) {
      console.error(`[user-script] could not read ${f}:`, e.message);
      continue;
    }
    // Wrap in try/catch + IIFE. Scripts that use top-level `return` for
    // early-exit will work because the IIFE makes `return` valid.
    const wrapped =
      `try { (function(){\n` +
      `// ===== user-script: ${f} =====\n` +
      code +
      `\n})(); } catch (e) { console.error('[user-script:${f}]', e && e.stack || e); }`;
    try {
      await webContents.executeJavaScript(wrapped, true);
    } catch (e) {
      console.error(`[user-script] ${f} failed to execute:`, e.message);
    }
  }
}

function setupTornViewHandlers(view) {
  // Inject user scripts on page load — only on torn.com pages.
  // Non-torn pages (google.com, wiki, etc.) don't need the GM polyfill.
  view.webContents.on('did-finish-load', () => {
    const pageUrl = view.webContents.getURL();
    if (pageUrl && pageUrl.includes('torn.com')) {
      injectUserScripts(view.webContents);
    }
    // Update tab title + URL from page
    const tab = tabs.find((t) => t.view === view);
    if (tab) {
      tab.title = view.webContents.getTitle() || 'Torn';
      sendTabList();
      tab.url = pageUrl;
      if (tab.id === activeTabId) sendActiveTabUrl();
    }
  });

  // Track in-page navigation (URL changes from link clicks, redirects, etc.)
  view.webContents.on('did-navigate', (_e, url) => {
    const tab = tabs.find((t) => t.view === view);
    if (tab) {
      tab.url = url;
      sendTabList();
      if (tab.id === activeTabId) sendActiveTabUrl();
    }
  });
  view.webContents.on('did-navigate-in-page', (_e, url) => {
    const tab = tabs.find((t) => t.view === view);
    if (tab) {
      tab.url = url;
      if (tab.id === activeTabId) sendActiveTabUrl();
    }
  });

  // Open torn.com links and ALL non-auth links in this tab.
  // Only OAuth/auth URLs (accounts.google.com) open in the OS browser —
  // Google blocks OAuth in embedded webviews for security, so those MUST
  // open in the default browser. Everything else (google.com, wiki, etc.)
  // loads inside the panel so the user can browse without leaving the app.
  view.webContents.setWindowOpenHandler(({ url, disposition }) => {
    if (isAuthUrl(url)) {
      // OAuth → OS browser
      shell.openExternal(url);
      return { action: 'deny' };
    }
    // target="_blank" / window.open → new app tab (background if foreground-tab)
    if (disposition === 'new-window' || disposition === 'foreground-tab') {
      createTab({ url, activate: disposition === 'new-window' });
    } else {
      // Same-tab navigation (e.g. window.location = ...)
      view.webContents.loadURL(url);
    }
    return { action: 'deny' };
  });

  // Intercept navigations to auth URLs only (accounts.google.com).
  // All other URLs — including google.com, wiki, etc. — are allowed to
  // load inside the embedded browser.
  view.webContents.on('will-navigate', (event, url) => {
    if (isAuthUrl(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
    // Non-auth URLs: allow navigation inside the tab (do nothing)
  });

  // Catch HTTP redirects (301/302) to auth URLs.
  view.webContents.on('will-redirect', (event, url) => {
    if (isAuthUrl(url)) {
      event.preventDefault();
      shell.openExternal(url);
    }
  });

  // Context menu (Copy / Paste / Cut + link actions)
  view.webContents.on('context-menu', (_e, params) => {
    const template = [];

    if (params.linkURL) {
      template.push({
        label: 'Open link in new tab',
        click: () => {
          createTab({ url: params.linkURL, activate: false });
        },
      });
      template.push({
        label: 'Open link in new window',
        click: () => shell.openExternal(params.linkURL),
      });
      template.push({ type: 'separator' });
    }

    if (params.isEditable || params.selectionText) {
      template.push({ role: 'cut', label: 'Cut' });
      template.push({ role: 'copy', label: 'Copy' });
      template.push({ role: 'paste', label: 'Paste' });
      template.push({ type: 'separator' });
      template.push({ role: 'selectAll', label: 'Select All' });
    }

    if (template.length > 0) {
      Menu.buildFromTemplate(template).popup(mainWindow);
    }
  });

  // Zoom shortcuts
  setupZoomShortcuts(view);
}

const standardContextMenu = Menu.buildFromTemplate([
  { role: 'cut', label: 'Cut' },
  { role: 'copy', label: 'Copy' },
  { role: 'paste', label: 'Paste' },
  { type: 'separator' },
  { role: 'selectAll', label: 'Select All' },
]);

function createTab(options) {
  const opts = typeof options === 'string' ? { url: options } : (options || {});
  const tabType = opts.type || 'browser';
  const id = nextTabId();
  const prevActive = activeTabId;

  // Pick the right preload for the tab type.
  const preloadFile =
    tabType === 'settings'
      ? path.join(__dirname, 'settings-preload.js')
      : tabType === 'dashboard'
        ? path.join(__dirname, 'dashboard-preload.js')
        : path.join(__dirname, 'torn-preload.js');

  const view = new WebContentsView({
    webPreferences: {
      preload: preloadFile,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.contentView.addChildView(view);

  if (tabType === 'browser') {
    view.webContents.loadURL(opts.url || TORN_URL);
    setupTornViewHandlers(view);
  } else if (tabType === 'settings') {
    view.webContents.loadFile(path.join(__dirname, 'src', 'settings', 'index.html'));
    view.webContents.on('did-finish-load', () => {
      if (settings) view.webContents.send('settings-updated', settings);
    });
    view.webContents.on('context-menu', (_e, params) => {
      if (params.isEditable || params.selectionText) {
        standardContextMenu.popup(mainWindow);
      }
    });
  } else if (tabType === 'dashboard') {
    view.webContents.loadFile(path.join(__dirname, 'src', 'dashboard', 'index.html'));
    view.webContents.on('context-menu', (_e, params) => {
      if (params.isEditable || params.selectionText) {
        standardContextMenu.popup(mainWindow);
      }
    });
  }

  const title =
    tabType === 'settings' ? 'Settings'
      : tabType === 'dashboard' ? 'Dashboard HQ'
        : 'Torn';

  tabs.push({
    id,
    view,
    title,
    url: opts.url || TORN_URL,
    type: tabType,
  });

  // Only steal focus if requested (default true for explicit creates).
  if (opts.activate !== false) {
    activeTabId = id;
  } else if (prevActive && tabs.find((t) => t.id === prevActive)) {
    activeTabId = prevActive;
  }

  layoutViews();
  sendTabList();
  sendActiveTabUrl();
  return id;
}

function closeTab(id) {
  const idx = tabs.findIndex((t) => t.id === id);
  if (idx === -1) return;
  const tab = tabs[idx];
  mainWindow.contentView.removeChildView(tab.view);
  try { tab.view.webContents.destroy(); } catch {}
  tabs.splice(idx, 1);
  if (activeTabId === id) {
    activeTabId = tabs.length > 0 ? tabs[Math.max(0, idx - 1)].id : null;
  }
  if (splitTabId === id) {
    splitTabId = null;
    splitView = false;
  }
  if (tabs.length === 0) {
    createTab(TORN_URL);
  }
  layoutViews();
  sendTabList();
}

function setActiveTab(id) {
  if (!tabs.find((t) => t.id === id)) return;
  activeTabId = id;
  layoutViews();
  sendTabList();
  sendActiveTabUrl();
}

function sendActiveTabUrl() {
  if (!panelView) return;
  const tab = tabs.find((t) => t.id === activeTabId);
  if (tab) {
    panelView.webContents.send('active-tab-url', {
      url: tab.url,
      type: tab.type,
      title: tab.title,
    });
  }
}

function toggleSplit() {
  if (splitView) {
    splitView = false;
    splitTabId = null;
  } else {
    // Find a second tab to show alongside the active one
    const other = tabs.find((t) => t.id !== activeTabId);
    if (other) {
      splitView = true;
      splitTabId = other.id;
    }
  }
  layoutViews();
  sendTabList();
}

// Check if a URL is an OAuth/auth URL that should open in the OS browser
// (Google blocks OAuth in embedded webviews for security).
function isAuthUrl(url) {
  try {
    const u = new URL(url);
    // Google OAuth
    if (u.hostname === 'accounts.google.com') return true;
    // Add more auth providers here as needed
    return false;
  } catch {
    return false;
  }
}

// Check if a URL is valid http/https (for navigation inside the panel)
function isValidHttpUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

function navigateActiveTab(url) {
  const tab = tabs.find((t) => t.id === activeTabId);
  if (tab && tab.type === 'browser' && isValidHttpUrl(url)) {
    // If it's an auth URL, open in OS browser instead of navigating the tab
    if (isAuthUrl(url)) {
      shell.openExternal(url);
      return;
    }
    tab.view.webContents.loadURL(url);
    tab.url = url;
  }
}

function sendTabList() {
  if (!panelView) return;
  const list = tabs.map((t) => ({
    id: t.id,
    title: t.title,
    url: t.url,
    type: t.type,
    active: t.id === activeTabId,
    split: t.id === splitTabId,
  }));
  panelView.webContents.send('tabs-updated', {
    tabs: list,
    activeTabId,
    splitView,
    splitTabId,
  });
}

function activeTornView() {
  const tab = tabs.find((t) => t.id === activeTabId);
  return tab ? tab.view : null;
}

async function scrapeEnemyFactionId() {
  const av = activeTornView();
  if (!av || av.webContents.isDestroyed()) return null;
  try {
    const result = await av.webContents.executeJavaScript(`
      (function () {
        const parse = (a) => {
          try { return new URL(a.href, 'https://www.torn.com').searchParams.get('ID'); }
          catch (e) { return null; }
        };
        const all = [];
        for (const list of document.querySelectorAll('ul.members-list')) {
          const a = list.querySelector("a[href^='/factions.php']");
          if (!a) continue;
          const id = parse(a);
          if (id) all.push({ id: Number(id), isYou: !!list.querySelector('li.your') });
        }
        let yourId = null;
        for (const entry of all) {
          if (entry.isYou) { yourId = entry.id; break; }
        }
        const enemy = all.find((entry) => !entry.isYou);
        return { yourId, enemyId: enemy ? enemy.id : null, allIds: all.map((e) => e.id) };
      })();
    `, true);
    console.log('[enemy-chain] DOM scrape result:', JSON.stringify(result));
    if (result && result.enemyId) return result.enemyId;
    // Fallback: pick any ID that isn't userFactionId
    if (result && Array.isArray(result.allIds)) {
      const enemy = result.allIds.find((id) => Number(id) !== Number(userFactionId));
      return enemy ? Number(enemy) : null;
    }
  } catch (e) {
    console.error('[enemy-chain] DOM scrape failed:', e.message);
  }
  return null;
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'Torn War Panel',
    backgroundColor: '#1a1a1a',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  panelView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.contentView.addChildView(panelView);

  panelView.webContents.loadFile(path.join(__dirname, 'src', 'panel', 'index.html'));

  panelView.webContents.on('did-finish-load', () => {
    if (settings) panelView.webContents.send('settings-updated', settings);
    refreshAndBroadcast();
    sendTabList();
  });

  // Context menu in the panel view for copying stats text.
  panelView.webContents.on('context-menu', (_e, params) => {
    if (params.selectionText) {
      standardContextMenu.popup(mainWindow);
    }
  });

  // Create the first tab
  createTab(TORN_URL);

  // Debounced layout — handles resize, minimize/restore, maximize/unmaximize.
  // The short timeout lets the window bounds settle before we re-layout views,
  // fixing the "resolution problem when minimizing and opening".
  let layoutTimer = null;
  function debouncedLayout() {
    if (layoutTimer) clearTimeout(layoutTimer);
    layoutTimer = setTimeout(() => {
      layoutTimer = null;
      layoutViews();
    }, 50);
  }

  layoutViews();
  mainWindow.on('resize', debouncedLayout);
  mainWindow.on('restore', debouncedLayout);
  mainWindow.on('show', debouncedLayout);
  mainWindow.on('maximize', debouncedLayout);
  mainWindow.on('unmaximize', debouncedLayout);
  mainWindow.show();

  // Zoom shortcuts on panel too
  setupZoomShortcuts(panelView);

  if (isDev) {
    panelView.webContents.openDevTools({ mode: 'detach' });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
    panelView = null;
    tabs = [];
    activeTabId = null;
    if (refreshTimer) clearInterval(refreshTimer);
  });
}

function layoutViews() {
  if (!mainWindow || !panelView) return;
  const { width, height } = mainWindow.getContentBounds();
  panelView.setBounds({ x: 0, y: 0, width, height: PANEL_HEIGHT });

  const browserY = PANEL_HEIGHT;
  const browserHeight = height - PANEL_HEIGHT;

  for (const t of tabs) {
    if (t.id === activeTabId) {
      if (splitView && splitTabId && splitTabId !== activeTabId) {
        const halfW = Math.floor(width / 2);
        t.view.setBounds({ x: 0, y: browserY, width: halfW, height: browserHeight });
      } else {
        t.view.setBounds({ x: 0, y: browserY, width, height: browserHeight });
      }
    } else if (splitView && t.id === splitTabId) {
      const halfW = Math.floor(width / 2);
      t.view.setBounds({ x: halfW, y: browserY, width: width - halfW, height: browserHeight });
    } else {
      t.view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
    }
  }
}

// No separate windows for settings/dashboard — they open as tabs.
function openSettings() {
  // If a settings tab already exists, activate it; otherwise create one.
  const existing = tabs.find((t) => t.type === 'settings');
  if (existing) {
    setActiveTab(existing.id);
  } else {
    createTab({ type: 'settings' });
  }
}

function openDashboard() {
  const existing = tabs.find((t) => t.type === 'dashboard');
  if (existing) {
    setActiveTab(existing.id);
  } else {
    createTab({ type: 'dashboard' });
  }
}

// ---------------------------------------------------------------------------
// Torn API clients
// ---------------------------------------------------------------------------

function tornGet(selections, idParam = '', extraParams = '') {
  return new Promise((resolve, reject) => {
    if (!apiKey) return reject(new Error('No API key set'));
    const extra = extraParams ? `&${extraParams}` : '';
    // Use the PATH form (/faction/{id}?selections=...) — matches the userscript
    // and is reliable for cross-faction chain reads. The query form (?id=...)
    // can return your own faction's data when combined with cache-busters.
    const base = idParam
      ? `https://api.torn.com/faction/${encodeURIComponent(idParam)}`
      : `https://api.torn.com/faction/`;
    const url = `${base}?selections=${selections}&key=${encodeURIComponent(apiKey)}&timestamp=${Date.now()}${extra}`;
    const req = https.get(url, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          if (json.error) {
            return reject(new Error(`Torn API error ${json.error.code}: ${json.error.error}`));
          }
          resolve(json);
        } catch (e) {
          reject(new Error('Invalid JSON from Torn API: ' + body.slice(0, 200)));
        }
      });
    });
    req.on('error', (e) => reject(new Error('Network error: ' + e.message)));
    req.setTimeout(15000, () => req.destroy(new Error('Torn API request timed out')));
  });
}

function tornUserGet(selections) {
  return new Promise((resolve, reject) => {
    if (!apiKey) return reject(new Error('No API key set'));
    const url = `https://api.torn.com/user/?selections=${selections}&key=${apiKey}`;
    const req = https.get(url, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          if (json.error) {
            return reject(new Error(`Torn API error ${json.error.code}: ${json.error.error}`));
          }
          resolve(json);
        } catch (e) {
          reject(new Error('Invalid JSON from Torn API'));
        }
      });
    });
    req.on('error', (e) => reject(new Error('Network error: ' + e.message)));
    req.setTimeout(15000, () => req.destroy(new Error('Torn API request timed out')));
  });
}

function tornV2Get(pathAndQuery) {
  return new Promise((resolve, reject) => {
    if (!apiKey) return reject(new Error('No API key set'));
    const sep = pathAndQuery.includes('?') ? '&' : '?';
    const url = `https://api.torn.com/v2/${pathAndQuery}${sep}key=${apiKey}`;
    const req = https.get(url, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        try {
          const json = JSON.parse(body);
          // v2 returns { success: false, error: {...} } on failure, OR legacy
          // { error: {...} } shape on some endpoints. Handle both.
          if (json.error) {
            const code = json.error.code;
            const msg =
              typeof json.error === 'string'
                ? json.error
                : json.error.error || json.error.message || JSON.stringify(json.error);
            return reject(new Error(`Torn API v2 error ${code}: ${msg}`));
          }
          resolve(json);
        } catch (e) {
          reject(new Error('Invalid JSON from Torn API v2: ' + body.slice(0, 200)));
        }
      });
    });
    req.on('error', (e) => reject(new Error('Network error: ' + e.message)));
    req.setTimeout(15000, () => req.destroy(new Error('Torn API v2 request timed out')));
  });
}

// ---------------------------------------------------------------------------
// Fetch + assemble the payload sent to the panel
// ---------------------------------------------------------------------------

async function fetchWarData() {
  if (!apiKey) {
    return { status: 'no_key' };
  }

  // ----- Auto-detect faction -----
  if (!userFactionId) {
    try {
      const profile = await tornUserGet('profile');
      if (profile.faction && profile.faction.faction_id) {
        userFactionId = profile.faction.faction_id;
        userFactionName = profile.faction.faction_name;
      } else {
        return {
          status: 'error',
          message: 'Your account is not in a faction. Join a faction first.',
        };
      }
    } catch (e) {
      return { status: 'error', message: e.message };
    }
  }

  // ----- Player bars + travel + cooldowns -----
  // BUG FIX: Torn API v1 returns bars data at the TOP LEVEL of the response,
  // NOT nested under a `bars` key. So `me.energy`, `me.nerve`, `me.life`,
  // `me.travel` are the correct access paths. The old code used `me.bars.energy`
  // which read `undefined` and produced empty player stats in the panel.
  //
  // NEW: also pulls `cooldowns` selection — returns { drug, booster, medical, ... }
  // as seconds remaining on each cooldown.
  let player = null;
  let playerError = null;
  try {
    const me = await tornUserGet('bars,travel,cooldowns');
    const nowSec = Math.floor(Date.now() / 1000);
    const travel = me.travel || null;
    const isTravelling = !!(travel && travel.timestamp && travel.timestamp > nowSec);
    const cd = me.cooldowns || {};

    player = {
      energy: me.energy ? { current: me.energy.current, max: me.energy.maximum } : null,
      nerve: me.nerve ? { current: me.nerve.current, max: me.nerve.maximum } : null,
      life: me.life ? { current: me.life.current, max: me.life.maximum } : null,
      travel: travel
        ? {
            destination: travel.destination,
            timestamp: travel.timestamp,
            timeLeft: travel.time_left,
          }
        : null,
      isTravelling,
      cooldowns: {
        drug: Number(cd.drug) || 0,
        booster: Number(cd.booster) || 0,
        medical: Number(cd.medical) || 0,
      },
    };

    if (travelInProgress && !isTravelling && settings.travelAlerts && !lastTravelEndedNotified) {
      lastTravelEndedNotified = true;
      showNotification('Travel finished', 'You have arrived at your destination.');
    }
    if (isTravelling) lastTravelEndedNotified = false;
    travelInProgress = isTravelling;
  } catch (e) {
    playerError = e.message;
  }

  // ----- Faction basic + chain + crimes (OC) -----
  // crimes selection returns the faction's organized crimes, including the
  // currently-planned one with its time_ready timestamp.
  let data = null;
  let factionErr = null;
  try {
    data = await tornGet('basic,chain,crimes', String(userFactionId));
  } catch (e) {
    factionErr = e.message;
    // Try without crimes in case the key lacks that selection permission.
    try {
      data = await tornGet('basic,chain', String(userFactionId));
    } catch {}
  }

  // ----- Faction members -----
  // The `members` selection requires either a Limited Access key OR your
  // faction position to have the "Faction API Access" (AA) permission.
  // If the call fails, we surface the error so the panel can show the user
  // *why* the online count is missing — instead of silently showing "—".
  let membersData = null;
  let membersError = null;
  try {
    membersData = await tornGet('members', String(userFactionId));
  } catch (e) {
    membersData = null;
    membersError = e.message;
  }

  // ----- v2 ranked wars -----
  // BUG FIX: v2 faction endpoints need an explicit faction ID in the path,
  // i.e. /v2/faction/{factionId}/rankedwars — NOT /v2/faction/rankedwars.
  // Without the ID the v2 endpoint returns a 400 / not-found error which the
  // old code silently swallowed, so wars never loaded either.
  let v2Wars = null;
  let v2WarsError = null;
  try {
    v2Wars = await tornV2Get(`faction/${userFactionId}/rankedwars`);
  } catch (e) {
    v2Wars = null;
    v2WarsError = e.message;
    // Fall back to v1 rankedwars as a graceful degradation.
    try {
      const v1 = await tornGet('rankedwars', String(userFactionId));
      v2Wars = { rankedwars: v1.ranked_wars || null, _fromV1: true };
      v2WarsError = null;
    } catch (e2) {
      // give up — surface original v2 error
    }
  }

  if (!data && !membersData) {
    return {
      status: 'error',
      message: factionErr || 'Faction fetch failed',
      player,
      playerError,
      membersError,
    };
  }

  // ----- Online members count -----
  // The v1 `members` selection returns:
  //   { members: { "1": { last_action: { status, relative, timestamp }, ... } } }
  // last_action.status is one of: "Online" | "Idle" | "Offline".
  // We count a member as "online" if status === "Online" OR their last_action
  // timestamp is within the last 5 minutes (covers the case where the status
  // field is stale).
  let onlineMembers = null;
  const members =
    (membersData && membersData.members) ||
    (data && data.members) || // combined-selection responses nest members too
    null;
  if (members && typeof members === 'object') {
    const ids = Object.keys(members);
    const total = ids.length;
    let online = 0;
    let idle = 0;
    const now = Math.floor(Date.now() / 1000);
    for (const id of ids) {
      const m = members[id];
      if (!m) continue;
      const la = m.last_action || null;
      const status = la && typeof la.status === 'string' ? la.status : '';
      const ts = la ? Number(la.timestamp) || 0 : 0;
      if (status === 'Online' || (ts && now - ts <= 300)) {
        online++;
      } else if (status === 'Idle') {
        idle++;
      }
    }
    onlineMembers = { online, idle, total };
  }

  const out = {
    status: 'ok',
    faction: {
      id: userFactionId,
      name: userFactionName || (data && data.basic ? data.basic.name : 'Your faction'),
    },
    player,
    playerError,
    onlineMembers,
    membersError,
    oc: null,
    chain: null,
    war: null,
    timestamp: Date.now(),
  };

  // ----- Organized Crime (faction's currently planned OC) -----
  // Faction `crimes` selection returns { crimes: { "<crimeId>": { ... } } }.
  // We pick the most recent planned-but-not-initiated, not-expired crime and
  // surface its time_ready as a countdown.
  if (data && data.crimes && typeof data.crimes === 'object') {
    const now = Math.floor(Date.now() / 1000);
    let planned = null;
    for (const cid of Object.keys(data.crimes)) {
      const c = data.crimes[cid];
      if (!c) continue;
      const initiated = !!c.initiated;
      const expired = !!c.expired;
      const ready = Number(c.time_ready) || 0;
      if (initiated || expired) continue;
      if (!ready) continue;
      if (!planned || ready > planned.time_ready) {
        planned = { crime_name: c.crime_name, time_ready: ready, initiated, planned: !!c.planned };
      }
    }
    if (planned) {
      out.oc = {
        crimeName: planned.crime_name || 'OC',
        timeReady: planned.time_ready,
        secondsLeft: Math.max(0, planned.time_ready - now),
        initiated: planned.initiated,
        planned: planned.planned,
      };
    }
  }

  // ----- Chain -----
  // The Torn API v1 `chain` selection returns the hit-window expiry as `end`
  // (a unix timestamp). Older docs/code used `timeout` which may be seconds
  // remaining OR a timestamp depending on version. We normalize: if the value
  // looks like a timestamp (> year 2020), use as-is; otherwise add to `now`.
  // Same for `cooldown`.
  const Y2020 = 1577836800;
  function normalizeChainTimestamp(val, nowSec) {
    if (!val) return 0;
    const n = Number(val);
    if (!n || n <= 0) return 0;
    return n > Y2020 ? n : nowSec + n;
  }

  if (data && data.chain && typeof data.chain.current === 'number') {
    const c = data.chain;
    const now = Math.floor(Date.now() / 1000);
    const chainEnd = normalizeChainTimestamp(c.end || c.timeout, now);
    const cooldownUntil = normalizeChainTimestamp(c.cooldown, now);

    const tiers = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];
    let nextTier = null;
    for (const t of tiers) {
      if (c.current < t) {
        nextTier = t;
        break;
      }
    }

    out.chain = {
      current: c.current,
      max: c.maximum || c.max,
      modifier: c.modifier || 0,
      timeoutAt: chainEnd,    // unix timestamp when hit window expires
      cooldownUntil,         // unix timestamp when cooldown ends
      secondsLeft: chainEnd ? Math.max(0, chainEnd - now) : 0,
      cooldownLeft: cooldownUntil ? Math.max(0, cooldownUntil - now) : 0,
      nextTier,
      progressToNext: nextTier ? c.current / nextTier : 1,
    };

    const alarmSec = settings.chainAlarm.enabled ? settings.chainAlarm.secondsLeft : 0;
    if (
      alarmSec > 0 &&
      out.chain.secondsLeft > 0 &&
      out.chain.secondsLeft <= alarmSec &&
      !chainWindowWarned
    ) {
      chainWindowWarned = true;
      if (settings.chainAlarm.sound) {
        showNotification(
          'Chain window ending',
          `${c.current}-chain hit window expires in ${out.chain.secondsLeft}s — get a hit in now!`,
        );
      }
      if (settings.chainAlarm.visual && panelView) {
        panelView.webContents.send('chain-alarm', {
          secondsLeft: out.chain.secondsLeft,
          current: c.current,
        });
      }
    }
    if (out.chain.secondsLeft === 0) chainWindowWarned = false;

    if (
      c.current > 0 &&
      out.chain.secondsLeft === 0 &&
      out.chain.cooldownLeft > 0 &&
      !chainDiedNotified
    ) {
      chainDiedNotified = true;
      showNotification('Chain ended', `Your ${c.current}-chain died.`);
    }
    if (c.current === 0 || out.chain.secondsLeft > 0) {
      chainDiedNotified = false;
    }

    // Notify once when our chain window expires and the chain dies.
    if (
      c.current > 0 &&
      out.chain.secondsLeft === 0 &&
      out.chain.cooldownLeft > 0 &&
      !chainDiedNotified
    ) {
      chainDiedNotified = true;
      showNotification('Chain ended', `Your ${c.current}-chain died.`);
    }
    if (c.current === 0 || out.chain.secondsLeft > 0) {
      chainDiedNotified = false;
    }

    if (lastChainCount !== null && c.current > lastChainCount) {
      for (const t of tiers) {
        if (lastChainCount < t && c.current >= t) {
          showNotification(
            `Chain ${t} reached!`,
            `Your faction hit a ${t}-chain. Bonus tier unlocked.`,
          );
          break;
        }
      }
    }
    lastChainCount = c.current;
  } else {
    out.chain = {
      current: 0,
      max: 0,
      modifier: 0,
      timeoutAt: 0,
      cooldownUntil: 0,
      secondsLeft: 0,
      cooldownLeft: 0,
      nextTier: 10,
      progressToNext: 0,
    };
    lastChainCount = 0;
  }

  // ----- Ranked war (v2 first, v1 fallback) -----
  const rankedwarsRoot =
    v2Wars && (v2Wars.rankedwars || v2Wars.ranked_wars || v2Wars._embedded?.rankedwars);
  if (rankedwarsRoot) {
    const now = Math.floor(Date.now() / 1000);
    let liveWar = null;

    if (Array.isArray(rankedwarsRoot)) {
      for (const w of rankedwarsRoot) {
        if (!w) continue;
        if (!w.end || w.end > now) {
          liveWar = w;
          break;
        }
      }
    } else if (typeof rankedwarsRoot === 'object') {
      const warIds = Object.keys(rankedwarsRoot);
      for (const wid of warIds) {
        const w = rankedwarsRoot[wid];
        if (!w) continue;
        if (!w.end || w.end > now) {
          liveWar = Array.isArray(w) ? w[0] : w;
          liveWar = liveWar && (liveWar.id || liveWar.war_id) ? liveWar : null;
          if (liveWar) break;
        }
      }
    }

    if (liveWar) {
      let factionsArr = null;
      if (Array.isArray(liveWar.factions)) {
        factionsArr = liveWar.factions;
      } else if (liveWar.factions && typeof liveWar.factions === 'object') {
        factionsArr = Object.keys(liveWar.factions).map((fid) => ({
          ...liveWar.factions[fid],
          id: Number(fid),
        }));
      }

      if (Array.isArray(factionsArr)) {
        const ours = factionsArr.find((f) => Number(f.id) === Number(userFactionId));
        const opp = factionsArr.find((f) => Number(f.id) !== Number(userFactionId));
        if (ours && opp) {
          const endsAt = liveWar.end || 0;
                    // ----- War template / type via v2 /faction/rankedwars (latest only) -----
                    let warType = 'Tug of War';
          try {
            const rwCtrl = new AbortController();
            const rwTimer = setTimeout(() => rwCtrl.abort(), 8000);
            const rwRes = await fetch(
              `https://api.torn.com/v2/faction/rankedwars?key=${encodeURIComponent(apiKey)}`,
              { headers: { Accept: 'application/json' }, signal: rwCtrl.signal }
            );
            clearTimeout(rwTimer);
            const rwData = await rwRes.json();
            const list = rwData && Array.isArray(rwData.rankedwars) ? rwData.rankedwars : [];
            if (list.length > 0) {
              // Sort newest first: prefer active (end === 0), then highest start, then highest id
              list.sort((a, b) =>
                (b.end === 0) - (a.end === 0) ||
                (b.start || 0) - (a.start || 0) ||
                (b.id || 0) - (a.id || 0)
              );
              const latest = list[0];
              const mode = latest && latest.template && latest.template.mode;
              if (typeof mode === 'string' && mode.trim()) {
                warType = mode.trim();
              }
            }
          } catch (e) {
            // fall back to default 'Tug of War'
          }

          const startedAt = Number(liveWar.start) || 0;
          const endedAt = Number(endsAt) || 0;
          const isEnded = endedAt > 0 && endedAt <= now;
          const elapsedSeconds = startedAt ? Math.max(0, now - startedAt) : 0;

          out.war = {
            warId: liveWar.id || liveWar.war_id,
            start: startedAt,
            endsAt: endedAt,
            // When Torn has no scheduled end (end === 0), the war is ongoing.
            secondsLeft: endedAt > now ? endedAt - now : 0,
            elapsedSeconds,
            warState: isEnded ? 'ended' : endedAt ? 'ending' : 'ongoing',
            warType: String(warType),
            our: { name: ours.name, score: ours.score || 0, faction_id: ours.id },
            opp: { name: opp.name, score: opp.score || 0, faction_id: opp.id },
          };

          if (isEnded && !lastWarEndedNotified) {
            lastWarEndedNotified = true;
            const winner =
              out.war.our.score > out.war.opp.score
                ? `${out.war.our.name} won`
                : out.war.our.score < out.war.opp.score
                ? `${out.war.opp.name} won`
                : 'It was a tie';
            showNotification(
              'Chain ended',
              `${winner} (${out.war.our.score}–${out.war.opp.score}).`,
            );
          }
          if (!isEnded) lastWarEndedNotified = false;
        }
      }
    }
  }

  // ----- Enemy faction chain -----
  out.enemyChain = null;
  console.log('[war-debug] userFactionId =', userFactionId);
  console.log('[war-debug] out.war =', JSON.stringify(out.war));

  // Prefer the DOM scrape (matches the userscript and works even when the
  // rankedwars API response is empty/stale). Fall back to the war object.
  let oppFactionId = await scrapeEnemyFactionId();
  console.log('[war-debug] oppFactionId (from DOM) =', oppFactionId);

  if (!oppFactionId || oppFactionId === Number(userFactionId)) {
    const warOpp =
      out.war && out.war.opp && out.war.opp.faction_id != null
        ? Number(out.war.opp.faction_id)
        : null;
    console.log('[war-debug] oppFactionId (from war) =', warOpp);
    if (warOpp && warOpp !== Number(userFactionId)) {
      oppFactionId = warOpp;
    }
  }

  if (oppFactionId && oppFactionId !== Number(userFactionId)) {
    try {
      const enemyData = await tornGet('chain', String(oppFactionId));
      console.log(
        '[enemy-chain] faction', oppFactionId,
        '| enemy chain:', JSON.stringify(enemyData && enemyData.chain),
        '| own chain:', JSON.stringify(out.chain),
      );
      const ec = enemyData && enemyData.chain;
      if (ec && typeof ec.current === 'number') {
        const eNow = Math.floor(Date.now() / 1000);
        const eEnd = normalizeChainTimestamp(ec.end || ec.timeout, eNow);
        const eCooldown = normalizeChainTimestamp(ec.cooldown, eNow);
        out.enemyChain = {
          factionId: oppFactionId,
          factionName: (out.war && out.war.opp && out.war.opp.name) || 'Enemy',
          current: ec.current || 0,
          max: ec.maximum || ec.max || 0,
          modifier: ec.modifier || 0,
          timeoutAt: eEnd,
          cooldownUntil: eCooldown,
          secondsLeft: eEnd ? Math.max(0, eEnd - eNow) : 0,
          cooldownLeft: eCooldown ? Math.max(0, eCooldown - eNow) : 0,
        };
      }
    } catch (e) {
      console.error('[enemy-chain] fetch failed for faction', oppFactionId, ':', e.message);
      out.enemyChain = null;
    }
  } else {
    console.log('[war-debug] skipping enemy chain fetch — oppFactionId invalid or equals own faction');
  }

  out.show = { ...settings.show };

  // ----- Faction headlines (v2 API for the ticker) -----
  out.headlines = [];
  try {
    const hCtrl = new AbortController();
    const hTimer = setTimeout(() => hCtrl.abort(), 8000);
    const res = await fetch(
      `https://api.torn.com/v2/faction/headlines?key=${encodeURIComponent(apiKey)}`,
      { headers: { Accept: 'application/json' }, signal: hCtrl.signal }
    );
    clearTimeout(hTimer);
    const data = await res.json();
    if (data && Array.isArray(data.headlines)) {
      out.headlines = data.headlines.map((n) => ({
        id: n.id,
        headline: String(n.headline || ''),
        link: n.link || null,
        type: n.type || 'faction',
        importance: n.importance || 'normal',
        timestamp: Number(n.start_at) || 0,
      }));
    }
  } catch (e) {
    // leave out.headlines empty on failure
  }
  out.news = null;

  return out;
}

function showNotification(title, body) {
  if (Notification.isSupported()) {
    new Notification({ title, body, silent: false }).show();
  }
}

async function refreshAndBroadcast() {
  if (!apiKey) {
    if (panelView) panelView.webContents.send('war-data-update', { status: 'no_key' });
    return;
  }
  try {
    const payload = await fetchWarData();
    if (panelView) panelView.webContents.send('war-data-update', payload);
  } catch (e) {
    if (panelView)
      panelView.webContents.send('war-data-update', { status: 'error', message: e.message });
  }
}

function startRefreshLoop() {
  if (refreshTimer) clearInterval(refreshTimer);
  refreshAndBroadcast();
  refreshTimer = setInterval(refreshAndBroadcast, REFRESH_INTERVAL_MS);
}

function stopRefreshLoop() {
  if (refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = null;
  }
}

function isValidTornUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'www.torn.com' || u.hostname === 'torn.com');
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Userscript GM_* API implementation (runs in main process)
// ---------------------------------------------------------------------------

// Track in-flight GM_xmlhttpRequest handles so .abort() can kill them.
const gmHttpRequests = new Map(); // requestId -> { req, aborted }

function formatResponseHeaders(headers) {
  // Tampermonkey returns headers as a single string with CRLF separators.
  const lines = [];
  for (const [k, v] of Object.entries(headers || {})) {
    if (Array.isArray(v)) {
      for (const item of v) lines.push(`${k}: ${item}`);
    } else {
      lines.push(`${k}: ${v}`);
    }
  }
  return lines.join('\r\n');
}

function sendGmXmlhttpEvent(webContents, requestId, type, payload) {
  if (!webContents || webContents.isDestroyed()) return;
  webContents.send('gm:xmlhttp:event', { requestId, type, response: payload, error: payload && payload.error });
}

/**
 * Actual HTTP client backing GM_xmlhttpRequest. Runs in the main process
 * (no CORS restrictions), follows redirects, supports timeouts.
 */
function gmXmlhttpRequest(requestId, details, webContents, redirectCount = 0) {
  let parsedUrl;
  try {
    parsedUrl = new URL(details.url);
  } catch (e) {
    sendGmXmlhttpEvent(webContents, requestId, 'error', {
      error: 'Invalid URL: ' + e.message,
      readyState: 4,
    });
    return;
  }

  const isHttps = parsedUrl.protocol === 'https:';
  const lib = isHttps ? https : http;
  if (!isHttps && parsedUrl.protocol !== 'http:') {
    sendGmXmlhttpEvent(webContents, requestId, 'error', {
      error: 'Unsupported protocol: ' + parsedUrl.protocol,
      readyState: 4,
    });
    return;
  }

  const headers = Object.assign({}, details.headers || {});
  // Tampermonkey lowercases header keys when sending; preserve case-insensitive
  // matching for the User-Agent check below.
  const hasUA = Object.keys(headers).some(
    (k) => k.toLowerCase() === 'user-agent',
  );
  if (!hasUA) {
    headers['User-Agent'] =
      'Mozilla/5.0 (TornWarPanel Userscript Runner; +https://www.torn.com/)';
  }

  const options = {
    method: (details.method || 'GET').toUpperCase(),
    hostname: parsedUrl.hostname,
    port: parsedUrl.port || (isHttps ? 443 : 80),
    path: parsedUrl.pathname + parsedUrl.search,
    headers,
  };

  // readyState 1: opened
  sendGmXmlhttpEvent(webContents, requestId, 'readystatechange', {
    readyState: 1,
    status: 0,
    responseText: '',
    responseHeaders: '',
    finalUrl: details.url,
  });

  const req = lib.request(options, (res) => {
    // readyState 2: headers received
    const headersStr = formatResponseHeaders(res.headers);
    sendGmXmlhttpEvent(webContents, requestId, 'readystatechange', {
      readyState: 2,
      status: res.statusCode,
      statusText: res.statusMessage,
      responseHeaders: headersStr,
      finalUrl: details.url,
    });

    // Follow redirects (3xx with Location).
    if (
      [301, 302, 303, 307, 308].includes(res.statusCode) &&
      res.headers.location &&
      redirectCount < 10
    ) {
      let nextUrl;
      try {
        nextUrl = new URL(res.headers.location, parsedUrl).toString();
      } catch {
        sendGmXmlhttpEvent(webContents, requestId, 'error', {
          error: 'Invalid redirect URL',
          readyState: 4,
        });
        return;
      }
      // For 303, switch POST -> GET.
      let nextMethod = options.method;
      let nextData = details.data;
      if (res.statusCode === 303) {
        nextMethod = 'GET';
        nextData = undefined;
      }
      // Drain redirect response.
      res.resume();
      gmXmlhttpRequest(
        requestId,
        Object.assign({}, details, {
          url: nextUrl,
          method: nextMethod,
          data: nextData,
        }),
        webContents,
        redirectCount + 1,
      );
      return;
    }

    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('end', () => {
      const bodyBuf = Buffer.concat(chunks);
      const bodyText = bodyBuf.toString('utf8');

      // readyState 3: loading
      sendGmXmlhttpEvent(webContents, requestId, 'readystatechange', {
        readyState: 3,
        status: res.statusCode,
        statusText: res.statusMessage,
        responseText: bodyText,
        responseHeaders: headersStr,
        finalUrl: details.url,
      });

      // Build the response payload Tampermonkey-shape.
      const response = {
        status: res.statusCode,
        statusText: res.statusMessage,
        readyState: 4,
        responseHeaders: headersStr,
        responseText: bodyText,
        finalUrl: details.url,
        responseURL: details.url,
        context: details.context || null,
      };

      // response field depends on responseType.
      const rt = (details.responseType || 'text').toLowerCase();
      if (rt === 'json') {
        try {
          response.response = JSON.parse(bodyText);
        } catch {
          response.response = null;
        }
      } else if (rt === 'arraybuffer') {
        // IPC can't serialize ArrayBuffers cleanly across contextBridge; we
        // send the base64 string. The polyfill can decode if needed.
        response.response = bodyBuf.toString('base64');
      } else if (rt === 'document') {
        response.response = bodyText;
      } else {
        response.response = bodyText;
      }

      sendGmXmlhttpEvent(webContents, requestId, 'load', response);
      gmHttpRequests.delete(requestId);
    });
  });

  req.on('error', (e) => {
    sendGmXmlhttpEvent(webContents, requestId, 'error', {
      error: e.message,
      readyState: 4,
    });
    gmHttpRequests.delete(requestId);
  });

  if (details.timeout && details.timeout > 0) {
    req.setTimeout(details.timeout, () => {
      try {
        req.destroy(new Error('timeout'));
      } catch {
        req.destroy();
      }
      sendGmXmlhttpEvent(webContents, requestId, 'timeout', {});
      gmHttpRequests.delete(requestId);
    });
  }

  // Request body.
  const method = options.method;
  if (
    details.data != null &&
    (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE')
  ) {
    if (typeof details.data === 'string' || Buffer.isBuffer(details.data)) {
      req.write(details.data);
    } else if (typeof details.data === 'object') {
      // Send as URL-encoded form if no Content-Type was specified.
      const ct = Object.keys(headers).find((k) => k.toLowerCase() === 'content-type');
      if (!ct) {
        headers['Content-Type'] = 'application/x-www-form-urlencoded';
        req.setHeader('Content-Type', 'application/x-www-form-urlencoded');
        req.write(new URLSearchParams(details.data).toString());
      } else {
        req.write(JSON.stringify(details.data));
      }
    }
  }

  req.end();
  gmHttpRequests.set(requestId, { req, aborted: false });
}

// ---- IPC handlers for userscript GM_* APIs ----

ipcMain.handle('gm:xmlhttpRequest', async (evt, { requestId, details }) => {
  if (!details || !details.url) {
    return { ok: false, error: 'details.url is required' };
  }
  const wc = evt.sender;
  // Run async; events come back via sendGmXmlhttpEvent.
  setImmediate(() => gmXmlhttpRequest(requestId, details, wc));
  return { ok: true };
});

ipcMain.handle('gm:xmlhttpRequest:abort', (evt, { requestId }) => {
  const entry = gmHttpRequests.get(requestId);
  if (entry && entry.req) {
    entry.aborted = true;
    try {
      entry.req.destroy();
    } catch {}
    gmHttpRequests.delete(requestId);
  }
  return { ok: true };
});

ipcMain.handle('gm:getValue', (_evt, { key }) => {
  return gmStore.has(key) ? gmStore.get(key) : null;
});

ipcMain.handle('gm:setValue', (_evt, { key, value }) => {
  try {
    gmStore.set(key, value);
  } catch (e) {
    // electron-store may refuse non-serializable values.
    try {
      gmStore.set(key, JSON.parse(JSON.stringify(value)));
    } catch {
      gmStore.set(key, String(value));
    }
  }
  return { ok: true };
});

ipcMain.handle('gm:deleteValue', (_evt, { key }) => {
  gmStore.delete(key);
  return { ok: true };
});

ipcMain.handle('gm:listValues', () => {
  return Object.keys(gmStore.store || {});
});

ipcMain.handle('gm:setClipboard', (_evt, { text }) => {
  if (typeof text === 'string') clipboard.writeText(text);
  return { ok: true };
});

ipcMain.handle('gm:openInTab', (_evt, { url, active }) => {
  if (!url || typeof url !== 'string') return { ok: false };
  try {
    const u = new URL(url);
    const isTorn = u.hostname === 'www.torn.com' || u.hostname === 'torn.com';
    const av = activeTornView();
    if (isTorn && av && !av.webContents.isDestroyed()) {
      av.webContents.loadURL(url);
    } else if (u.protocol === 'https:' || u.protocol === 'http:') {
      shell.openExternal(url);
    }
  } catch {}
  return { ok: true };
});

ipcMain.handle('gm:registerMenuCommand', (_evt, { name }) => {
  // No script menu UI exists yet; accept and ignore.
  return { ok: true };
});

// ---------------------------------------------------------------------------
// Userscript manager — list / save / delete / read scripts in scripts/
// ---------------------------------------------------------------------------

ipcMain.handle('scripts:list', () => {
  try {
    fs.mkdirSync(USER_SCRIPTS_DIR, { recursive: true });
    const files = fs
      .readdirSync(USER_SCRIPTS_DIR)
      .filter((f) => f.endsWith('.js'))
      .sort();
    return files.map((f) => {
      try {
        const stat = fs.statSync(path.join(USER_SCRIPTS_DIR, f));
        return { filename: f, size: stat.size, modified: stat.mtimeMs };
      } catch {
        return { filename: f, size: 0, modified: 0 };
      }
    });
  } catch {
    return [];
  }
});

ipcMain.handle('scripts:save', (_evt, { filename, content }) => {
  try {
    fs.mkdirSync(USER_SCRIPTS_DIR, { recursive: true });
    const safe = sanitizeScriptFilename(filename);
    const filepath = path.join(USER_SCRIPTS_DIR, safe);
    fs.writeFileSync(filepath, String(content || ''), 'utf8');
    loadUserScripts();
    // Re-inject all scripts into the torn view so the new script takes effect
    // immediately (on the next page navigation, or now if the view is loaded).
    const av = activeTornView();
    if (av && !av.webContents.isDestroyed()) {
      injectUserScripts(av.webContents);
    }
    return { ok: true, filename: safe };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('scripts:delete', (_evt, { filename }) => {
  try {
    const safe = sanitizeScriptFilename(filename);
    const filepath = path.join(USER_SCRIPTS_DIR, safe);
    if (fs.existsSync(filepath)) {
      fs.unlinkSync(filepath);
      loadUserScripts();
      return { ok: true };
    }
    return { ok: false, error: 'File not found' };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

ipcMain.handle('scripts:read', (_evt, { filename }) => {
  try {
    const safe = sanitizeScriptFilename(filename);
    const filepath = path.join(USER_SCRIPTS_DIR, safe);
    if (fs.existsSync(filepath)) {
      return { ok: true, content: fs.readFileSync(filepath, 'utf8') };
    }
    return { ok: false, error: 'File not found' };
  } catch (e) {
    return { ok: false, error: e.message };
  }
});

// ---------------------------------------------------------------------------
// Zoom control — Ctrl+= / Ctrl+- / Ctrl+0 / Ctrl+wheel
// ---------------------------------------------------------------------------
// The Torn page intercepts some Ctrl key combos, and Chromium's built-in zoom
// doesn't always fire for Ctrl+= when focus is on the panel view. We handle
// zoom explicitly: keyboard via before-input-event on BOTH views, and wheel
// via an injected listener in page-enhancements.js.

const ZOOM_MIN = 0.25;
const ZOOM_MAX = 3;
const ZOOM_STEP = 0.1;

function adjustZoom(delta, reset = false) {
  const av = activeTornView();
  if (!av || !av.webContents || av.webContents.isDestroyed()) return 1;
  if (reset) {
    av.webContents.setZoomFactor(1);
    return 1;
  }
  const cur = av.webContents.getZoomFactor();
  const next = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cur + delta));
  av.webContents.setZoomFactor(next);
  return next;
}

function setupZoomShortcuts(view) {
  if (!view || !view.webContents) return;
  view.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    // Only trigger on Ctrl (not Cmd on mac, not Ctrl+Shift/Ctrl+Alt).
    if (!input.control || input.alt || input.meta || input.shift) return;
    const k = input.key;
    if (k === '=' || k === '+') {
      adjustZoom(ZOOM_STEP);
      event.preventDefault();
    } else if (k === '-' || k === '_') {
      adjustZoom(-ZOOM_STEP);
      event.preventDefault();
    } else if (k === '0') {
      adjustZoom(0, true);
      event.preventDefault();
    }
  });
}

ipcMain.handle('torn:zoom-in', () => ({ ok: true, zoom: adjustZoom(ZOOM_STEP) }));
ipcMain.handle('torn:zoom-out', () => ({ ok: true, zoom: adjustZoom(-ZOOM_STEP) }));
ipcMain.handle('torn:zoom-reset', () => ({ ok: true, zoom: adjustZoom(0, true) }));
ipcMain.handle('torn:zoom-by', (_evt, { delta }) => ({ ok: true, zoom: adjustZoom(Number(delta) || 0) }));

// ---------------------------------------------------------------------------
// IPC handlers
// ---------------------------------------------------------------------------

ipcMain.handle('api-key:get', () => store.get('torn_api_key', ''));

ipcMain.handle('api-key:set', async (_evt, newKey) => {
  const trimmed = String(newKey || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'API key cannot be empty.' };
  }
  try {
    const url = `https://api.torn.com/user/?selections=profile&key=${encodeURIComponent(trimmed)}`;
    await new Promise((resolve, reject) => {
      const req = https.get(url, (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          try {
            const j = JSON.parse(body);
            if (j.error) reject(new Error(`Torn API error ${j.error.code}: ${j.error.error}`));
            else resolve(j);
          } catch {
            reject(new Error('Invalid API response.'));
          }
        });
      });
      req.on('error', reject);
      req.setTimeout(15000, () => req.destroy(new Error('Torn API request timed out')));
    });
  } catch (e) {
    return { ok: false, error: e.message };
  }
  store.set('torn_api_key', trimmed);
  apiKey = trimmed;
  userFactionId = null;
  userFactionName = null;
  lastChainCount = null;
  lastWarEndedNotified = false;
  chainWindowWarned = false;
  chainDiedNotified = false;
  travelInProgress = false;
  lastTravelEndedNotified = false;
  startRefreshLoop();
  return { ok: true };
});

ipcMain.handle('settings:get', () => settings);

ipcMain.handle('settings:set', (_evt, partial) => {
  if (!partial || typeof partial !== 'object') return { ok: false };
  if (partial.show) {
    for (const k of Object.keys(settings.show)) {
      if (typeof partial.show[k] === 'boolean') settings.show[k] = partial.show[k];
    }
  }
  if (partial.chainAlarm) {
    const ca = partial.chainAlarm;
    if (typeof ca.enabled === 'boolean') settings.chainAlarm.enabled = ca.enabled;
    if (typeof ca.sound === 'boolean') settings.chainAlarm.sound = ca.sound;
    if (typeof ca.visual === 'boolean') settings.chainAlarm.visual = ca.visual;
    if (Number.isFinite(ca.secondsLeft)) {
      settings.chainAlarm.secondsLeft = Math.max(5, Math.min(600, Math.floor(ca.secondsLeft)));
    }
    if (Number.isFinite(ca.volume)) {
      settings.chainAlarm.volume = Math.max(0, Math.min(100, Math.floor(ca.volume)));
    }
  }
  if (typeof partial.travelAlerts === 'boolean') settings.travelAlerts = partial.travelAlerts;
  saveSettings();
  // Broadcast settings to the panel and to any settings tab.
  if (panelView) panelView.webContents.send('settings-updated', settings);
  for (const t of tabs) {
    if (t.type === 'settings' && !t.view.webContents.isDestroyed()) {
      t.view.webContents.send('settings-updated', settings);
    }
  }
  refreshAndBroadcast();
  return { ok: true, settings };
});

ipcMain.handle('api-key:clear', () => {
  store.delete('torn_api_key');
  apiKey = null;
  userFactionId = null;
  userFactionName = null;
  stopRefreshLoop();
  if (panelView) panelView.webContents.send('war-data-update', { status: 'no_key' });
  return { ok: true };
});

ipcMain.handle('panel:refresh-now', async () => {
  await refreshAndBroadcast();
  return { ok: true };
});

ipcMain.handle('panel:open-torn', (_evt, url) => {
  if (url && isValidTornUrl(url)) {
    navigateActiveTab(url);
    return { ok: true };
  }
  return { ok: false, error: 'Invalid URL' };
});

// Open any URL in the OS default browser (for non-torn URLs like google.com,
// wiki, Google OAuth, etc.). This is what the URL field uses when you type
// a non-torn address.
ipcMain.handle('panel:open-external', (_evt, url) => {
  if (!url || typeof url !== 'string') return { ok: false, error: 'No URL' };
  let fullUrl = url.trim();
  if (!fullUrl) return { ok: false, error: 'Empty URL' };
  // Auto-prefix https:// if missing
  if (!fullUrl.startsWith('http://') && !fullUrl.startsWith('https://')) {
    fullUrl = 'https://' + fullUrl;
  }
  try {
    const u = new URL(fullUrl);
    // Only allow http/https
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return { ok: false, error: 'Only http/https URLs allowed' };
    }
    shell.openExternal(fullUrl);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: 'Invalid URL' };
  }
});

ipcMain.handle('panel:focus-torn', () => {
  const av = activeTornView();
  if (av) av.webContents.focus();
  return { ok: true };
});

ipcMain.handle('panel:open-settings', () => {
  openSettings();
  return { ok: true };
});

ipcMain.handle('panel:open-dashboard', () => {
  openDashboard();
  return { ok: true };
});

// ---- Tab management IPC ----
ipcMain.handle('tabs:list', () => {
  return tabs.map((t) => ({
    id: t.id,
    title: t.title,
    url: t.url,
    active: t.id === activeTabId,
    split: t.id === splitTabId,
  }));
});

ipcMain.handle('tabs:create', (_evt, { url }) => {
  const id = createTab(url || TORN_URL);
  return { ok: true, id };
});

ipcMain.handle('tabs:close', (_evt, { id }) => {
  closeTab(id);
  return { ok: true };
});

ipcMain.handle('tabs:activate', (_evt, { id }) => {
  setActiveTab(id);
  return { ok: true };
});

ipcMain.handle('tabs:toggle-split', () => {
  toggleSplit();
  return { ok: true, splitView, splitTabId };
});

ipcMain.handle('tabs:navigate', (_evt, { url }) => {
  navigateActiveTab(url);
  return { ok: true };
});

// ---- Dashboard data IPC ----
ipcMain.handle('dashboard:getData', async () => {
  if (!apiKey) return { status: 'no_key' };
  // Use Promise.allSettled so that if one selection fails (e.g. networth
  // requires higher access), the others still work.
  const selections = [
    'profile',
    'bars',
    'battlestats',
    'personalstats',
    'cooldowns',
    'networth',
    'workstats',
  ];
  const results = await Promise.allSettled(selections.map((s) => tornUserGet(s)));
  const data = {};
  for (let i = 0; i < selections.length; i++) {
    const r = results[i];
    const key = selections[i];
    if (r.status === 'fulfilled' && r.value) {
      // Unwrap nested response — Torn API wraps some selections under a
      // matching key (e.g. { personalstats: { ... } } or { cooldowns: { ... } }).
      const raw = r.value;
      if (raw[key] && typeof raw[key] === 'object') {
        data[key] = raw[key];
      } else {
        data[key] = raw;
      }
    } else {
      data[key] = null;
    }
  }
  if (!data.profile && !data.bars) {
    return { status: 'error', message: 'All API calls failed — check your API key.' };
  }
  return { status: 'ok', ...data };
});

ipcMain.handle('settings:close', () => {
  // Close the settings tab if one is open.
  const tab = tabs.find((t) => t.type === 'settings');
  if (tab) closeTab(tab.id);
  return { ok: true };
});

ipcMain.handle('settings:open-external', (_evt, url) => {
  if (url && typeof url === 'string' && url.startsWith('https://')) {
    shell.openExternal(url);
    return { ok: true };
  }
  return { ok: false, error: 'Invalid URL' };
});

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

app.whenReady().then(() => {
  loadSettings();
  loadUserScripts();
  apiKey = store.get('torn_api_key', '') || null;
  createMainWindow();
  if (apiKey) {
    startRefreshLoop();
  } else {
    setTimeout(() => openSettings(), 1500);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
