# Torn War Panel

An Electron desktop app that embeds the **Torn City** browser and overlays a
**war / chain panel** on top, so you can monitor your faction's chain and ranked
war without alt-tabbing out of the game.

```
┌──────────────────────────────────────────────────────┐
│  War Panel  (90px, Torn dark theme)                  │
│  FACTION | CHAIN | RANKED WAR | ALERTS | Controls    │
├──────────────────────────────────────────────────────┤
│                                                      │
│   Torn game (https://www.torn.com)                   │
│   full browser, log in and play normally             │
│                                                      │
└──────────────────────────────────────────────────────┘
```

## Features

- **Embedded Torn browser** — log in, play, bank, attack, etc. exactly like normal.
- **Top war panel** showing:
  - **Chain**: current chain count, next bonus tier, progress bar, time left on the hit window, cooldown timer.
  - **Ranked War**: live score (you vs. opponent) with a green/red progress bar and end-timer.
  - **Alerts**: chain cooldown, last sync time, desktop notifications when the chain window is about to expire, when a chain milestone is hit, or when a ranked war ends.
- **Auto-detects your faction** from your Torn API key.
- **30s auto-refresh** + a manual **Refresh** button.
- **API key stored locally** with `electron-store` — never sent anywhere except `api.torn.com`.

## Install & Run

### Prerequisites

- [Node.js](https://nodejs.org/) 18 or newer.

### Run in dev

```bash
cd torn-war-panel
npm install
npm start
```

On first launch a **Settings** dialog appears. Paste your Torn API key (get one at
<https://www.torn.com/preferences.php#tab=api> under the API Key section) and click
**Save & Validate**. The app verifies the key against the Torn API, stores it
locally, then closes the dialog and starts pulling chain + war data.

### Build a distributable

```bash
# Windows installer (.exe in /release)
npm run dist:win

# macOS DMG
npm run dist:mac

# Linux AppImage
npm run dist:linux
```

The build output lands in `release/`.

## How it works

- **`main.js`** — Electron main process. Creates a `BaseWindow` (actually a
  `BrowserWindow`) and attaches two `WebContentsView`s:
  - the **panel view** (top 90px) loads `src/panel/index.html`;
  - the **Torn view** (fills the rest) loads `https://www.torn.com`.
- The main process owns the Torn API client (no CORS issues — it's Node's `https`
  module). Every 30 s it calls `/faction/?selections=basic,chain,rankedwars` and
  sends a normalized payload to the panel via `webContents.send('war-data-update', …)`.
- A 1-second ticker in `panel.js` re-formats the countdown timers locally so the
  UI ticks smoothly without spamming the API.
- The settings dialog (`src/settings/`) is a modal `BrowserWindow` that lets you
  paste/validate/clear the API key.

## Torn API endpoints used

| Endpoint | Purpose |
| --- | --- |
| `GET /user/?selections=profile` | Auto-detect your `faction_id`. |
| `GET /faction/?selections=basic,chain,rankedwars` | Chain count, hit window, cooldown, ranked war score, end time. |

Both use your personal API key. The app makes at most **1 call every 30 s** plus
one call on each manual Refresh — well under Torn's per-key rate limit.

## Userscripts (Tampermonkey / Greasemonkey)

The embedded Torn browser view comes with a built-in **GM_* polyfill**, so you
can drop Tampermonkey-style userscripts into `scripts/` and they'll run inside
the app — no browser extension needed.

Supported APIs: `GM_xmlhttpRequest` (cross-origin, no CORS — bridged through
the main process), `GM_getValue` / `GM_setValue` / `GM_deleteValue` /
`GM_listValues` (sync, persisted to `gm-storage.json`), `GM_addStyle`,
`GM_setClipboard`, `GM_openInTab`, `GM_registerMenuCommand`,
`GM_notification`, `GM_info`, `unsafeWindow`, plus the promise-based `GM.*`
variants. See [`scripts/README.md`](scripts/README.md) for the full matrix and
known limitations (`@require`, `@resource`, `@run-at document-start` are not
supported).

To use **FF Scouter V2**:

1. Save <https://greasyfork.org/en/scripts/535292-ff-scouter-v2/code> as
   `scripts/ff-scouter-v2.js`.
2. Restart the app (or press Ctrl+R in the Torn view).
3. On your Torn profile page, click the FF Scouter gear icon and paste your
   **FFScouter.com API key** (register at <https://ffscouter.com>).

## Privacy

- Your API key is stored in `electron-store`'s config file on your machine
  (`~/Library/Application Support/torn-war-panel/config.json` on macOS,
  `%APPDATA%/torn-war-panel/config.json` on Windows).
- The only outbound requests the app makes are to `api.torn.com` and to
  `www.torn.com` (the embedded game). No analytics, no telemetry, no third
  parties.

## Troubleshooting

- **Settings dialog didn't appear** — click the **Settings** button in the
  panel's top-right.
- **"Torn API error 2: Incorrect key"** — your API key is wrong or revoked.
  Generate a new one in Torn's preferences.
- **"Torn API error 7: … IP block"** — Torn temporarily blocked the IP. Wait a
  minute and hit Refresh.
- **Panel shows "No active war"** — that's correct when your faction isn't
  currently in a ranked war.
- **Chain shows "idle"** — correct when no chain is running and no cooldown is
  active.

## License

MIT.
