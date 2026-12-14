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
const PANEL_HEIGHT = 120; // 100px cells + 20px news ticker
const REFRESH_INTERVAL_MS = 30 * 1000;
const DEFAULT_CHAIN_ALARM_SECONDS = 60;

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
let tornView = null;
let settingsWindow = null;

let apiKey = null;
let userFactionId = null;
let userFactionName = null;
let refreshTimer = null;
let lastChainCount = null;
let lastWarEndedNotified = false;
let chainWindowWarned = false;
let travelInProgress = false;
let lastTravelEndedNotified = false;

const USER_SCRIPTS_DIR = path.join(__dirname, 'scripts');
let userScripts = [];

function loadUserScripts() {
  try {
    userScripts = fs
      .readdirSync(USER_SCRIPTS_DIR)
      .filter((f) => f.endsWith('.js'))
      .sort();
  } catch {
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

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: 'Torn War Panel',
    icon: path.join(__dirname, 'assets', 'icon.png'),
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
  tornView = new WebContentsView({
    webPreferences: {
      // Attach the GM bridge preload so userscripts get GM_* APIs.
      preload: path.join(__dirname, 'torn-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.contentView.addChildView(panelView);
  mainWindow.contentView.addChildView(tornView);

  panelView.webContents.loadFile(path.join(__dirname, 'src', 'panel', 'index.html'));
  tornView.webContents.loadURL(TORN_URL);

  panelView.webContents.on('did-finish-load', () => {
    if (settings) panelView.webContents.send('settings-updated', settings);
    refreshAndBroadcast();
  });

  tornView.webContents.on('did-finish-load', () => {
    injectUserScripts(tornView.webContents);
  });

  tornView.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://www.torn.com/')) {
      tornView.webContents.loadURL(url);
      return { action: 'deny' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // Intercept regular link clicks (<a href>) that would navigate the torn
  // view away from torn.com. Opens non-torn links in the OS browser instead.
  tornView.webContents.on('will-navigate', (event, url) => {
    try {
      const u = new URL(url);
      const isTorn = u.hostname === 'www.torn.com' || u.hostname === 'torn.com';
      if (!isTorn) {
        event.preventDefault();
        shell.openExternal(url);
      }
    } catch {
      event.preventDefault();
    }
  });

  // Context menu (right-click) for the Torn view — Copy / Paste / Cut.
  // Without this, right-click in the embedded browser does nothing.
  const standardContextMenu = Menu.buildFromTemplate([
    { role: 'cut', label: 'Cut' },
    { role: 'copy', label: 'Copy' },
    { role: 'paste', label: 'Paste' },
    { type: 'separator' },
    { role: 'selectAll', label: 'Select All' },
  ]);
  tornView.webContents.on('context-menu', (_e, params) => {
    if (params.isEditable || params.selectionText) {
      standardContextMenu.popup(mainWindow);
    }
  });
  // Also enable context menu in the panel view for copying stats text.
  panelView.webContents.on('context-menu', (_e, params) => {
    if (params.selectionText) {
      standardContextMenu.popup(mainWindow);
    }
  });

  layoutViews();
  mainWindow.on('resize', layoutViews);
  mainWindow.show();

  // Attach zoom keyboard shortcuts to BOTH views so Ctrl+= / Ctrl+- / Ctrl+0
  // work regardless of which view has focus (the panel buttons, or the Torn
  // page itself).
  setupZoomShortcuts(panelView);
  setupZoomShortcuts(tornView);

  if (isDev) {
    panelView.webContents.openDevTools({ mode: 'detach' });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
    panelView = null;
    tornView = null;
    if (refreshTimer) clearInterval(refreshTimer);
  });
}

function layoutViews() {
  if (!mainWindow || !panelView || !tornView) return;
  const { width, height } = mainWindow.getContentBounds();
  panelView.setBounds({ x: 0, y: 0, width, height: PANEL_HEIGHT });
  tornView.setBounds({ x: 0, y: PANEL_HEIGHT, width, height: height - PANEL_HEIGHT });
}

function openSettings() {
  if (settingsWindow) {
    settingsWindow.focus();
    return;
  }
  settingsWindow = new BrowserWindow({
    parent: mainWindow,
    width: 520,
    height: 760,
    resizable: false,
    minimizable: false,
    maximizable: false,
    modal: true,
    title: 'Settings — Torn War Panel',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    backgroundColor: '#1a1a1a',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'settings-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  settingsWindow.loadFile(path.join(__dirname, 'src', 'settings', 'index.html'));
  settingsWindow.webContents.on('did-finish-load', () => {
    if (settings) settingsWindow.webContents.send('settings-updated', settings);
  });
  settingsWindow.on('closed', () => {
    settingsWindow = null;
  });
}

// ---------------------------------------------------------------------------
// Torn API clients
// ---------------------------------------------------------------------------

function tornGet(selections, idParam = '', extraParams = '') {
  return new Promise((resolve, reject) => {
    if (!apiKey) return reject(new Error('No API key set'));
    const idPart = idParam ? `id=${idParam}&` : '';
    const extra = extraParams ? `&${extraParams}` : '';
    const url = `https://api.torn.com/faction/?${idPart}selections=${selections}&key=${apiKey}${extra}`;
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
          // War template / type. The Torn v2 API may expose this as war_type,
          // type, or template. Per the official Torn wiki, ranked wars are a
          // "Tug of War" style fight, so we default to that if no field exists.
          const warType =
            liveWar.war_type ||
            liveWar.warType ||
            liveWar.type ||
            liveWar.template ||
            liveWar.war_template ||
            'Tug of War';
          out.war = {
            warId: liveWar.id || liveWar.war_id,
            start: liveWar.start,
            endsAt,
            secondsLeft: endsAt ? Math.max(0, endsAt - now) : 0,
            warType: String(warType),
            our: { name: ours.name, score: ours.score || 0, faction_id: ours.id },
            opp: { name: opp.name, score: opp.score || 0, faction_id: opp.id },
          };

          if (out.war.secondsLeft === 0 && !lastWarEndedNotified) {
            lastWarEndedNotified = true;
            const winner =
              out.war.our.score > out.war.opp.score
                ? `${out.war.our.name} won`
                : out.war.our.score < out.war.opp.score
                ? `${out.war.opp.name} won`
                : 'It was a tie';
            showNotification(
              'Ranked war ended',
              `${winner} (${out.war.our.score}–${out.war.opp.score}).`,
            );
          }
          if (out.war.secondsLeft > 0) lastWarEndedNotified = false;
        }
      }
    }
  }

  // ----- Enemy faction chain (when at ranked war) -----
  // Fetches the opponent faction's chain data so the panel can display both
  // chains side by side — like the Torn Chain Watcher userscript, but built
  // into the panel. Uses the same /faction/?selections=chain endpoint.
  out.enemyChain = null;
  if (out.war && out.war.opp && out.war.opp.faction_id) {
    try {
      const enemyData = await tornGet('chain', String(out.war.opp.faction_id));
      if (enemyData && enemyData.chain && typeof enemyData.chain.current === 'number') {
        const ec = enemyData.chain;
        const eNow = Math.floor(Date.now() / 1000);
        const eEnd = normalizeChainTimestamp(ec.end || ec.timeout, eNow);
        const eCooldown = normalizeChainTimestamp(ec.cooldown, eNow);
        out.enemyChain = {
          factionId: out.war.opp.faction_id,
          factionName: out.war.opp.name,
          current: ec.current || 0,
          max: ec.maximum || ec.max || 0,
          timeoutAt: eEnd,
          cooldownUntil: eCooldown,
          secondsLeft: eEnd ? Math.max(0, eEnd - eNow) : 0,
          cooldownLeft: eCooldown ? Math.max(0, eCooldown - eNow) : 0,
        };
      }
    } catch (e) {
      // Enemy chain fetch is best-effort; silently ignore errors.
      out.enemyChain = null;
    }
  }

  out.show = { ...settings.show };

  // ----- Faction news (headlines for the ticker) -----
  // Fetches the latest 10 news entries. Best-effort: silently fails if the
  // API key lacks Faction AA permission for the news selection.
  out.news = null;
  try {
    const newsData = await tornGet('news', String(userFactionId), 'limit=10');
    if (newsData && newsData.news && typeof newsData.news === 'object') {
      const items = [];
      for (const nid of Object.keys(newsData.news)) {
        const n = newsData.news[nid];
        if (!n) continue;
        const headline = n.headline || n.news || n.text || n.title || '';
        if (headline) {
          items.push({
            timestamp: Number(n.timestamp) || 0,
            headline: String(headline),
          });
        }
      }
      // Sort by timestamp desc (most recent first)
      items.sort((a, b) => b.timestamp - a.timestamp);
      out.news = items.slice(0, 10);
    }
  } catch (e) {
    out.news = null;
  }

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
    if (isTorn && tornView && !tornView.webContents.isDestroyed()) {
      tornView.webContents.loadURL(url);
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
    if (tornView && !tornView.webContents.isDestroyed()) {
      injectUserScripts(tornView.webContents);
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
  if (!tornView || !tornView.webContents || tornView.webContents.isDestroyed()) return 1;
  if (reset) {
    tornView.webContents.setZoomFactor(1);
    return 1;
  }
  const cur = tornView.webContents.getZoomFactor();
  const next = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, cur + delta));
  tornView.webContents.setZoomFactor(next);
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
  if (panelView) panelView.webContents.send('settings-updated', settings);
  if (settingsWindow) settingsWindow.webContents.send('settings-updated', settings);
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

ipcMain.handle('panel:open-settings', () => {
  openSettings();
  return { ok: true };
});

ipcMain.handle('panel:open-torn', (_evt, url) => {
  if (tornView && isValidTornUrl(url)) {
    tornView.webContents.loadURL(url);
    return { ok: true };
  }
  return { ok: false, error: 'Invalid URL' };
});

ipcMain.handle('panel:focus-torn', () => {
  if (tornView) tornView.webContents.focus();
  return { ok: true };
});

ipcMain.handle('settings:close', () => {
  if (settingsWindow) settingsWindow.close();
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
