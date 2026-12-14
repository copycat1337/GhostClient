// ==UserScript==
// @name         Cortex - RW Auction Insights
// @namespace    https://torn-cortex.pages.dev/
// @version      4.37.5
// @description  The AAV (Average Auction Value) beside ranked-war weapons and armor on Torn's Auction House, from completed auction sales, with how the current bid compares. A plain AAV on the item market, bazaars, Items and display cases. No API key needed.
// @author       Cortex
// @match        https://www.torn.com/amarket.php*
// @match        https://www.torn.com/page.php?sid=ItemMarket*
// @match        https://www.torn.com/bazaar.php*
// @match        https://www.torn.com/item.php*
// @match        https://www.torn.com/displaycase.php*
// @run-at       document-end
// @homepageURL  https://torncortex.com
// @connect      torncortex.com
// @connect      api.torncortex.com
// @connect      torn-sentinel-api.somethingagainstme.workers.dev
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_xmlhttpRequest
// @grant        GM.xmlHttpRequest
// @inject-into  auto
// @license      MIT
// @noframes
// @downloadURL https://update.greasyfork.org/scripts/587466/Cortex%20-%20RW%20Auction%20Insights.user.js
// @updateURL https://update.greasyfork.org/scripts/587466/Cortex%20-%20RW%20Auction%20Insights.meta.js
// ==/UserScript==
//
// Shows the AAV (Average Auction Value) beside the ranked-war weapons and armor it can
// match on Torn's Auction House, with how the current bid compares. The item market,
// bazaars, Items and display cases get a plain AAV with no verdict, and each of those
// pages can be switched off in the panel's settings. It runs on no other Torn page.
//
// Reads: the Torn page you have open, while the tab is visible (and focused, on
// desktop). That is the item, perks, rolls, rarity and quality of the gear on screen,
// the id Torn gives each copy, and the current bid on the Auction House.
//
// Sends: those items, perks, rolls, rarities, qualities and copy ids, to
// api.torncortex.com, or to Cortex's backup address on workers.dev if that fails.
// Never a bid, a price, a name or a key. It makes no requests to Torn.
//
// Stores, on your device: item and perk names, refreshed weekly; the sales it has
// loaded, each item dropped 21 days after it was last loaded; and your settings.
// "Clear cached sales" in the settings deletes the sales.
//
// Needs no API key and no account.
//
// More: https://torncortex.com/companion
// Privacy: https://torncortex.com/privacy
// Generated from source. Do not edit by hand.

(() => {
  "use strict";
  var RW_RARITIES = /* @__PURE__ */ new Set(["yellow", "orange", "red"]);
  function hasPerk(x) {
    return (x.bonuses ?? []).some((b) => typeof b?.id === "number" && Number.isFinite(b.id));
  }
  function isRwRarity(rarity) {
    return typeof rarity === "string" && RW_RARITIES.has(rarity.toLowerCase());
  }
  function isRwGearSale(s) {
    return hasPerk(s) && isRwRarity(s.rarity);
  }
  var WARLORD_BONUS_ID = 81;
  var REVITALIZE_BONUS_ID = 41;
  var PERK_CLASS = {
    warlord: "Utility",
    revitalize: "Utility",
    stricken: "Utility",
    plunder: "Utility",
    proficience: "Utility",
    irradiate: "Utility",
    eviscerate: "Support",
    weaken: "Support",
    wither: "Support",
    slow: "Support",
    cripple: "Support",
    motivation: "Support",
    suppress: "Support",
    paralyze: "Support",
    "home run": "Support",
    stun: "Support",
    disarm: "Support",
    achilles: "Damage",
    assassinate: "Damage",
    backstab: "Damage",
    berserk: "Damage",
    bleed: "Damage",
    blindside: "Damage",
    bloodlust: "Damage",
    comeback: "Damage",
    conserve: "Damage",
    crusher: "Damage",
    cupid: "Damage",
    deadeye: "Damage",
    deadly: "Damage",
    "double-edged": "Damage",
    "double tap": "Damage",
    empower: "Damage",
    execute: "Damage",
    expose: "Damage",
    finale: "Damage",
    focus: "Damage",
    frenzy: "Damage",
    fury: "Damage",
    grace: "Damage",
    parry: "Damage",
    penetrate: "Damage",
    powerful: "Damage",
    puncture: "Damage",
    quicken: "Damage",
    rage: "Damage",
    roshambo: "Damage",
    smurf: "Damage",
    specialist: "Damage",
    "sure shot": "Damage",
    throttle: "Damage",
    "wind-up": "Damage"
  };
  function perkClassOf(title) {
    if (!title) return null;
    return PERK_CLASS[title.trim().toLowerCase()] ?? null;
  }
  var BONUS_CATALOG = [
    { id: 50, title: "Achilles" },
    { id: 72, title: "Assassinate" },
    { id: 52, title: "Backstab" },
    { id: 54, title: "Berserk" },
    { id: 57, title: "Bleed" },
    { id: 33, title: "Blindfire" },
    { id: 51, title: "Blindside" },
    { id: 85, title: "Bloodlust" },
    { id: 67, title: "Comeback" },
    { id: 55, title: "Conserve" },
    { id: 45, title: "Cripple" },
    { id: 49, title: "Crusher" },
    { id: 47, title: "Cupid" },
    { id: 63, title: "Deadeye" },
    { id: 62, title: "Deadly" },
    { id: 36, title: "Demoralize" },
    { id: 86, title: "Disarm" },
    { id: 105, title: "Double Tap" },
    { id: 74, title: "Double-edged" },
    { id: 87, title: "Empower" },
    { id: 56, title: "Eviscerate" },
    { id: 75, title: "Execute" },
    { id: 1, title: "Expose" },
    { id: 82, title: "Finale" },
    { id: 79, title: "Focus" },
    { id: 38, title: "Freeze" },
    { id: 80, title: "Frenzy" },
    { id: 64, title: "Fury" },
    { id: 53, title: "Grace" },
    { id: 34, title: "Hazardous" },
    { id: 83, title: "Home run" },
    { id: 115, title: "Immutable", label: "Immutable (Helmet)" },
    { id: 26, title: "Impassable" },
    { id: 17, title: "Impenetrable" },
    { id: 129, title: "Imperceptible", label: "Imperceptible (Helmet)" },
    { id: 22, title: "Imperviable", label: "Imperviable (Face Mask)" },
    { id: 15, title: "Impregnable" },
    { id: 92, title: "Insurmountable" },
    { id: 91, title: "Invulnerable", label: "Invulnerable (Gas Mask)" },
    { id: 102, title: "Irradiate" },
    { id: 121, title: "Irrepressible", label: "Irrepressible (Respirator)" },
    { id: 112, title: "Kinetokinesis", label: "Kinetokinesis (Hooves)" },
    { id: 89, title: "Lacerate" },
    { id: 61, title: "Motivation" },
    { id: 59, title: "Paralyze" },
    { id: 84, title: "Parry" },
    { id: 101, title: "Penetrate" },
    { id: 21, title: "Plunder" },
    { id: 68, title: "Powerful" },
    { id: 14, title: "Proficience" },
    { id: 66, title: "Puncture" },
    { id: 88, title: "Quicken" },
    { id: 90, title: "Radiation Protection" },
    { id: 65, title: "Rage" },
    { id: 41, title: "Revitalize" },
    { id: 43, title: "Roshambo" },
    { id: 120, title: "Shock" },
    { id: 44, title: "Slow" },
    { id: 104, title: "Smash" },
    { id: 73, title: "Smurf" },
    { id: 71, title: "Specialist" },
    { id: 35, title: "Spray" },
    { id: 37, title: "Storage" },
    { id: 20, title: "Stricken" },
    { id: 58, title: "Stun" },
    { id: 60, title: "Suppress" },
    { id: 78, title: "Sure Shot" },
    { id: 48, title: "Throttle" },
    { id: 103, title: "Toxin" },
    { id: 81, title: "Warlord" },
    { id: 46, title: "Weaken" },
    { id: 76, title: "Wind-up" },
    { id: 42, title: "Wither" }
  ];
  var BONUS_ALIASES = [
    { id: 116, title: "Immutable", label: "Immutable (Apron)" },
    { id: 117, title: "Immutable", label: "Immutable (Pants)" },
    { id: 118, title: "Immutable", label: "Immutable (Boots)" },
    { id: 119, title: "Immutable", label: "Immutable (Gloves)" },
    { id: 97, title: "Imperviable", label: "Imperviable (Body)" },
    { id: 98, title: "Imperviable", label: "Imperviable (Pants)" },
    { id: 99, title: "Imperviable", label: "Imperviable (Boots)" },
    { id: 100, title: "Imperviable", label: "Imperviable (Gloves)" },
    { id: 122, title: "Irrepressible", label: "Irrepressible (Body)" },
    { id: 123, title: "Irrepressible", label: "Irrepressible (Pants)" },
    { id: 124, title: "Irrepressible", label: "Irrepressible (Boots)" },
    { id: 125, title: "Irrepressible", label: "Irrepressible (Gloves)" },
    { id: 93, title: "Invulnerable", label: "Invulnerable (Body)" },
    { id: 94, title: "Invulnerable", label: "Invulnerable (Pants)" },
    { id: 95, title: "Invulnerable", label: "Invulnerable (Boots)" },
    { id: 96, title: "Invulnerable", label: "Invulnerable (Gloves)" },
    { id: 113, title: "Kinetokinesis", label: "Kinetokinesis (Clawshields)" },
    { id: 114, title: "Kinetokinesis", label: "Kinetokinesis (Visage)" },
    { id: 110, title: "Kinetokinesis", label: "Kinetokinesis (Spathe)" },
    { id: 130, title: "Imperceptible", label: "Imperceptible (Body)" },
    { id: 131, title: "Imperceptible", label: "Imperceptible (Pants)" },
    { id: 132, title: "Imperceptible", label: "Imperceptible (Boots)" },
    { id: 133, title: "Imperceptible", label: "Imperceptible (Gloves)" }
  ];
  var TITLE_BY_ID = new Map([...BONUS_CATALOG, ...BONUS_ALIASES].map((b) => [b.id, b.title]));
  function normalizeBonusName(name) {
    return String(name || "").toLowerCase().replace(/[\s-]/g, "");
  }
  var ID_BY_NORMALIZED_TITLE = new Map(
    [...BONUS_ALIASES, ...BONUS_CATALOG].map((b) => [normalizeBonusName(b.title), b.id])
  );
  var IDS_BY_NORMALIZED_TITLE = (() => {
    const map = /* @__PURE__ */ new Map();
    for (const b of [...BONUS_CATALOG, ...BONUS_ALIASES]) {
      const key = normalizeBonusName(b.title);
      const list = map.get(key);
      if (list) {
        if (!list.includes(b.id)) list.push(b.id);
      } else {
        map.set(key, [b.id]);
      }
    }
    return map;
  })();
  function bonusTitle(id) {
    return TITLE_BY_ID.get(id) ?? `Bonus #${id}`;
  }
  function bonusIdByTitle(name) {
    const key = normalizeBonusName(name);
    return key ? ID_BY_NORMALIZED_TITLE.get(key) ?? null : null;
  }
  function bonusIdsByTitle(name) {
    const key = normalizeBonusName(name);
    const ids = key ? IDS_BY_NORMALIZED_TITLE.get(key) : void 0;
    return ids ? [...ids] : [];
  }
  function registerBonusTitles(list) {
    if (!Array.isArray(list)) return 0;
    let added = 0;
    for (const entry of list) {
      const id = Number(entry?.id);
      const title = typeof entry?.title === "string" ? entry.title.trim() : "";
      if (!Number.isInteger(id) || id <= 0 || id >= 1e5 || TITLE_BY_ID.has(id)) continue;
      const key = normalizeBonusName(title);
      if (!key || title.length > 40) continue;
      TITLE_BY_ID.set(id, title);
      const family = IDS_BY_NORMALIZED_TITLE.get(key);
      if (family) family.push(id);
      else {
        IDS_BY_NORMALIZED_TITLE.set(key, [id]);
        ID_BY_NORMALIZED_TITLE.set(key, id);
      }
      added++;
    }
    return added;
  }
  var PERK_RARITY_RANGES = [
    { id: 50, title: "Achilles", unit: "percent", yellow: [50, 74], orange: [75, 112], red: [113, 169] },
    { id: 72, title: "Assassinate", unit: "percent", yellow: [50, 70], orange: [70, 100], red: [100, 148] },
    { id: 52, title: "Backstab", unit: "percent", yellow: [30, 43], orange: [37, 64], red: [44, 96] },
    { id: 54, title: "Berserk", unit: "percent", yellow: [20, 35], orange: [36, 58], red: [60, 88] },
    { id: 57, title: "Bleed", unit: "percent", yellow: [20, 30], orange: [31, 46], red: [48, 72] },
    { id: 51, title: "Blindside", unit: "percent", yellow: [25, 39], orange: [40, 62], red: [63, 97] },
    { id: 85, title: "Bloodlust", unit: "percent", yellow: [10, 12], orange: [12, 15], red: [15, 19] },
    { id: 67, title: "Comeback", unit: "percent", yellow: [50, 70], orange: [70, 99], red: [102, 138] },
    { id: 55, title: "Conserve", unit: "percent", yellow: [25, 30], orange: [30, 37], red: [38, 49] },
    { id: 45, title: "Cripple", unit: "percent", yellow: [20, 29], orange: [29, 41], red: [43, 63] },
    { id: 49, title: "Crusher", unit: "percent", yellow: [50, 74], orange: [75, 108], red: [114, 171] },
    { id: 47, title: "Cupid", unit: "percent", yellow: [50, 74], orange: [75, 111], red: [113, 168] },
    { id: 63, title: "Deadeye", unit: "percent", yellow: [25, 45], orange: [45, 74], red: [75, 123] },
    { id: 62, title: "Deadly", unit: "percent", yellow: [2, 3], orange: [4, 6], red: [7, 10] },
    { id: 86, title: "Disarm", unit: "turns", yellow: [3, 5], orange: [5, 9], red: [9, 15] },
    { id: 74, title: "Double-edged", unit: "percent", yellow: [10, 16], orange: [16, 24], red: [25, 40] },
    { id: 105, title: "Double Tap", unit: "percent", yellow: [15, 24], orange: [24, 36], red: [38, 57] },
    { id: 87, title: "Empower", unit: "percent", yellow: [50, 89], orange: [90, 147], red: [152, 245] },
    { id: 56, title: "Eviscerate", unit: "percent", yellow: [15, 19], orange: [19, 25], red: [25, 34] },
    { id: 75, title: "Execute", unit: "percent", yellow: [15, 18], orange: [18, 22], red: [23, 30] },
    { id: 1, title: "Expose", unit: "percent", yellow: [7, 9], orange: [9, 14], red: [14, 21] },
    { id: 82, title: "Finale", unit: "percent", yellow: [10, 12], orange: [12, 15], red: [13, 18] },
    { id: 79, title: "Focus", unit: "percent", yellow: [15, 19], orange: [19, 24], red: [25, 35] },
    { id: 80, title: "Frenzy", unit: "percent", yellow: [5, 7], orange: [7, 10], red: [10, 14] },
    { id: 64, title: "Fury", unit: "percent", yellow: [10, 16], orange: [16, 24], red: [25, 40] },
    { id: 53, title: "Grace", unit: "percent", yellow: [20, 36], orange: [36, 55], red: [60, 84] },
    { id: 83, title: "Home run", unit: "percent", yellow: [50, 59], orange: [60, 74], red: [71, 93] },
    { id: 102, title: "Irradiate", unit: "percent", yellow: [0, 19], orange: [0, 49], red: [26, 86] },
    { id: 61, title: "Motivation", unit: "percent", yellow: [15, 19], orange: [19, 25], red: [25, 35] },
    { id: 59, title: "Paralyze", unit: "percent", yellow: [5, 8], orange: [8, 12], red: [13, 18] },
    { id: 84, title: "Parry", unit: "percent", yellow: [50, 60], orange: [60, 74], red: [71, 95] },
    { id: 101, title: "Penetrate", unit: "percent", yellow: [25, 30], orange: [30, 37], red: [38, 49] },
    { id: 21, title: "Plunder", unit: "percent", yellow: [20, 26], orange: [26, 35], red: [35, 49] },
    { id: 68, title: "Powerful", unit: "percent", yellow: [15, 22], orange: [22, 32], red: [33, 50] },
    { id: 14, title: "Proficience", unit: "percent", yellow: [20, 28], orange: [28, 39], red: [40, 60] },
    { id: 66, title: "Puncture", unit: "percent", yellow: [15, 20], orange: [20, 27], red: [28, 39] },
    { id: 88, title: "Quicken", unit: "percent", yellow: [50, 89], orange: [90, 149], red: [150, 245] },
    { id: 65, title: "Rage", unit: "percent", yellow: [4, 6], orange: [7, 11], red: [11, 18] },
    { id: 41, title: "Revitalize", unit: "percent", yellow: [10, 13], orange: [13, 17], red: [18, 24] },
    { id: 43, title: "Roshambo", unit: "percent", yellow: [50, 73], orange: [75, 107], red: [113, 160] },
    { id: 44, title: "Slow", unit: "percent", yellow: [20, 29], orange: [29, 42], red: [43, 64] },
    { id: 73, title: "Smurf", unit: "percent", yellow: [1, 1], orange: [2, 3], red: [4, 4] },
    { id: 71, title: "Specialist", unit: "percent", yellow: [20, 28], orange: [28, 39], red: [40, 59] },
    { id: 20, title: "Stricken", unit: "percent", yellow: [30, 43], orange: [44, 63], red: [69, 99] },
    { id: 58, title: "Stun", unit: "percent", yellow: [10, 16], orange: [16, 25], red: [25, 40] },
    { id: 60, title: "Suppress", unit: "percent", yellow: [25, 32], orange: [30, 42], red: [43, 51] },
    { id: 78, title: "Sure Shot", unit: "percent", yellow: [3, 4], orange: [5, 8], red: [8, 12] },
    { id: 48, title: "Throttle", unit: "percent", yellow: [50, 74], orange: [75, 111], red: [113, 170] },
    { id: 81, title: "Warlord", unit: "percent", yellow: [15, 20], orange: [20, 27], red: [28, 45] },
    { id: 46, title: "Weaken", unit: "percent", yellow: [20, 29], orange: [29, 42], red: [43, 63] },
    { id: 76, title: "Wind-up", unit: "percent", yellow: [125, 145], orange: [145, 174], red: [175, 221] },
    { id: 42, title: "Wither", unit: "percent", yellow: [20, 29], orange: [29, 42], red: [43, 64] }
  ];
  var BY_ID = new Map(PERK_RARITY_RANGES.map((p) => [p.id, p]));
  var finite = (n) => typeof n === "number" && Number.isFinite(n);
  function normalizeRarity(rarity) {
    const r = String(rarity ?? "").toLowerCase();
    return r === "yellow" || r === "orange" || r === "red" ? r : null;
  }
  function perkRangeEntry(bonusId) {
    return BY_ID.get(bonusId) ?? null;
  }
  function perkRangeByTitle(name) {
    const id = bonusIdByTitle(name);
    return id == null ? null : perkRangeEntry(id);
  }
  function rollBandFor(bonusId, rarity) {
    const entry = BY_ID.get(bonusId);
    if (!entry || entry.unit !== "percent") return null;
    const r = normalizeRarity(rarity);
    if (!r) return null;
    return entry[r] ?? null;
  }
  function rollBandWidth(bonusId, rarity) {
    const band = rollBandFor(bonusId, rarity);
    return band ? band[1] - band[0] : null;
  }
  var POSITION_LABEL = { low: "low roll", mid: "medium roll", high: "high roll" };
  function classifyRollPosition(bonusId, rarity, value, tolerance = 0) {
    const band = rollBandFor(bonusId, rarity);
    if (!band || !finite(value)) return null;
    const [min, max] = band;
    const v = value;
    const inBand = v >= min - tolerance && v <= max + tolerance;
    let position;
    if (max <= min) {
      position = "high";
    } else {
      const third = (max - min) / 3;
      if (v < min + third) position = "low";
      else if (v < min + 2 * third) position = "mid";
      else position = "high";
    }
    return { position, inBand, min, max, label: POSITION_LABEL[position] };
  }
  function rollBandTolerance(bonusId, rarity, opts) {
    const width = rollBandWidth(bonusId, rarity);
    if (width == null) return null;
    if (opts.valueSensitive(bonusId)) return opts.tightTol;
    return Math.max(0, Math.min(opts.defaultTol, Math.floor(width / 2)));
  }
  var FORMAT_BY_TITLE = /* @__PURE__ */ new Map([["imperceptible", "stealth"]]);
  function perkRollFormat(name) {
    const entry = perkRangeByTitle(name);
    if (entry) return entry.unit;
    return FORMAT_BY_TITLE.get(normalizeBonusName(name)) ?? "percent";
  }
  var hundredths = (n) => (n / 100).toFixed(2);
  function formatPerkRoll(name, value) {
    switch (perkRollFormat(name)) {
      case "turns":
        return `${value}T`;
      case "hours":
        return `${value}h`;
      case "stealth":
        return `+${hundredths(value)}`;
      default:
        return `${value}%`;
    }
  }
  var ROLL_PCT_RE = /(\d+(?:\.\d+)?)\s*%/;
  var ROLL_TURNS_RE = /(\d+(?:\.\d+)?)\s*(?:T\b|turns?\b)/i;
  var ROLL_HOURS_RE = /(\d+(?:\.\d+)?)\s*(?:h\b|hours?\b)/i;
  var ROLL_STEALTH_RE = /(\d*\.\d+|\d+)\s*(?:increased\s+)?stealth\b/i;
  var ROLL_SIGNED_FRACTION_RE = /\+\s*(\d*\.\d+)/;
  var ROLL_BARE_FRACTION_RE = /(?:^|[^\d.])(0?\.\d+)(?![\d.])/;
  var rollNum = (m) => {
    if (!m) return null;
    const n = Number(m[1]);
    return Number.isFinite(n) ? n : null;
  };
  function parsePerkRollText(name, text) {
    const format = perkRollFormat(name);
    if (format === "turns") return rollNum(text.match(ROLL_TURNS_RE));
    if (format === "hours") return rollNum(text.match(ROLL_HOURS_RE));
    if (format === "stealth") {
      const m = text.match(ROLL_STEALTH_RE) ?? text.match(ROLL_SIGNED_FRACTION_RE) ?? text.match(ROLL_BARE_FRACTION_RE);
      const n = rollNum(m);
      if (n != null && m) return m[1].includes(".") ? Math.round(n * 100) : n;
      return rollNum(text.match(ROLL_PCT_RE));
    }
    if (perkRangeByTitle(name)) return rollNum(text.match(ROLL_PCT_RE));
    return rollNum(text.match(ROLL_PCT_RE)) ?? rollNum(text.match(ROLL_TURNS_RE)) ?? rollNum(text.match(ROLL_HOURS_RE));
  }
  var DEFAULT_WPV_CONFIG = {
    minComps: 4,
    minFitComps: 6,
    minQualitySpread: 8,
    minR2: 0.25,
    dealDiscount: 0.1,
    resaleTax: 0.05,
    minTrendSales: 8,
    minTrendHalf: 3,
    minTrendDays: 45,
    trendFlatThreshold: 0.05,
    sellUndercut: 0.02,
    outlierMadK: 4,
    minOutlierSamples: 6,
    qualityBandWidth: 15,
    minBandSales: 3,
    perkBandTight: 0,
    perkBandDefault: 2,
    minSurfaceComps: 10,
    minPerkSpread: 2,
    maxSurfaceCollinearity: 0.9,
    surfaceHalfLifeDays: 60,
    recencyHalfLifeDays: 45,
    itemTypes: ["weapon"]
  };
  function typeAllowed(sale, config) {
    return (config.itemTypes ?? ["weapon"]).includes((sale.type ?? "").toLowerCase());
  }
  var finite2 = (n) => typeof n === "number" && Number.isFinite(n);
  var round = (n) => Math.round(n);
  var RARITY_RANK = { grey: 0, gray: 0, yellow: 1, orange: 2, red: 3 };
  function dominantRarity(sales) {
    const counts = /* @__PURE__ */ new Map();
    for (const s of sales) {
      const r = typeof s.rarity === "string" ? s.rarity.toLowerCase() : "";
      if (r) counts.set(r, (counts.get(r) ?? 0) + 1);
    }
    if (counts.size === 0) return null;
    let best = null;
    let bestN = -1;
    for (const [r, n] of counts) {
      if (n > bestN || n === bestN && (RARITY_RANK[r] ?? -1) > (RARITY_RANK[best ?? ""] ?? -1)) {
        best = r;
        bestN = n;
      }
    }
    return best;
  }
  function median(sortedAsc) {
    const n = sortedAsc.length;
    if (n === 0) return 0;
    const mid = Math.floor(n / 2);
    return n % 2 ? sortedAsc[mid] : (sortedAsc[mid - 1] + sortedAsc[mid]) / 2;
  }
  function quantile(sortedAsc, q) {
    const n = sortedAsc.length;
    if (n === 0) return 0;
    if (n === 1) return sortedAsc[0];
    const pos = (n - 1) * q;
    const lo = Math.floor(pos);
    const frac = pos - lo;
    return lo + 1 < n ? sortedAsc[lo] + (sortedAsc[lo + 1] - sortedAsc[lo]) * frac : sortedAsc[lo];
  }
  function weightedMedian(pairs) {
    if (pairs.length === 0) return 0;
    const sorted = [...pairs].sort((a, b) => a.value - b.value);
    const total = sorted.reduce((s, x) => s + (x.weight > 0 ? x.weight : 0), 0);
    if (!(total > 0)) return median(sorted.map((x) => x.value));
    let cum = 0;
    for (const x of sorted) {
      cum += Math.max(0, x.weight);
      if (cum >= total / 2) return x.value;
    }
    return sorted[sorted.length - 1].value;
  }
  function recencyWeightedPrice(sales, halfLifeDays, now = Date.now()) {
    const hl = Math.max(1, halfLifeDays) * 86400;
    const nowSec = now / 1e3;
    const pairs = (sales ?? []).filter((s) => finite2(s.price) && s.price > 0).map((s) => ({ value: s.price, weight: finite2(s.timestamp) ? Math.pow(0.5, Math.max(0, nowSec - s.timestamp) / hl) : 1 }));
    return round(weightedMedian(pairs));
  }
  var MAD_TO_SIGMA = 1.4826;
  function rejectPriceOutliers(sales, config = DEFAULT_WPV_CONFIG) {
    const valid = (sales ?? []).filter((s) => finite2(s.price) && s.price > 0);
    if (valid.length < config.minOutlierSamples) return { kept: valid, removed: [] };
    const logs = valid.map((s) => Math.log(s.price)).sort((a, b) => a - b);
    const med = median(logs);
    const absDev = logs.map((x) => Math.abs(x - med)).sort((a, b) => a - b);
    const mad = median(absDev);
    if (!(mad > 0)) return { kept: valid, removed: [] };
    const threshold = config.outlierMadK * mad * MAD_TO_SIGMA;
    const kept = [];
    const removed = [];
    for (const s of valid) {
      if (Math.abs(Math.log(s.price) - med) <= threshold) kept.push(s);
      else removed.push(s);
    }
    if (removed.length > valid.length / 3) return { kept: valid, removed: [] };
    return { kept, removed };
  }
  function fitQualityModel(group, config) {
    const pts = group.filter((s) => finite2(s.quality)).map((s) => ({ x: s.quality, y: s.price }));
    if (pts.length < config.minFitComps) return null;
    const qMin = Math.min(...pts.map((p) => p.x));
    const qMax = Math.max(...pts.map((p) => p.x));
    if (qMax - qMin < config.minQualitySpread) return null;
    const now = Date.now() / 1e3;
    const decay = Math.LN2 / (config.recencyHalfLifeDays * 86400);
    const weights = group.filter((s) => finite2(s.quality)).map((s) => Math.exp(-decay * Math.max(0, now - s.timestamp)));
    const fit = wlsLinearFit(pts, weights);
    if (!fit) return null;
    return {
      n: fit.n,
      slope: Math.round(fit.slope),
      intercept: Math.round(fit.intercept),
      r2: Math.round(fit.r2 * 100) / 100,
      qualityMin: Math.round(qMin * 10) / 10,
      qualityMax: Math.round(qMax * 10) / 10
    };
  }
  function wlsLinearFit(pts, weights) {
    const n = pts.length;
    if (n < 3 || weights.length !== n) return null;
    let sw = 0, swx = 0, swy = 0, swxx = 0, swxy = 0;
    for (let i = 0; i < n; i++) {
      const w = weights[i];
      sw += w;
      swx += w * pts[i].x;
      swy += w * pts[i].y;
      swxx += w * pts[i].x * pts[i].x;
      swxy += w * pts[i].x * pts[i].y;
    }
    const denom = sw * swxx - swx * swx;
    if (Math.abs(denom) < 1e-10) return null;
    const slope = (sw * swxy - swx * swy) / denom;
    const intercept = (swy - slope * swx) / sw;
    let ssTot = 0, ssRes = 0;
    const yMean = swy / sw;
    for (let i = 0; i < n; i++) {
      const w = weights[i];
      const pred = slope * pts[i].x + intercept;
      ssRes += w * (pts[i].y - pred) ** 2;
      ssTot += w * (pts[i].y - yMean) ** 2;
    }
    const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;
    if (!Number.isFinite(slope) || !Number.isFinite(intercept)) return null;
    return { n, slope, intercept, r2 };
  }
  function pearson(xs, ys) {
    const n = xs.length;
    if (n < 2 || ys.length !== n) return null;
    let sx = 0, sy = 0;
    for (let i = 0; i < n; i++) {
      sx += xs[i];
      sy += ys[i];
    }
    const mx = sx / n, my = sy / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) {
      const dx = xs[i] - mx, dy = ys[i] - my;
      sxy += dx * dy;
      sxx += dx * dx;
      syy += dy * dy;
    }
    const denom = Math.sqrt(sxx * syy);
    return denom > 0 ? sxy / denom : null;
  }
  function det3(m) {
    return m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  }
  function solve3(A, b) {
    const d = det3(A);
    if (!Number.isFinite(d) || Math.abs(d) < 1e-6) return null;
    const col = (j) => A.map((row, i) => row.map((v, k) => k === j ? b[i] : v));
    const x0 = det3(col(0)) / d;
    const x1 = det3(col(1)) / d;
    const x2 = det3(col(2)) / d;
    return [x0, x1, x2].every((v) => Number.isFinite(v)) ? [x0, x1, x2] : null;
  }
  var round1 = (n) => Math.round(n * 10) / 10;
  function fitPerkQualityModel(group, bonusId, config = DEFAULT_WPV_CONFIG) {
    const pts = [];
    for (const s of group ?? []) {
      if (!finite2(s.price) || s.price <= 0 || !finite2(s.quality)) continue;
      const b = (s.bonuses ?? []).find((x) => x.id === bonusId && finite2(x.value));
      if (!b) continue;
      pts.push({ perk: b.value, q: s.quality, price: s.price, ts: finite2(s.timestamp) ? s.timestamp : 0 });
    }
    if (pts.length < config.minSurfaceComps) return null;
    const perks = pts.map((p) => p.perk);
    const quals = pts.map((p) => p.q);
    const perkMin = Math.min(...perks), perkMax = Math.max(...perks);
    const qMin = Math.min(...quals), qMax = Math.max(...quals);
    if (perkMax - perkMin < config.minPerkSpread) return null;
    const n = pts.length;
    const newestTs = Math.max(...pts.map((p) => p.ts));
    const halfLife = Math.max(1, config.surfaceHalfLifeDays) * 86400;
    const weightOf = (ts) => newestTs > 0 && ts > 0 ? Math.pow(0.5, (newestTs - ts) / halfLife) : 1;
    const qualityMedian = round1(median([...quals].sort((a, b) => a - b)));
    const corr = pearson(perks, quals);
    if (corr != null && Math.abs(corr) > config.maxSurfaceCollinearity) return null;
    if (qMax - qMin >= config.minQualitySpread) {
      let Sw = 0, Sx1 = 0, Sx2 = 0, Sy = 0, Sx1x1 = 0, Sx2x2 = 0, Sx1x2 = 0, Sx1y = 0, Sx2y = 0;
      for (const p of pts) {
        const w = weightOf(p.ts);
        Sw += w;
        Sx1 += w * p.perk;
        Sx2 += w * p.q;
        Sy += w * p.price;
        Sx1x1 += w * p.perk * p.perk;
        Sx2x2 += w * p.q * p.q;
        Sx1x2 += w * p.perk * p.q;
        Sx1y += w * p.perk * p.price;
        Sx2y += w * p.q * p.price;
      }
      const sol = solve3(
        [
          [Sw, Sx1, Sx2],
          [Sx1, Sx1x1, Sx1x2],
          [Sx2, Sx1x2, Sx2x2]
        ],
        [Sy, Sx1y, Sx2y]
      );
      if (!sol) return null;
      const [b0, b1, b2] = sol;
      const meanY2 = Sy / Sw;
      let ssTot2 = 0, ssRes2 = 0;
      for (const p of pts) {
        const w = weightOf(p.ts);
        const pred = b0 + b1 * p.perk + b2 * p.q;
        ssTot2 += w * (p.price - meanY2) ** 2;
        ssRes2 += w * (p.price - pred) ** 2;
      }
      const r22 = ssTot2 === 0 ? 0 : 1 - ssRes2 / ssTot2;
      if (!(r22 >= config.minR2)) return null;
      return {
        n,
        perkSlope: Math.round(b1),
        qualitySlope: Math.round(b2),
        intercept: Math.round(b0),
        r2: Math.round(r22 * 100) / 100,
        perkMin: round1(perkMin),
        perkMax: round1(perkMax),
        qualityMin: round1(qMin),
        qualityMax: round1(qMax),
        qualityMedian
      };
    }
    let Pw = 0, Px = 0, Py = 0, Pxx = 0, Pxy = 0;
    for (const p of pts) {
      const w = weightOf(p.ts);
      Pw += w;
      Px += w * p.perk;
      Py += w * p.price;
      Pxx += w * p.perk * p.perk;
      Pxy += w * p.perk * p.price;
    }
    const denom = Pw * Pxx - Px * Px;
    if (!Number.isFinite(denom) || Math.abs(denom) < 1e-6) return null;
    const slope = (Pw * Pxy - Px * Py) / denom;
    const intercept = (Py - slope * Px) / Pw;
    if (!Number.isFinite(slope) || !Number.isFinite(intercept)) return null;
    const meanY = Py / Pw;
    let ssTot = 0, ssRes = 0;
    for (const p of pts) {
      const w = weightOf(p.ts);
      const pred = intercept + slope * p.perk;
      ssTot += w * (p.price - meanY) ** 2;
      ssRes += w * (p.price - pred) ** 2;
    }
    const r2 = ssTot === 0 ? 0 : 1 - ssRes / ssTot;
    if (!(r2 >= config.minR2)) return null;
    return {
      n,
      perkSlope: Math.round(slope),
      qualitySlope: 0,
      intercept: Math.round(intercept),
      r2: Math.round(r2 * 100) / 100,
      perkMin: round1(perkMin),
      perkMax: round1(perkMax),
      qualityMin: round1(qMin),
      qualityMax: round1(qMax),
      qualityMedian
    };
  }
  var QUALITY_REFINE_MIN_R2 = 0.25;
  var MAX_QUALITY_NUDGE_SHARE = 0.35;
  var QUALITY_NUDGE_SHRINK = 0.5;
  function refineForQuality(baseValue, baselineQuality, actualQuality, plane) {
    if (!plane || plane.r2 < QUALITY_REFINE_MIN_R2 || !finite2(baselineQuality) || !finite2(actualQuality)) {
      return { value: baseValue, refined: false, shift: 0 };
    }
    const q = actualQuality;
    if (q < plane.qualityMin || q > plane.qualityMax) return { value: baseValue, refined: false, shift: 0 };
    const delta = q - baselineQuality;
    if (delta === 0) return { value: baseValue, refined: false, shift: 0 };
    const nudge = plane.qualitySlope * delta * QUALITY_NUDGE_SHRINK;
    const cap = Math.abs(baseValue) * MAX_QUALITY_NUDGE_SHARE;
    const clamped = Math.max(-cap, Math.min(cap, nudge));
    const value = Math.round(baseValue + clamped);
    const refined = value > 0 && clamped !== 0;
    return { value: value > 0 ? value : baseValue, refined, shift: refined ? clamped : 0 };
  }
  function shiftBand(low, high, shift) {
    if (!finite2(low) || !finite2(high)) return null;
    return { low: Math.round(low + shift), high: Math.round(high + shift) };
  }
  function copiesOf(rolls) {
    let sum = 0;
    let any = false;
    for (const r of rolls) {
      if (!finite2(r.distinctItems)) continue;
      any = true;
      sum += r.distinctItems;
    }
    return any ? sum : null;
  }
  function valuePerRoll(priceByValue, medianPrice, roll, actualQuality, plane) {
    const pbv = priceByValue.filter((p) => finite2(p.value) && finite2(p.median) && p.median > 0 && finite2(p.count));
    const totalComps = pbv.reduce((s, p) => s + p.count, 0);
    const refine = (value, baselineQuality) => refineForQuality(value, baselineQuality, actualQuality, plane);
    const statedAt = (baselineQuality, refined) => refined ? finite2(actualQuality) ? actualQuality : null : finite2(baselineQuality) ? baselineQuality : null;
    if (pbv.length === 0 || !finite2(roll)) {
      if (!finite2(medianPrice) || medianPrice <= 0) return null;
      const r2 = refine(medianPrice, null);
      return { value: round(r2.value), basis: "median", bound: null, comps: totalComps, qualityRefined: r2.refined, baselineQuality: statedAt(null, r2.refined), low: null, high: null, sourceRolls: [], sourceDistinctItems: null, predLow: null, predHigh: null };
    }
    const r = roll;
    const exact = pbv.find((p) => p.value === r);
    if (exact) {
      const ref = refine(exact.median, exact.qualityMedian);
      const band = shiftBand(exact.low, exact.high, ref.shift);
      const pband = shiftBand(exact.predLow, exact.predHigh, ref.shift);
      return { value: round(ref.value), basis: "roll", bound: null, comps: exact.count, qualityRefined: ref.refined, baselineQuality: statedAt(exact.qualityMedian, ref.refined), low: band?.low ?? null, high: band?.high ?? null, predLow: pband?.low ?? null, predHigh: pband?.high ?? null, sourceRolls: [exact.value], sourceDistinctItems: copiesOf([exact]) };
    }
    const sorted = [...pbv].sort((a, b) => a.value - b.value);
    const lo = [...sorted].reverse().find((p) => p.value < r) ?? null;
    const hi = sorted.find((p) => p.value > r) ?? null;
    if (lo && hi) {
      const t = (r - lo.value) / (hi.value - lo.value);
      const interpolated = lo.median + t * (hi.median - lo.median);
      const baselineQ = finite2(lo.qualityMedian) && finite2(hi.qualityMedian) ? lo.qualityMedian + t * (hi.qualityMedian - lo.qualityMedian) : null;
      const ref = refine(interpolated, baselineQ);
      const interpLow = finite2(lo.low) && finite2(hi.low) ? lo.low + t * (hi.low - lo.low) : null;
      const interpHigh = finite2(lo.high) && finite2(hi.high) ? lo.high + t * (hi.high - lo.high) : null;
      const band = shiftBand(interpLow, interpHigh, ref.shift);
      const interpPredLow = finite2(lo.predLow) && finite2(hi.predLow) ? lo.predLow + t * (hi.predLow - lo.predLow) : null;
      const interpPredHigh = finite2(lo.predHigh) && finite2(hi.predHigh) ? lo.predHigh + t * (hi.predHigh - lo.predHigh) : null;
      const pband = shiftBand(interpPredLow, interpPredHigh, ref.shift);
      return { value: round(ref.value), basis: "interp", bound: null, comps: lo.count + hi.count, qualityRefined: ref.refined, baselineQuality: statedAt(baselineQ, ref.refined), low: band?.low ?? null, high: band?.high ?? null, predLow: pband?.low ?? null, predHigh: pband?.high ?? null, sourceRolls: [lo.value, hi.value], sourceDistinctItems: copiesOf([lo, hi]) };
    }
    if (lo) {
      const ref = refine(lo.median, lo.qualityMedian);
      const band = shiftBand(lo.low, lo.high, ref.shift);
      const pband = shiftBand(lo.predLow, lo.predHigh, ref.shift);
      return { value: round(ref.value), basis: "roll", bound: "floor", comps: lo.count, qualityRefined: ref.refined, baselineQuality: statedAt(lo.qualityMedian, ref.refined), low: band?.low ?? null, high: band?.high ?? null, predLow: pband?.low ?? null, predHigh: pband?.high ?? null, sourceRolls: [lo.value], sourceDistinctItems: copiesOf([lo]) };
    }
    if (hi) {
      const ref = refine(hi.median, hi.qualityMedian);
      const band = shiftBand(hi.low, hi.high, ref.shift);
      const pband = shiftBand(hi.predLow, hi.predHigh, ref.shift);
      return { value: round(ref.value), basis: "roll", bound: "ceiling", comps: hi.count, qualityRefined: ref.refined, baselineQuality: statedAt(hi.qualityMedian, ref.refined), low: band?.low ?? null, high: band?.high ?? null, predLow: pband?.low ?? null, predHigh: pband?.high ?? null, sourceRolls: [hi.value], sourceDistinctItems: copiesOf([hi]) };
    }
    return null;
  }
  function fairValueOnSurfaceAt(surface, perkValue, quality) {
    if (!surface || !finite2(perkValue)) return null;
    const p = perkValue;
    const span = Math.max(0, surface.perkMax - surface.perkMin);
    const margin = Math.max(3, span * 0.25);
    let usedPerk = p;
    let perkBound = null;
    if (p > surface.perkMax) {
      if (p > surface.perkMax + margin) return null;
      usedPerk = surface.perkMax;
      perkBound = surface.perkSlope >= 0 ? "floor" : "ceiling";
    } else if (p < surface.perkMin) {
      if (p < surface.perkMin - margin) return null;
      usedPerk = surface.perkMin;
      perkBound = surface.perkSlope >= 0 ? "ceiling" : "floor";
    }
    const qInRange = finite2(quality) && quality >= surface.qualityMin && quality <= surface.qualityMax;
    const q = qInRange ? quality : surface.qualityMedian;
    const est = surface.intercept + surface.perkSlope * usedPerk + surface.qualitySlope * q;
    if (!finite2(est) || est <= 0) return null;
    return { value: Math.round(est), usedTypicalQuality: !qInRange, perkBound };
  }
  function qualityBands(group, config) {
    const width = config.qualityBandWidth > 0 ? config.qualityBandWidth : 15;
    const byBand = /* @__PURE__ */ new Map();
    for (const s of group) {
      if (!finite2(s.quality)) continue;
      const band = Math.floor(s.quality / width) * width;
      const arr = byBand.get(band);
      if (arr) arr.push(s);
      else byBand.set(band, [s]);
    }
    const out = [];
    for (const [band, sales] of byBand) {
      if (sales.length < config.minBandSales) continue;
      out.push({ band, bandWidth: width, sales: sales.length, median: recencyWeightedPrice(sales, config.recencyHalfLifeDays) });
    }
    out.sort((a, b) => a.band - b.band);
    return out;
  }
  function toRecentSale(sale) {
    return {
      saleId: finite2(sale.saleId) ? sale.saleId : null,
      timestamp: sale.timestamp,
      price: round(sale.price),
      quality: finite2(sale.quality) ? sale.quality : null,
      damage: finite2(sale.damage) ? sale.damage : null,
      accuracy: finite2(sale.accuracy) ? sale.accuracy : null,
      armor: finite2(sale.armor) ? sale.armor : null,
      perks: (sale.bonuses ?? []).map((b) => b.value).filter(finite2),
      sellerId: finite2(sale.sellerId) ? sale.sellerId : null,
      buyerId: finite2(sale.buyerId) ? sale.buyerId : null,
      sellerName: typeof sale.sellerName === "string" ? sale.sellerName : null,
      buyerName: typeof sale.buyerName === "string" ? sale.buyerName : null
    };
  }
  function representativeSales(sales, limit = 5) {
    const take = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;
    if (take === 0) return [];
    const valid = (sales ?? []).filter((s) => finite2(s.timestamp) && finite2(s.price) && s.price > 0);
    const perk = (s) => (s.bonuses ?? [])[0]?.value;
    const byNewest = [...valid].sort((a, b) => b.timestamp - a.timestamp || (b.saleId ?? -1) - (a.saleId ?? -1) || b.price - a.price);
    if (valid.length <= take) return byNewest.map(toRecentSale);
    const perks = valid.map(perk).filter(finite2);
    const spread = perks.length ? Math.max(...perks) - Math.min(...perks) : 0;
    if (perks.length < valid.length || spread < 1) return byNewest.slice(0, take).map(toRecentSale);
    const byPerk = [...valid].sort((a, b) => perk(a) - perk(b) || b.timestamp - a.timestamp);
    const chosen = /* @__PURE__ */ new Set([byPerk[0], byPerk[byPerk.length - 1]]);
    for (const s of byNewest) {
      if (chosen.size >= take) break;
      chosen.add(s);
    }
    return [...chosen].sort((a, b) => (perk(a) ?? 0) - (perk(b) ?? 0) || b.timestamp - a.timestamp).slice(0, take).map(toRecentSale);
  }
  function marketConcentration(sales) {
    const withSeller = (sales ?? []).filter((s) => finite2(s.sellerId));
    if (withSeller.length < 4) return null;
    const sellerCount = /* @__PURE__ */ new Map();
    const pairCount = /* @__PURE__ */ new Map();
    for (const s of withSeller) {
      const sid = s.sellerId;
      sellerCount.set(sid, (sellerCount.get(sid) ?? 0) + 1);
      if (finite2(s.buyerId)) {
        const k = `${sid}:${s.buyerId}`;
        pairCount.set(k, (pairCount.get(k) ?? 0) + 1);
      }
    }
    const n = withSeller.length;
    const topSeller = Math.max(...sellerCount.values());
    const topPair = pairCount.size ? Math.max(...pairCount.values()) : 0;
    return {
      uniqueSellers: sellerCount.size,
      topSellerShare: Math.round(topSeller / n * 100) / 100,
      topPairShare: Math.round(topPair / n * 100) / 100,
      sales: n
    };
  }
  function concentrationFlag(c) {
    if (!c || c.sales < 4) return null;
    if (c.topPairShare >= 0.5) return "wash";
    if (c.topSellerShare >= 0.6 && c.uniqueSellers <= 3) return "one-seller";
    return null;
  }
  function cohortStats(group, config) {
    const prices = group.map((s) => s.price).sort((a, b) => a - b);
    const times = group.map((s) => s.timestamp);
    const quals = group.map((s) => s.quality).filter(finite2);
    const oldest = Math.min(...times);
    const newest = Math.max(...times);
    const windowDays = newest > oldest ? (newest - oldest) / 86400 : null;
    return {
      comps: group.length,
      windowDays: windowDays != null ? Math.round(windowDays * 10) / 10 : null,
      perDay: windowDays && windowDays > 0 ? Math.round(group.length / windowDays * 100) / 100 : null,
      medianPrice: median(prices),
      recencyMedian: recencyWeightedPrice(group, config.recencyHalfLifeDays),
      lowPrice: prices[0],
      highPrice: prices[prices.length - 1],
      lowTrimmed: round(quantile(prices, 0.1)),
      highTrimmed: round(quantile(prices, 0.9)),
      qualityMin: quals.length ? Math.round(Math.min(...quals) * 10) / 10 : null,
      qualityMax: quals.length ? Math.round(Math.max(...quals) * 10) / 10 : null,
      qualityMedian: quals.length ? Math.round(median([...quals].sort((a, b) => a - b)) * 10) / 10 : null,
      priceSpread: (() => {
        const med = median(prices);
        return med > 0 ? Math.round((quantile(prices, 0.75) - quantile(prices, 0.25)) / med * 1e3) / 1e3 : 0;
      })(),
      model: fitQualityModel(group, config),
      recentSales: representativeSales(group, config.recentSalesLimit ?? 5),
      rarity: dominantRarity(group),
      bands: qualityBands(group, config),
      concentration: marketConcentration(group)
    };
  }
  function buildCohortValue(sales, config = DEFAULT_WPV_CONFIG) {
    const clean3 = rejectPriceOutliers(sales, config).kept.filter((s) => finite2(s.price) && s.price > 0 && finite2(s.timestamp));
    if (clean3.length === 0) return null;
    const stats = cohortStats(clean3, config);
    return { ...stats, trend: computePriceTrend(clean3, stats.model, config) };
  }
  var HIGH_IMPACT_PERK_IDS = /* @__PURE__ */ new Set([WARLORD_BONUS_ID, REVITALIZE_BONUS_ID]);
  function perkValueTolerance(bonusId, config = DEFAULT_WPV_CONFIG) {
    return HIGH_IMPACT_PERK_IDS.has(bonusId) ? config.perkBandTight : config.perkBandDefault;
  }
  function effectivePerkTolerance(bonusId, rarity, config = DEFAULT_WPV_CONFIG) {
    const ranged = rollBandTolerance(bonusId, rarity, {
      defaultTol: config.perkBandDefault,
      tightTol: config.perkBandTight,
      valueSensitive: (id) => HIGH_IMPACT_PERK_IDS.has(id)
    });
    return ranged ?? perkValueTolerance(bonusId, config);
  }
  function valueForRollBand(sales, target, config = DEFAULT_WPV_CONFIG) {
    if (!target.rarity || target.perks.length === 0 || target.perks.some((p) => !finite2(p.id) || !finite2(p.value))) return null;
    const wantRarity = target.rarity.toLowerCase();
    const base = (sales ?? []).filter((s) => {
      if (s.itemId !== target.itemId) return false;
      if ((s.rarity ?? "").toLowerCase() !== wantRarity) return false;
      const bs = (s.bonuses ?? []).filter((b) => finite2(b.id) && finite2(b.value));
      return bs.length >= 2 === target.wantDouble;
    });
    const within = (tol) => base.filter((s) => {
      const bs = (s.bonuses ?? []).filter((b) => finite2(b.id) && finite2(b.value));
      return target.perks.every((tp) => bs.some((b) => b.id === tp.id && Math.abs(b.value - tp.value) <= tol(tp.id)));
    });
    const exact = buildCohortValue(within(() => 0), config);
    if (exact && exact.comps >= config.minComps) return exact;
    const banded = buildCohortValue(within((id) => effectivePerkTolerance(id, target.rarity, config)), config);
    return banded && banded.comps >= config.minComps ? banded : null;
  }
  function fairValueAt(v, quality, config = DEFAULT_WPV_CONFIG) {
    const m = v.model;
    if (m && m.r2 >= config.minR2 && finite2(quality) && quality >= m.qualityMin && quality <= m.qualityMax) {
      const est = m.slope * quality + m.intercept;
      if (finite2(est) && est > 0) return { value: est, basis: "model" };
    }
    if (finite2(quality) && Array.isArray(v.bands) && v.bands.length > 0) {
      const q = quality;
      let match = v.bands.find((b) => q >= b.band && q < b.band + b.bandWidth);
      if (!match) {
        match = v.bands.reduce((best, b) => {
          const dBest = Math.min(Math.abs(q - best.band), Math.abs(q - (best.band + best.bandWidth)));
          const dCur = Math.min(Math.abs(q - b.band), Math.abs(q - (b.band + b.bandWidth)));
          return dCur < dBest ? b : best;
        });
      }
      if (match && match.median > 0) return { value: match.median, basis: "quality-band" };
    }
    return { value: finite2(v.recencyMedian) ? v.recencyMedian : v.medianPrice, basis: "median" };
  }
  function projectAuctionReturn(fairValue, currentBid, resaleTaxRate = DEFAULT_WPV_CONFIG.resaleTax) {
    if (!finite2(fairValue) || fairValue <= 0 || !finite2(currentBid) || currentBid <= 0) return null;
    if (!finite2(resaleTaxRate) || resaleTaxRate < 0 || resaleTaxRate >= 1) return null;
    const resaleTax = round(fairValue * resaleTaxRate);
    const netProceeds = round(fairValue - resaleTax);
    const netProfit = netProceeds - round(currentBid);
    return {
      currentBid: round(currentBid),
      fairValue: round(fairValue),
      resaleTaxRate,
      resaleTax,
      netProceeds,
      netProfit,
      roi: Math.round(netProfit / currentBid * 1e3) / 1e3,
      breakEvenBid: netProceeds
    };
  }
  function computePriceTrend(sales, model, config = DEFAULT_WPV_CONFIG) {
    const trustworthy = !!model && model.r2 >= config.minR2 && finite2(model.slope);
    const usable = (sales ?? []).filter(
      (s) => finite2(s.price) && s.price > 0 && finite2(s.timestamp) && (!trustworthy || finite2(s.quality))
    );
    if (usable.length < config.minTrendSales) return null;
    const sorted = [...usable].sort((a, b) => a.timestamp - b.timestamp);
    const spanDays = (sorted[sorted.length - 1].timestamp - sorted[0].timestamp) / 86400;
    if (!(spanDays >= config.minTrendDays)) return null;
    const quals = sorted.map((s) => s.quality).filter(finite2);
    const refQuality = quals.length ? median([...quals].sort((a, b) => a - b)) : 0;
    const priceOf = (s) => trustworthy && finite2(s.quality) ? s.price + model.slope * (refQuality - s.quality) : s.price;
    const mid = Math.floor(sorted.length / 2);
    const older = sorted.slice(0, mid);
    const recent = sorted.slice(mid);
    if (older.length < config.minTrendHalf || recent.length < config.minTrendHalf) return null;
    const olderMedian = median(older.map(priceOf).sort((a, b) => a - b));
    const recentMedian = median(recent.map(priceOf).sort((a, b) => a - b));
    if (!(olderMedian > 0)) return null;
    const changePct = (recentMedian - olderMedian) / olderMedian;
    const direction = Math.abs(changePct) < config.trendFlatThreshold ? "flat" : changePct > 0 ? "up" : "down";
    return {
      direction,
      changePct: Math.round(changePct * 1e3) / 1e3,
      recentMedian: round(recentMedian),
      olderMedian: round(olderMedian),
      recentSales: recent.length,
      olderSales: older.length,
      spanDays: Math.round(spanDays),
      qualityAdjusted: trustworthy
    };
  }
  function valueByWeaponPerk(sales, config = DEFAULT_WPV_CONFIG) {
    const valid = (sales ?? []).filter(
      (s) => typeAllowed(s, config) && isRwGearSale(s) && finite2(s.price) && s.price > 0 && finite2(s.timestamp) && finite2(s.itemId)
    );
    const groups = /* @__PURE__ */ new Map();
    const perkOf = /* @__PURE__ */ new Map();
    for (const s of valid) {
      for (const b of s.bonuses ?? []) {
        if (!finite2(b.id)) continue;
        const key = `${s.itemId}#${b.id}`;
        const arr = groups.get(key);
        if (arr) arr.push(s);
        else groups.set(key, [s]);
        if (!perkOf.has(key)) perkOf.set(key, { bonusId: b.id, title: b.title || `bonus ${b.id}` });
      }
    }
    const out = [];
    for (const [key, rawGroup] of groups) {
      const group = rejectPriceOutliers(rawGroup, config).kept;
      if (group.length < config.minComps) continue;
      const meta = perkOf.get(key);
      const rep = group[0];
      const stats = cohortStats(group, config);
      const perkValues = group.map((s) => (s.bonuses ?? []).find((b) => b.id === meta.bonusId)?.value).filter(finite2);
      out.push({
        itemId: rep.itemId,
        weaponName: rep.name ?? `item ${rep.itemId}`,
        subType: rep.subType,
        bonusId: meta.bonusId,
        perkTitle: meta.title,
        perkClass: perkClassOf(meta.title),
        perkValueMin: perkValues.length ? Math.min(...perkValues) : 0,
        perkValueMax: perkValues.length ? Math.max(...perkValues) : 0,
        ...stats,
        trend: computePriceTrend(group, stats.model, config)
      });
    }
    out.sort((a, b) => b.comps - a.comps || a.itemId - b.itemId || a.bonusId - b.bonusId);
    return out;
  }
  function valueByWeaponPerkSegmented(sales, config = DEFAULT_WPV_CONFIG) {
    const valid = (sales ?? []).filter(
      (s) => typeAllowed(s, config) && isRwGearSale(s) && finite2(s.price) && s.price > 0 && finite2(s.timestamp) && finite2(s.itemId)
    );
    const groups = /* @__PURE__ */ new Map();
    const metaOf = /* @__PURE__ */ new Map();
    for (const s of valid) {
      const bonuses = (s.bonuses ?? []).filter((b) => finite2(b.id));
      const perkCount = bonuses.length;
      const doublePerk = perkCount >= 2;
      const rarity = typeof s.rarity === "string" && s.rarity ? s.rarity.toLowerCase() : null;
      for (const b of bonuses) {
        const key = `${s.itemId}#${b.id}#${rarity ?? "unknown"}#${doublePerk ? "D" : "S"}`;
        const arr = groups.get(key);
        if (arr) arr.push(s);
        else groups.set(key, [s]);
        if (!metaOf.has(key)) metaOf.set(key, { bonusId: b.id, title: b.title || `bonus ${b.id}`, rarity, doublePerk, perkCount });
      }
    }
    const out = [];
    for (const [key, rawGroup] of groups) {
      const group = rejectPriceOutliers(rawGroup, config).kept;
      if (group.length < config.minComps) continue;
      const meta = metaOf.get(key);
      const rep = group[0];
      const stats = cohortStats(group, config);
      const perkValues = group.map((s) => (s.bonuses ?? []).find((b) => b.id === meta.bonusId)?.value).filter(finite2);
      out.push({
        itemId: rep.itemId,
        weaponName: rep.name ?? `item ${rep.itemId}`,
        subType: rep.subType,
        bonusId: meta.bonusId,
        perkTitle: meta.title,
        perkClass: perkClassOf(meta.title),
        perkValueMin: perkValues.length ? Math.min(...perkValues) : 0,
        perkValueMax: perkValues.length ? Math.max(...perkValues) : 0,
        ...stats,
        trend: computePriceTrend(group, stats.model, config),
        cohortRarity: meta.rarity,
        doublePerk: meta.doublePerk,
        perkCount: Math.max(...group.map((s) => (s.bonuses ?? []).filter((b) => finite2(b.id)).length), meta.perkCount),
        surface: meta.doublePerk ? null : fitPerkQualityModel(group, meta.bonusId, config)
      });
    }
    out.sort((a, b) => b.comps - a.comps || a.itemId - b.itemId || a.bonusId - b.bonusId);
    return out;
  }
  function perkRollSignatureKey(bonuses) {
    const normalized = (bonuses ?? []).filter((b) => finite2(b.id) && finite2(b.value)).map((b) => ({ id: b.id, value: Math.round(b.value * 1e3) / 1e3 })).sort((a, b) => a.id - b.id || a.value - b.value);
    return normalized.map((b) => `${b.id}:${b.value}`).join("+");
  }
  function valueByPerkSignature(sales, config = DEFAULT_WPV_CONFIG) {
    const valid = (sales ?? []).filter(
      (s) => typeAllowed(s, config) && isRwGearSale(s) && finite2(s.price) && s.price > 0 && finite2(s.timestamp) && finite2(s.itemId)
    );
    const groups = /* @__PURE__ */ new Map();
    const metaOf = /* @__PURE__ */ new Map();
    for (const s of valid) {
      const bs = (s.bonuses ?? []).filter((b) => finite2(b.id) && finite2(b.value)).map((b) => ({ ...b, value: Math.round(b.value * 1e3) / 1e3 })).sort((a, b) => a.id - b.id || a.value - b.value);
      if (bs.length === 0) continue;
      const rarity = (s.rarity ?? "").toLowerCase();
      const key = `${s.itemId}#${rarity}#${perkRollSignatureKey(bs)}`;
      const arr = groups.get(key);
      if (arr) arr.push(s);
      else groups.set(key, [s]);
      if (!metaOf.has(key)) {
        metaOf.set(key, {
          bonusIds: bs.map((b) => b.id),
          values: bs.map((b) => b.value),
          titles: bs.map((b) => b.title || `bonus ${b.id}`)
        });
      }
    }
    const out = [];
    for (const [key, rawGroup] of groups) {
      const group = rejectPriceOutliers(rawGroup, config).kept;
      if (group.length < config.minComps) continue;
      const meta = metaOf.get(key);
      const rep = group[0];
      const stats = cohortStats(group, config);
      out.push({
        itemId: rep.itemId,
        weaponName: rep.name ?? `item ${rep.itemId}`,
        subType: rep.subType,
        bonusIds: meta.bonusIds,
        perkValues: meta.values,
        perkTitles: meta.titles,
        perkClasses: meta.titles.map((t) => perkClassOf(t)),
        ...stats,
        trend: computePriceTrend(group, stats.model, config)
      });
    }
    out.sort((a, b) => b.bonusIds.length - a.bonusIds.length || b.comps - a.comps || a.itemId - b.itemId);
    return out;
  }
  var DOUBLE_PERK_PREMIUM = [
    { rarity: "orange", sales: 4792, median: 1.34, p25: 0.96, p75: 1.74 },
    { rarity: "red", sales: 123, median: 1.54, p25: 1.04, p75: 2.56 }
  ];
  var MIN_PREMIUM_SALES = 100;
  function doublePerkPremium(rarity) {
    if (!rarity) return null;
    const key = rarity.toLowerCase();
    const hit = DOUBLE_PERK_PREMIUM.find((p) => p.rarity === key);
    return hit && hit.sales >= MIN_PREMIUM_SALES ? hit : null;
  }
  function doublePerkRangeText(rarity) {
    const p = doublePerkPremium(rarity);
    if (!p) return null;
    const fmt = (n) => `${n.toFixed(1)}x`;
    return `Two-perk ${p.rarity} weapons usually sell for ${fmt(p.p25)} to ${fmt(p.p75)} the price of one perk alone, ${fmt(p.median)} typically, across ${p.sales.toLocaleString("en-US")} sales.`;
  }
  var BRIDGE_STEPS = [
    { from: "yellow", to: "orange" },
    { from: "orange", to: "red" }
  ];
  var PERK_BRIDGE_RATIOS = [
    { bonusId: 1, from: "yellow", to: "orange", ratio: 3.258, pairs: 51 },
    { bonusId: 14, from: "yellow", to: "orange", ratio: 3.667, pairs: 11 },
    { bonusId: 20, from: "yellow", to: "orange", ratio: 3.436, pairs: 4 },
    { bonusId: 21, from: "yellow", to: "orange", ratio: 4.568, pairs: 32 },
    { bonusId: 41, from: "yellow", to: "orange", ratio: 10.194, pairs: 11 },
    { bonusId: 42, from: "yellow", to: "orange", ratio: 4.141, pairs: 37 },
    { bonusId: 43, from: "yellow", to: "orange", ratio: 3.041, pairs: 8 },
    { bonusId: 44, from: "yellow", to: "orange", ratio: 3.367, pairs: 30 },
    { bonusId: 45, from: "yellow", to: "orange", ratio: 3.043, pairs: 17 },
    { bonusId: 46, from: "yellow", to: "orange", ratio: 3.792, pairs: 30 },
    { bonusId: 47, from: "yellow", to: "orange", ratio: 2.946, pairs: 35 },
    { bonusId: 48, from: "yellow", to: "orange", ratio: 2.929, pairs: 26 },
    { bonusId: 49, from: "yellow", to: "orange", ratio: 3.081, pairs: 10 },
    { bonusId: 50, from: "yellow", to: "orange", ratio: 2.969, pairs: 35 },
    { bonusId: 51, from: "yellow", to: "orange", ratio: 2.978, pairs: 7 },
    { bonusId: 52, from: "yellow", to: "orange", ratio: 2.983, pairs: 10 },
    { bonusId: 53, from: "yellow", to: "orange", ratio: 4.172, pairs: 9 },
    { bonusId: 54, from: "yellow", to: "orange", ratio: 3.502, pairs: 10 },
    { bonusId: 55, from: "yellow", to: "orange", ratio: 2.902, pairs: 26 },
    { bonusId: 56, from: "yellow", to: "orange", ratio: 6.05, pairs: 28 },
    { bonusId: 57, from: "yellow", to: "orange", ratio: 4.894, pairs: 28 },
    { bonusId: 58, from: "yellow", to: "orange", ratio: 3.001, pairs: 22 },
    { bonusId: 59, from: "yellow", to: "orange", ratio: 3.419, pairs: 5 },
    { bonusId: 60, from: "yellow", to: "orange", ratio: 4.134, pairs: 5 },
    { bonusId: 61, from: "yellow", to: "orange", ratio: 5, pairs: 49 },
    { bonusId: 62, from: "yellow", to: "orange", ratio: 3.077, pairs: 7 },
    { bonusId: 63, from: "yellow", to: "orange", ratio: 3.07, pairs: 41 },
    { bonusId: 64, from: "yellow", to: "orange", ratio: 3.031, pairs: 30 },
    { bonusId: 65, from: "yellow", to: "orange", ratio: 3.439, pairs: 32 },
    { bonusId: 66, from: "yellow", to: "orange", ratio: 3.422, pairs: 26 },
    { bonusId: 67, from: "yellow", to: "orange", ratio: 2.761, pairs: 11 },
    { bonusId: 68, from: "yellow", to: "orange", ratio: 3.19, pairs: 49 },
    { bonusId: 71, from: "yellow", to: "orange", ratio: 2.974, pairs: 55 },
    { bonusId: 72, from: "yellow", to: "orange", ratio: 3.15, pairs: 35 },
    { bonusId: 73, from: "yellow", to: "orange", ratio: 14.317, pairs: 4 },
    { bonusId: 74, from: "yellow", to: "orange", ratio: 3.03, pairs: 11 },
    { bonusId: 75, from: "yellow", to: "orange", ratio: 8.953, pairs: 16 },
    { bonusId: 76, from: "yellow", to: "orange", ratio: 2.967, pairs: 29 },
    { bonusId: 78, from: "yellow", to: "orange", ratio: 3.196, pairs: 12 },
    { bonusId: 79, from: "yellow", to: "orange", ratio: 3.115, pairs: 12 },
    { bonusId: 80, from: "yellow", to: "orange", ratio: 3.203, pairs: 30 },
    { bonusId: 81, from: "yellow", to: "orange", ratio: 4.186, pairs: 40 },
    { bonusId: 82, from: "yellow", to: "orange", ratio: 3.251, pairs: 5 },
    { bonusId: 83, from: "yellow", to: "orange", ratio: 3.206, pairs: 11 },
    { bonusId: 84, from: "yellow", to: "orange", ratio: 4.944, pairs: 11 },
    { bonusId: 85, from: "yellow", to: "orange", ratio: 5.823, pairs: 11 },
    { bonusId: 86, from: "yellow", to: "orange", ratio: 3.208, pairs: 59 },
    { bonusId: 87, from: "yellow", to: "orange", ratio: 3.756, pairs: 31 },
    { bonusId: 88, from: "yellow", to: "orange", ratio: 4.508, pairs: 38 },
    { bonusId: 101, from: "yellow", to: "orange", ratio: 3.169, pairs: 26 },
    { bonusId: 102, from: "yellow", to: "orange", ratio: 2.666, pairs: 9 },
    { bonusId: 105, from: "yellow", to: "orange", ratio: 3.145, pairs: 16 },
    { bonusId: 1, from: "orange", to: "red", ratio: 6.325, pairs: 21 },
    { bonusId: 14, from: "orange", to: "red", ratio: 6.064, pairs: 5 },
    { bonusId: 42, from: "orange", to: "red", ratio: 6.23, pairs: 14 },
    { bonusId: 44, from: "orange", to: "red", ratio: 6.654, pairs: 10 },
    { bonusId: 45, from: "orange", to: "red", ratio: 4.331, pairs: 6 },
    { bonusId: 46, from: "orange", to: "red", ratio: 3.902, pairs: 10 },
    { bonusId: 47, from: "orange", to: "red", ratio: 3.164, pairs: 5 },
    { bonusId: 48, from: "orange", to: "red", ratio: 3.01, pairs: 6 },
    { bonusId: 50, from: "orange", to: "red", ratio: 3.465, pairs: 5 },
    { bonusId: 51, from: "orange", to: "red", ratio: 4.103, pairs: 3 },
    { bonusId: 55, from: "orange", to: "red", ratio: 4.196, pairs: 13 },
    { bonusId: 56, from: "orange", to: "red", ratio: 5.979, pairs: 5 },
    { bonusId: 57, from: "orange", to: "red", ratio: 5.365, pairs: 8 },
    { bonusId: 58, from: "orange", to: "red", ratio: 4.44, pairs: 4 },
    { bonusId: 61, from: "orange", to: "red", ratio: 7.442, pairs: 18 },
    { bonusId: 62, from: "orange", to: "red", ratio: 3.687, pairs: 6 },
    { bonusId: 63, from: "orange", to: "red", ratio: 6.093, pairs: 15 },
    { bonusId: 65, from: "orange", to: "red", ratio: 8.859, pairs: 3 },
    { bonusId: 66, from: "orange", to: "red", ratio: 3.605, pairs: 6 },
    { bonusId: 67, from: "orange", to: "red", ratio: 4.614, pairs: 6 },
    { bonusId: 68, from: "orange", to: "red", ratio: 5.279, pairs: 19 },
    { bonusId: 71, from: "orange", to: "red", ratio: 4.391, pairs: 18 },
    { bonusId: 72, from: "orange", to: "red", ratio: 4.572, pairs: 13 },
    { bonusId: 74, from: "orange", to: "red", ratio: 4.856, pairs: 3 },
    { bonusId: 75, from: "orange", to: "red", ratio: 10.704, pairs: 6 },
    { bonusId: 76, from: "orange", to: "red", ratio: 4.331, pairs: 6 },
    { bonusId: 78, from: "orange", to: "red", ratio: 7.483, pairs: 7 },
    { bonusId: 79, from: "orange", to: "red", ratio: 6.277, pairs: 4 },
    { bonusId: 80, from: "orange", to: "red", ratio: 6.519, pairs: 7 },
    { bonusId: 81, from: "orange", to: "red", ratio: 4.736, pairs: 6 },
    { bonusId: 83, from: "orange", to: "red", ratio: 7.377, pairs: 3 },
    { bonusId: 86, from: "orange", to: "red", ratio: 5.445, pairs: 18 },
    { bonusId: 87, from: "orange", to: "red", ratio: 6.526, pairs: 6 },
    { bonusId: 88, from: "orange", to: "red", ratio: 5.646, pairs: 15 },
    { bonusId: 105, from: "orange", to: "red", ratio: 4.939, pairs: 8 }
  ];
  var GLOBAL_BRIDGE_RATIOS = [
    { from: "yellow", to: "orange", ratio: 3.341, pairs: 1193 },
    { from: "orange", to: "red", ratio: 5.346, pairs: 318 }
  ];
  var BRIDGE_BAND = {
    "yellow>orange": { pairTight: 0.224, pairFair: 0.389, pairNoisy: 0.532, perk: 0.404, global: 0.422 },
    "orange>red": { pairTight: 0.275, pairFair: 0.498, pairNoisy: 0.738, perk: 0.476, global: 0.53 }
  };
  var BRIDGE_CV_TIGHT = 0.3;
  var BRIDGE_CV_NOISY = 0.5;
  var BRIDGE_MIN_FROM_COMPS = 4;
  var BRIDGE_MIN_PAIR_COMPS = 3;
  var BRIDGE_WIDE_RATIO = 3;
  var finite3 = (v) => typeof v === "number" && Number.isFinite(v);
  var norm = (r) => (r ?? "").toLowerCase();
  function isBridgeStep(from, to) {
    const f = norm(from);
    const t = norm(to);
    return BRIDGE_STEPS.some((s) => s.from === f && s.to === t);
  }
  function perkBridgeRatio(bonusId, from, to) {
    if (!finite3(bonusId)) return null;
    const f = norm(from);
    const t = norm(to);
    return PERK_BRIDGE_RATIOS.find((r) => r.bonusId === bonusId && r.from === f && r.to === t) ?? null;
  }
  function globalBridgeRatio(from, to) {
    const f = norm(from);
    const t = norm(to);
    return GLOBAL_BRIDGE_RATIOS.find((r) => r.from === f && r.to === t) ?? null;
  }
  function bandFor(from, to, scope, cv) {
    const key = `${norm(from)}>${norm(to)}`;
    const row = BRIDGE_BAND[key];
    if (!row) return 0.5;
    if (scope === "global") return row.global;
    if (scope === "perk") return row.perk;
    if (!finite3(cv)) return row.pairFair;
    return cv < BRIDGE_CV_TIGHT ? row.pairTight : cv < BRIDGE_CV_NOISY ? row.pairFair : row.pairNoisy;
  }
  function bridgeRarityValue(input) {
    const { from, to, fromMedian, fromComps, bonusId } = input;
    if (!isBridgeStep(from, to)) return null;
    if (!finite3(fromMedian) || fromMedian <= 0) return null;
    if (!finite3(fromComps) || fromComps < BRIDGE_MIN_FROM_COMPS) return null;
    let ratio = null;
    let scope = "global";
    let evidence = 0;
    let cv = null;
    if (finite3(input.pairRatio) && input.pairRatio > 0 && finite3(input.pairComps) && input.pairComps >= BRIDGE_MIN_PAIR_COMPS) {
      ratio = input.pairRatio;
      scope = "pair";
      evidence = input.pairComps;
      cv = finite3(input.pairCv) ? input.pairCv : null;
    } else {
      const perk = perkBridgeRatio(bonusId, from, to);
      if (perk) {
        ratio = perk.ratio;
        scope = "perk";
        evidence = perk.pairs;
      } else {
        const g = globalBridgeRatio(from, to);
        if (!g) return null;
        ratio = g.ratio;
        scope = "global";
        evidence = g.pairs;
      }
    }
    if (!finite3(ratio) || ratio <= 0) return null;
    const value = Math.round(fromMedian * ratio);
    if (!(value > 0)) return null;
    const halfWidth = bandFor(from, to, scope, cv);
    const low = Math.round(value * (1 - Math.min(0.95, halfWidth)));
    const high = Math.round(value * (1 + halfWidth));
    return {
      value,
      low: Math.max(1, low),
      high,
      ratio,
      scope,
      evidence,
      halfWidth,
      from: norm(from),
      to: norm(to),
      wide: high / Math.max(1, low) > BRIDGE_WIDE_RATIO
    };
  }
  function bridgeDisclosure(b, fromComps) {
    const times = `${b.ratio.toFixed(1)}x`;
    const base = `Laddered up from ${b.from} (${fromComps} ${fromComps === 1 ? "sale" : "sales"}) at ${times}`;
    const src = b.scope === "pair" ? `, the step measured on this weapon and perk (${b.evidence} ${b.to} ${b.evidence === 1 ? "sale" : "sales"})` : b.scope === "perk" ? `, the typical step for this perk across ${b.evidence} weapons` : `, the market-wide step across ${b.evidence} weapon and perk pairs`;
    return `${base}${src}. The roll is not distinguished within the tier.`;
  }
  var PERK_PREMIUMS = [
    { bonusId: 41, ratio: 6.473, p25: 4.412, p75: 13.9, n: 128, pairs: 59 },
    { bonusId: 85, ratio: 6.427, p25: 3.261, p75: 8.851, n: 24, pairs: 15 },
    { bonusId: 84, ratio: 5.175, p25: 4.377, p75: 8.228, n: 33, pairs: 24 },
    { bonusId: 81, ratio: 3.94, p25: 2.504, p75: 6.31, n: 375, pairs: 194 },
    { bonusId: 75, ratio: 2.819, p25: 2.038, p75: 3.956, n: 210, pairs: 107 },
    { bonusId: 56, ratio: 2.563, p25: 1.775, p75: 3.745, n: 159, pairs: 94 },
    { bonusId: 101, ratio: 2.438, p25: 1.724, p75: 3.245, n: 158, pairs: 82 },
    { bonusId: 61, ratio: 2.332, p25: 1.769, p75: 3.39, n: 433, pairs: 215 },
    { bonusId: 57, ratio: 2.178, p25: 1.718, p75: 3.718, n: 177, pairs: 90 },
    { bonusId: 88, ratio: 2.062, p25: 1.554, p75: 2.926, n: 383, pairs: 180 },
    { bonusId: 42, ratio: 2.06, p25: 1.531, p75: 3.027, n: 360, pairs: 176 },
    { bonusId: 63, ratio: 2.055, p25: 1.462, p75: 3.241, n: 192, pairs: 120 },
    { bonusId: 66, ratio: 1.997, p25: 1.546, p75: 2.695, n: 195, pairs: 116 },
    { bonusId: 21, ratio: 1.96, p25: 1.497, p75: 2.756, n: 165, pairs: 92 },
    { bonusId: 87, ratio: 1.931, p25: 1.51, p75: 2.999, n: 129, pairs: 77 },
    { bonusId: 65, ratio: 1.901, p25: 1.496, p75: 3.06, n: 104, pairs: 69 },
    { bonusId: 44, ratio: 1.829, p25: 1.418, p75: 2.647, n: 248, pairs: 115 },
    { bonusId: 105, ratio: 1.823, p25: 1.443, p75: 2.52, n: 190, pairs: 90 },
    { bonusId: 68, ratio: 1.803, p25: 1.47, p75: 2.511, n: 436, pairs: 210 },
    { bonusId: 14, ratio: 1.768, p25: 1.291, p75: 2.248, n: 177, pairs: 67 },
    { bonusId: 72, ratio: 1.698, p25: 1.4, p75: 2.421, n: 409, pairs: 192 },
    { bonusId: 80, ratio: 1.69, p25: 1.439, p75: 2.152, n: 123, pairs: 79 },
    { bonusId: 1, ratio: 1.688, p25: 1.39, p75: 2.313, n: 485, pairs: 242 },
    { bonusId: 46, ratio: 1.648, p25: 1.459, p75: 2.25, n: 281, pairs: 162 },
    { bonusId: 64, ratio: 1.641, p25: 1.357, p75: 2.019, n: 161, pairs: 99 },
    { bonusId: 86, ratio: 1.588, p25: 1.359, p75: 1.962, n: 499, pairs: 252 },
    { bonusId: 45, ratio: 1.575, p25: 1.367, p75: 1.953, n: 143, pairs: 65 },
    { bonusId: 79, ratio: 1.551, p25: 1.367, p75: 2.203, n: 89, pairs: 55 },
    { bonusId: 102, ratio: 1.545, p25: 1.132, p75: 1.779, n: 32, pairs: 22 },
    { bonusId: 62, ratio: 1.54, p25: 1.4, p75: 1.996, n: 104, pairs: 43 },
    { bonusId: 78, ratio: 1.527, p25: 1.178, p75: 1.912, n: 140, pairs: 76 },
    { bonusId: 83, ratio: 1.518, p25: 1.214, p75: 1.952, n: 47, pairs: 28 },
    { bonusId: 58, ratio: 1.509, p25: 1.304, p75: 1.88, n: 129, pairs: 71 },
    { bonusId: 71, ratio: 1.474, p25: 1.087, p75: 1.883, n: 567, pairs: 270 },
    { bonusId: 51, ratio: 1.463, p25: 1.262, p75: 1.677, n: 122, pairs: 57 },
    { bonusId: 49, ratio: 1.44, p25: 1.231, p75: 1.632, n: 37, pairs: 26 },
    { bonusId: 55, ratio: 1.403, p25: 1.047, p75: 1.724, n: 283, pairs: 152 },
    { bonusId: 52, ratio: 1.356, p25: 0.733, p75: 1.504, n: 36, pairs: 26 },
    { bonusId: 47, ratio: 1.323, p25: 0.949, p75: 1.51, n: 255, pairs: 159 },
    { bonusId: 53, ratio: 1.268, p25: 0.976, p75: 1.486, n: 50, pairs: 31 },
    { bonusId: 43, ratio: 1.24, p25: 0.816, p75: 1.485, n: 33, pairs: 27 },
    { bonusId: 76, ratio: 1.236, p25: 0.85, p75: 1.534, n: 117, pairs: 62 },
    { bonusId: 54, ratio: 1.18, p25: 0.849, p75: 1.455, n: 57, pairs: 36 },
    { bonusId: 50, ratio: 1.178, p25: 0.741, p75: 1.444, n: 270, pairs: 150 },
    { bonusId: 67, ratio: 1.177, p25: 0.702, p75: 1.465, n: 55, pairs: 29 },
    { bonusId: 48, ratio: 1.056, p25: 0.726, p75: 1.429, n: 276, pairs: 142 },
    { bonusId: 74, ratio: 1.043, p25: 0.723, p75: 1.406, n: 49, pairs: 30 }
  ];
  var BY_ID2 = new Map(PERK_PREMIUMS.map((p) => [p.bonusId, p]));
  var PREMIUM_MIN_N = 20;
  var PREMIUM_MIN_REF_SALES = 6;
  var DOUBLE_PERK_RARITIES = /* @__PURE__ */ new Set(["orange", "red"]);
  var DISAGREE_DIFFER = 1.5;
  var DISAGREE_CONFLICT = 2.5;
  var CONFLICT_SPAN_PAD = 0.2;
  var PREMIUM_BAND = {
    /** Orange, both estimates agreeing (or only one available): captured 78%. */
    agree: 0.45,
    /** Orange, estimates 1.5x-2.5x apart: captured 74%. */
    differ: 0.6,
    /** Red priced off a real red tier median: captured 71%. */
    redOwn: 0.6,
    /** Red priced off a bridged base: captured 73%. */
    redBridged: 0.75
  };
  var finite4 = (n) => typeof n === "number" && Number.isFinite(n);
  var norm2 = (r) => r.trim().toLowerCase();
  function perkPremium(bonusId) {
    if (!finite4(bonusId)) return null;
    const p = BY_ID2.get(bonusId);
    return p && p.n >= PREMIUM_MIN_N ? p : null;
  }
  function isDoublePerkRarity(rarity) {
    return typeof rarity === "string" && DOUBLE_PERK_RARITIES.has(norm2(rarity));
  }
  function composeDoublePerkValue(rarity, sides) {
    if (!isDoublePerkRarity(rarity) || sides.length !== 2) return null;
    const estimates = [];
    for (let i = 0; i < 2; i++) {
      const added = perkPremium(sides[i].bonusId);
      const partner = sides[1 - i];
      if (!added || !finite4(partner.refValue) || partner.refValue <= 0 || !partner.refScope) continue;
      if (partner.refScope === "bridge-global") continue;
      if (partner.refScope === "own" && finite4(partner.refSales) && partner.refSales < PREMIUM_MIN_REF_SALES) continue;
      estimates.push({ value: partner.refValue * added.ratio, scope: partner.refScope, premium: added });
    }
    if (estimates.length === 0) return null;
    const lo = Math.min(...estimates.map((e) => e.value));
    const hi = Math.max(...estimates.map((e) => e.value));
    const value = Math.round(Math.exp(estimates.reduce((t, e) => t + Math.log(e.value), 0) / estimates.length));
    if (!(value > 0)) return null;
    const disagree = estimates.length === 2 ? hi / lo : null;
    const agreement = disagree == null ? "single" : disagree < DISAGREE_DIFFER ? "agree" : disagree < DISAGREE_CONFLICT ? "differ" : "conflict";
    const scopes = new Set(estimates.map((e) => e.scope));
    const basis = scopes.size === 1 && scopes.has("own") ? "own" : scopes.has("own") ? "mixed" : "bridged";
    let low;
    let high;
    let halfWidth = null;
    if (agreement === "conflict") {
      low = Math.round(lo * (1 - CONFLICT_SPAN_PAD));
      high = Math.round(hi * (1 + CONFLICT_SPAN_PAD));
    } else {
      halfWidth = norm2(rarity) === "red" ? basis === "bridged" ? PREMIUM_BAND.redBridged : PREMIUM_BAND.redOwn : agreement === "differ" ? PREMIUM_BAND.differ : PREMIUM_BAND.agree;
      low = Math.round(value * (1 - halfWidth));
      high = Math.round(value * (1 + halfWidth));
    }
    return {
      value,
      low: Math.max(1, low),
      high,
      agreement,
      disagree: disagree == null ? null : Math.round(disagree * 100) / 100,
      basis,
      applied: estimates.map((e) => ({
        bonusId: e.premium.bonusId,
        ratio: e.premium.ratio,
        n: e.premium.n,
        pairs: e.premium.pairs,
        refScope: e.scope
      })),
      halfWidth,
      wide: high / Math.max(1, low) > 3
    };
  }
  function doublePerkDisclosure(result, titleOf) {
    const first2 = result.applied[0];
    const added = titleOf(first2.bonusId);
    const bridged = first2.refScope !== "own";
    const parts = [
      `This pair has not sold, so the value is ${titleOf(result.applied[1]?.bonusId ?? first2.bonusId)} alone${bridged ? " (itself estimated from the tier below)" : ""} times the ${first2.ratio.toFixed(1)}x typical lift from adding ${added}, measured across ${first2.n} two-perk sales`
    ];
    if (result.agreement === "conflict") {
      parts.push("Its two perks price it very differently, so the range spans both readings");
    } else if (result.agreement === "differ") {
      parts.push("Its two perks price it somewhat differently");
    }
    return parts.join(". ") + ".";
  }
  function resolveMatchTier(exactRoll, hasBand, isFloor) {
    if (exactRoll) return "exact";
    if (hasBand) return "close";
    if (isFloor) return "rare";
    return "rough";
  }
  var MIN_EXACT_ROLL_COMPS = 3;
  function isServerExactMatch(basis, bound, comps, derived, distinctItems) {
    if (basis !== "server-roll" || bound !== null) return false;
    if (derived === true) return false;
    if (comps == null) return true;
    const independent = distinctItems != null && distinctItems > 0 ? Math.min(distinctItems, comps) : comps;
    return independent >= MIN_EXACT_ROLL_COMPS;
  }
  function serverCohortValue(c, roll, quality) {
    const v = valuePerRoll(c.priceByValue, c.medianPrice, roll, quality, c.plane);
    if (!v) return null;
    const basis = v.basis === "roll" ? "server-roll" : v.basis === "interp" ? "server-interp" : "server-median";
    return {
      value: v.value,
      basis,
      bound: v.bound,
      comps: v.comps || c.comps,
      perDay: c.perDay ?? null,
      windowDays: c.spanDays ?? null,
      low: v.low,
      high: v.high,
      qualityRefined: v.qualityRefined,
      refQuality: v.baselineQuality,
      sourceRolls: v.sourceRolls,
      sourceDistinctItems: v.sourceDistinctItems,
      predLow: v.predLow,
      predHigh: v.predHigh
    };
  }
  function serverCohortTierValue(c) {
    const medians = (c.priceByValue ?? []).map((e) => e.median).filter((v) => typeof v === "number" && Number.isFinite(v) && v > 0).sort((a, b) => a - b);
    const value = medians.length > 0 ? medians[Math.floor(medians.length / 2)] : c.medianPrice;
    if (!Number.isFinite(value) || value <= 0) return null;
    return {
      value,
      basis: "server-median",
      bound: null,
      comps: c.comps,
      perDay: c.perDay ?? null,
      windowDays: c.spanDays ?? null,
      low: medians.length > 0 ? medians[0] : value,
      high: medians.length > 0 ? medians[medians.length - 1] : value,
      qualityRefined: false,
      refQuality: null,
      sourceRolls: [],
      sourceDistinctItems: null,
      predLow: null,
      predHigh: null
    };
  }
  function bridgedValue(src, itemId, bonusIds, rarity) {
    if (!rarity) return null;
    const step = BRIDGE_STEPS.find((s) => s.to === rarity.toLowerCase());
    if (!step) return null;
    for (const bonusId of bonusIds) {
      const lower = src.ladder(itemId, bonusId, step.from);
      const pair = src.bridge(itemId, bonusId, step.from, step.to);
      const fromMedian = pair?.fromMedian ?? lower?.medianPrice ?? 0;
      const fromComps = pair?.fromComps ?? lower?.comps ?? 0;
      if (!(fromMedian > 0)) continue;
      const result = bridgeRarityValue({
        from: step.from,
        to: step.to,
        fromMedian,
        fromComps,
        bonusId,
        pairRatio: pair?.ratio ?? null,
        pairCv: pair?.cv ?? null,
        pairComps: pair?.toComps ?? null
      });
      if (result) return { ...result, fromComps };
    }
    return null;
  }
  function singlePerkReference(src, itemId, bonusIds, rarity) {
    if (!rarity) return null;
    const tier = rarity.toLowerCase();
    for (const bonusId of bonusIds) {
      const own = src.tierMedian(itemId, bonusId, tier);
      if (own && own.median > 0 && own.sales >= PREMIUM_MIN_REF_SALES) return { value: own.median, scope: "own", sales: own.sales };
    }
    const laddered = bridgedValue(src, itemId, bonusIds, rarity);
    return laddered ? { value: laddered.value, scope: `bridge-${laddered.scope}`, sales: null } : null;
  }
  function composedValue(src, itemId, perks, rarity) {
    if (perks.length !== 2 || !isDoublePerkRarity(rarity)) return null;
    const sides = perks.map((p) => {
      const ref = singlePerkReference(src, itemId, p.bonusIds, rarity);
      return { bonusId: p.bonusId, refValue: ref?.value ?? null, refScope: ref?.scope ?? null, refSales: ref?.sales ?? null };
    });
    return composeDoublePerkValue(rarity, sides);
  }
  function aavSpreadHalf(priceSpread) {
    const s = Number.isFinite(priceSpread) ? priceSpread : 0;
    return Math.min(0.4, Math.max(0.06, s)) / 2;
  }
  function bidVsAav(view) {
    if (!view.price || view.price <= 0 || view.fair <= 0) return null;
    if (view.rarityBasis === "ambiguous") return null;
    if (view.matchTier === "rare") return null;
    if (view.perkBound === "ceiling") {
      if (view.price <= view.fair) return null;
      return { pct: Math.round((view.price - view.fair) / view.fair * 100), below: false, within: false, delta: view.price - view.fair };
    }
    if (view.matchTier !== "exact" && view.aavHigh > view.aavLow) {
      if (view.price >= view.aavLow && view.price <= view.aavHigh) return { pct: 0, below: true, within: true, delta: 0 };
      if (view.price < view.aavLow) return { pct: Math.round((view.aavLow - view.price) / view.aavLow * 100), below: true, within: false, delta: view.aavLow - view.price };
      return { pct: Math.round((view.price - view.aavHigh) / view.aavHigh * 100), below: false, within: false, delta: view.price - view.aavHigh };
    }
    const gap = (view.fair - view.price) / view.fair;
    const below = gap >= 0;
    return { pct: Math.round(Math.abs(gap) * 100), below, within: false, delta: Math.abs(view.fair - view.price) };
  }
  function rangeText(low, high, money2) {
    const l = money2(low), h = money2(high);
    if (l === h || !(high > low)) return money2(Math.round((low + high) / 2));
    const lu = l.slice(-1), hu = h.slice(-1);
    return lu === hu && /[a-z]/i.test(hu) ? `${l.slice(0, -1)} \u2013 ${h.slice(1)}` : `${l} \u2013 ${h}`;
  }
  function aavText(view, money2) {
    if (view.rarityBasis === "ambiguous") return rangeText(view.aavLow, view.aavHigh, money2);
    if (view.matchTier === "rare") return `${money2(view.fair)}+`;
    if (view.perkBound === "ceiling") return `up to ${money2(view.fair)}`;
    return view.matchTier === "exact" ? money2(view.fair) : `~${money2(view.fair)}`;
  }
  function aavRangeText(view, money2) {
    if (view.rarityBasis === "ambiguous") return rangeText(view.aavLow, view.aavHigh, money2);
    if (view.matchTier === "rare") return `${money2(view.fair)}+`;
    if (view.perkBound === "ceiling") return `up to ${money2(view.fair)}`;
    if (view.matchTier === "exact") return money2(view.fair);
    return rangeText(view.aavLow, view.aavHigh, money2);
  }
  var CX_OWNED_ATTR = "data-cx-owned";
  function cleanNativeText(value) {
    return String(value ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  }
  function nativeText(element) {
    const clone = element.cloneNode(true);
    clone.querySelectorAll(`[${CX_OWNED_ATTR}]`).forEach((node) => node.remove());
    if (clone.hasAttribute(CX_OWNED_ATTR)) return "";
    return cleanNativeText(clone.textContent);
  }
  function findNativeBidCountAnchor(row, bidAreaSelector) {
    const bidControl = [...row.querySelectorAll('button, [role="button"]')].find((element) => /^bid$/i.test(nativeText(element)));
    if (!bidControl) return null;
    const matches = /* @__PURE__ */ new Set();
    for (const area of row.querySelectorAll(bidAreaSelector)) {
      for (const element of [area, ...area.querySelectorAll("*")]) {
        if (element.hasAttribute(CX_OWNED_ATTR) || element.closest('button, [role="button"]')) continue;
        if (element.hidden || element.getAttribute("aria-hidden") === "true") continue;
        if (/^\d+\s+bids?$/i.test(nativeText(element))) matches.add(element);
      }
    }
    const leaves = [...matches].filter((candidate) => ![...matches].some((other) => other !== candidate && candidate.contains(other)));
    return leaves.length === 1 && leaves[0].parentElement != null ? leaves[0] : null;
  }
  function moduleSelector(local, el = "") {
    return `${el}[class^="${local}___"], ${el}[class*=" ${local}___"]`;
  }
  function parseQualityText(text) {
    if (!text) return null;
    const m = text.match(/([\d.]+)\s*%?\s*Quality/i) || text.match(/Quality:?\s*([\d.]+)\s*%?/i);
    if (!m) return null;
    const q = Number(m[1]);
    return Number.isFinite(q) && q > 0 && q <= 1e3 ? Math.round(q * 100) / 100 : null;
  }
  function parseAuctionQuality(row) {
    const scope = row.querySelector(".show-item-info") ?? row;
    for (const prop of scope.querySelectorAll(moduleSelector("propertyWrapper", "li"))) {
      const titleEl = prop.querySelector(moduleSelector("title")) ?? prop.querySelector('[class*="title"]');
      if (!/^Quality:?$/i.test(cleanNativeText(titleEl?.textContent))) continue;
      for (const v of prop.querySelectorAll(moduleSelector("valueWrapper"))) {
        const q2 = parseQualityText(v.getAttribute("aria-label") || v.textContent);
        if (q2 != null) return q2;
      }
      const q = parseQualityText(cleanNativeText(prop.textContent));
      if (q != null) return q;
    }
    const ariaEl = scope.querySelector('[aria-label*="Quality" i]');
    return parseQualityText(ariaEl?.getAttribute("aria-label"));
  }
  var RARITY_WORD_RE = /\b(yellow|orange|red)\b/i;
  function parseAuctionRarity(row) {
    const scope = row.querySelector(".show-item-info") ?? row;
    for (const prop of scope.querySelectorAll(moduleSelector("propertyWrapper", "li"))) {
      const titleEl = prop.querySelector(moduleSelector("title")) ?? prop.querySelector('[class*="title"]');
      if (!/^Quality:?$/i.test(cleanNativeText(titleEl?.textContent))) continue;
      for (const v of prop.querySelectorAll(moduleSelector("valueWrapper"))) {
        const hit2 = cleanNativeText(v.getAttribute("aria-label") || v.textContent).match(RARITY_WORD_RE);
        if (hit2) return hit2[1].toLowerCase();
      }
      const hit = cleanNativeText(prop.textContent).match(RARITY_WORD_RE);
      if (hit) return hit[1].toLowerCase();
    }
    for (const el of scope.querySelectorAll('[aria-label*="Quality" i]')) {
      const label = cleanNativeText(el.getAttribute("aria-label"));
      if (!/quality/i.test(label)) continue;
      const hit = label.match(RARITY_WORD_RE);
      if (hit) return hit[1].toLowerCase();
    }
    return null;
  }
  var PLATE_SEL = '.item-plate, [class*="item-plate"]';
  function parseItemPlateRarity(row) {
    for (const plate of row.querySelectorAll(PLATE_SEL)) {
      if (plate === row) continue;
      for (const cls of plate.classList) {
        const hit = /^glow-(yellow|orange|red)$/i.exec(cls);
        if (hit) return hit[1].toLowerCase();
      }
    }
    return null;
  }
  function parseAuctionProperty(row, label) {
    const scope = row.querySelector(".show-item-info") ?? row;
    const num = (s) => {
      const m = cleanNativeText(s).match(/(\d{1,4}(?:\.\d+)?)/);
      if (!m) return null;
      const n = Number(m[1]);
      return Number.isFinite(n) && n > 0 && n <= 1e5 ? Math.round(n * 100) / 100 : null;
    };
    for (const prop of scope.querySelectorAll(moduleSelector("propertyWrapper", "li"))) {
      const titleEl = prop.querySelector(moduleSelector("title")) ?? prop.querySelector('[class*="title"]');
      if (!label.test(cleanNativeText(titleEl?.textContent))) continue;
      for (const v of prop.querySelectorAll(moduleSelector("valueWrapper"))) {
        const n2 = num(v.getAttribute("aria-label") || v.textContent);
        if (n2 != null) return n2;
      }
      const n = num(prop.textContent);
      if (n != null) return n;
    }
    return null;
  }
  function hasCompleteExactSignature(rarity, perkPercents) {
    return !!rarity && perkPercents.length > 0 && perkPercents.every((percent) => percent != null && Number.isFinite(percent));
  }
  function shouldScheduleDeep(state) {
    return state.hasJob && !state.exhausted && !state.inFlight && !state.queued && !state.failed && state.needsDeep;
  }
  function parseNativeBidCount(row, bidAreaSelector) {
    for (const area of row.querySelectorAll(bidAreaSelector)) {
      for (const element of [area, ...area.querySelectorAll("*")]) {
        if (element.hasAttribute(CX_OWNED_ATTR) || element.closest('button, [role="button"]')) continue;
        const said = nativeText(element);
        if (/^no bids$/i.test(said)) return 0;
        const m = /^(\d+)\s+bids?$/i.exec(said);
        if (m) return Number(m[1]);
      }
    }
    return null;
  }
  function parseNativeBidPrice(row, priceSelector) {
    const bidAreas = [...row.querySelectorAll(priceSelector)];
    for (const area of [...bidAreas, row]) {
      const explicit = nativeText(area).match(/\bbid\s*:\s*\$\s*([\d,]+)/i);
      if (!explicit) continue;
      const value = Number(explicit[1].replace(/,/g, ""));
      if (Number.isFinite(value) && value > 0) return value;
    }
    for (const area of bidAreas) {
      const generic = nativeText(area).match(/\$\s*([\d,]+)/);
      if (!generic) continue;
      const value = Number(generic[1].replace(/,/g, ""));
      if (Number.isFinite(value) && value > 0) return value;
    }
    return null;
  }
  var TwoPhaseItemQueue = class {
    constructor() {
      this.initial = [];
      this.deep = [];
    }
    enqueueInitial(itemId) {
      if (!this.has(itemId)) this.initial.push(itemId);
    }
    enqueueDeep(itemId) {
      if (!this.has(itemId)) this.deep.push(itemId);
    }
    shift() {
      const initial = this.initial.shift();
      if (initial != null) return { itemId: initial, phase: "initial" };
      const deep = this.deep.shift();
      return deep != null ? { itemId: deep, phase: "deep" } : null;
    }
    has(itemId) {
      return this.initial.includes(itemId) || this.deep.includes(itemId);
    }
    removeNotIn(visibleItemIds) {
      for (let i = this.initial.length - 1; i >= 0; i--) {
        if (!visibleItemIds.has(this.initial[i])) this.initial.splice(i, 1);
      }
      for (let i = this.deep.length - 1; i >= 0; i--) {
        if (!visibleItemIds.has(this.deep[i])) this.deep.splice(i, 1);
      }
    }
    clear() {
      this.initial.length = 0;
      this.deep.length = 0;
    }
    get size() {
      return this.initial.length + this.deep.length;
    }
    /** Initial-page work still waiting; the first pass isn't done until this is zero. */
    get initialSize() {
      return this.initial.length;
    }
    /** Deep-enrichment work still waiting (runs quietly after the first pass). */
    get deepSize() {
      return this.deep.length;
    }
  };
  function finitePositive(value) {
    return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
  }
  function nullableFinite(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  }
  var RARITY_CODE = { yellow: 1, orange: 2, red: 3 };
  var CODE_RARITY = { 1: "yellow", 2: "orange", 3: "red" };
  var FIVE_MIN_MS = 5 * 6e4;
  var PARTY_FIELDS = ["sellerId", "buyerId", "sellerName", "buyerName"];
  function missingParty(kept, dup) {
    return PARTY_FIELDS.some((f) => kept[f] == null && dup[f] != null);
  }
  function capSales(sales, cap) {
    const seen = /* @__PURE__ */ new Map();
    const deduped = [];
    for (const s of sales) {
      if (s.saleId != null) {
        const at = seen.get(s.saleId);
        if (at != null) {
          const kept = deduped[at];
          if (missingParty(kept, s)) {
            deduped[at] = {
              ...kept,
              sellerId: kept.sellerId ?? s.sellerId ?? null,
              buyerId: kept.buyerId ?? s.buyerId ?? null,
              sellerName: kept.sellerName ?? s.sellerName ?? null,
              buyerName: kept.buyerName ?? s.buyerName ?? null
            };
          }
          continue;
        }
        seen.set(s.saleId, deduped.length);
      }
      deduped.push(s);
    }
    if (deduped.length <= cap) return deduped;
    return [...deduped].sort((a, b) => b.timestamp - a.timestamp).slice(0, Math.max(0, cap));
  }
  function mergeSales(existing, incoming, now, windowMs, cap) {
    const cutoffSec = Math.floor((now - windowMs) / 1e3);
    const futureSec = Math.floor((now + FIVE_MIN_MS) / 1e3);
    const all = [...existing ?? [], ...incoming ?? []].filter(
      (s) => s && Number.isFinite(s.timestamp) && s.timestamp >= cutoffSec && s.timestamp <= futureSec
    );
    return clearWithdrawnParties(capSales(all, cap), incoming);
  }
  function clearWithdrawnParties(merged, incoming) {
    const withdrawn = /* @__PURE__ */ new Map();
    for (const s of incoming ?? []) {
      if (s?.saleId == null) continue;
      const seller = s.sellerId == null;
      const buyer = s.buyerId == null;
      if (seller || buyer) withdrawn.set(s.saleId, { seller, buyer });
    }
    if (withdrawn.size === 0) return merged;
    return merged.map((s) => {
      const w = s.saleId != null ? withdrawn.get(s.saleId) : void 0;
      if (!w) return s;
      const clearSeller = w.seller && (s.sellerId != null || s.sellerName != null);
      const clearBuyer = w.buyer && (s.buyerId != null || s.buyerName != null);
      if (!clearSeller && !clearBuyer) return s;
      return {
        ...s,
        ...clearSeller ? { sellerId: null, sellerName: null } : {},
        ...clearBuyer ? { buyerId: null, buyerName: null } : {}
      };
    });
  }
  var MAX_PARTY_NAME = 40;
  function partyName(value) {
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    return trimmed ? trimmed.slice(0, MAX_PARTY_NAME) : null;
  }
  function encodeSale(s) {
    if (s.saleId == null || !Number.isFinite(s.saleId)) return null;
    if (!(s.price > 0) || !Number.isFinite(s.timestamp)) return null;
    const code = s.rarity ? RARITY_CODE[s.rarity.toLowerCase()] : void 0;
    if (!code) return null;
    const bonuses = (s.bonuses ?? []).filter((b) => Number.isFinite(b.id) && Number.isFinite(b.value)).map((b) => [b.id, b.value]);
    if (bonuses.length === 0) return null;
    return [s.saleId, s.price, s.timestamp, nullableFinite(s.quality), code, bonuses, nullableFinite(s.damage), nullableFinite(s.accuracy), nullableFinite(s.sellerId), nullableFinite(s.buyerId), nullableFinite(s.armor), partyName(s.sellerName), partyName(s.buyerName)];
  }
  function decodeSale(tuple, itemId, name, subType) {
    if (!Array.isArray(tuple) || tuple.length < 6) return null;
    const [saleId, price, ts, quality, code, bonuses, damage, accuracy, sellerId, buyerId, armor, sellerName, buyerName] = tuple;
    const p = finitePositive(price);
    const t = finitePositive(ts);
    const sid = nullableFinite(saleId);
    const rarity = CODE_RARITY[Number(code)];
    if (p == null || t == null || sid == null || !rarity) return null;
    if (!Array.isArray(bonuses) || bonuses.length === 0) return null;
    const parsedBonuses = [];
    for (const b of bonuses) {
      if (!Array.isArray(b) || b.length < 2) return null;
      const id = Number(b[0]);
      const value = Number(b[1]);
      if (!Number.isFinite(id) || !Number.isFinite(value)) return null;
      parsedBonuses.push({ id, title: bonusTitle(id), value });
    }
    return {
      saleId: sid,
      price: p,
      timestamp: t,
      quality: nullableFinite(quality),
      damage: nullableFinite(damage),
      accuracy: nullableFinite(accuracy),
      armor: nullableFinite(armor),
      sellerId: nullableFinite(sellerId),
      buyerId: nullableFinite(buyerId),
      sellerName: partyName(sellerName),
      buyerName: partyName(buyerName),
      rarity,
      bonuses: parsedBonuses,
      uid: null,
      itemId,
      name,
      type: "Weapon",
      subType
    };
  }
  var MAX_PERSISTED_COHORTS = 600;
  function decodeSalesDbCohorts(raw, now, maxAgeMs) {
    if (!raw) return [];
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
    if (parsed.v !== 5 || !Array.isArray(parsed.ch)) return [];
    const at = nullableFinite(parsed.chAt);
    if (at == null || at > now + FIVE_MIN_MS || now - at > maxAgeMs) return [];
    const out = [];
    for (const entry of parsed.ch) {
      if (!entry || typeof entry !== "object") continue;
      const e = entry;
      if (typeof e.key !== "string" || e.key === "" || !e.cohort || typeof e.cohort !== "object") continue;
      const c = e.cohort;
      if (typeof c.rarity !== "string" || !Array.isArray(c.priceByValue)) continue;
      out.push({ key: e.key, cohort: e.cohort });
      if (out.length >= MAX_PERSISTED_COHORTS) break;
    }
    return out;
  }
  function encodeSalesDb(items, limits, cohorts = [], now = Date.now()) {
    const kept = [...items].filter((it) => Number.isFinite(it.itemId) && it.itemId > 0 && Array.isArray(it.sales) && it.sales.length > 0).sort((a, b) => b.at - a.at).slice(0, Math.max(0, limits.maxItems));
    const out = kept.map((it) => {
      const keptSales = capSales(it.sales, limits.maxSalesPerItem);
      const encoded = keptSales.map((sale) => ({ sale, tuple: encodeSale(sale) })).filter((entry) => entry.tuple != null);
      const sales = encoded.map((entry) => entry.tuple);
      const retentionTruncated = encoded.length < it.sales.length;
      const oldestRetained = encoded.reduce(
        (oldest, entry) => oldest == null || entry.sale.timestamp < oldest ? entry.sale.timestamp : oldest,
        null
      );
      return {
        i: it.itemId,
        n: it.name ?? null,
        s: it.subType ?? null,
        c: it.category ?? null,
        at: it.at,
        to: retentionTruncated ? oldestRetained : it.to ?? null,
        pp: it.pagesPulled,
        ex: retentionTruncated ? false : it.exhausted === true,
        d: sales
      };
    }).filter((it) => it.d.length > 0);
    const ch = [...cohorts].filter((c) => c && typeof c.key === "string" && c.key !== "" && c.cohort && typeof c.cohort === "object").slice(0, MAX_PERSISTED_COHORTS);
    return JSON.stringify({ v: 5, items: out, ch, chAt: now });
  }
  function decodeSalesDb(raw, now, limits) {
    if (!raw) return [];
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
    if (parsed.v !== 5 || !Array.isArray(parsed.items)) return [];
    const cutoffSec = Math.floor((now - limits.windowMs) / 1e3);
    const futureSec = Math.floor((now + FIVE_MIN_MS) / 1e3);
    const items = [];
    for (const candidate of parsed.items) {
      if (!candidate || typeof candidate !== "object") continue;
      const it = candidate;
      const itemId = finitePositive(it.i);
      const at = nullableFinite(it.at);
      if (itemId == null || at == null) continue;
      if (at > now + FIVE_MIN_MS || now - at > limits.maxAgeMs) continue;
      const name = typeof it.n === "string" ? it.n : null;
      const subType = typeof it.s === "string" ? it.s : null;
      const category = typeof it.c === "string" ? it.c : null;
      const to = nullableFinite(it.to);
      if (to != null && (to <= 0 || to > futureSec)) continue;
      let pagesPulled = Number(it.pp);
      if (!Number.isInteger(pagesPulled) || pagesPulled < 0) pagesPulled = 0;
      const rawSales = Array.isArray(it.d) ? it.d : [];
      const seen = /* @__PURE__ */ new Set();
      const sales = [];
      for (const tuple of rawSales) {
        const sale = decodeSale(tuple, itemId, name, subType);
        if (!sale) continue;
        if (sale.timestamp < cutoffSec || sale.timestamp > futureSec) continue;
        if (sale.saleId != null) {
          if (seen.has(sale.saleId)) continue;
          seen.add(sale.saleId);
        }
        sales.push(sale);
        if (sales.length >= limits.maxSalesPerItem) break;
      }
      if (sales.length === 0) continue;
      items.push({ itemId, name, subType, category, at, to, pagesPulled, exhausted: it.ex === true, sales });
      if (items.length >= Math.max(0, limits.maxItems)) break;
    }
    return items;
  }
  function preferServerValue(local, server) {
    if (!server) return false;
    if (!local) return true;
    if (server.basis !== "server-roll" || server.bound !== null) return false;
    return server.comps >= local.comps;
  }
  function evidenceForMatch(sales, isDirectMatch, rollCount, roll) {
    if (rollCount !== 1 || roll == null) return sales;
    if (isDirectMatch) return sales.filter((s) => s.perks.length === 1 && s.perks[0] === roll);
    return sales.filter((s) => s.perks.length === 1 && Math.abs((s.perks[0] ?? -999) - roll) <= 2);
  }
  function suppressFlip(tier) {
    return tier === "rare";
  }
  var TIMER_SELECTORS = [
    '[class*="timer" i]',
    '[class*="countdown" i]',
    '[class*="timeLeft" i]',
    '[class*="time-left" i]',
    '[class*="auctionEnd" i]',
    '[class*="expire" i]'
  ].join(",");
  function parseAuctionTimer(row) {
    const timerEls = row.querySelectorAll(TIMER_SELECTORS);
    for (const el of timerEls) {
      const seconds = parseTimerText(cleanNativeText(el.textContent));
      if (seconds != null) return seconds;
      const label = el.getAttribute("aria-label") || el.getAttribute("data-time") || el.getAttribute("title");
      if (label) {
        const s = parseTimerText(cleanNativeText(label));
        if (s != null) return s;
      }
    }
    const rowText = cleanNativeText(row.textContent);
    const timeLeftMatch = rowText.match(/time\s*left\s*:?\s*(?:\u231b|\u23f3)?\s*([\ddhms\s:]+)/i);
    if (timeLeftMatch) {
      const seconds = parseTimerText(timeLeftMatch[1].trim());
      if (seconds != null) return seconds;
    }
    const bidAreas = row.querySelectorAll('.c-bid-wrap, .bids-wrap, [class*="c-bid"]');
    for (const area of bidAreas) {
      const seconds = parseTimerText(cleanNativeText(area.textContent));
      if (seconds != null) return seconds;
    }
    return null;
  }
  function parseTimerText(text) {
    if (!text) return null;
    const s = text.trim().toLowerCase();
    if (!s || s.length > 40) return null;
    if (/^<\s*1\s*m/i.test(s)) return 30;
    const named = s.match(/(?:(\d+)\s*d)?\s*(?:(\d+)\s*h)?\s*(?:(\d+)\s*m(?:in)?)?\s*(?:(\d+)\s*s)?/);
    if (named && (named[1] || named[2] || named[3] || named[4])) {
      const days = Number(named[1] || 0);
      const hours = Number(named[2] || 0);
      const mins = Number(named[3] || 0);
      const secs = Number(named[4] || 0);
      const total = days * 86400 + hours * 3600 + mins * 60 + secs;
      return total > 0 && total < 30 * 86400 ? total : null;
    }
    const colon = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (colon) {
      if (colon[3] != null) {
        const total2 = Number(colon[1]) * 3600 + Number(colon[2]) * 60 + Number(colon[3]);
        return total2 > 0 && total2 < 30 * 86400 ? total2 : null;
      }
      const total = Number(colon[1]) * 60 + Number(colon[2]);
      return total > 0 && total < 30 * 86400 ? total : null;
    }
    return null;
  }
  function formatTimeRemaining(seconds) {
    if (seconds == null || seconds <= 0) return null;
    if (seconds < 60) return "< 1m";
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor(seconds % 86400 / 3600);
    const mins = Math.floor(seconds % 3600 / 60);
    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins}m`;
  }
  function calendarDaysAgo(timestampSec, nowSec) {
    const midnight = (sec) => {
      const d = new Date(sec * 1e3);
      d.setHours(0, 0, 0, 0);
      return d.getTime();
    };
    return Math.max(0, Math.round((midnight(nowSec) - midnight(timestampSec)) / 864e5));
  }
  function freshnessPhrase(freshDays) {
    if (freshDays == null) return null;
    if (freshDays <= 0) return "today";
    if (freshDays === 1) return "yesterday";
    return `${freshDays} days ago`;
  }
  var RECENT_WINDOW_DAYS = 365;
  function spanPhrase(windowDays) {
    if (windowDays == null || !Number.isFinite(windowDays)) return null;
    const days = Math.round(windowDays);
    if (days <= RECENT_WINDOW_DAYS) return null;
    if (days >= 730) return `drawn from ${(days / 365).toFixed(1)} years of history`;
    return `drawn from ${days} days of history`;
  }
  function deriveConfidence(comps, recentSales, nowSec) {
    const stamps = recentSales.map((s) => s.timestamp).filter((t) => Number.isFinite(t) && t > 0);
    const newest = stamps.length > 0 ? Math.max(...stamps) : null;
    const freshDays = newest != null ? calendarDaysAgo(newest, nowSec) : null;
    let tier;
    if (comps >= 16 && freshDays != null && freshDays <= 14) {
      tier = "solid";
    } else if (comps >= 6 && (freshDays == null || freshDays <= 45)) {
      tier = "moderate";
    } else {
      tier = "thin";
    }
    const phrase = freshnessPhrase(freshDays);
    const label = phrase ? `${comps} comps, latest ${phrase}` : `${comps} comps`;
    return { comps, freshDays, tier, label };
  }
  function instanceFingerprint(itemId, rarity, quality, perks) {
    if (!Number.isFinite(itemId) || !rarity || quality == null || !Number.isFinite(quality)) return null;
    if (perks.length === 0) return null;
    const parts = [];
    for (const p of perks) {
      if (p.id == null || p.value == null || !Number.isFinite(p.id) || !Number.isFinite(p.value)) return null;
      parts.push(`${p.id}-${p.value}`);
    }
    return `${itemId}:${rarity.toLowerCase()}:${quality}:${parts.sort().join("+")}`;
  }
  var CATALOG_SNAPSHOT = [
    [1, "Hammer"],
    [2, "Baseball Bat"],
    [3, "Crowbar"],
    [4, "Knuckle Dusters"],
    [5, "Pen Knife"],
    [6, "Kitchen Knife"],
    [7, "Dagger"],
    [8, "Axe"],
    [9, "Scimitar"],
    [10, "Chainsaw"],
    [11, "Samurai Sword"],
    [12, "Glock 17"],
    [13, "Raven MP25"],
    [14, "Ruger 57"],
    [15, "Beretta M9"],
    [16, "USP"],
    [17, "Beretta 92FS"],
    [18, "Fiveseven"],
    [19, "Magnum"],
    [20, "Desert Eagle"],
    [21, "Dual 92G Berettas"],
    [22, "Sawed-Off Shotgun"],
    [23, "Benelli M1 Tactical"],
    [24, "MP5 Navy"],
    [25, "P90"],
    [26, "AK-47"],
    [27, "M4A1 Colt Carbine"],
    [28, "Benelli M4 Super"],
    [29, "M16 A2 Rifle"],
    [30, "Steyr AUG"],
    [31, "M249 SAW"],
    [63, "Minigun"],
    [76, "Snow Cannon"],
    [98, "Neutrilux 2000"],
    [99, "Springfield 1911"],
    [100, "Egg Propelled Launcher"],
    [108, "9mm Uzi"],
    [109, "RPG Launcher"],
    [110, "Leather Bullwhip"],
    [111, "Ninja Claws"],
    [146, "Yasukuni Sword"],
    [147, "Rusty Sword"],
    [170, "Wand of Destruction"],
    [173, "Butterfly Knife"],
    [174, "XM8 Rifle"],
    [175, "Taser"],
    [177, "Cobra Derringer"],
    [189, "S&W Revolver"],
    [217, "Claymore Sword"],
    [218, "Crossbow"],
    [219, "Enfield SA-80"],
    [220, "Grenade"],
    [221, "Stick Grenade"],
    [222, "Flash Grenade"],
    [223, "Jackhammer"],
    [224, "Swiss Army Knife"],
    [225, "Mag 7"],
    [226, "Smoke Grenade"],
    [227, "Spear"],
    [228, "Vektor CR-21"],
    [229, "Claymore Mine"],
    [230, "Flare Gun"],
    [231, "Heckler & Koch SL8"],
    [232, "SIG 550"],
    [233, "BT MP9"],
    [234, "Chain Whip"],
    [235, "Wooden Nunchaku"],
    [236, "Kama"],
    [237, "Kodachi"],
    [238, "Sai"],
    [239, "Ninja Star"],
    [240, "Type 98 Anti Tank"],
    [241, "Bushmaster Carbon 15"],
    [242, "HEG"],
    [243, "Taurus PT92"],
    [244, "Blowgun"],
    [245, "Bo Staff"],
    [246, "Fireworks"],
    [247, "Katana"],
    [248, "Qsz-92"],
    [249, "SKS Carbine"],
    [250, "Twin Tiger Hooks"],
    [251, "Wushu Double Axes"],
    [252, "Ithaca 37"],
    [253, "Lorcin 380"],
    [254, "S&W M29"],
    [255, "Flamethrower"],
    [256, "Tear Gas"],
    [257, "Throwing Knife"],
    [289, "Dual Axes"],
    [290, "Dual Hammers"],
    [291, "Dual Scimitars"],
    [292, "Dual Samurai Swords"],
    [346, "Pair of High Heels"],
    [359, "Fine Chisel"],
    [360, "Ivory Walking Cane"],
    [382, "Gold Plated AK-47"],
    [387, "Handbag"],
    [388, "Pink Mac-10"],
    [391, "Macana"],
    [392, "Pepper Spray"],
    [393, "Slingshot"],
    [394, "Brick"],
    [395, "Metal Nunchaku"],
    [397, "Flail"],
    [398, "SIG 552"],
    [399, "ArmaLite M-15A4"],
    [400, "Guandao"],
    [401, "Lead Pipe"],
    [402, "Ice Pick"],
    [438, "Cricket Bat"],
    [439, "Frying Pan"],
    [440, "Pillow"],
    [463, "Epinephrine"],
    [464, "Melatonin"],
    [465, "Serotonin"],
    [483, "MP5k"],
    [484, "AK74U"],
    [485, "Skorpion"],
    [486, "TMP"],
    [487, "Thompson"],
    [488, "MP 40"],
    [489, "Luger"],
    [490, "Blunderbuss"],
    [539, "Blood Spattered Sickle"],
    [545, "Dual TMPs"],
    [546, "Dual Bushmasters"],
    [547, "Dual MP5s"],
    [548, "Dual P90s"],
    [549, "Dual Uzis"],
    [581, "Book"],
    [599, "Golden Broomstick"],
    [600, "Devil's Pitchfork"],
    [604, "Pair of Ice Skates"],
    [605, "Diamond Icicle"],
    [611, "Snowball"],
    [612, "Tavor TAR-21"],
    [613, "Harpoon"],
    [614, "Diamond Bladed Knife"],
    [615, "Naval Cutlass"],
    [616, "Trout"],
    [632, "Petrified Humerus"],
    [742, "Molotov Cocktail"],
    [790, "Plastic Sword"],
    [814, "Tyrosine"],
    [830, "Nock Gun"],
    [831, "Beretta Pico"],
    [832, "Riding Crop"],
    [837, "Rheinmetall MG 3"],
    [838, "Homemade Pocket Shotgun"],
    [839, "Madball"],
    [840, "Nail Bomb"],
    [844, "Tranquilizer Gun"],
    [845, "Bolt Gun"],
    [846, "Scalpel"],
    [847, "Nerve Gas"],
    [850, "Sledgehammer"],
    [1042, "Concussion Grenade"],
    [1053, "Bread Knife"],
    [1054, "Semtex"],
    [1055, "Poison Umbrella"],
    [1056, "Millwall Brick"],
    [1152, "SMAW Launcher"],
    [1153, "China Lake"],
    [1154, "Milkor MGL"],
    [1155, "PKM"],
    [1156, "Negev NG-5"],
    [1157, "Stoner 96"],
    [1158, "Meat Hook"],
    [1159, "Cleaver"],
    [1178, "Party Popper"],
    [1205, "Wrench"],
    [1231, "Golf Club"],
    [1255, "Bone Saw"],
    [1257, "Cattle Prod"],
    [1294, "Glitter Bomb"],
    [1296, "Ban Hammer"],
    [1456, "Bolas"],
    [1552, "Nightstick"],
    [32, "Leather Vest"],
    [33, "Police Vest"],
    [34, "Bulletproof Vest"],
    [49, "Full Body Armor"],
    [50, "Outer Tactical Vest"],
    [176, "Chain Mail"],
    [178, "Flak Jacket"],
    [332, "Combat Vest"],
    [333, "Liquid Body Armor"],
    [334, "Flexible Body Armor"],
    [348, "Hazmat Suit"],
    [538, "Medieval Helmet"],
    [640, "Kevlar Gloves"],
    [641, "WWII Helmet"],
    [642, "Motorcycle Helmet"],
    [643, "Construction Helmet"],
    [644, "Welding Helmet"],
    [645, "Safety Boots"],
    [646, "Hiking Boots"],
    [647, "Leather Helmet"],
    [648, "Leather Pants"],
    [649, "Leather Boots"],
    [650, "Leather Gloves"],
    [651, "Combat Helmet"],
    [652, "Combat Pants"],
    [653, "Combat Boots"],
    [654, "Combat Gloves"],
    [655, "Riot Helmet"],
    [656, "Riot Body"],
    [657, "Riot Pants"],
    [658, "Riot Boots"],
    [659, "Riot Gloves"],
    [660, "Dune Helmet"],
    [661, "Dune Vest"],
    [662, "Dune Pants"],
    [663, "Dune Boots"],
    [664, "Dune Gloves"],
    [665, "Assault Helmet"],
    [666, "Assault Body"],
    [667, "Assault Pants"],
    [668, "Assault Boots"],
    [669, "Assault Gloves"],
    [670, "Delta Gas Mask"],
    [671, "Delta Body"],
    [672, "Delta Pants"],
    [673, "Delta Boots"],
    [674, "Delta Gloves"],
    [675, "Marauder Face Mask"],
    [676, "Marauder Body"],
    [677, "Marauder Pants"],
    [678, "Marauder Boots"],
    [679, "Marauder Gloves"],
    [680, "EOD Helmet"],
    [681, "EOD Apron"],
    [682, "EOD Pants"],
    [683, "EOD Boots"],
    [684, "EOD Gloves"],
    [848, "Kevlar Lab Coat"],
    [1164, "M'aol Visage"],
    [1165, "M'aol Spathe"],
    [1166, "M'aol Britches"],
    [1167, "M'aol Hooves"],
    [1168, "M'aol Clawshields"],
    [1307, "Sentinel Helmet"],
    [1308, "Sentinel Apron"],
    [1309, "Sentinel Pants"],
    [1310, "Sentinel Boots"],
    [1311, "Sentinel Gloves"],
    [1355, "Vanguard Respirator"],
    [1356, "Vanguard Body"],
    [1357, "Vanguard Pants"],
    [1358, "Vanguard Boots"],
    [1359, "Vanguard Gloves"]
  ];
  var VENUE_GROUPS = ["market", "bazaar", "items", "display", "listing"];
  var VENUE_GROUP = {
    itemmarket: "market",
    "itemmarket-add": "listing",
    bazaar: "bazaar",
    "bazaar-add": "listing",
    inventory: "items",
    displaycase: "display"
  };
  var VENUE_GROUP_LABEL = {
    market: "Item market",
    bazaar: "Bazaars",
    items: "Items",
    display: "Display case",
    listing: "Listing pages"
  };
  function detectSurface(loc) {
    const path = loc.pathname;
    const hash = loc.hash || "";
    if (path === "/amarket.php") return "auction";
    if (path === "/page.php") {
      let sid = null;
      try {
        sid = new URLSearchParams(loc.search).get("sid");
      } catch {
        sid = null;
      }
      if (sid !== "ItemMarket") return null;
      if (/^#\/addListing\b/i.test(hash)) return "itemmarket-add";
      if (hash === "" || hash === "#" || hash === "#/" || /^#\/market\b/i.test(hash)) return "itemmarket";
      return null;
    }
    if (path === "/bazaar.php") {
      if (/^#\/?add\b/i.test(hash)) return "bazaar-add";
      if (hash === "" || hash === "#" || hash === "#/") return "bazaar";
      return null;
    }
    if (path === "/item.php") return "inventory";
    if (path === "/displaycase.php") return "displaycase";
    return null;
  }
  var OWNED = "[data-cx-owned]";
  function clean(s) {
    return String(s ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  }
  function isExcludedIcon(el) {
    const cls = String(el.getAttribute("class") ?? "");
    if (/\bbonus-attachment-item-[a-z-]+-bonus\b/i.test(cls) || /blank-bonus/i.test(cls)) return true;
    if (el.closest("[data-attachments-itemid]")) return true;
    if (el.closest(OWNED)) return true;
    const inner = el.querySelector("i[class]");
    if (inner && inner !== el) {
      const ic = String(inner.getAttribute("class") ?? "");
      if (/\bbonus-attachment-item-[a-z-]+-bonus\b/i.test(ic) || /blank-bonus/i.test(ic)) return true;
    }
    return false;
  }
  var B_TAG = /<b[^>]*>\s*([^<]+?)\s*<\/b>/i;
  var PERK_ICON_SEL = 'i[class*="bonus-attachment-"], [class*="bonus-attachment-icons"]';
  function isPerkIcon(el) {
    return el.matches(PERK_ICON_SEL) || el.querySelector(':scope > i[class*="bonus-attachment-"]') != null;
  }
  var LEGACY_SCOPE = '.bonuses-wrap, .iconsbonuses, ul.bonuses, .item-bonuses, [class*="iconBonuses___"], [class*="bonuses___"]';
  function readPerks(row) {
    const out = [];
    const seen = /* @__PURE__ */ new Set();
    const push = (name, text) => {
      const n = clean(name);
      if (!n) return;
      const key = n.toLowerCase().replace(/[\s-]/g, "");
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ name: n, text: clean(text) });
    };
    for (const el of row.querySelectorAll("[data-bonus-attachment-title]")) {
      if (isExcludedIcon(el)) continue;
      push(
        el.getAttribute("data-bonus-attachment-title") ?? "",
        `${el.getAttribute("data-bonus-attachment-description") ?? ""} ${el.getAttribute("aria-label") ?? ""}`
      );
    }
    for (const scope of row.querySelectorAll(LEGACY_SCOPE)) {
      for (const el of scope.querySelectorAll("[title]")) {
        if (!isPerkIcon(el)) continue;
        const title = el.getAttribute("title");
        if (!title) continue;
        const m = title.match(B_TAG);
        if (!m) continue;
        if (isExcludedIcon(el)) continue;
        push(m[1], `${title.replace(/<[^>]+>/g, " ")} ${el.textContent ?? ""}`);
      }
    }
    return out;
  }
  var GLOW_RE = /^glow-(yellow|orange|red)(?:-border)?$/i;
  function readGlowRarity(row, selectors) {
    const found = /* @__PURE__ */ new Set();
    for (const el of row.querySelectorAll(selectors)) {
      if (el === row || el.closest(OWNED)) continue;
      for (const cls of el.classList) {
        const m = GLOW_RE.exec(cls);
        if (m) found.add(m[1].toLowerCase());
      }
    }
    return found.size === 1 ? [...found][0] : null;
  }
  var ITEM_IMG_RE = /\/images\/items\/(\d+)[/]/;
  function readItemId(row, attrSel = "") {
    if (attrSel) {
      for (const el of [row, ...row.querySelectorAll(attrSel)]) {
        for (const a of ["data-item", "data-itemid", "itemid", "item"]) {
          const raw = el.getAttribute(a);
          if (raw == null || !/^\d+$/.test(raw)) continue;
          const n = Number(raw);
          if (n > 0) return n;
        }
      }
    }
    const ids = /* @__PURE__ */ new Set();
    for (const img of row.querySelectorAll("img")) {
      if (img.closest(OWNED)) continue;
      const m = (img.getAttribute("src") ?? "").match(ITEM_IMG_RE) ?? (img.getAttribute("srcset") ?? "").match(ITEM_IMG_RE);
      if (m) ids.add(Number(m[1]));
    }
    return ids.size === 1 ? [...ids][0] : null;
  }
  function readUid(row) {
    const attrs = ["data-armoryid", "data-armouryid", "armouryid", "armoryid", "armoury"];
    for (const el of [row, ...row.querySelectorAll("[data-armoryid], [data-armouryid], [armouryid], [armoryid], [armoury]")]) {
      if (el.closest(OWNED)) continue;
      for (const a of attrs) {
        const raw = el.getAttribute(a);
        if (raw && /^\d{4,}$/.test(raw)) return Number(raw);
      }
    }
    const reactId = row.getAttribute("data-reactid");
    const m = reactId?.match(/\$(\d{6,})$/);
    return m ? Number(m[1]) : null;
  }
  function first(row, sel) {
    for (const el of row.querySelectorAll(sel)) if (!el.closest(OWNED)) return el;
    return null;
  }
  var itemMarket = {
    id: "itemmarket",
    stableNodes: false,
    rows: (doc) => {
      const root = doc.querySelector("#item-market-root") ?? doc;
      return [...root.querySelectorAll('[class*="itemTile___"]')].filter(
        (el) => !el.closest('[data-testid="react-dropdown-default"], [role="listbox"], [role="dialog"]')
      );
    },
    nameEl: (row) => first(row, '[class*="title___"] [class*="name___"], [class*="name___"]'),
    itemId: (row) => readItemId(row),
    uid: () => null,
    perks: readPerks,
    rarity: (row) => readGlowRarity(row, '[class*="tileImage___"], [class*="imageWrapper___"], img'),
    anchor: (row) => {
      const price = first(row, '[class*="priceAndTotal___"]');
      const title = first(row, '[class*="title___"]');
      const overlay = first(row, '[class*="tileImage___"], [class*="imageWrapper___"]');
      if (price) return { at: price, where: "after", mode: "line", overlay };
      if (title) return { at: title, where: "append", mode: "line", overlay };
      return overlay ? { at: overlay, where: "append", mode: "line", overlay } : null;
    }
  };
  var itemMarketAdd = {
    id: "itemmarket-add",
    stableNodes: false,
    rows: (doc) => {
      const wrappers = [...doc.querySelectorAll('[class*="itemRowWrapper___"]')];
      const rows = wrappers.length > 0 ? wrappers : [...doc.querySelectorAll('[class*="itemRow___"]')];
      return rows.filter((el) => !el.closest(OWNED));
    },
    nameEl: (row) => first(row, '[class*="name___"]'),
    itemId: (row) => readItemId(row),
    uid: readUid,
    perks: readPerks,
    rarity: (row) => readGlowRarity(row, '[class*="imageWrapper___"], [class*="image___"], [class*="itemImage___"], img'),
    anchor: (row) => {
      const name = first(row, '[class*="name___"]');
      const overlay = first(row, '[class*="imageWrapper___"], [class*="image___"], [class*="itemImage___"]');
      return name ? { at: name, where: "after", mode: "inline", overlay } : null;
    }
  };
  var bazaar = {
    id: "bazaar",
    stableNodes: false,
    rows: (doc) => {
      const root = doc.querySelector("#bazaarRoot") ?? doc;
      let rows = [...root.querySelectorAll('[data-testid="item"]')];
      if (rows.length === 0) rows = [...root.querySelectorAll('[class*="rowItems___"] > [class*="item___"]')];
      return rows.filter((el) => !el.closest('[data-testid="view"]'));
    },
    nameEl: (row) => first(row, '[data-testid="name"], [class*="name___"]'),
    itemId: (row) => readItemId(row),
    uid: () => null,
    perks: readPerks,
    rarity: (row) => readGlowRarity(row, '[data-testid="img-container"], [class*="imgContainer___"], [class*="imgBar___"], .item-plate, img'),
    anchor: (row) => {
      const amount = first(row, '[class*="amount___"]') ?? first(row, '[data-testid="amount-value"]')?.parentElement ?? null;
      const overlay = first(row, '[data-testid="img-container"], [class*="imgContainer___"]');
      if (amount) return { at: amount, where: "append", mode: "inline", overlay };
      const name = first(row, '[data-testid="name"], [class*="name___"]');
      return name ? { at: name, where: "after", mode: "line", overlay } : null;
    }
  };
  function legacyList(id) {
    return {
      id,
      stableNodes: true,
      rows: (doc) => {
        const sel = id === "inventory" ? "ul.items-cont > li[data-item]" : "ul.items-cont > li";
        return [...doc.querySelectorAll(sel)].filter((el) => !el.classList.contains("show-item-info") && !el.classList.contains("ajax-item-loader"));
      },
      nameEl: (row) => first(row, ".name-wrap .name, .title-wrap .name"),
      itemId: (row) => readItemId(row, "[data-item], [data-itemid]"),
      uid: readUid,
      perks: readPerks,
      rarity: (row) => readGlowRarity(row, ".image-wrap, .thumbnail-wrap, .thumbnail, .item-plate, img"),
      anchor: (row) => {
        const name = first(row, ".name-wrap .name, .title-wrap .name");
        return name ? { at: name, where: "after", mode: "inline", overlay: null, under: name } : null;
      }
    };
  }
  var displayCase = {
    id: "displaycase",
    stableNodes: true,
    rows: (doc) => {
      const direct = [...doc.querySelectorAll(".display-cabinet > li")];
      const all = direct.length > 0 ? direct : [...doc.querySelectorAll(".display-cabinet li")];
      return all.filter((li) => li.querySelector(".b-item-wrap") && !li.closest(OWNED));
    },
    nameEl: (row) => first(row, ".b-item-name span:not(.hide), .b-item-name"),
    itemId: (row) => readItemId(row, ".item-hover[itemid], [itemid]"),
    uid: readUid,
    perks: readPerks,
    rarity: (row) => readGlowRarity(row, '.item-plate, [class*="item-plate"], img.torn-item'),
    anchor: (row) => {
      const overlay = first(row, '.item-plate, [class*="item-plate"]');
      const amount = first(row, ".b-item-amount");
      const name = first(row, ".b-item-name");
      const at = amount ?? name;
      if (at) return { at, where: "after", mode: "line", overlay };
      return overlay ? { at: overlay, where: "append", mode: "line", overlay } : null;
    }
  };
  var ADAPTERS = {
    itemmarket: itemMarket,
    "itemmarket-add": itemMarketAdd,
    bazaar,
    "bazaar-add": legacyList("bazaar-add"),
    inventory: legacyList("inventory"),
    displaycase: displayCase
  };
  function venueAdapter(id) {
    return ADAPTERS[id];
  }
  var archivo_variable_latin_default = "data:font/woff2;base64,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";
  var chivo_mono_variable_latin_default = "data:font/woff2;base64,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";
  var CATALOG_KEY = "cortex_trade_catalog_v4";
  var SALES_DB_KEY = "cortex_auction_db_v3";
  var LEGACY_SALES_DB_KEY = "cortex_auction_db_v2";
  var LEGACY_SALES_CACHE_KEY = "cortex_auction_sales_v1";
  var CATALOG_TTL_MS = 7 * 24 * 60 * 60 * 1e3;
  var LEGACY_DISABLED_KEY = "cortex_auction_disabled_v1";
  var LEGACY_COLLAPSE_KEY = "cortex_auction_collapsed_v1";
  var ROOT_ID = "cortex-auction-root";
  var STYLE_ID = "cx-auction-style";
  function cortexMarkSvg(size) {
    return `<svg viewBox="0 0 64 64" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M46.85 17.15A21 21 0 1 0 46.85 46.85" opacity="0.7"></path><path d="M16 43L25 36L33 39L50 21"></path><circle cx="50" cy="21" r="3.5" fill="var(--cx-accent)" stroke="none"></circle></svg>`;
  }
  var FONT_ID = "cx-auction-font";
  var OWNER_EVENT = "cortex-auction-owner";
  var THEME_KEY = "cortex_trade_theme_v1";
  var PREFS_KEY = "cortex_trade_prefs_v1";
  var DRAWER_SECTIONS = ["insights", "sales"];
  var DEFAULT_VENUES = { market: true, bazaar: true, items: true, display: true, listing: true };
  var DEFAULT_PREFS = {
    theme: "dark",
    panelMode: "docked",
    tabVisible: true,
    badgeSize: "medium",
    autoOpen: { insights: false, sales: false },
    panelPos: null,
    tabPos: null,
    venues: { ...DEFAULT_VENUES }
  };
  function readVenues(stored) {
    const src = (stored && typeof stored === "object" ? stored.venues : null) ?? {};
    const flags = src && typeof src === "object" ? src : {};
    const out = { ...DEFAULT_VENUES };
    for (const g of VENUE_GROUPS) out[g] = flags[g] !== false;
    return out;
  }
  function readAutoOpen(stored) {
    const src = stored ?? {};
    const next = src.autoOpen;
    if (next && typeof next === "object") {
      const flags = next;
      return { insights: flags.insights === true, sales: flags.sales === true };
    }
    return { insights: src.defaultSection === "insights", sales: src.defaultSection === "sales" };
  }
  function sanePos(v) {
    if (!v || typeof v !== "object") return null;
    const { x, y } = v;
    if (typeof x !== "number" || typeof y !== "number") return null;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    return { x, y };
  }
  function loadPrefs() {
    try {
      const raw = storageGet(PREFS_KEY);
      const painted = readTheme();
      if (!raw) return { ...DEFAULT_PREFS, theme: painted, venues: { ...DEFAULT_VENUES } };
      const stored = JSON.parse(raw);
      const merged = { ...DEFAULT_PREFS, ...stored, theme: painted, autoOpen: readAutoOpen(stored), venues: readVenues(stored) };
      if (merged.panelMode !== "undocked") {
        merged.panelPos = null;
        merged.tabPos = null;
      } else {
        merged.panelPos = sanePos(merged.panelPos);
        merged.tabPos = sanePos(merged.tabPos);
      }
      return merged;
    } catch {
      return { ...DEFAULT_PREFS, theme: readTheme(), venues: { ...DEFAULT_VENUES } };
    }
  }
  function savePrefs(p) {
    storageSet(PREFS_KEY, JSON.stringify(p));
  }
  var prefs = loadPrefs();
  function activeSurface() {
    const surface = detectSurface(location);
    if (!surface || surface === "auction") return surface;
    return prefs.venues[VENUE_GROUP[surface]] ? surface : null;
  }
  var BEST_BUYS_KEY = "cortex_trade_bestbuys_v1";
  var UI_VERSION = "4.37.5";
  var PRODUCT_NAME = "Cortex - RW Auction Insights";
  var AAV_WORD = "AAV";
  var AAV_FULL = "Average Auction Value";
  function gearNoun(kind) {
    if (kind === "armor") return "armor piece";
    if (kind === "weapon") return "weapon";
    return "item";
  }
  function gearPluralForm(kind) {
    if (kind === "armor") return { noun: "armor", verb: "carries" };
    if (kind === "weapon") return { noun: "weapons", verb: "carry" };
    return { noun: "gear", verb: "carries" };
  }
  function compareVersions(a, b) {
    const left = a.split(".").map(Number);
    const right = b.split(".").map(Number);
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      const delta = (Number.isFinite(left[i]) ? left[i] : 0) - (Number.isFinite(right[i]) ? right[i] : 0);
      if (delta !== 0) return delta;
    }
    return 0;
  }
  var DEEP_PAGES = 6;
  var WINDOW_MS = 365 * 24 * 60 * 60 * 1e3;
  var LAKE_BASE_PRIMARY = "https://api.torncortex.com";
  var SITE_URL = "https://torncortex.com/database";
  var LAKE_BASE_FALLBACK = "https://torn-sentinel-api.somethingagainstme.workers.dev";
  var LAKE_BASE = LAKE_BASE_PRIMARY;
  var lakeHostPinned = false;
  var LAKE_BATCH_PATH = "/api/sales/batch";
  var LAKE_INSTANCE_PATH = "/api/instance";
  var LAKE_ROLL_SALES_PATH = "/api/roll-sales";
  var ROLL_SALES_LIMIT = 20;
  var ROLL_SALES_MAX_PAIRS = 8;
  var INSTANCE_BATCH_SIZE = 15;
  var NOT_A_PERK = /^(damage|accuracy|armou?r|defen[cs]e|quality|rarity|stealth|clip( size)?|ammo|rate of fire|.*\b(sight|scope|laser|suppressor|silencer|grip|stock|choke|magazine|mag|bipod|tripod|pad|flashlight|compensator|brake|barrel)s?)$/i;
  var VENUE_VERIFY_MS = 1500;
  var PASS_MAX_WAIT_MS = 1200;
  var VENUE_MAX_SEAT_PX = 8;
  var VENUE_ITEMISH = [
    "ul.items-cont",
    "li[data-item]",
    ".display-cabinet",
    ".b-item-wrap",
    "#bazaarRoot",
    '[data-testid="item"]',
    '[class*="itemList___"]',
    '[class*="itemTile___"]',
    '[class*="itemRowWrapper___"]',
    '[class*="itemRow___"]'
  ].join(",");
  var VENUE_INSTANCE_BATCHES = 2;
  var LAKE_TIMEOUT_MS = 8e3;
  var RESTORE_TIMEOUT_MS = 2e3;
  var LAKE_MAX_ITEMS_PER_REQUEST = 12;
  var LAKE_MAX_PERKS_PER_REQUEST = 40;
  var LAKE_MAX_CONCURRENT = 4;
  var LAKE_RETRY_DELAY_MS = 1500;
  var LAKE_RETRY_BUDGET = 2;
  var LS_DB_LIMITS = {
    maxItems: 48,
    maxSalesPerItem: 600,
    maxAgeMs: 14 * 24 * 60 * 60 * 1e3,
    windowMs: WINDOW_MS
  };
  var IDB_DB_LIMITS = {
    maxItems: 72,
    maxSalesPerItem: 900,
    maxAgeMs: 21 * 24 * 60 * 60 * 1e3,
    windowMs: WINDOW_MS
  };
  var GEAR_CONFIG = { ...DEFAULT_WPV_CONFIG, itemTypes: ["weapon", "armor"], recentSalesLimit: 20 };
  function storageGet(name) {
    try {
      if (typeof GM_getValue === "function") return GM_getValue(name) ?? null;
    } catch {
    }
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  }
  function storageSet(name, value) {
    try {
      if (typeof GM_setValue === "function") {
        GM_setValue(name, value);
        return;
      }
    } catch {
    }
    try {
      window.localStorage.setItem(name, value);
    } catch {
    }
  }
  function storageDelete(name) {
    try {
      if (typeof GM_deleteValue === "function") {
        GM_deleteValue(name);
        return;
      }
    } catch {
    }
    try {
      window.localStorage.removeItem(name);
    } catch {
    }
  }
  var IDB_NAME = "cortex_trade";
  var IDB_STORE = "kv";
  function idbAvailable() {
    try {
      return typeof indexedDB !== "undefined" && indexedDB != null;
    } catch {
      return false;
    }
  }
  function dbLimits() {
    return idbAvailable() ? IDB_DB_LIMITS : LS_DB_LIMITS;
  }
  var IDB_OPEN_TIMEOUT_MS = 1500;
  function idbOpen() {
    return new Promise((resolve) => {
      let settled = false;
      const finish = (db) => {
        if (settled) return;
        settled = true;
        resolve(db);
      };
      setTimeout(() => finish(null), IDB_OPEN_TIMEOUT_MS);
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
        };
        req.onsuccess = () => finish(req.result);
        req.onerror = () => finish(null);
        req.onblocked = () => finish(null);
      } catch {
        finish(null);
      }
    });
  }
  function idbGet(key) {
    return idbOpen().then(
      (db) => new Promise((resolve) => {
        if (!db) return resolve(null);
        try {
          const tx = db.transaction(IDB_STORE, "readonly");
          const req = tx.objectStore(IDB_STORE).get(key);
          req.onsuccess = () => resolve(typeof req.result === "string" ? req.result : null);
          req.onerror = () => resolve(null);
          tx.oncomplete = () => db.close();
        } catch {
          resolve(null);
        }
      })
    );
  }
  function idbSet(key, value) {
    return idbOpen().then(
      (db) => new Promise((resolve) => {
        if (!db) return resolve(false);
        try {
          const tx = db.transaction(IDB_STORE, "readwrite");
          tx.objectStore(IDB_STORE).put(value, key);
          tx.oncomplete = () => {
            db.close();
            resolve(true);
          };
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch {
          resolve(false);
        }
      })
    );
  }
  function idbDelete(key) {
    return idbOpen().then(
      (db) => new Promise((resolve) => {
        if (!db) return resolve();
        try {
          const tx = db.transaction(IDB_STORE, "readwrite");
          tx.objectStore(IDB_STORE).delete(key);
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => resolve();
        } catch {
          resolve();
        }
      })
    );
  }
  async function loadDbPayload() {
    if (idbAvailable()) {
      const fromIdb = await idbGet(SALES_DB_KEY);
      if (fromIdb != null) return fromIdb;
      const legacy = storageGet(SALES_DB_KEY);
      if (legacy != null) {
        await idbSet(SALES_DB_KEY, legacy);
        return legacy;
      }
      return null;
    }
    return storageGet(SALES_DB_KEY);
  }
  async function saveDbPayload(payload) {
    if (idbAvailable()) {
      const ok = await idbSet(SALES_DB_KEY, payload);
      if (ok) return;
    }
    storageSet(SALES_DB_KEY, payload);
  }
  async function deleteDbPayload() {
    storageDelete(SALES_DB_KEY);
    if (idbAvailable()) await idbDelete(SALES_DB_KEY);
  }
  function readTheme() {
    return storageGet(THEME_KEY) === "light" ? "light" : "dark";
  }
  function pdaBridge() {
    const w = window;
    return w.flutter_inappwebview && typeof w.flutter_inappwebview.callHandler === "function" ? w.flutter_inappwebview : null;
  }
  function gmRequest() {
    if (typeof GM_xmlhttpRequest === "function") return GM_xmlhttpRequest;
    try {
      const dot = window.GM;
      if (dot && typeof dot.xmlHttpRequest === "function") return dot.xmlHttpRequest.bind(dot);
    } catch {
    }
    return null;
  }
  async function crossOriginGet(url, timeoutMs) {
    const first2 = await crossOriginGetOnce(url, timeoutMs);
    if (first2 !== null) {
      if (url.startsWith(LAKE_BASE)) lakeHostPinned = true;
      return first2;
    }
    if (lakeHostPinned || !url.startsWith(LAKE_BASE)) return null;
    const other = LAKE_BASE === LAKE_BASE_PRIMARY ? LAKE_BASE_FALLBACK : LAKE_BASE_PRIMARY;
    const retried = await crossOriginGetOnce(other + url.slice(LAKE_BASE.length), timeoutMs);
    if (retried !== null) {
      LAKE_BASE = other;
      lakeHostPinned = true;
    }
    return retried;
  }
  function crossOriginGetOnce(url, timeoutMs) {
    const bridge = pdaBridge();
    if (bridge) {
      return Promise.race([
        bridge.callHandler("PDA_httpGet", url, {}).then((res) => {
          const text = res?.responseText ?? "";
          return text ? JSON.parse(text) : null;
        }),
        new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs))
      ]).catch(() => null);
    }
    const gm = gmRequest();
    if (gm) {
      return new Promise((resolve) => {
        const timer2 = setTimeout(() => resolve(null), timeoutMs);
        gm({
          method: "GET",
          url,
          responseType: "json",
          timeout: timeoutMs,
          onload(response) {
            clearTimeout(timer2);
            if (!(response.status >= 200 && response.status < 300)) return resolve(null);
            const body = response.response;
            if (typeof body === "string") {
              try {
                return resolve(JSON.parse(body));
              } catch {
                return resolve(null);
              }
            }
            if (body === null || body === void 0) {
              const text = response.responseText ?? "";
              try {
                return resolve(text ? JSON.parse(text) : null);
              } catch {
                return resolve(null);
              }
            }
            resolve(body);
          },
          onerror() {
            clearTimeout(timer2);
            resolve(null);
          },
          ontimeout() {
            clearTimeout(timer2);
            resolve(null);
          },
          onabort() {
            clearTimeout(timer2);
            resolve(null);
          }
        });
      });
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    return fetch(url, { signal: controller.signal, credentials: "omit" }).then((r) => {
      clearTimeout(timer);
      return r.ok ? r.json() : null;
    }).catch(() => {
      clearTimeout(timer);
      return null;
    });
  }
  function pageIsActive() {
    try {
      if (document.visibilityState === "hidden") return false;
      if (pdaBridge()) return true;
      return typeof document.hasFocus !== "function" || document.hasFocus();
    } catch {
      return false;
    }
  }
  function hasLayout() {
    try {
      return typeof document !== "undefined" && document.body != null && document.body.getClientRects().length > 0;
    } catch {
      return false;
    }
  }
  function rowIsVisible(row) {
    return !hasLayout() || row.getClientRects().length > 0;
  }
  function isDesktopView() {
    try {
      return !pdaBridge() && typeof window !== "undefined" && window.innerWidth >= 900;
    } catch {
      return false;
    }
  }
  function ensureFont() {
    try {
      if (document.getElementById(FONT_ID)) return;
      const s = document.createElement("style");
      s.id = FONT_ID;
      s.textContent = `@font-face{font-family:'Archivo';font-style:normal;font-weight:100 900;font-display:swap;src:url('${archivo_variable_latin_default}') format('woff2');}@font-face{font-family:'Chivo Mono';font-style:normal;font-weight:100 900;font-display:swap;src:url('${chivo_mono_variable_latin_default}') format('woff2');}`;
      (document.head || document.documentElement).appendChild(s);
    } catch {
    }
  }
  function catalogPerks(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, 1e3).filter((p) => !!p && Number.isInteger(p.id) && typeof p.title === "string" && p.title.trim().length > 0).map((p) => ({ id: p.id, title: p.title.trim() }));
  }
  var catalogPerksAdded = 0;
  function readCatalogCache(maxAgeMs = CATALOG_TTL_MS) {
    const raw = storageGet(CATALOG_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      registerBonusTitles(catalogPerks(parsed.perks));
      if (!parsed.at || Date.now() - parsed.at > maxAgeMs || !Array.isArray(parsed.items)) return null;
      return parsed.items.map((i) => ({ ...i, subType: i.subType ?? null, category: i.category ?? null, kind: i.kind ?? "weapon", lower: i.name.toLowerCase() }));
    } catch {
      return null;
    }
  }
  var catalogFromCache = false;
  async function loadCatalog(fresh = false) {
    const cached = fresh ? null : readCatalogCache();
    catalogFromCache = cached != null;
    if (cached) return sortForMatch(cached);
    const url = `${LAKE_BASE}/api/catalog`;
    const raw = await crossOriginGet(url, 5e3);
    if (!raw || !Array.isArray(raw.items) || raw.items.length === 0) {
      throw new Error("Catalog unavailable");
    }
    const perks = catalogPerks(raw.perks);
    catalogPerksAdded = registerBonusTitles(perks);
    const entries = raw.items.filter((it) => it && Number.isFinite(Number(it.id)) && typeof it.name === "string").map((it) => ({
      id: Number(it.id),
      name: String(it.name),
      baseDamage: typeof it.baseDamage === "number" ? it.baseDamage : null,
      baseAccuracy: typeof it.baseAccuracy === "number" ? it.baseAccuracy : null,
      subType: typeof it.subType === "string" ? it.subType : null,
      category: typeof it.category === "string" ? it.category : null,
      kind: it.type === "Armor" ? "armor" : "weapon"
    }));
    if (entries.length > 0) storageSet(CATALOG_KEY, JSON.stringify({ at: Date.now(), items: entries, perks }));
    return sortForMatch(entries.map((e) => ({ ...e, kind: e.kind ?? "weapon", lower: e.name.toLowerCase() })));
  }
  function sortForMatch(entries) {
    return [...entries].sort((a, b) => b.lower.length - a.lower.length);
  }
  function provisionalCatalogIndex() {
    const cached = readCatalogCache(Number.POSITIVE_INFINITY);
    const list = cached ? sortForMatch(cached) : sortForMatch(CATALOG_SNAPSHOT.map(([id, name]) => ({ id, name, lower: name.toLowerCase() })));
    return { byId: new Map(list.map((e) => [e.id, e])), list };
  }
  function money(n) {
    if (!Number.isFinite(n)) return "\u2014";
    const s = n < 0 ? "-" : "";
    const v = Math.abs(n);
    if (v >= 1e9) return `${s}$${(v / 1e9).toFixed(2)}b`;
    if (v >= 1e6) return `${s}$${(v / 1e6).toFixed(1)}m`;
    if (v >= 1e3) return `${s}$${(v / 1e3).toFixed(1)}k`;
    return `${s}$${Math.round(v)}`;
  }
  function moneyC(n) {
    return money(n).replace(/\.0+(?=[a-z]?$)/, "");
  }
  var AUCTION_ROW_SEL = [
    "#types-tab-1 .items-list > li",
    '#types-tab-1 li[class*="bg-"]',
    "#types-tab-2 .items-list > li",
    '#types-tab-2 li[class*="bg-"]',
    "#auction-house-tabs .items-list > li",
    '#auction-house-tabs li[class*="bg-"]',
    '.items-list > li[class*="bg-"]'
  ].join(",");
  var TITLE_SEL = ".item-cont-wrap > .title, .item-cont-wrap .title, .item-cont-wrap .item-name, .item-name";
  var BONUS_SPAN_SEL = '.iconsbonuses span[title], [class*="iconsbonuses"] span[title]';
  var PRICE_SEL = '.c-bid-wrap, .bids-wrap, [class*="c-bid"]';
  var BADGE_ATTR = "data-cx-sig";
  var BADGE_CLASS = "cx-auction-badge";
  var WHY_ATTR = "data-cx-why";
  function clean2(s) {
    return String(s || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  }
  function normalizePerk(name) {
    return String(name || "").toLowerCase().replace(/[\s-]/g, "");
  }
  var NO_STATED_ROLL = /* @__PURE__ */ new Set(["irradiate"]);
  function statedRarity(row) {
    return parseAuctionRarity(row) ?? parseItemPlateRarity(row);
  }
  var MIN_RARITY_EVIDENCE = 2;
  var DOUBLE_PERK_RARITIES2 = ["orange", "red"];
  var RARITY_TIERS = ["yellow", "orange", "red"];
  var bestBonusesByRow = /* @__PURE__ */ new WeakMap();
  function mergeBonusReads(prev, fresh) {
    if (!prev || prev.length === 0) return fresh;
    const prevPct = /* @__PURE__ */ new Map();
    for (const b of prev) if (b.percent != null) prevPct.set(normalizePerk(b.name), b.percent);
    return fresh.map((b) => {
      if (b.percent == null) {
        const restored = prevPct.get(normalizePerk(b.name));
        if (restored != null) return { name: b.name, percent: restored };
      }
      return b;
    });
  }
  var parsePerkRoll = (name, text) => parsePerkRollText(name, text);
  function parseBonuses(row, remember = true) {
    const fresh = [];
    const seen = /* @__PURE__ */ new Set();
    const spans = row.querySelectorAll(BONUS_SPAN_SEL);
    spans.forEach((span) => {
      const title = span.getAttribute("title") || "";
      let name = "";
      const b = title.match(/<b[^>]*>\s*([^<]+?)\s*<\/b>/i);
      if (b) name = clean2(b[1]);
      if (!name) {
        const icon = span.querySelector('i[class*="bonus-attachment-"]');
        const m = icon && String(icon.className).match(/bonus-attachment-([a-z0-9-]+)/i);
        if (m) name = m[1].replace(/-/g, " ");
      }
      if (!name) return;
      const key = normalizePerk(name);
      if (seen.has(key)) return;
      seen.add(key);
      const plain = `${title.replace(/<[^>]+>/g, " ")} ${span.textContent || ""}`;
      fresh.push({ name: name.toLowerCase(), percent: parsePerkRoll(name, plain) });
    });
    const merged = mergeBonusReads(bestBonusesByRow.get(row), fresh);
    if (remember && merged.length > 0) bestBonusesByRow.set(row, merged);
    return merged;
  }
  function parsePrice(row) {
    if (parseNativeBidCount(row, PRICE_SEL) === 0) return null;
    return parseNativeBidPrice(row, PRICE_SEL);
  }
  var QUALITY_EL_SEL = '[class*="quality" i], [class*="Quality"], [title*="quality" i]';
  function parseQuality(row) {
    const fromPanel = parseAuctionQuality(row);
    if (fromPanel != null) return fromPanel;
    const qEl = row.querySelector(QUALITY_EL_SEL);
    if (!qEl) return null;
    return parseQualityText(clean2(`${qEl.getAttribute("title") || ""} ${qEl.textContent || ""}`));
  }
  function parseRowStats(row) {
    return {
      damage: parseAuctionProperty(row, /^Damage:?$/i),
      accuracy: parseAuctionProperty(row, /^Accuracy:?$/i)
    };
  }
  function main() {
    if (window.top !== window.self) return;
    const surface = activeSurface();
    if (!surface) return;
    const venue = surface === "auction" ? null : venueAdapter(surface);
    const existingRoot = document.querySelector(`#${ROOT_ID}`);
    const existingVersion = existingRoot?.dataset.cxVersion ?? "";
    const existingSurface = existingRoot?.dataset.cxSurface ?? "auction";
    if (existingRoot && existingVersion) {
      const cmp = compareVersions(existingVersion, UI_VERSION);
      if (cmp > 0 || cmp === 0 && existingSurface === surface) return;
    }
    document.dispatchEvent(new CustomEvent(OWNER_EVENT, { detail: { version: UI_VERSION } }));
    document.querySelectorAll(`#${ROOT_ID}`).forEach((n) => n.remove());
    document.getElementById(STYLE_ID)?.remove();
    storageDelete(LEGACY_DISABLED_KEY);
    storageDelete(LEGACY_COLLAPSE_KEY);
    storageDelete(LEGACY_SALES_CACHE_KEY);
    storageDelete(LEGACY_SALES_DB_KEY);
    let catalog = [];
    let catalogReady = false;
    let catalogLoading = false;
    let catalogFailed = false;
    const valueCache = /* @__PURE__ */ new Map();
    const EMPTY_VALUE_CACHE = { at: 0, sales: [], cards: [], broad: [], sigs: [] };
    const jobs = /* @__PURE__ */ new Map();
    const catalogById = /* @__PURE__ */ new Map();
    const requirementsByItem = /* @__PURE__ */ new Map();
    const inFlight = /* @__PURE__ */ new Set();
    const failedItems = /* @__PURE__ */ new Set();
    const lakeItemIds = /* @__PURE__ */ new Set();
    const lakeAttempted = /* @__PURE__ */ new Set();
    const lakeInFlight = /* @__PURE__ */ new Set();
    const lakeAttemptedItems = /* @__PURE__ */ new Set();
    const bridgeRatios = /* @__PURE__ */ new Map();
    const tierMedians = /* @__PURE__ */ new Map();
    const cohortSurfaces = /* @__PURE__ */ new Map();
    const rollSalesCache = /* @__PURE__ */ new Map();
    const rollSalesPending = /* @__PURE__ */ new Set();
    const instanceHistory = /* @__PURE__ */ new Map();
    const instanceInFlight = /* @__PURE__ */ new Set();
    const instanceQuality = /* @__PURE__ */ new Map();
    function lakeQualityForUid(uid) {
      if (uid == null) return null;
      return instanceQuality.get(String(uid)) ?? null;
    }
    const instanceRarity = /* @__PURE__ */ new Map();
    function lakeRarityForUid(uid) {
      if (uid == null) return null;
      return instanceRarity.get(String(uid)) ?? null;
    }
    let lakePending = false;
    let lakeDiag = "not tried";
    let lastVenueReport = "";
    let lakeRetryTimer = null;
    let lakeRetryBudget = LAKE_RETRY_BUDGET;
    let lastInteractionAt = 0;
    const INTERACTION_GRACE_MS = 4e3;
    const bootStart = Date.now();
    let settleMs = 0;
    const queue = new TwoPhaseItemQueue();
    let initialInFlight = 0;
    let stopped = false;
    let renderTimer = null;
    let persistTimer = null;
    let observer = null;
    function rebuildValue(itemId, at = Date.now()) {
      const job = jobs.get(itemId);
      if (!job) return;
      const cutoffSec = Math.floor((Date.now() - WINDOW_MS) / 1e3);
      const sales = job.sales.filter((sale) => sale.timestamp >= cutoffSec);
      valueCache.set(itemId, {
        at,
        sales,
        cards: valueByWeaponPerk(sales, GEAR_CONFIG),
        broad: valueByWeaponPerkSegmented(sales, GEAR_CONFIG),
        sigs: valueByPerkSignature(sales, GEAR_CONFIG)
      });
    }
    let restorePromise = null;
    let restoreSettled = Promise.resolve();
    function ensureRestored() {
      if (!restorePromise) {
        restoreSettled = restoreSalesDb().catch(() => {
        });
        restorePromise = Promise.race([
          restoreSettled,
          new Promise((resolve) => setTimeout(resolve, RESTORE_TIMEOUT_MS))
        ]);
      }
      return restorePromise;
    }
    async function restoreSalesDb() {
      const payload = await loadDbPayload();
      if (stopped) return;
      for (const saved of decodeSalesDb(payload, Date.now(), dbLimits())) {
        const seen = new Set(saved.sales.flatMap((sale) => sale.saleId != null ? [sale.saleId] : []));
        jobs.set(saved.itemId, {
          itemId: saved.itemId,
          sales: saved.sales,
          seen,
          to: saved.to,
          pagesPulled: saved.pagesPulled,
          requestsThisRun: 0,
          exhausted: saved.exhausted,
          completedAt: saved.at,
          category: saved.category
        });
        rebuildValue(saved.itemId, saved.at);
      }
      for (const saved of decodeSalesDbCohorts(payload, Date.now(), dbLimits().maxAgeMs)) {
        if (!cohortSurfaces.has(saved.key)) {
          const cohort = saved.cohort;
          cohortSurfaces.set(saved.key, cohort);
          if (Number.isFinite(cohort.itemId)) lakeItemIds.add(cohort.itemId);
        }
      }
    }
    const PERSIST_DEBOUNCE_MS = 2e3;
    let persistDirty = false;
    function schedulePersist() {
      if (stopped) return;
      persistDirty = true;
      if (persistTimer) clearTimeout(persistTimer);
      persistTimer = setTimeout(() => {
        persistTimer = null;
        void flushWhenRestored();
      }, PERSIST_DEBOUNCE_MS);
    }
    async function flushWhenRestored() {
      await restoreSettled;
      if (!stopped && persistDirty) await flushSalesDb();
    }
    function onVisibilityPersist() {
      if (document.visibilityState === "hidden") void flushWhenRestored();
    }
    async function flushSalesDb() {
      if (persistTimer) {
        clearTimeout(persistTimer);
        persistTimer = null;
      }
      persistDirty = false;
      const items = [...jobs.values()].filter((job) => job.completedAt != null && job.sales.length > 0).map((job) => {
        const entry = catalogById.get(job.itemId);
        const rep = job.sales[0];
        return {
          itemId: job.itemId,
          name: entry?.name ?? rep?.name ?? null,
          subType: entry?.subType ?? rep?.subType ?? null,
          category: job.category ?? entry?.category ?? null,
          at: job.completedAt ?? Date.now(),
          to: job.to,
          pagesPulled: job.pagesPulled,
          exhausted: job.exhausted,
          sales: job.sales
        };
      });
      const cohorts = [...cohortSurfaces].slice(-MAX_PERSISTED_COHORTS).map(([key, cohort]) => ({ key, cohort }));
      await saveDbPayload(encodeSalesDb(items, dbLimits(), cohorts));
    }
    function requirementNeedsDeep(itemId, cached, requirement) {
      const exactFieldsAvailable = hasCompleteExactSignature(requirement.rarity, requirement.bonuses.map((bonus) => bonus.percent));
      if (!exactFieldsAvailable) {
        if (cached.sales.length >= 200 && !pageLimitByItem.has(itemId)) return false;
        return broadForRow(cached.broad, requirement.bonuses, requirement.rarity) == null;
      }
      if (signatureForRow(cached.sigs, requirement.bonuses, requirement.rarity) != null) return false;
      const seg = segmentedForRow(cached.broad, requirement.bonuses, requirement.rarity);
      if (seg && seg.surface) {
        const roll = requirement.bonuses[0]?.percent;
        if (roll != null && (roll < seg.surface.perkMin || roll > seg.surface.perkMax)) {
          if (lakeAttemptedItems.has(itemId) && lakeItemIds.has(itemId)) return false;
          return true;
        }
        return false;
      }
      if (requirement.bonuses.length === 1) return true;
      return rollBandValue(cached.sales, itemId, requirement.bonuses, requirement.rarity) == null;
    }
    function itemNeedsDeep(itemId) {
      if (lakeAttemptedItems.has(itemId) && lakeItemIds.has(itemId)) return false;
      const cached = valueCache.get(itemId);
      const requirements = requirementsByItem.get(itemId) ?? [];
      return !!cached && requirements.some((requirement) => requirementNeedsDeep(itemId, cached, requirement));
    }
    const DEEP_PAGES_REDUCED = 3;
    const pageLimitByItem = /* @__PURE__ */ new Map();
    function itemHasExactRequirement(itemId) {
      const requirements = requirementsByItem.get(itemId) ?? [];
      return requirements.some((req) => hasCompleteExactSignature(req.rarity, req.bonuses.map((b) => b.percent)));
    }
    function effectivePageLimit(itemId) {
      const explicit = pageLimitByItem.get(itemId);
      if (explicit != null) return explicit;
      return itemHasExactRequirement(itemId) ? DEEP_PAGES : DEEP_PAGES_REDUCED;
    }
    function enqueue(_itemId) {
    }
    function scheduleDeepWork(visibleItemIds) {
      if (!firstPassComplete()) return;
      for (const itemId of visibleItemIds) {
        const job = jobs.get(itemId);
        const needsDeep = itemNeedsDeep(itemId);
        if (!shouldScheduleDeep({
          hasJob: job != null,
          exhausted: job?.exhausted ?? false,
          inFlight: inFlight.has(itemId),
          queued: queue.has(itemId),
          failed: failedItems.has(itemId),
          needsDeep
        })) continue;
        if (job && canDeepen(job)) {
          job.completedAt = null;
          queue.enqueueDeep(itemId);
        }
      }
      void drain();
    }
    function canDeepen(job) {
      return !job.exhausted && itemNeedsDeep(job.itemId) && job.requestsThisRun < effectivePageLimit(job.itemId);
    }
    function firstPassComplete() {
      return catalogReady && queue.initialSize === 0 && initialInFlight === 0;
    }
    function itemHasSearchableGap(itemId) {
      const job = jobs.get(itemId);
      if (!job || job.exhausted) return false;
      if (itemNeedsDeep(itemId)) return true;
      const cached = valueCache.get(itemId);
      const requirements = requirementsByItem.get(itemId) ?? [];
      if (!cached) return false;
      return requirements.some((req) => {
        const exactFieldsAvailable = hasCompleteExactSignature(req.rarity, req.bonuses.map((b) => b.percent));
        if (!exactFieldsAvailable && cached.sales.length >= 200 && !pageLimitByItem.has(itemId)) {
          return broadForRow(cached.broad, req.bonuses, req.rarity) == null;
        }
        return false;
      });
    }
    function hasSearchableGap() {
      for (const [itemId] of requirementsByItem) if (itemHasSearchableGap(itemId)) return true;
      return false;
    }
    function checkRemaining() {
      for (const [itemId] of requirementsByItem) {
        const job = jobs.get(itemId);
        if (!job || job.exhausted || !itemNeedsDeep(itemId)) continue;
        pageLimitByItem.set(itemId, Math.max(effectivePageLimit(itemId), job.requestsThisRun) + DEEP_PAGES);
      }
      if (catalogReady) annotateAll();
    }
    async function drain() {
      return;
    }
    void ensureRestored();
    function injectStyle() {
      ensureFont();
      const prior = document.getElementById(STYLE_ID);
      if (prior) prior.remove();
      const B = `.${BADGE_CLASS}`;
      const L = `html.cx-on-light ${B}`;
      const sans = "'Archivo',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif";
      const mono = "'Chivo Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
      const s = document.createElement("style");
      s.id = STYLE_ID;
      s.textContent = `
			${B}{display:inline-flex!important;align-items:baseline;margin-left:7px;padding:0 0 0 7px;
				border:0;border-left:1px solid rgba(255,255,255,.2);border-radius:0;background:none;box-shadow:none;
				font:500 11px/1.25 ${sans}!important;font-variant-numeric:tabular-nums;white-space:pre;letter-spacing:0;
				vertical-align:baseline;color:#ababb4;box-sizing:border-box;position:relative;z-index:5;pointer-events:none;}
			${B} .cx-v{font-family:${mono}!important;font-weight:500;color:#e4e4ea;letter-spacing:-.01em;}
			${B} .cx-k{font-size:.9em;font-weight:600;letter-spacing:.04em;color:#ababb4;}
			${B} .cx-sep{color:#ababb4;padding:0 1px;}
			${B} .cx-vs{font-weight:600;}
			${B}.cx-good .cx-vs{color:#56d57b;}
			${B}.cx-fair .cx-vs{color:#f0bb3b;}
			${B}.cx-over .cx-vs{color:#ff8a84;}
			${B}.cx-none{color:#f0bb3b;}
			${B}.cx-loading{color:#ababb4;gap:5px;}
			${L}{border-left-color:rgba(0,0,0,.2);color:#4f4f58;}
			${L} .cx-v{color:#26262c;}
			${L} .cx-k,${L} .cx-sep,${L}.cx-loading{color:#4f4f58;}
			/* Under Torn's "N bids": its own line, starting where that text starts. No hairline and no
			   indent, so the left edge is Torn's; seatBadges() measures the real cell and corrects the
			   last fraction of a pixel and the vertical balance, rather than trusting fixed offsets. */
			${B}.cx-under{display:flex!important;width:max-content;max-width:100%;margin:0;padding:0;border-left:0;}
			html.cx-badge-sm ${B}.cx-under,html.cx-badge-lg ${B}.cx-under{margin-left:0;padding-left:0;}
			${L}.cx-good .cx-vs{color:#006b2c;}
			${L}.cx-fair .cx-vs,${L}.cx-none{color:#7a4e00;}
			${L}.cx-over .cx-vs{color:#b01e24;}
			${B}.cx-clickable{pointer-events:auto;cursor:pointer;}
			${B}.cx-clickable:hover .cx-vs,${B}.cx-clickable:hover .cx-v{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:2px;}
			/* Badge size. These rules MUST live in the page stylesheet keyed off a class on
			   <html>: the badge is mounted into the auction row in the host document, not in
			   the shadow root, so the ':host(.cx-badge-*)' rules this setting used to rely on
			   could never match it and the control did nothing at all. font-size also needs
			   !important to override the base 'font:' shorthand above, which carries it. */
			html.cx-badge-sm ${B}{font-size:10px!important;margin-left:5px;padding-left:5px;}
			html.cx-badge-sm ${B} .cx-ld{width:4px;height:4px;}
			html.cx-badge-lg ${B}{font-size:13px!important;margin-left:9px;padding-left:9px;}
			html.cx-badge-lg ${B} .cx-ld{width:6px;height:6px;}
			/* Other pages (venues.ts): the same label and figure, sized per anchor. Not clickable, but it
			   takes the pointer so its tooltip, which names the source, can show on desktop. */
			${B}.cx-plain{pointer-events:auto;cursor:pointer;}
			${B}.cx-inline{margin-left:6px;padding-left:6px;font-size:10.5px!important;position:relative;}
			${B}.cx-line{display:block!important;width:max-content;max-width:100%;margin:2px 0 0;padding:0;border-left:0;
				font-size:10px!important;line-height:1.2;overflow:hidden;text-overflow:ellipsis;}
			${B}.cx-chip{position:absolute!important;margin:0;padding:1px 4px;border:0;border-radius:2px;
				background:rgba(14,14,19,.84);font-size:10px!important;line-height:1.25;color:#c6c6d0;z-index:6;}
			html ${B}.cx-chip .cx-v,html.cx-on-light ${B}.cx-chip .cx-v{color:#f4f4f7;}
			html.cx-on-light ${B}.cx-chip,html.cx-on-light ${B}.cx-chip .cx-k{color:#c6c6d0;}
			${B}.cx-below{position:absolute!important;display:block!important;margin:0;padding:0;border-left:0;font-size:10px!important;line-height:1.1!important;white-space:pre;z-index:5;}
			/* The Small and Large badge sizes are for labels beside text. This one sits in a fixed slot under the
			   name: left edge on the name's, 10px type, whatever size is chosen. (Without this, Small indented
			   its text 10px and Large 18px and made it 13px type, too tall for the slot.) */
			html.cx-badge-sm ${B}.cx-below,html.cx-badge-lg ${B}.cx-below{margin-left:0;padding-left:0;font-size:10px!important;}
			/* The base rule above sets font:... !important, and that shorthand carries line-height:1.25, so a plain
			   line-height here never applied: the box was 12.5px for 10px type, however it was set (measured).
			   It is important now, and the two parts, which are in different fonts with different baselines, take no
			   line-height of their own, so the box is exactly 11px whatever fonts the device has and the
			   centring in underGapWanted is working with the real height. */
			${B}.cx-below .cx-k,${B}.cx-below .cx-v{line-height:0;}
			.cx-anchor{position:absolute!important;width:0!important;height:0!important;margin:0!important;padding:0!important;border:0!important;overflow:visible!important;}
			.cx-pos{position:relative!important;}
			html.cx-badge-sm ${B}.cx-line,html.cx-badge-lg ${B}.cx-line,html.cx-badge-sm ${B}.cx-chip,html.cx-badge-lg ${B}.cx-chip{margin-left:0;padding-left:0;}
			html.cx-badge-sm ${B}.cx-chip,html.cx-badge-lg ${B}.cx-chip{margin-left:0;padding:1px 4px;}
			${B} .cx-ld{align-self:center;width:5px;height:5px;border-radius:50%;background:currentColor;
				will-change:opacity,transform;animation:cx-ld-breathe 1.8s cubic-bezier(.45,0,.55,1) infinite;}
			@keyframes cx-ld-breathe{0%{opacity:.3;transform:scale(.7)}50%{opacity:1;transform:scale(1.1)}100%{opacity:.3;transform:scale(.7)}}
			@media (prefers-reduced-motion:reduce){${B} .cx-ld{animation:none}}
		`;
      (document.head || document.documentElement).appendChild(s);
    }
    function applyTheme(next) {
      theme = next;
      storageSet(THEME_KEY, next);
      host.classList.toggle("cx-light", theme === "light");
      injectStyle();
      applyPrefs();
    }
    function catalogMatch(titleText, list) {
      const hay = titleText.toLowerCase();
      for (const e of list) {
        if (e.lower.length >= 3 && hay.includes(e.lower)) return e;
      }
      return null;
    }
    function rowItemId(row, byId = catalogById) {
      if (venue) {
        const id = venue.itemId(row);
        return id != null && byId.has(id) ? id : null;
      }
      for (const el of row.querySelectorAll('span.item-hover[item], [class*="item-hover"][item]')) {
        const raw = Number(el.getAttribute("item"));
        if (Number.isFinite(raw) && raw > 0 && byId.has(raw)) return raw;
      }
      return null;
    }
    function rowItemUid(row) {
      if (venue) return venue.uid(row);
      for (const el of row.querySelectorAll('span.item-hover[armoury], [class*="item-hover"][armoury]')) {
        const raw = Number(el.getAttribute("armoury"));
        if (Number.isFinite(raw) && raw > 0) return raw;
      }
      return null;
    }
    function resolveRowWeapon(row, titleEl) {
      const stated = rowItemId(row);
      if (stated != null) {
        const entry = catalogById.get(stated);
        if (entry) return entry;
      }
      if (venue) return venueNameMatch(titleEl, catalog);
      return titleEl ? catalogMatch(clean2(titleEl.textContent), catalog) : null;
    }
    function plannedRowItemId(row, titleEl, index) {
      const stated = rowItemId(row, index.byId);
      if (stated != null) return stated;
      if (venue) return venueNameMatch(titleEl, index.list)?.id ?? null;
      return titleEl ? catalogMatch(clean2(titleEl.textContent), index.list)?.id ?? null : null;
    }
    function venueNameMatch(nameEl, list) {
      if (!nameEl) return null;
      const name = clean2(nativeText(nameEl)).replace(/^x\d+\s+/i, "").toLowerCase();
      if (name.length < 3) return null;
      const hit = list.find((e) => e.lower === name);
      return hit ? catalogById.get(hit.id) ?? hit : null;
    }
    function pageRows() {
      return venue ? venue.rows(document) : [...document.querySelectorAll(AUCTION_ROW_SEL)];
    }
    function rowTitleEl(row) {
      return venue ? venue.nameEl(row) ?? row : row.querySelector(TITLE_SEL);
    }
    function rowBonuses(row, remember = true) {
      if (!venue) return parseBonuses(row, remember);
      const fresh = venue.perks(row).map((p) => ({ name: p.name.toLowerCase(), percent: parsePerkRoll(p.name, p.text) }));
      let read = fresh;
      if (venue.stableNodes) {
        const prev = bestBonusesByRow.get(row);
        const sameNames = (a, b) => normalizePerk(a.name) === normalizePerk(b.name);
        if (prev && prev.length > fresh.length && fresh.every((f) => prev.some((p) => sameNames(p, f)))) read = prev;
        else read = mergeBonusReads(prev, fresh);
        if (remember && read.length > 0) bestBonusesByRow.set(row, read);
      }
      read = read.filter((b) => !NOT_A_PERK.test(b.name));
      if (read.length === 0 || read.length > 2) return [];
      if (read.some((b) => b.percent == null || bonusIdsByTitle(b.name).length === 0)) return [];
      return read;
    }
    function rowStatedRarity(row) {
      if (!venue) return statedRarity(row);
      return parseAuctionRarity(row) ?? venue.rarity(row);
    }
    function rowQuality(row) {
      return venue ? parseAuctionQuality(row) : parseQuality(row);
    }
    const identityByRow = /* @__PURE__ */ new WeakMap();
    const STATED_BY_UID_MAX = 2e3;
    const statedByUid = /* @__PURE__ */ new Map();
    function rememberStated(uid, tier, quality) {
      const prev = statedByUid.get(uid);
      const next = { tier: tier ?? prev?.tier ?? null, quality: quality ?? prev?.quality ?? null };
      if (prev) statedByUid.delete(uid);
      statedByUid.set(uid, next);
      if (statedByUid.size > STATED_BY_UID_MAX) {
        const oldest = statedByUid.keys().next().value;
        if (oldest !== void 0) statedByUid.delete(oldest);
      }
    }
    function rowIdentity(row, titleEl) {
      const prev = identityByRow.get(row);
      const weapon = resolveRowWeapon(row, titleEl) ?? (!venue || venue.stableNodes ? prev?.weapon : null) ?? null;
      if (!weapon) return null;
      const bonuses = rowBonuses(row);
      const keep = !venue || venue.stableNodes;
      const uid = rowItemUid(row) ?? (keep ? prev?.uid : null) ?? null;
      const held = uid != null ? statedByUid.get(uid) : void 0;
      const pageQuality = rowQuality(row) ?? (keep ? prev?.quality : null) ?? held?.quality ?? null;
      const quality = pageQuality ?? lakeQualityForUid(uid);
      const statedTier = rowStatedRarity(row) ?? (keep ? prev?.statedTier : null) ?? held?.tier ?? null;
      if (uid != null) rememberStated(uid, statedTier, pageQuality);
      const identity = { weapon, bonuses, quality, uid, statedTier };
      identityByRow.set(row, identity);
      return identity;
    }
    const RARITY_RANK2 = { grey: 0, gray: 0, yellow: 1, orange: 2, red: 3 };
    const rankOf = (r) => r && RARITY_RANK2[r.toLowerCase()] != null ? RARITY_RANK2[r.toLowerCase()] : -1;
    function broadForRow(segmented, bonuses, rarity) {
      const wantDouble = bonuses.length >= 2;
      const names = new Set(bonuses.map((b) => normalizePerk(b.name)));
      const mine = segmented.filter((c) => names.has(normalizePerk(c.perkTitle)));
      const byComps = (arr) => arr.slice().sort((a, b) => b.comps - a.comps)[0] ?? null;
      if (rarity) {
        const rk = rankOf(rarity);
        if (!wantDouble) {
          const same = byComps(mine.filter((c) => !c.doublePerk && rankOf(c.cohortRarity) === rk));
          if (same) return { value: same, matchedRarity: same.cohortRarity, crossedRarity: false, floor: false };
        } else {
          const sameSingles = mine.filter((c) => !c.doublePerk && rankOf(c.cohortRarity) === rk);
          const bestSingle = sameSingles.slice().sort((a, b) => b.medianPrice - a.medianPrice || b.comps - a.comps)[0];
          if (bestSingle) return { value: bestSingle, matchedRarity: bestSingle.cohortRarity, crossedRarity: false, floor: true };
        }
        const lower = mine.filter((c) => !c.doublePerk && rankOf(c.cohortRarity) >= 0 && rankOf(c.cohortRarity) < rk).sort((a, b) => rankOf(b.cohortRarity) - rankOf(a.cohortRarity) || b.comps - a.comps);
        if (lower[0]) return { value: lower[0], matchedRarity: lower[0].cohortRarity, crossedRarity: true, floor: true };
        return null;
      }
      return null;
    }
    function perkIdForRow(itemId, name) {
      const ids = bonusIdsByTitle(name);
      if (ids.length <= 1) return ids[0] ?? null;
      const job = jobs.get(itemId);
      if (job) {
        for (const id of ids) if (job.sales.some((s) => s.bonuses.some((b) => b.id === id))) return id;
      }
      for (const id of ids) {
        for (const rarity of ["yellow", "orange", "red"]) {
          if (cohortSurfaces.has(`${itemId}:${id}:${rarity}`)) return id;
        }
      }
      return ids[0];
    }
    function rollBandValue(sales, itemId, bonuses, rarity) {
      if (!rarity || bonuses.length === 0 || bonuses.some((b) => b.percent == null)) return null;
      const perks = bonuses.map((b) => ({ id: perkIdForRow(itemId, b.name), value: b.percent })).filter((p) => p.id != null);
      if (perks.length !== bonuses.length) return null;
      const value = valueForRollBand(sales, { itemId, rarity, perks, wantDouble: bonuses.length >= 2 }, GEAR_CONFIG);
      if (!value) return null;
      return { value, tol: Math.max(...perks.map((p) => effectivePerkTolerance(p.id, rarity))) };
    }
    function segmentedForRow(segmented, bonuses, rarity) {
      if (!rarity || bonuses.length !== 1 || bonuses[0].percent == null) return null;
      const rk = rankOf(rarity);
      const name = normalizePerk(bonuses[0].name);
      return segmented.filter((c) => !c.doublePerk && rankOf(c.cohortRarity) === rk && normalizePerk(c.perkTitle) === name).sort((a, b) => b.comps - a.comps)[0] ?? null;
    }
    function signatureForRow(sigs, bonuses, rarity) {
      if (!rarity || bonuses.length === 0 || bonuses.some((b) => b.percent == null)) return null;
      const want = [...bonuses].sort((a, b) => a.name.localeCompare(b.name));
      let best = null;
      for (const s of sigs) {
        if (s.perkTitles.length !== want.length) continue;
        if (rarity && s.rarity?.toLowerCase() !== rarity.toLowerCase()) continue;
        const have = s.perkTitles.map((title, i) => ({ name: title.toLowerCase(), percent: s.perkValues[i] })).sort((a, b) => a.name.localeCompare(b.name));
        const same = have.every(
          (x, i) => normalizePerk(x.name) === normalizePerk(want[i].name) && want[i].percent != null && Math.abs(x.percent - want[i].percent) < 1e-3
        );
        if (same && (!best || s.comps > best.comps)) best = s;
      }
      return best;
    }
    function observedSaleSpread(cohort, roll) {
      if (!cohort || roll == null || !Number.isFinite(roll)) return null;
      const entry = cohort.priceByValue?.find((e) => e.value === roll);
      if (!entry) return null;
      const low = Number(entry.spreadLow);
      const high = Number(entry.spreadHigh);
      if (!Number.isFinite(low) || !Number.isFinite(high)) return null;
      if ((entry.count ?? 0) < 4 || !(high > low)) return null;
      return { low, high };
    }
    function effectiveQualityRate(slope) {
      if (slope == null || !Number.isFinite(slope) || slope <= 0) return null;
      return slope * QUALITY_NUDGE_SHRINK;
    }
    function perkSensitivityFor(itemId, bonuses, rarity, localSurface, model) {
      if (bonuses.length !== 1) return { perkSensitivity: null, qualitySensitivity: null, sensitivityFit: null };
      if (rarity) {
        const server = cohortForPerk(itemId, bonuses[0].name, rarity);
        if (server?.plane && server.plane.perkSlope > 0) {
          const coherent = slopeAgreesWithLadder(server.plane.perkSlope, server.priceByValue);
          return {
            perkSensitivity: coherent ? server.plane.perkSlope : null,
            qualitySensitivity: effectiveQualityRate(server.plane.qualitySlope),
            sensitivityFit: coherent ? server.plane.r2 >= 0.5 ? "strong" : "rough" : null
          };
        }
      }
      if (localSurface && localSurface.perkSlope > 0) {
        return {
          perkSensitivity: localSurface.perkSlope,
          qualitySensitivity: effectiveQualityRate(localSurface.qualitySlope),
          sensitivityFit: "rough"
        };
      }
      const qs = model && model.r2 >= 0.25 ? effectiveQualityRate(model.slope) : null;
      return { perkSensitivity: null, qualitySensitivity: qs, sensitivityFit: qs != null ? "rough" : null };
    }
    function slopeAgreesWithLadder(perkSlope, ladder) {
      if (!Array.isArray(ladder) || ladder.length < 3) return true;
      const sorted = [...ladder].filter((e) => Number.isFinite(e.value) && e.median > 0).sort((a, b) => a.value - b.value);
      if (sorted.length < 3) return true;
      const span = sorted[sorted.length - 1].value - sorted[0].value;
      if (!(span > 0)) return true;
      const ladderSlope = (sorted[sorted.length - 1].median - sorted[0].median) / span;
      if (!(ladderSlope > 0)) return true;
      const ratio = perkSlope / ladderSlope;
      return ratio >= 0.5 && ratio <= 2;
    }
    function cohortForPerk(itemId, perkName, rarity) {
      let best = null;
      for (const id of bonusIdsByTitle(perkName)) {
        const found = cohortSurfaces.get(`${itemId}:${id}:${rarity.toLowerCase()}`);
        if (found && (!best || found.comps > best.comps)) best = found;
      }
      return best;
    }
    const bridgeKey = (itemId, bonusId, from, to) => `${itemId}:${bonusId}:${from.toLowerCase()}>${to.toLowerCase()}`;
    function bridgedValueFor(itemId, bonuses, rarity) {
      if (bonuses.length !== 1 || !rarity) return null;
      return bridgedValue(lakeSources, itemId, bonusIdsByTitle(bonuses[0].name), rarity);
    }
    const lakeSources = {
      ladder: (itemId, bonusId, tier) => cohortSurfaces.get(`${itemId}:${bonusId}:${tier}`),
      bridge: (itemId, bonusId, from, to) => bridgeRatios.get(bridgeKey(itemId, bonusId, from, to)),
      tierMedian: (itemId, bonusId, tier) => tierMedians.get(`${itemId}:${bonusId}:${tier}`)
    };
    function composedForRow(itemId, bonuses, rarity) {
      if (bonuses.length !== 2 || !isDoublePerkRarity(rarity)) return null;
      return composedValue(
        lakeSources,
        itemId,
        bonuses.map((b) => ({ bonusId: perkIdForRow(itemId, b.name), bonusIds: bonusIdsByTitle(b.name) })),
        rarity
      );
    }
    function serverCohortFor(itemId, bonuses, rarity) {
      if (bonuses.length !== 1 || !rarity) return null;
      return cohortForPerk(itemId, bonuses[0].name, rarity);
    }
    function rarityCandidatesForRoll(itemId, bonusIds, roll, perkName, sales) {
      const lake = (tiers) => ({ tiers, fromSourcedTable: false });
      if (roll == null || !Number.isFinite(roll) || bonusIds.length === 0) return lake([]);
      const bands = [];
      for (const rarity of RARITY_TIERS) {
        let best = null;
        for (const id of bonusIds) {
          const ladder = cohortSurfaces.get(`${itemId}:${id}:${rarity}`)?.priceByValue;
          if (!ladder?.length) continue;
          const values = ladder.map((e) => e.value).filter((v) => Number.isFinite(v));
          if (values.length === 0) continue;
          const atRoll = ladder.find((e) => e.value === roll)?.count ?? 0;
          const candidate = { min: Math.min(...values), max: Math.max(...values), atRoll };
          if (!best || candidate.atRoll > best.atRoll) best = candidate;
        }
        if (!best && perkName) {
          const rolls = [];
          for (const s of sales) {
            if (s.rarity?.toLowerCase() !== rarity) continue;
            if (s.bonuses.length !== 1) continue;
            if (normalizePerk(s.bonuses[0].title ?? "") !== normalizePerk(perkName)) continue;
            const v = s.bonuses[0].value;
            if (typeof v === "number" && Number.isFinite(v)) rolls.push(v);
          }
          if (rolls.length > 0) {
            best = {
              min: Math.min(...rolls),
              max: Math.max(...rolls),
              atRoll: rolls.filter((v) => v === roll).length
            };
          }
        }
        if (best) bands.push({ rarity, ...best });
      }
      if (bands.length === 0) {
        const only = RARITY_TIERS.filter((rarity) => rollIsInSourcedBand(bonusIds, roll, rarity));
        return only.length === 1 ? { tiers: only, fromSourcedTable: true } : lake([]);
      }
      const traded = bands.filter((b) => b.atRoll >= MIN_RARITY_EVIDENCE);
      if (traded.length > 0) {
        const allowed = traded.filter((b) => rollCanBeTier(bonusIds, roll, b.rarity));
        const pool2 = allowed.length > 0 ? allowed : traded;
        if (pool2.length > 1) {
          const sorted = [...pool2].sort((a, b) => b.atRoll - a.atRoll);
          const dominant = sorted[0];
          const rest = sorted.slice(1).reduce((sum, b) => sum + b.atRoll, 0);
          if (dominant.atRoll >= 3 * Math.max(1, rest)) {
            return lake([dominant.rarity]);
          }
          if (dominant.atRoll >= 8 && dominant.atRoll >= 2 * Math.max(1, rest)) {
            return lake([dominant.rarity]);
          }
        }
        return lake(pool2.map((b) => b.rarity));
      }
      const inBand = bands.filter((b) => roll >= b.min && roll <= b.max && rollCanBeTier(bonusIds, roll, b.rarity));
      if (inBand.length > 0) return lake(inBand.map((b) => b.rarity));
      const inBandRaw = bands.filter((b) => roll >= b.min && roll <= b.max);
      if (inBandRaw.length > 0 && !RARITY_TIERS.some((r) => rollIsInSourcedBand(bonusIds, roll, r))) {
        return lake(inBandRaw.map((b) => b.rarity));
      }
      const sourced = RARITY_TIERS.filter((rarity) => rollIsInSourcedBand(bonusIds, roll, rarity));
      if (sourced.length === 1) return { tiers: sourced, fromSourcedTable: true };
      const pool = sourced.length > 1 ? bands.filter((b) => sourced.includes(b.rarity)) : bands;
      if (pool.length === 0) return sourced.length > 1 ? { tiers: sourced, fromSourcedTable: true } : lake([]);
      const distance = (b) => roll < b.min ? b.min - roll : roll - b.max;
      const nearest = Math.min(...pool.map(distance));
      return lake(pool.filter((b) => distance(b) === nearest).map((b) => b.rarity));
    }
    function rollIsInSourcedBand(bonusIds, roll, rarity) {
      for (const id of bonusIds) {
        const band = rollBandFor(id, rarity);
        if (band && roll >= band[0] && roll <= band[1]) return true;
      }
      return false;
    }
    function rollCanBeTier(bonusIds, roll, rarity) {
      const covered = bonusIds.some((id) => rollBandFor(id, rarity) != null);
      return covered ? rollIsInSourcedBand(bonusIds, roll, rarity) : true;
    }
    function resolveRowRarity(itemId, bonuses, row, sales, rememberedTier = null) {
      const stated = rowStatedRarity(row) ?? rememberedTier ?? lakeRarityForUid(rowItemUid(row));
      if (stated) return { rarity: stated, basis: "stated", candidates: [stated] };
      if (bonuses.length > 1) {
        const seen = DOUBLE_PERK_RARITIES2.filter(
          (rarity) => sales.some(
            (s) => s.rarity?.toLowerCase() === rarity && s.bonuses.length === bonuses.length && bonuses.every((b) => s.bonuses.some((sb) => normalizePerk(sb.title ?? "") === normalizePerk(b.name)))
          )
        );
        if (seen.length === 1) return { rarity: seen[0], basis: "lake", candidates: seen };
        const candidates3 = seen.length > 1 ? seen : DOUBLE_PERK_RARITIES2.slice();
        return { rarity: null, basis: "ambiguous", candidates: candidates3 };
      }
      const roll = bonuses[0]?.percent ?? null;
      if (roll == null) return { rarity: null, basis: "unknown", candidates: [] };
      const ids = bonusIdsByTitle(bonuses[0].name);
      if (ids.length === 0) return { rarity: null, basis: "unknown", candidates: [] };
      const { tiers: candidates2, fromSourcedTable } = rarityCandidatesForRoll(itemId, ids, roll, bonuses[0].name, sales);
      if (candidates2.length === 1) {
        return { rarity: candidates2[0], basis: fromSourcedTable ? "sourced" : "lake", candidates: candidates2 };
      }
      if (candidates2.length > 1) return { rarity: null, basis: "ambiguous", candidates: candidates2 };
      return { rarity: null, basis: "unknown", candidates: [] };
    }
    function valueFromServerCohort(c, roll, quality) {
      return serverCohortValue(c, roll, quality);
    }
    function serverCohortTierValue2(c) {
      return serverCohortTierValue(c);
    }
    function resolveSpanView(row, weapon, cached, bonuses, read, quality, price) {
      const views = read.candidates.map((r) => resolveRowView(row, weapon, cached, bonuses, r, quality, price, read)).filter((v) => v != null);
      if (views.length === 0) return null;
      const low = Math.min(...views.map((v) => Math.min(v.aavLow, v.fair)));
      const high = Math.max(...views.map((v) => Math.max(v.aavHigh, v.fair)));
      const base = views.slice().sort((a, b) => a.fair - b.fair)[0];
      return {
        ...base,
        aavLow: low,
        aavHigh: high,
        comps: views.reduce((sum, v) => sum + v.comps, 0),
        perkBound: null,
        projection: null,
        bridge: null,
        valueRolls: [],
        valueRollDistinctItems: null,
        predLow: null,
        predHigh: null,
        pair: null,
        rarityBasis: "ambiguous",
        rarityCandidates: read.candidates,
        matchedRarity: null,
        sigKey: `ambiguous:${read.candidates.join("|")}:${bonuses.map((b) => Math.round(b.percent ?? 0)).join("+")}`
      };
    }
    function resolveRowView(row, weapon, cached, bonuses, rarity, quality, price, rarityRead) {
      const exactFieldsAvailable = !!rarity && bonuses.length > 0 && bonuses.every((bonus) => bonus.percent != null);
      const exact = signatureForRow(cached.sigs, bonuses, rarity);
      const seg = exact ? null : segmentedForRow(cached.broad, bonuses, rarity);
      const surface2 = seg ? fairValueOnSurfaceAt(seg.surface, bonuses[0]?.percent ?? null, quality) : null;
      const useSurface = surface2 != null && seg != null;
      const composed = exact || useSurface ? null : composedForRow(weapon.id, bonuses, rarity);
      const band = exact || useSurface || composed ? null : rollBandValue(cached.sales, weapon.id, bonuses, rarity);
      const serverCohort = serverCohortFor(weapon.id, bonuses, rarity);
      const serverRoll = bonuses[0]?.percent ?? null;
      const serverCandidate = serverCohort ? serverRoll != null ? valueFromServerCohort(serverCohort, serverRoll, quality) : serverCohortTierValue2(serverCohort) : null;
      const serverVal = preferServerValue(exact, serverCandidate) ? serverCandidate : null;
      const qualitySensitive = serverCohort?.plane != null && Number.isFinite(serverCohort.plane.r2) && serverCohort.plane.r2 >= QUALITY_REFINE_MIN_R2 && Number.isFinite(serverCohort.plane.qualitySlope) && serverCohort.plane.qualitySlope > 0;
      const bridged = !exact && !serverVal && !useSurface && !band ? bridgedValueFor(weapon.id, bonuses, rarity) : null;
      const broad = exact || useSurface || band || bridged || composed ? null : broadForRow(cached.broad, bonuses, rarity);
      const source = exact ?? (useSurface ? seg : null) ?? band?.value ?? broad?.value ?? null;
      if (!source && !serverVal && !bridged && !composed) return null;
      const effectiveSource = source ?? (serverVal ? {
        comps: serverVal.comps,
        windowDays: serverVal.windowDays,
        perDay: serverVal.perDay,
        medianPrice: serverVal.value,
        recencyMedian: serverVal.value,
        lowPrice: serverVal.low ?? serverVal.value,
        highPrice: serverVal.high ?? serverVal.value,
        lowTrimmed: 0,
        highTrimmed: 0,
        perkValueMin: serverCohort.perkMin,
        perkValueMax: serverCohort.perkMax,
        qualityMin: serverCohort?.plane?.qualityMin ?? null,
        qualityMax: serverCohort?.plane?.qualityMax ?? null,
        qualityMedian: serverCohort?.qualityMedian ?? null,
        model: null,
        trend: null,
        rarity: serverCohort.rarity,
        bands: [],
        recentSales: [],
        priceSpread: 0,
        concentration: null
      } : composed && !bridged ? (
        {
          comps: 0,
          windowDays: null,
          perDay: null,
          medianPrice: composed.value,
          recencyMedian: composed.value,
          lowPrice: composed.low,
          highPrice: composed.high,
          lowTrimmed: 0,
          highTrimmed: 0,
          perkValueMin: null,
          perkValueMax: null,
          qualityMin: null,
          qualityMax: null,
          qualityMedian: null,
          model: null,
          trend: null,
          rarity,
          bands: [],
          recentSales: [],
          priceSpread: 0,
          concentration: null
        }
      ) : (
        {
          comps: bridged.fromComps,
          windowDays: null,
          perDay: null,
          medianPrice: bridged.value,
          recencyMedian: bridged.value,
          lowPrice: bridged.low,
          highPrice: bridged.high,
          lowTrimmed: 0,
          highTrimmed: 0,
          perkValueMin: null,
          perkValueMax: null,
          qualityMin: null,
          qualityMax: null,
          qualityMedian: null,
          model: null,
          trend: null,
          rarity,
          bands: [],
          recentSales: [],
          priceSpread: 0,
          concentration: null
        }
      ));
      let fair;
      let typicalQuality = false;
      let pricedQuality = null;
      if (useSurface) {
        fair = { value: surface2.value, basis: "perk-quality" };
        typicalQuality = surface2.usedTypicalQuality;
        pricedQuality = typicalQuality ? seg.surface.qualityMedian : quality;
      } else if (source) {
        const fallbackQuality = quality ?? effectiveSource.qualityMedian;
        fair = fairValueAt(source, fallbackQuality);
        typicalQuality = quality == null && fallbackQuality != null && fair.basis !== "median";
        pricedQuality = fair.basis === "median" ? null : fallbackQuality;
      } else if (bridged) {
        fair = { value: bridged.value, basis: "perk-quality" };
      } else if (composed) {
        fair = { value: composed.value, basis: "perk-quality" };
      } else {
        fair = { value: serverVal.value, basis: "perk-quality" };
      }
      if (serverVal) {
        fair = { value: serverVal.value, basis: "perk-quality" };
        typicalQuality = !serverVal.qualityRefined;
        pricedQuality = serverVal.refQuality;
      }
      const rowStats = parseRowStats(row);
      const sane = (v, base) => {
        if (v == null) return null;
        if (base == null || base <= 0) return v;
        return v >= base * 0.4 && v <= base * 2 ? v : null;
      };
      const rowDamage = weapon.kind === "weapon" ? sane(rowStats.damage, weapon.baseDamage) : null;
      const rowAccuracy = weapon.kind === "weapon" ? sane(rowStats.accuracy, weapon.baseAccuracy) : null;
      const rowArmor = weapon.kind === "armor" ? parseAuctionProperty(row, /^Armor:?$/i) : null;
      const exactRoll = exact != null;
      let estimateBound = null;
      if (!exactRoll && !useSurface && !serverVal && !bridged && !composed && bonuses.length === 1 && bonuses[0]?.percent != null) {
        const rollPct = bonuses[0].percent;
        const observedRolls = effectiveSource.recentSales.map((s) => s.perks[0]).filter((v) => Number.isFinite(v));
        if (observedRolls.length >= 3) {
          const lo = Math.min(...observedRolls);
          const hi = Math.max(...observedRolls);
          if (rollPct < lo && effectiveSource.lowTrimmed > 0) {
            estimateBound = "ceiling";
            fair = { value: effectiveSource.lowTrimmed, basis: fair.basis };
          } else if (rollPct > hi && effectiveSource.highTrimmed > 0) {
            estimateBound = "floor";
            fair = { value: effectiveSource.highTrimmed, basis: fair.basis };
          }
        }
      }
      const serverRollEntry = serverCohort && serverRoll != null ? serverCohort.priceByValue?.find((e) => e.value === serverRoll) ?? null : null;
      const serverExactRoll = serverVal != null && isServerExactMatch(
        serverVal.basis,
        serverVal.bound,
        serverVal.comps,
        serverRollEntry?.derived,
        serverRollEntry?.distinctItems
      );
      const serverEstimate = serverVal != null && !serverExactRoll;
      const isDirectMatch = exactRoll || serverExactRoll;
      const matchTier = resolveMatchTier(
        isDirectMatch,
        useSurface || band != null || serverEstimate || bridged != null || composed != null,
        broad?.floor === true && !serverVal && !bridged && !composed
      );
      const rollForEvidence = bonuses.length === 1 && isDirectMatch ? bonuses[0]?.percent ?? null : null;
      const recentSalesEvidence = evidenceForMatch(
        [...effectiveSource.recentSales].sort((a, b) => b.timestamp - a.timestamp),
        isDirectMatch,
        bonuses.length,
        rollForEvidence
      );
      let rollKey;
      if (exact) rollKey = perkRollSignatureKey(exact.bonusIds.map((id, i) => ({ id, value: exact.perkValues[i] })));
      else if (useSurface) rollKey = `surface:${seg.itemId}:${seg.bonusId}:${seg.cohortRarity ?? "any"}`;
      else if (band) rollKey = `band:${rarity}:${bonuses.map((b) => `${normalizePerk(b.name)}${b.percent}`).sort().join("+")}`;
      else if (broad) rollKey = `broad:${broad.value.bonusId}:${broad.matchedRarity ?? "any"}:${broad.floor ? "floor" : "est"}`;
      else if (bridged)
        rollKey = `bridge:${weapon.id}:${bridged.from}>${bridged.to}:${bridged.scope}:${bonuses.map((b) => `${normalizePerk(b.name)}${b.percent}`).sort().join("+")}`;
      else if (composed)
        rollKey = `pair:${weapon.id}:${rarity ?? "unknown"}:${composed.agreement}:${composed.basis}:${bonuses.map((b) => `${normalizePerk(b.name)}${b.percent}`).sort().join("+")}`;
      else rollKey = `server:${weapon.id}:${serverVal.basis}:${rarity ?? "unknown"}:${bonuses.map((b) => `${normalizePerk(b.name)}${b.percent}`).sort().join("+")}`;
      return {
        row,
        itemId: weapon.id,
        weaponName: weapon.name,
        rarity,
        bonuses,
        fair: fair.value,
        fairBasis: fair.basis,
        evidence: isDirectMatch ? "verified" : "indicative",
        matchTier,
        perkTol: band ? band.tol : null,
        estimateReason: isDirectMatch ? null : exactFieldsAvailable ? "sparse" : "missing-details",
        crossedRarity: !serverVal && (broad?.crossedRarity ?? false),
        broadFloor: !serverVal && (broad?.floor ?? false),
        matchedRarity: isDirectMatch || useSurface || band || serverVal ? rarity : broad?.matchedRarity ?? null,
        doublePerk: bonuses.length >= 2,
        rarityBasis: rarityRead?.basis ?? (rarity ? "stated" : "unknown"),
        rarityCandidates: rarityRead?.candidates ?? (rarity ? [rarity] : []),
        quality,
        typicalQuality,
        pricedQuality,
        qualitySensitive,
        perkBound: serverVal ? serverVal.bound : useSurface ? surface2.perkBound : estimateBound,
        kind: weapon.kind,
        rowDamage,
        rowAccuracy,
        rowArmor,
        price,
        projection: suppressFlip(matchTier) ? null : projectAuctionReturn(fair.value, price, 0),
        trend: serverCohort?.trend ? {
          direction: serverCohort.trend.direction,
          changePct: serverCohort.trend.changePct,
          recentMedian: 0,
          olderMedian: 0,
          recentSales: serverCohort.trend.sales ?? 0,
          olderSales: 0,
          spanDays: serverCohort.trend.spanDays,
          qualityAdjusted: true
        } : effectiveSource.trend,
        comps: serverVal ? serverVal.comps : effectiveSource.comps,
        exactRollComps: serverRollEntry?.count ?? 0,
        rollDerived: serverVal != null && serverRollEntry?.derived === true,
        rollBlockRolls: serverRollEntry?.blockRolls ?? 0,
        rollDistinctItems: serverRollEntry?.distinctItems ?? 0,
        valueRolls: serverVal?.sourceRolls ?? [],
        valueRollDistinctItems: serverVal?.sourceDistinctItems ?? null,
        predLow: serverVal?.predLow ?? null,
        predHigh: serverVal?.predHigh ?? null,
        rollNewestTs: serverRollEntry?.newestTs ?? null,
        olderRollComps: serverRollEntry?.olderCount ?? 0,
        outlierRollComps: serverRollEntry?.outlierCount ?? 0,
        olderCohortComps: serverCohort?.olderSales ?? 0,
        pricedSinceTs: serverCohort?.pricedSinceTs ?? null,
        windowDays: serverVal ? serverVal.windowDays : effectiveSource.windowDays,
        perDay: serverVal ? serverVal.perDay : effectiveSource.perDay,
        recentSales: recentSalesEvidence,
        aavLow: composed?.low ?? bridged?.low ?? serverVal?.low ?? Math.round(fair.value * (1 - aavSpreadHalf(effectiveSource.priceSpread))),
        aavHigh: composed?.high ?? bridged?.high ?? serverVal?.high ?? Math.round(fair.value * (1 + aavSpreadHalf(effectiveSource.priceSpread))),
        bridge: bridged ? {
          text: bridgeDisclosure(bridged, bridged.fromComps),
          from: bridged.from,
          scope: bridged.scope,
          wide: bridged.wide
        } : null,
        pair: composed ? {
          text: doublePerkDisclosure(composed, (id) => bonusTitle(id)),
          agreement: composed.agreement,
          basis: composed.basis,
          wide: composed.wide
        } : null,
        aavHalfLifeDays: serverVal != null && (serverCohort?.recencyWeightedRolls ?? 0) > 0 ? serverCohort?.aavHalfLifeDays ?? null : null,
        concentration: serverCohort?.concentration ? serverCohort.concentration.flag : concentrationFlag(effectiveSource.concentration),
        dealKey: `${weapon.id}:${rarity ?? "?"}:${bonuses.map((b) => Math.round(b.percent ?? 0)).sort((a, z) => a - z).join("+")}`,
        sigKey: `${isDirectMatch ? "exact" : "estimate"}:${rarity ?? "unknown"}:${rollKey}`,
        endsInSeconds: parseAuctionTimer(row),
        confidence: deriveConfidence(serverVal ? serverVal.comps : effectiveSource.comps, recentSalesEvidence, Math.floor(Date.now() / 1e3)),
        ...perkSensitivityFor(weapon.id, bonuses, rarity, useSurface ? seg?.surface ?? null : null, effectiveSource.model),
        isNewRow: initialPassDone && !knownRows.has(row),
        reconciled: (serverCohort?.isotonicAdjusted ?? 0) > 0,
        saleSpread: bonuses.length === 1 && bonuses[0]?.percent != null ? observedSaleSpread(serverCohort, bonuses[0].percent) : null,
        ladder: bonuses.length === 1 && Array.isArray(serverCohort?.priceByValue) ? serverCohort.priceByValue : null,
        trendCi: serverCohort?.trend?.ciLowPct != null && serverCohort.trend.ciHighPct != null ? {
          low: serverCohort.trend.ciLowPct,
          high: serverCohort.trend.ciHighPct,
          horizonDays: serverCohort.trend.horizonDays ?? serverCohort.trend.spanDays
        } : null,
        history: instanceHistoryFor(row, weapon, rarity, quality, bonuses)
      };
    }
    function instanceHistoryFor(row, weapon, rarity, quality, bonuses) {
      const uid = rowItemUid(row);
      if (uid != null) {
        const byUid = instanceHistory.get(String(uid));
        if (byUid !== void 0) return byUid;
        return null;
      }
      const fp = instanceFingerprint(
        weapon.id,
        rarity,
        quality,
        bonuses.map((b) => ({ id: perkIdForRow(weapon.id, b.name), value: b.percent }))
      );
      return instanceHistory.get(fp ?? "") ?? null;
    }
    function roiTier(view) {
      const vs = bidVsAav2(view);
      if (!vs) return "fair";
      if (vs.within) return "fair";
      if (vs.below) return vs.pct >= 10 ? "good" : "fair";
      return "over";
    }
    function buildLoadingBadge() {
      const el = document.createElement("span");
      el.setAttribute(CX_OWNED_ATTR, "auction-loading");
      el.className = `${BADGE_CLASS} cx-loading`;
      el.append(text("span", "cx-ld", ""), document.createTextNode("Cortex"));
      el.title = "Cortex is loading this price from completed sales.";
      return el;
    }
    function buildUnavailableBadge(searchable, tier) {
      const el = document.createElement("span");
      el.setAttribute(CX_OWNED_ATTR, "auction-no-comps");
      el.className = `${BADGE_CLASS} cx-none`;
      el.textContent = searchable ? "Search older" : tier ? `No ${tier} sales` : "No sales";
      el.title = searchable ? "No usable cohort in the first six pages. Open Cortex to search older completed sales." : tier ? `Only a ${tier} weapon rolls this perk this high, and no ${tier} sale of this weapon and perk has been recorded. Cortex will not price it from a lower tier.` : "No comparable completed sales were found. Cortex will not invent a value.";
      return el;
    }
    function sourcedTierFor(bonuses) {
      if (bonuses.length !== 1) return null;
      const roll = bonuses[0].percent;
      if (roll == null || !Number.isFinite(roll)) return null;
      const ids = bonusIdsByTitle(bonuses[0].name);
      if (ids.length === 0) return null;
      const tiers = RARITY_TIERS.filter((rarity) => rollIsInSourcedBand(ids, roll, rarity));
      return tiers.length === 1 ? tiers[0] : null;
    }
    const SEAT_MAX_DROP = 16;
    const SEAT_MAX_SHIFT = 24;
    const seatRows = /* @__PURE__ */ new WeakMap();
    let seatFrame = 0;
    let seatFontsHooked = false;
    function scheduleSeat() {
      if (!seatFontsHooked) {
        seatFontsHooked = true;
        try {
          document.fonts?.addEventListener?.("loadingdone", () => scheduleSeat());
          void document.fonts?.ready?.then(() => scheduleSeat());
        } catch {
        }
      }
      if (seatFrame || stopped || typeof requestAnimationFrame !== "function") return;
      seatFrame = requestAnimationFrame(() => {
        seatFrame = 0;
        try {
          seatBadges();
        } catch {
        }
      });
    }
    function ownTextBox(el, skip) {
      const range = document.createRange();
      let box = null;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.textContent?.trim() || skip && skip.contains(n)) continue;
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) {
          if (!r.width && !r.height) continue;
          box = box ? { l: Math.min(box.l, r.left), t: Math.min(box.t, r.top), r: Math.max(box.r, r.right), b: Math.max(box.b, r.bottom) } : { l: r.left, t: r.top, r: r.right, b: r.bottom };
        }
      }
      return box ? new DOMRect(box.l, box.t, box.r - box.l, box.b - box.t) : null;
    }
    function readSeat(badge) {
      const anchor = badge.parentElement;
      const row = seatRows.get(badge);
      if (!anchor || !row || !row.contains(badge)) return null;
      const bids = ownTextBox(anchor, badge);
      const mine = ownTextBox(badge, null);
      if (!bids || !mine) return null;
      if (mine.top < bids.bottom - 1) return null;
      const rowBox = row.getBoundingClientRect();
      const rowBottom = rowBox.bottom - (parseFloat(getComputedStyle(row).borderBottomWidth) || 0);
      return { badge, dx: bids.left - mine.left, diff: rowBottom - mine.bottom - (mine.top - bids.bottom) };
    }
    const clampTo = (v, lo, hi) => Math.round(Math.min(hi, Math.max(lo, v)) * 2) / 2;
    const MOBILE_AUCTION_MQ = "(max-width: 784px)";
    let mobileMqHooked = false;
    function mobileAuctionLayout() {
      if (typeof matchMedia !== "function") return false;
      const mq = matchMedia(MOBILE_AUCTION_MQ);
      if (!mobileMqHooked) {
        mobileMqHooked = true;
        try {
          mq.addEventListener?.("change", () => scheduleSeat());
        } catch {
        }
      }
      return mq.matches;
    }
    function spillsOutOfCell(badge, row) {
      const mine = badge.getBoundingClientRect();
      for (let el = badge.parentElement; el && el !== row; el = el.parentElement) {
        const box = el.getBoundingClientRect();
        if (box.height > 0 && mine.bottom > box.bottom + 1) return true;
      }
      return false;
    }
    function seatBadges() {
      if (stopped || !hasLayout()) return;
      const mobile = mobileAuctionLayout();
      for (const b of document.querySelectorAll(`.${BADGE_CLASS}.cx-bidcell`)) {
        const under = !mobile && b.dataset.cxSpill !== "1";
        b.classList.toggle("cx-under", under);
        b.style.marginTop = "";
        b.style.marginLeft = "";
      }
      for (const b of document.querySelectorAll(`.${BADGE_CLASS}.cx-under`)) {
        const row = seatRows.get(b);
        if (row && spillsOutOfCell(b, row)) {
          b.dataset.cxSpill = "1";
          b.classList.remove("cx-under");
        }
      }
      const badges = [...document.querySelectorAll(`.${BADGE_CLASS}.cx-under`)];
      if (badges.length === 0) return;
      for (const b of badges) {
        b.style.marginTop = "";
        b.style.marginLeft = "";
      }
      const first2 = badges.map(readSeat);
      const drop1 = first2.map((s) => s ? clampTo(s.diff / 2, 0, SEAT_MAX_DROP) : 0);
      first2.forEach((s, i) => {
        if (!s) return;
        if (Math.abs(s.dx) >= 0.25 && Math.abs(s.dx) <= SEAT_MAX_SHIFT) s.badge.style.marginLeft = `${Math.round(s.dx * 4) / 4}px`;
        if (drop1[i] > 0) s.badge.style.marginTop = `${drop1[i]}px`;
      });
      const second = first2.map((s, i) => s && drop1[i] > 0 ? readSeat(s.badge) : null);
      second.forEach((s, i) => {
        const s0 = first2[i];
        if (!s || !s0) return;
        const slope = (s.diff - s0.diff) / drop1[i];
        const drop = clampTo(slope < -0.5 ? drop1[i] - s.diff / slope : drop1[i], 0, SEAT_MAX_DROP);
        s.badge.style.marginTop = drop > 0 ? `${drop}px` : "";
      });
    }
    function mountRowBadge(row, badge) {
      const bidCount = findNativeBidCountAnchor(row, PRICE_SEL);
      if (bidCount) {
        badge.classList.add("cx-bidcell");
        if (!mobileAuctionLayout()) badge.classList.add("cx-under");
        seatRows.set(badge, row);
        bidCount.appendChild(badge);
        scheduleSeat();
        return true;
      }
      const title = row.querySelector(TITLE_SEL);
      const interactive = title?.closest('button,a,[role="button"]') ?? null;
      if (title && !interactive) title.appendChild(badge);
      else if (interactive?.parentElement && row.contains(interactive)) interactive.insertAdjacentElement("afterend", badge);
      else row.appendChild(badge);
      return true;
    }
    function buildBadge(view) {
      const badge = document.createElement("span");
      badge.setAttribute(CX_OWNED_ATTR, "auction-value");
      badge.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        pendingFocusRow = view.row;
        panelOpen = true;
        panelView = "main";
        renderChrome();
      });
      const tier = roiTier(view);
      const loose = view.matchTier !== "exact" || view.perkBound != null;
      badge.className = `${BADGE_CLASS} cx-clickable cx-${tier}${loose ? " cx-est" : ""}`;
      const worth = aavText2(view);
      const vs = bidVsAav2(view);
      const verdict = vs ? vs.within ? "in range" : vs.pct === 0 ? "at value" : `${vs.pct}% ${vs.below ? "under" : "over"}` : "";
      badge.append(text("span", "cx-k", `${AAV_WORD} `), text("span", "cx-v", worth));
      if (verdict) badge.append(text("span", "cx-sep", " \xB7 "), text("span", "cx-vs", verdict));
      if (view.matchTier === "rare") {
        badge.title = `Few sales at this rarity/roll. More common versions around ${money(view.fair)}.`;
        return badge;
      }
      if (view.perkBound === "floor") {
        badge.title = `Nothing has sold at this roll yet, so ${money(view.fair)} is estimated from the highest roll that has.`;
        return badge;
      }
      if (view.perkBound === "ceiling") {
        badge.title = `This roll is below every recent sale, so its AAV is at most ${money(view.fair)}.`;
        return badge;
      }
      const how = view.matchTier === "exact" ? `${view.comps} ${view.comps === 1 ? "sale" : "sales"} of this exact ${gearNoun(view.kind)}, rarity and roll` : view.matchTier === "close" ? view.perkTol != null ? `${view.comps} ${view.comps === 1 ? "sale" : "sales"} near this roll` : `${view.comps} similar ${view.comps === 1 ? "sale" : "sales"}` : `${view.comps} ${view.matchedRarity ?? "comparable"} ${view.comps === 1 ? "sale" : "sales"}`;
      const vsNote = vs ? vs.within ? " Bid is within the estimated range." : ` Bid ${vs.pct}% ${vs.below ? "below" : "above"}.` : "";
      badge.title = `${AAV_WORD} ${money(view.fair)} \xB7 ${how}.${vsNote}`;
      return badge;
    }
    function plainProvenance(view) {
      if (view.matchTier === "rare") return `Few sales at this rarity and roll; more common versions sold around ${money(view.fair)}`;
      if (view.perkBound === "floor") return `Nothing has sold at this roll yet, so this is estimated from the highest roll that has`;
      if (view.perkBound === "ceiling") return `This roll is below every recent sale, so its AAV is at most this`;
      return view.matchTier === "exact" ? `${view.comps} ${view.comps === 1 ? "sale" : "sales"} of this exact ${gearNoun(view.kind)}, rarity and roll` : view.matchTier === "close" ? view.perkTol != null ? `${view.comps} ${view.comps === 1 ? "sale" : "sales"} near this roll` : `${view.comps} similar ${view.comps === 1 ? "sale" : "sales"}` : `${view.comps} ${view.matchedRarity ?? "comparable"} ${view.comps === 1 ? "sale" : "sales"}`;
    }
    function buildPlainBadge(view) {
      const badge = document.createElement("span");
      badge.setAttribute(CX_OWNED_ATTR, "venue-value");
      const loose = view.matchTier !== "exact" || view.perkBound != null;
      badge.className = `${BADGE_CLASS} cx-plain cx-clickable${loose ? " cx-est" : ""}`;
      badge.setAttribute("role", "button");
      badge.tabIndex = 0;
      const open = (e) => {
        e.preventDefault();
        e.stopPropagation();
        pendingFocusRow = view.row;
        panelOpen = true;
        panelView = "main";
        renderChrome();
      };
      badge.addEventListener("click", open);
      badge.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") open(e);
      });
      for (const type of ["mouseover", "pointerdown", "focusin"]) badge.addEventListener(type, () => pointedBadges.add(badge), { passive: true });
      badge.append(text("span", "cx-k", `${AAV_WORD} `), text("span", "cx-v", aavText2(view)));
      badge.title = `${AAV_FULL} ${aavRangeText2(view)}: what this sold for at auction. ${plainProvenance(view)}. Completed Torn auction sales, via Cortex. Tap for details.`;
      return badge;
    }
    const pointedBadges = /* @__PURE__ */ new WeakSet();
    function dropVenueLabels(row) {
      row.querySelectorAll(`.${BADGE_CLASS}`).forEach((node) => {
        if (!pointedBadges.has(node)) return;
        pointedBadges.delete(node);
        for (const type of ["mouseout", "mouseleave"]) node.dispatchEvent(new MouseEvent(type, { bubbles: false, relatedTarget: null }));
        node.dispatchEvent(new FocusEvent("focusout", { bubbles: false, relatedTarget: null }));
      });
      row.querySelectorAll(`.${BADGE_CLASS}, .cx-anchor`).forEach((node) => node.remove());
    }
    function clearVenueRow(row, why = "") {
      if (why) row.setAttribute(WHY_ATTR, why);
      if (!row.hasAttribute(BADGE_ATTR)) return;
      row.removeAttribute(BADGE_ATTR);
      dropVenueLabels(row);
    }
    function overflowChain(from, row) {
      const out = /* @__PURE__ */ new Map();
      for (let el = from; el && el !== row.parentElement; el = el.parentElement) {
        out.set(el, Math.max(el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight));
      }
      return out;
    }
    function venueFits(badge, row, before, chain) {
      if (chain) {
        for (const [el, was] of chain) {
          const cs = getComputedStyle(el);
          if (!/(hidden|clip)/.test(`${cs.overflowX} ${cs.overflowY}`)) continue;
          if (Math.max(el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight) > was + 1) {
            venueMisfit = "pushes-text-out";
            return false;
          }
        }
      }
      const after = row.getBoundingClientRect();
      if (after.height > before.height + 0.5 || after.width > before.width + 0.5) {
        venueMisfit = "grows-row";
        return false;
      }
      const b = badge.getBoundingClientRect();
      if (b.width < 1 || b.height < 1) {
        venueMisfit = "unpainted";
        return false;
      }
      const inside = (box) => b.left >= box.left - 0.5 && b.right <= box.right + 0.5 && b.top >= box.top - 0.5 && b.bottom <= box.bottom + 0.5;
      if (!inside(after)) {
        venueMisfit = "outside-row";
        return false;
      }
      for (let el = badge.parentElement; el && el !== row.parentElement; el = el.parentElement) {
        const cs = getComputedStyle(el);
        const clips = /(hidden|clip|auto|scroll)/.test(`${cs.overflowX} ${cs.overflowY}`);
        if (clips && !inside(el.getBoundingClientRect())) {
          venueMisfit = `clipped-by:${el.tagName.toLowerCase()}.${String(el.getAttribute("class") ?? "").split(/\s+/)[0]}`;
          return false;
        }
      }
      return true;
    }
    const POSITIONED_CLASS = "cx-pos";
    let venueMisfit = "";
    const HIDDEN_CLASS = /(^|[\s_-])(visually-?hidden|sr-only|screen-?reader|assistive|offscreen|a11y-hidden)([\s_-]|$)/i;
    function alphaOf(color) {
      if (!color || color === "transparent") return 0;
      const fn = color.match(/^[a-z-]+\(([^)]*)\)$/i);
      if (!fn) return 1;
      const slash = fn[1].split("/");
      let raw;
      if (slash.length > 1) raw = slash[1].trim();
      else {
        const parts = fn[1].split(",");
        if (parts.length === 4) raw = parts[3].trim();
      }
      if (raw == null) return 1;
      const n = parseFloat(raw);
      if (!Number.isFinite(n)) return 1;
      return Math.min(1, Math.max(0, raw.endsWith("%") ? n / 100 : n));
    }
    function paintsNothing(node, row) {
      const own = node.nodeType === 1 ? node : node.parentElement;
      if (!own) return true;
      if (node.nodeType === 3 && alphaOf(getComputedStyle(own).color) < 0.05) return true;
      for (let el = own; el && el !== row.parentElement; el = el.parentElement) {
        const cs = getComputedStyle(el);
        if (cs.visibility !== "visible" || Number(cs.opacity) < 0.05) return true;
        if (HIDDEN_CLASS.test(String(el.getAttribute("class") ?? ""))) return true;
        if (/(hidden|clip)/.test(`${cs.overflowX} ${cs.overflowY}`)) {
          const r = el.getBoundingClientRect();
          if (r.width <= 2 || r.height <= 2) return true;
        }
        if (cs.clip !== "auto" && /^rect\(\s*0(px)?[, ]+0(px)?[, ]+0(px)?[, ]+0(px)?\s*\)$/.test(cs.clip)) return true;
      }
      return false;
    }
    function describeBox(el, r) {
      const cls = String(el?.getAttribute("class") ?? "").trim().split(/\s+/).slice(0, 2).join(".");
      return `${(el?.tagName ?? "?").toLowerCase()}${cls ? `.${cls}` : ""}@${[r.left, r.top, r.width, r.height].map((n) => Math.round(n)).join(",")}`;
    }
    function coveredBy(row, b, firstOnly = true, overlay = null) {
      const out = [];
      const labelTop = b.top + 1;
      const labelBottom = b.bottom - 1;
      const lies = (r, text2) => {
        if (!(r.width > 0 && r.height > 0)) return false;
        const trim = text2 ? Math.min(3, r.height * 0.15) : 0;
        return r.left < b.right - 0.5 && b.left < r.right - 0.5 && r.top + trim < labelBottom - 0.5 && labelTop < r.bottom - trim - 0.5;
      };
      const walker = document.createTreeWalker(row, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => n.nodeType === 1 && n.hasAttribute(CX_OWNED_ATTR) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
      });
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (n.nodeType === 3) {
          if (!(n.textContent ?? "").trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          for (const r of range.getClientRects()) {
            if (!lies(r, true) || paintsNothing(n, row)) continue;
            out.push({ what: describeBox(n.parentElement, r), rect: r });
            if (firstOnly) return out;
          }
        } else if (/^(IMG|SVG|INPUT|SELECT|I)$/i.test(n.tagName)) {
          if (n.closest("button")) continue;
          if (overlay && overlay.contains(n)) continue;
          const r = n.getBoundingClientRect();
          if (!lies(r, false) || paintsNothing(n, row)) continue;
          out.push({ what: describeBox(n, r), rect: r });
          if (firstOnly) return out;
        }
      }
      return out;
    }
    function rowSizes(row) {
      const out = /* @__PURE__ */ new Map();
      for (const el of row.querySelectorAll("*")) {
        if (el.closest(`[${CX_OWNED_ATTR}]`)) continue;
        const r = el.getBoundingClientRect();
        if (r.width > 0 || r.height > 0) out.set(el, [r.width, r.height, el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight]);
      }
      return out;
    }
    const lineSizes = /* @__PURE__ */ new WeakMap();
    function squeezedBy(sizes) {
      for (const [el, [w, h, ox, oy]] of sizes) {
        if (!el.isConnected) continue;
        const r = el.getBoundingClientRect();
        const shrank = r.width < w - 0.5 || r.height < h - 0.5;
        if (!shrank) continue;
        const hides = el.scrollWidth - el.clientWidth > ox + 0.5 || el.scrollHeight - el.clientHeight > oy + 0.5 || r.width < 0.5 && w >= 0.5;
        if (hides) return describeBox(el, r);
      }
      return null;
    }
    function venueLabelSound(badge, row) {
      const b = badge.getBoundingClientRect();
      if (b.width < 1 || b.height < 1) {
        venueMisfit = "unpainted";
        return false;
      }
      const inside = (box) => b.left >= box.left - 0.5 && b.right <= box.right + 0.5 && b.top >= box.top - 0.5 && b.bottom <= box.bottom + 0.5;
      if (!inside(row.getBoundingClientRect())) {
        venueMisfit = "outside-row";
        return false;
      }
      for (let el = badge.parentElement; el && el !== row.parentElement; el = el.parentElement) {
        const cs = getComputedStyle(el);
        if (/(hidden|clip|auto|scroll)/.test(`${cs.overflowX} ${cs.overflowY}`) && !inside(el.getBoundingClientRect())) {
          venueMisfit = `clipped-by:${el.tagName.toLowerCase()}.${String(el.getAttribute("class") ?? "").split(/\s+/)[0]}`;
          return false;
        }
      }
      return true;
    }
    function venueLabelWhole(badge, row, allowCover = false) {
      if (!venueLabelSound(badge, row)) return false;
      const line = lineSizes.get(badge);
      const squeezed = line ? squeezedBy(line) : null;
      if (squeezed) {
        venueMisfit = `squeezes:${squeezed}`;
        return false;
      }
      if (allowCover) return true;
      const cover = coveredBy(row, badge.getBoundingClientRect(), true, chipOverlay(badge))[0];
      if (cover) {
        venueMisfit = `overlaps-text:${cover.what}`;
        return false;
      }
      return true;
    }
    function chipOverlay(badge) {
      return badge.classList.contains("cx-chip") ? badge.parentElement : null;
    }
    function placeAbsoluteAt(badge, x, y) {
      badge.style.left = "0px";
      badge.style.top = "0px";
      const o = badge.getBoundingClientRect();
      badge.style.left = `${Math.round((x - o.left) * 2) / 2}px`;
      badge.style.top = `${Math.round((y - o.top) * 2) / 2}px`;
    }
    function venueAnchor(row) {
      const held = row.querySelector(":scope > .cx-anchor");
      if (held) return held;
      const a = document.createElement("span");
      a.setAttribute(CX_OWNED_ATTR, "venue-anchor");
      a.className = "cx-anchor";
      row.appendChild(a);
      return a;
    }
    const UNDER_GAPS = [1, 2, 3, 4, 5, 6];
    const UNDER_GAP_MAX = UNDER_GAPS[UNDER_GAPS.length - 1];
    function overhangBelow(name, left, right, textBottom) {
      let bottom = textBottom;
      for (const el of (name.parentElement ?? name).querySelectorAll("*")) {
        if (el.closest(`[${CX_OWNED_ATTR}]`)) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1 || r.height > 40 || r.right <= left || r.left >= right) continue;
        if (!(r.top < textBottom && r.bottom > textBottom)) continue;
        const cs = getComputedStyle(el);
        const filled = alphaOf(cs.backgroundColor) > 0.05 || cs.backgroundImage !== "none" && cs.backgroundImage !== "";
        const edged = parseFloat(cs.borderBottomWidth) > 0 && cs.borderBottomStyle !== "none" && alphaOf(cs.borderBottomColor) > 0.05;
        if (filled || edged) bottom = Math.max(bottom, r.bottom);
      }
      return bottom - textBottom;
    }
    function underGapWanted(row, name, badge, text2) {
      const box = badge.getBoundingClientRect();
      const under = row.getBoundingClientRect().bottom - text2.bottom;
      if (!(under - box.height >= 3)) return 1;
      const hang = Math.max(0, overhangBelow(name, text2.left, text2.left + box.width, text2.bottom));
      const pad = Math.max(hang > 0 ? 1 : 2, Math.floor((under - hang - box.height) / 2));
      return Math.max(1, Math.min(UNDER_GAP_MAX, Math.floor(under - box.height - 1), Math.ceil(hang + pad)));
    }
    const FORCED_ATTR = "data-cx-forced";
    let underCoveredBy = null;
    function placeVenueBelow(row, name, badge, before, force = false) {
      const text2 = ownTextRect(name) ?? name.getBoundingClientRect();
      if (text2.height === 0) return false;
      badge.classList.add("cx-below");
      const anchor = venueAnchor(row);
      anchor.appendChild(badge);
      underCoveredBy = null;
      let covered = null;
      for (let gap = underGapWanted(row, name, badge, text2); gap >= 1; gap--) {
        placeAbsoluteAt(badge, text2.left, text2.bottom + gap);
        const after = row.getBoundingClientRect();
        if (Math.abs(after.height - before.height) > 0.5 || Math.abs(after.width - before.width) > 0.5) {
          venueMisfit = "below:row-resized";
          continue;
        }
        if (!venueLabelSound(badge, row)) continue;
        const cover = coveredBy(row, badge.getBoundingClientRect())[0];
        if (!cover) return true;
        venueMisfit = `overlaps-text:${cover.what}`;
        if (!covered) covered = { gap, what: cover.what };
      }
      if (covered) {
        underCoveredBy = covered.what;
        venueMisfit = `overlaps-text:${covered.what}`;
      }
      if (force && covered) {
        placeAbsoluteAt(badge, text2.left, text2.bottom + covered.gap);
        badge.setAttribute(FORCED_ATTR, covered.what);
        return true;
      }
      badge.remove();
      anchor.remove();
      badge.classList.remove("cx-below");
      badge.style.left = "";
      badge.style.top = "";
      return false;
    }
    function venueLayoutKey(row) {
      if (!hasLayout()) return "";
      const r = row.getBoundingClientRect();
      const name = venue?.nameEl(row);
      const n = name?.getBoundingClientRect();
      const kids = name?.parentElement ? [...name.parentElement.querySelectorAll("*")].filter((e) => !e.closest(`[${CX_OWNED_ATTR}]`)).length : 0;
      return `${Math.round(r.width)}x${Math.round(r.height)}/${n ? Math.round(n.width) : 0}/${kids}`;
    }
    const venueAnchorOf = /* @__PURE__ */ new WeakMap();
    function ownTextRect(el) {
      for (const node of el.childNodes) {
        if (node.nodeType !== 3 || !(node.textContent ?? "").trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const box = range.getBoundingClientRect();
        if (box.height > 0) return box;
      }
      return null;
    }
    function seatVenueLabels() {
      if (!venue || !hasLayout()) return;
      for (const badge of document.querySelectorAll(`.${BADGE_CLASS}.cx-inline`)) {
        const anchor = venueAnchorOf.get(badge);
        const text2 = anchor ? ownTextRect(anchor) : null;
        const fig = badge.querySelector(".cx-v");
        if (!text2 || !fig) continue;
        badge.style.top = "";
        const f = fig.getBoundingClientRect();
        if (f.height === 0) continue;
        let dy = Math.round(((text2.top + text2.bottom) / 2 - (f.top + f.bottom) / 2) * 2) / 2;
        const rowBox = badge.closest(`[${BADGE_ATTR}]`)?.getBoundingClientRect();
        const own = badge.getBoundingClientRect();
        if (rowBox) dy = Math.min(Math.max(dy, rowBox.top - own.top), rowBox.bottom - own.bottom);
        if (Math.abs(dy) >= 0.5 && Math.abs(dy) <= VENUE_MAX_SEAT_PX) badge.style.top = `${dy}px`;
      }
    }
    function mountVenueBadge(row, badge) {
      if (!venue) return false;
      const anchor = venue.anchor(row);
      if (!anchor) return false;
      badge.classList.add(anchor.mode === "line" ? "cx-line" : "cx-inline");
      const measure = hasLayout();
      const before = measure ? row.getBoundingClientRect() : null;
      const sizes = measure ? rowSizes(row) : null;
      const parent = anchor.where === "after" ? anchor.at.parentElement : anchor.at;
      const chain = measure ? overflowChain(parent, row) : void 0;
      if (chain && anchor.where === "after") chain.set(anchor.at, Math.max(anchor.at.scrollWidth - anchor.at.clientWidth, anchor.at.scrollHeight - anchor.at.clientHeight));
      if (anchor.where === "after") anchor.at.insertAdjacentElement("afterend", badge);
      else anchor.at.appendChild(badge);
      venueAnchorOf.set(badge, anchor.at);
      const tried = [];
      venueMisfit = "";
      if (!before) return true;
      const squeezed = sizes ? squeezedBy(sizes) : null;
      if (squeezed) venueMisfit = `squeezes:${squeezed}`;
      else if (venueFits(badge, row, before, chain) && venueLabelWhole(badge, row)) {
        if (sizes && parent) lineSizes.set(badge, new Map([...sizes].filter(([el]) => parent.contains(el))));
        return true;
      }
      tried.push(`${anchor.mode}=${venueMisfit || "fit"}`);
      badge.remove();
      badge.classList.remove("cx-line", "cx-inline");
      badge.style.top = "";
      let underCovered = false;
      if (anchor.under) {
        venueMisfit = "";
        if (placeVenueBelow(row, anchor.under, badge, before)) return true;
        underCovered = underCoveredBy !== null;
        tried.push(`under=${venueMisfit || "none"}`);
      }
      if (anchor.overlay) {
        venueMisfit = "";
        const chip2 = placeChip(row, anchor.overlay, badge, before);
        if (chip2) return true;
        tried.push(`chip=${venueMisfit || "fit"}`);
      }
      if (anchor.under && underCovered && placeVenueBelow(row, anchor.under, badge, before, true)) return true;
      venueMisfit = tried.join(" | ").slice(0, 260);
      return false;
    }
    function placeChip(row, overlay, badge, before) {
      badge.classList.add("cx-chip");
      const chain = overflowChain(overlay, row);
      overlay.appendChild(badge);
      const ob = overlay.getBoundingClientRect();
      const box = badge.getBoundingClientRect();
      const spots = [];
      for (let up = 0; up <= Math.max(0, ob.height - box.height - 4); up += 3) spots.push([ob.left + 2, ob.bottom - 2 - box.height - up]);
      spots.push([ob.left + 2, ob.top + 2]);
      let fits = null;
      for (const [x, y] of spots) {
        placeAbsoluteAt(badge, x, y);
        if (!venueFits(badge, row, before, chain)) continue;
        const r = badge.getBoundingClientRect();
        const cover = coveredBy(row, new DOMRect(r.left - 3, r.top - 3, r.width + 6, r.height + 6), true, overlay)[0];
        if (!cover) return true;
        if (!fits) fits = { x, y, what: cover.what };
      }
      if (fits) {
        placeAbsoluteAt(badge, fits.x, fits.y);
        badge.setAttribute(FORCED_ATTR, fits.what);
        return true;
      }
      badge.remove();
      badge.classList.remove("cx-chip");
      badge.style.left = "";
      badge.style.top = "";
      return false;
    }
    function tableAllowsAnotherTier(bonuses, rarity) {
      if (bonuses.length !== 1) return true;
      const roll = bonuses[0].percent;
      const ids = bonusIdsByTitle(bonuses[0].name);
      if (roll == null || ids.length === 0) return true;
      return RARITY_TIERS.some((r) => r !== rarity && rollIsInSourcedBand(ids, roll, r));
    }
    function annotateVenueRow(row, visibleItemIds) {
      if (!rowIsVisible(row)) return;
      const bonuses = rowBonuses(row);
      if (bonuses.length === 0) {
        clearVenueRow(row, "no-perk");
        if (rowHasUnknownPerk(row)) refreshCatalogForUnmatched();
        return;
      }
      const identity = rowIdentity(row, rowTitleEl(row));
      if (!identity) {
        clearVenueRow(row, "no-item");
        refreshCatalogForUnmatched();
        return;
      }
      const weapon = identity.weapon;
      kindCounts[weapon.kind]++;
      visibleItemIds.add(weapon.id);
      const cached = valueCache.get(weapon.id);
      const rarityRead = resolveRowRarity(weapon.id, bonuses, row, cached?.sales ?? [], identity.statedTier);
      const rarity = rarityRead.rarity;
      if (!rarity || rarityRead.basis === "ambiguous" || rarityRead.basis === "unknown" || rarityRead.basis === "lake" && tableAllowsAnotherTier(bonuses, rarity)) {
        clearVenueRow(row, `tier:${rarityRead.basis}`);
        return;
      }
      const requirements = requirementsByItem.get(weapon.id) ?? [];
      requirements.push({ bonuses, rarity });
      requirementsByItem.set(weapon.id, requirements);
      const valuationInput = cached ?? (serverCohortFor(weapon.id, bonuses, rarity) || bridgedValueFor(weapon.id, bonuses, rarity) || composedForRow(weapon.id, bonuses, rarity) ? EMPTY_VALUE_CACHE : null);
      const view = valuationInput ? resolveRowView(row, weapon, valuationInput, bonuses, rarity, identity.quality, null, rarityRead) : null;
      if (!view || !(view.fair > 0)) {
        clearVenueRow(row, view ? "unpriced" : "waiting");
        return;
      }
      rowViews.set(row, view);
      knownRows.add(row);
      candidates++;
      valued++;
      if (lakeItemIds.has(weapon.id)) lakeResolved++;
      const figure = aavText2(view);
      const sig = `venue:${venue?.id}:${weapon.id}:${rarity}:${bonuses.map((b) => `${normalizePerk(b.name)}=${b.percent}`).join("+")}:${identity.quality ?? ""}:${figure}`;
      const held = row.getAttribute(BADGE_ATTR);
      const nofit = `${sig}:nofit:${venueLayoutKey(row)}`;
      if (held === nofit) return;
      const placedBadge = row.querySelector(`.${BADGE_CLASS}`);
      const whole = held === sig && placedBadge != null && (!hasLayout() || venueLabelWhole(placedBadge, row, placedBadge.hasAttribute(FORCED_ATTR)));
      if (!whole) {
        if (placedBadge) venueMisfit = venueMisfit || "not-whole";
        dropVenueLabels(row);
        row.querySelectorAll(`.${POSITIONED_CLASS}`).forEach((node) => node.classList.remove(POSITIONED_CLASS));
        row.classList.remove(POSITIONED_CLASS);
        const lost = held === sig ? `re-placed:${venueMisfit}` : "placed";
        venueMisfit = "";
        const placed = mountVenueBadge(row, buildPlainBadge(view));
        row.setAttribute(BADGE_ATTR, placed ? sig : `${sig}:nofit:${venueLayoutKey(row)}`);
        const mounted = row.querySelector(`.${BADGE_CLASS}`);
        row.setAttribute(WHY_ATTR, placed ? `${lost}:${mounted?.className.match(/cx-(inline|line|below|chip)/)?.[1] ?? "?"}${mounted?.getAttribute(FORCED_ATTR) ? `!covers:${mounted.getAttribute(FORCED_ATTR)}` : ""}` : `nofit:${venueMisfit || "unknown"}`);
        if (!placed) return;
      }
    }
    let valued = 0;
    let unavailable = 0;
    let candidates = 0;
    let lakeResolved = 0;
    let activeKind = null;
    const kindCounts = { weapon: 0, armor: 0 };
    const rowViews = /* @__PURE__ */ new Map();
    const knownRows = /* @__PURE__ */ new WeakSet();
    const expandedCards = /* @__PURE__ */ new Set();
    const autoOpenApplied = /* @__PURE__ */ new Set();
    const autoOpened = /* @__PURE__ */ new Set();
    const drawerToggles = /* @__PURE__ */ new Map();
    const segSyncs = [];
    let tabHintEl = null;
    let resetPosEl = null;
    let panelHintEl = null;
    let initialPassDone = false;
    const sessionDeals = /* @__PURE__ */ new Map();
    const SESSION_DEAL_TTL_MS = 30 * 60 * 1e3;
    let scanStartedAt = null;
    let progressTimer = null;
    function checkedCount() {
      return valued + unavailable;
    }
    function progressPct() {
      return candidates > 0 ? Math.min(100, Math.round(checkedCount() / candidates * 100)) : 0;
    }
    function progressMeta() {
      const secs = scanStartedAt ? Math.max(0, (Date.now() - scanStartedAt) / 1e3) : 0;
      const elapsed = `${secs.toFixed(1)}s`;
      if (lakeResolved > 0 && lakeResolved >= valued) return `${valued} priced from cache \xB7 ${elapsed}`;
      if (lakeResolved > 0) return `${lakeResolved} from cache \xB7 ${valued - lakeResolved} from API \xB7 ${elapsed}`;
      return catalogReady && candidates > 0 ? `${checkedCount()} of ${candidates} checked \xB7 ${valued} priced \xB7 ${elapsed}` : elapsed;
    }
    function renderProgress() {
      const wrap = document.createElement("div");
      wrap.className = "cx-progress";
      const done = catalogReady && candidates > 0 && checkedCount() >= candidates;
      const determinate = catalogReady && candidates > 0;
      const head = document.createElement("div");
      head.className = "cx-progress-head";
      head.append(
        text("span", "cx-progress-label", done ? `${valued} priced` : determinate ? venue ? "Pricing items" : "Pricing auctions" : "Loading recent sales"),
        text("span", "cx-progress-meta", progressMeta())
      );
      const track = document.createElement("div");
      track.className = `cx-progress-track${done ? " done" : determinate ? "" : " indet"}`;
      const fill = document.createElement("div");
      fill.className = "cx-progress-fill";
      if (determinate) fill.style.width = `${progressPct()}%`;
      track.appendChild(fill);
      wrap.append(head, track);
      return wrap;
    }
    function progressTick() {
      if (scanState() !== "checking" || !panelOpen) {
        stopProgressTimer();
        return;
      }
      const bar = shadow.querySelector(".cx-progress");
      if (!bar) return;
      const meta = bar.querySelector(".cx-progress-meta");
      if (meta) meta.textContent = progressMeta();
      const fill = bar.querySelector(".cx-progress-fill");
      if (fill && catalogReady && candidates > 0) fill.style.width = `${progressPct()}%`;
    }
    function stopProgressTimer() {
      if (progressTimer) {
        clearInterval(progressTimer);
        progressTimer = null;
      }
    }
    function syncScanClock() {
      const checking = scanState() === "checking";
      if (checking && scanStartedAt == null) scanStartedAt = Date.now();
      else if (!checking) scanStartedAt = null;
    }
    function ensureProgressTimer() {
      if (panelOpen && scanState() === "checking") {
        if (!progressTimer) progressTimer = setInterval(progressTick, 200);
      } else {
        stopProgressTimer();
      }
    }
    function annotateRow(row, visibleItemIds) {
      if (!rowIsVisible(row)) return;
      const titleEl = row.querySelector(TITLE_SEL);
      if (!titleEl) return;
      const bonuses = parseBonuses(row);
      if (bonuses.length === 0) return;
      const identity = rowIdentity(row, titleEl);
      if (!identity) {
        const diagSig = `unmatched:${clean2(titleEl.textContent).slice(0, 40)}`;
        if (row.getAttribute(BADGE_ATTR) !== diagSig) {
          row.setAttribute(BADGE_ATTR, diagSig);
          row.querySelectorAll(`.${BADGE_CLASS}`).forEach((node) => node.remove());
          const badge = document.createElement("span");
          badge.setAttribute(CX_OWNED_ATTR, "auction-unmatched");
          badge.className = `${BADGE_CLASS} cx-none`;
          badge.textContent = "?";
          badge.title = `Cortex can't identify "${clean2(titleEl.textContent).slice(0, 30)}" from the weapon/armor catalog. This item won't be valued.`;
          mountRowBadge(row, badge);
        }
        refreshCatalogForUnmatched();
        return;
      }
      const weapon = identity.weapon;
      if (bonuses.some((b) => bonusIdsByTitle(b.name).length === 0)) refreshCatalogForUnmatched();
      kindCounts[weapon.kind]++;
      visibleItemIds.add(weapon.id);
      const cached = valueCache.get(weapon.id);
      const rarityRead = resolveRowRarity(weapon.id, bonuses, row, cached?.sales ?? [], identity.statedTier);
      const rarity = rarityRead.rarity;
      const requirements = requirementsByItem.get(weapon.id) ?? [];
      requirements.push({ bonuses, rarity });
      requirementsByItem.set(weapon.id, requirements);
      candidates++;
      enqueue(weapon.id);
      const quality = identity.quality;
      const price = parsePrice(row);
      const valuationInput = cached ?? (rarityRead.candidates.some(
        (r) => serverCohortFor(weapon.id, bonuses, r) || bridgedValueFor(weapon.id, bonuses, r) || composedForRow(weapon.id, bonuses, r)
      ) ? EMPTY_VALUE_CACHE : null);
      const view = !valuationInput ? null : rarityRead.basis === "ambiguous" ? resolveSpanView(row, weapon, valuationInput, bonuses, rarityRead, quality, price) : resolveRowView(row, weapon, valuationInput, bonuses, rarity, quality, price, rarityRead);
      if (!view) {
        const failed = failedItems.has(weapon.id);
        const awaitingOwnPair = bonuses.some((b) => lakeInFlight.has(pairKey(weapon.id, bonusIdsByTitle(b.name)[0] ?? null)));
        const withinGrace = Date.now() - lastInteractionAt < INTERACTION_GRACE_MS;
        const ownPairUnasked = bonuses.some((b) => !lakeAttempted.has(pairKey(weapon.id, bonusIdsByTitle(b.name)[0] ?? null)));
        const pending = !failed && (awaitingOwnPair || (!cached || ownPairUnasked) && (lakePending || withinGrace));
        const searchable = false;
        const sourcedTier = sourcedTierFor(bonuses);
        const state = failed ? "failed" : pending ? "loading" : "unavailable";
        const sig2 = `${weapon.id}:${state}:${sourcedTier ?? "-"}:${bonuses.map((b) => `${normalizePerk(b.name)}:${b.percent ?? "?"}`).join("+")}`;
        if (row.getAttribute(BADGE_ATTR) !== sig2 || !row.querySelector(`.${BADGE_CLASS}`)) {
          row.setAttribute(BADGE_ATTR, sig2);
          row.querySelectorAll(`.${BADGE_CLASS}`).forEach((node) => node.remove());
          if (failed) {
            const badge = buildUnavailableBadge(true);
            badge.textContent = "API error";
            badge.title = "The official Torn API request failed. Open Cortex to retry.";
            mountRowBadge(row, badge);
          } else mountRowBadge(row, pending ? buildLoadingBadge() : buildUnavailableBadge(searchable, sourcedTier));
        }
        if (!pending && !failed) unavailable++;
        return;
      }
      rowViews.set(row, view);
      knownRows.add(row);
      if (lakeItemIds.has(weapon.id)) lakeResolved++;
      const dealVs = bidVsAav2(view);
      if (view.projection && view.projection.roi > 0 && dealVs && dealVs.below && !dealVs.within && dealVs.pct > 0) {
        sessionDeals.set(view.dealKey, { key: view.dealKey, weapon: view.weaponName, perk: bonusLabel(view.bonuses), kind: view.kind, below: dealVs.pct / 100, worth: view.fair, seenAt: Date.now() });
      }
      const sig = `${weapon.id}:${view.sigKey}:${quality ?? ""}:${price ?? ""}:${Math.round(view.fair)}`;
      if (row.getAttribute(BADGE_ATTR) !== sig || !row.querySelector(`.${BADGE_CLASS}`)) {
        row.setAttribute(BADGE_ATTR, sig);
        row.querySelectorAll(`.${BADGE_CLASS}`).forEach((node) => node.remove());
        mountRowBadge(row, buildBadge(view));
      }
      valued++;
    }
    function syncBadgeTone() {
      if (!hasLayout()) return;
      const badge = document.querySelector(`.${BADGE_CLASS}`);
      if (!badge) return;
      let light = true;
      for (let el = badge.parentElement; el; el = el.parentElement) {
        const m = getComputedStyle(el).backgroundColor.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?/);
        if (!m || m[4] != null && Number(m[4]) < 0.5) continue;
        light = (0.2126 * Number(m[1]) + 0.7152 * Number(m[2]) + 0.0722 * Number(m[3])) / 255 > 0.5;
        break;
      }
      document.documentElement.classList.toggle("cx-on-light", light);
    }
    function annotateAll() {
      if (stopped || !catalogReady || !pageIsActive()) return;
      if (!enforceSingleRoot()) return;
      valued = 0;
      unavailable = 0;
      candidates = 0;
      lakeResolved = 0;
      rowViews.clear();
      requirementsByItem.clear();
      kindCounts.weapon = 0;
      kindCounts.armor = 0;
      const visibleItemIds = /* @__PURE__ */ new Set();
      const rows = pageRows();
      rows.forEach((row) => {
        try {
          if (venue) annotateVenueRow(row, visibleItemIds);
          else annotateRow(row, visibleItemIds);
        } catch {
        }
      });
      seatVenueLabels();
      activeKind = kindCounts.weapon === 0 && kindCounts.armor === 0 ? null : kindCounts.armor > kindCounts.weapon ? "armor" : "weapon";
      for (const itemId of failedItems) {
        if (!visibleItemIds.has(itemId)) failedItems.delete(itemId);
      }
      queue.removeNotIn(visibleItemIds);
      scheduleDeepWork(visibleItemIds);
      syncBadgeTone();
      if (!initialPassDone && firstPassComplete()) initialPassDone = true;
      renderChromeIfDataChanged();
    }
    let theme = readTheme();
    const host = document.createElement("div");
    host.id = ROOT_ID;
    host.dataset.cxVersion = UI_VERSION;
    if (venue) host.dataset.cxSurface = venue.id;
    host.classList.toggle("cx-light", theme === "light");
    host.classList.toggle("cx-desktop", isDesktopView());
    const shadow = host.attachShadow({ mode: "open" });
    const cstyle = document.createElement("style");
    cstyle.textContent = `
		:host{
			all:initial;color-scheme:dark;color:var(--cx-text);
			--cx-bg:#0e0e13;--cx-head:#131218;--cx-surface:#151419;--cx-surface-2:#101015;
			--cx-tile:#121118;--cx-hero-2:#181620;--cx-input:#0b0b0f;
			--cx-border:#24242c;--cx-border-2:#30303a;--cx-border-soft:rgba(120,112,150,.20);
			--cx-text:#ececf1;--cx-text-2:#c6c6d0;--cx-text-3:#9797a0;--cx-text-muted:#7b7b87;
			--cx-accent:#b296ff;--cx-accent-2:#c6b2ff;--cx-accent-bg:#1b1730;--cx-accent-bg-2:#231d3d;--cx-accent-border:#3a3060;--cx-on-accent:#17141f;
			--cx-good:#56d57b;--cx-bad:#fa6863;--cx-warn:#f0bb3b;
			--cx-chip-good:#7fe0a0;--cx-chip-info:#c0acff;--cx-chip-warn:#f0c96a;--cx-chip-muted:#a2a2ac;
			--cx-rarity-yellow:#eccc48;--cx-rarity-orange:#fd923e;--cx-rarity-red:#ff6561;
			--cx-shadow:0 20px 52px rgba(0,0,0,.55);--cx-tab-shadow:-6px 0 22px rgba(0,0,0,.45);
			--cx-scroll:#33333f;
			/* The site's own faces, loaded from torncortex.com (see FONT_STYLE_ID). Previously
			   both of these were 'Inter' \u2014 including --cx-mono, which is not a monospace at all,
			   so every figure in this panel was set in a different face AND different metrics from
			   the same figure on the site. The fallbacks matter: if the fetch fails the panel must
			   still look deliberate, so sans falls back to the system UI stack and mono to a real
			   monospace rather than to sans. */
			--cx-font:'Archivo',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;
			--cx-mono:'Chivo Mono',ui-monospace,'SF Mono',SFMono-Regular,Menlo,Consolas,monospace;
			font-variant-numeric:tabular-nums;
			-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility;
		}
		:host(.cx-light){
			color-scheme:light;
			/* Anchored to the site's light theme as the BROWSER paints it, not as it is authored:
			   app.css declares these in oklch(), and scripts/token-export.mjs reads the
			   gamut-mapped sRGB back out. The dark palette above was already in step; light had
			   drifted a long way \u2014 its background was #f4f4f7 (cool) against the site's #f7f7f4
			   (warm), and its accent #6d3fce against the site's #734dbe. Values marked "derived"
			   are panel-only shades with no site counterpart, stepped from the nearest token. */
			--cx-bg:#f7f7f4;--cx-head:#ececf1;--cx-surface:#fdfcfa;--cx-surface-2:#f7f7f4;
			--cx-tile:#fdfcfa;--cx-hero-2:#ebe4ff;--cx-input:#ffffff;
			--cx-border:#b6b7be;--cx-border-2:#9b9da6;--cx-border-soft:rgba(120,112,150,.22);
			--cx-text:#14141b;--cx-text-2:#41414a;--cx-text-3:#696972;--cx-text-muted:#7d7d86;
			--cx-accent:#734dbe;--cx-accent-2:#573a93;--cx-accent-bg:#ebe4ff;--cx-accent-bg-2:#ded3ff;--cx-accent-border:#c9b8f5;--cx-on-accent:#ffffff;
			--cx-good:#007e34;--cx-bad:#cc272e;--cx-warn:#905d00;
			--cx-chip-good:#007e34;--cx-chip-info:#734dbe;--cx-chip-warn:#905d00;--cx-chip-muted:#696972;
			--cx-rarity-yellow:#a1790c;--cx-rarity-orange:#b75400;--cx-rarity-red:#c2272d;
			--cx-shadow:0 16px 44px rgba(30,25,50,.16);--cx-tab-shadow:-6px 0 20px rgba(30,25,50,.14);
			--cx-scroll:#c9cad1;
		}
		/* Desktop Torn renders this panel far wider than a phone, so its text reads tiny.
		   Scale the whole panel + tab up (PDA/mobile keeps its native size). */
		/* zoom multiplies the rendered box but vh inside it still resolves against the full
		   viewport, so the base 84vh/780px budget became 100.8vh/936px here \u2014 taller than the
		   screen. The panel then overflowed the top edge and took its header, which is also the
		   drag handle, off screen with it. Pre-divide the budget by the zoom factor. */
		:host(.cx-desktop) .panel{zoom:1.2;max-height:min(70vh,650px);}
		/* Badge size lives in the PAGE stylesheet (see injectStyle), because the badge is
		   mounted in the auction row, outside this shadow root. */
		:host(.cx-desktop) .tab{zoom:1.15;}
		/* Undocked = draggable. The docked right/bottom anchors are only released once a
		   real position exists (applyFloatPos writes left/top inline). Releasing them
		   unconditionally left a position:fixed element with all four offsets auto, which
		   drops it at the document's static origin \u2014 off-screen the moment the page is
		   scrolled, so the panel silently never appeared. */
		:host(.cx-undocked) .panel-head{cursor:grab;touch-action:none;}
		:host(.cx-undocked) .tab{cursor:grab;touch-action:none;}
		*{box-sizing:border-box;}
		button,input{font:inherit;}
		button{appearance:none;border:0;margin:0;}
		.status-dot{width:8px;height:8px;border-radius:50%;flex:none;background:var(--cx-warn);box-shadow:0 0 6px color-mix(in srgb,var(--cx-warn) 55%,transparent);}
		.status-dot.checking{animation:cx-status-pulse 1.9s cubic-bezier(.4,0,.6,1) infinite;}
		.status-dot.ready{background:var(--cx-good);box-shadow:0 0 6px color-mix(in srgb,var(--cx-good) 60%,transparent);}
		@keyframes cx-status-pulse{0%,100%{opacity:.4;transform:scale(.82)}50%{opacity:1;transform:scale(1)}}
		@keyframes cx-panel-in{from{opacity:0;transform:translateY(12px) scale(.97)}to{opacity:1;transform:translateY(0) scale(1)}}
		/* Expanded loading bar: real fill + count + elapsed while prices come in. */
		.cx-progress{margin-bottom:11px;padding:11px 12px;border:1px solid var(--cx-border);border-radius:6px;background:var(--cx-surface);}
		.cx-progress-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:8px;}
		.cx-progress-label{color:var(--cx-text-2);font-size:11px;font-weight:600;}
		.cx-progress-meta{color:var(--cx-text-3);font:500 10px/1 var(--cx-mono);white-space:nowrap;}
		.cx-progress-track{position:relative;height:5px;border-radius:2px;background:var(--cx-tile);overflow:hidden;}
		.cx-progress-fill{height:100%;width:0;border-radius:2px;background:var(--cx-accent);transition:width .3s ease;}
		.cx-progress-track.done .cx-progress-fill{width:100%;background:var(--cx-good);}
		.cx-progress-track.indet .cx-progress-fill{width:38%;animation:cx-indet 1.25s ease-in-out infinite;}
		@keyframes cx-indet{0%{transform:translateX(-110%)}100%{transform:translateX(320%)}}
		/* Closed state: one slim right-edge control on the Auction House. */
		.tab{position:fixed;right:0;top:50%;transform:translateY(-50%);z-index:2147482000;
			display:flex;flex-direction:column;align-items:center;gap:7px;cursor:pointer;
			background:var(--cx-head);color:var(--cx-text-2);border:1px solid var(--cx-border-2);border-right:none;
			border-radius:6px 0 0 6px;padding:11px 5px;box-shadow:var(--cx-tab-shadow);
			font:600 12px/1 var(--cx-font);transition:background .14s,color .14s;}
		.tab:hover,.tab:focus-visible{color:var(--cx-text);border-color:var(--cx-accent-border);outline:none;background:var(--cx-accent-bg);}
		.tab .cx-arrow{color:var(--cx-accent-2);font-size:15px;line-height:1;}
		.tab .cx-name{writing-mode:vertical-rl;text-orientation:upright;letter-spacing:.16em;}
		.tab .cx-count{writing-mode:vertical-rl;color:var(--cx-text-3);font-weight:500;font-size:9px;}
		.tab .status-dot{margin-bottom:1px;}
		.panel{position:fixed;right:8px;bottom:8px;z-index:2147481999;width:min(432px,calc(100vw - 16px));max-height:min(84vh,780px);
			display:flex;flex-direction:column;background:var(--cx-bg);color:var(--cx-text);border:1px solid var(--cx-border-2);border-radius:8px;
			box-shadow:var(--cx-shadow);font:400 13px/1.5 var(--cx-font);overflow:hidden;
			/* Colours transition so switching theme reads as the panel changing rather than being
			   replaced. Named properties only, never the all keyword: position and size must not
			   animate, and a backtick in here would terminate this template literal. */
			transition:background-color .18s ease,color .18s ease,border-color .18s ease;}
		/* The entrance belongs to OPENING the panel, not to existing. While it sat on .panel
		   itself, every rebuild replayed it \u2014 and since each settings tap rebuilt the panel, every
		   tap fired a 220ms fade-and-slide of the whole window. Measured from opacity 0 and
		   translateY(12px) on a Badge-size tap. */
		.panel.cx-enter{animation:cx-panel-in .22s cubic-bezier(.16,1,.3,1) both;}
		/* A conditional row is shown or hidden rather than created and destroyed, so the attribute
		   needs to actually win against the display each of those rows sets for itself. */
		[hidden]{display:none!important;}
		.panel-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:13px 14px 12px;border-bottom:1px solid var(--cx-border);background:var(--cx-head);}
		/* Mark + wordmark as one unit. min-width:0 on the text column so a long title still
		   truncates rather than shoving the head actions off the edge. */
		.panel-brand{display:flex;align-items:center;gap:9px;min-width:0;}
		.panel-titles{min-width:0;}
		/* The mark sits INSIDE the panel header, which is the drag handle, and inside the tab
		   button. Taking a decorative glyph out of hit-testing means the pointerdown target is
		   always the handle itself, whatever part of the header the gesture starts on \u2014 so the drag
		   and tap logic never has to reason about which descendant was grabbed.
		   (Scrolling is already covered without this: touch-action is not inherited, but the
		   effective touch behaviour intersects the hit element WITH ITS ANCESTORS, so the header's
		   touch-action:none applies to anything inside it. This is about the event target.) */
		.brand-mark{display:flex;flex:none;color:var(--cx-text-2);pointer-events:none;}
		.tab .brand-mark{color:var(--cx-text-3);}
		/* The heading must be allowed to shrink or the longer product name pushes the
		   status text and the two icon buttons off the panel edge. */
		.panel-head > div:first-child{min-width:0;}
		.head-actions{flex:0 0 auto;}
		.panel-title{font-size:13.5px;font-weight:700;color:var(--cx-text);letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
		.panel-sub{margin-top:2px;color:var(--cx-text-3);font-size:10px;font-weight:500;}
		.head-actions{display:flex;align-items:center;gap:7px;}
		.status{display:flex;align-items:center;gap:6px;color:var(--cx-text-3);font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;white-space:nowrap;}
		.icon-btn{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:6px;background:var(--cx-surface);color:var(--cx-text-3);cursor:pointer;font-size:17px;line-height:1;border:1px solid var(--cx-border);transition:background .12s,color .12s,border-color .12s;}
		.icon-btn svg{display:block;}
		.icon-btn:hover,.icon-btn:focus-visible{color:var(--cx-text);background:var(--cx-accent-bg);border-color:var(--cx-accent-border);outline:none;}
		.icon-btn.active{color:var(--cx-accent);background:var(--cx-accent-bg);border-color:var(--cx-accent-border);}
		.panel-body{overflow:auto;padding:12px;scrollbar-width:thin;scrollbar-color:var(--cx-scroll) transparent;}
		.kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:11px;}
		.kpi{padding:9px 10px;border:1px solid var(--cx-border);border-radius:6px;background:var(--cx-surface);min-width:0;}
		.kpi b{display:block;color:var(--cx-text);font:700 16px/1.1 var(--cx-mono);}
		.kpi span{display:block;margin-top:4px;color:var(--cx-text-3);font-size:8px;font-weight:600;text-transform:uppercase;letter-spacing:.06em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
		.deals{margin-bottom:11px;padding:11px 12px;border:1px solid var(--cx-border);border-radius:6px;background:var(--cx-surface);}
		.deals-header{display:flex;align-items:center;gap:6px;width:100%;padding:0;margin:0;background:none;color:var(--cx-text-3);font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.08em;cursor:pointer;border:none;}
		.deals-header:hover{color:var(--cx-text-2);}
		.deals-arrow{display:inline-block;transition:transform .15s ease;font-size:11px;line-height:1;color:var(--cx-accent);}
		.deals-arrow.open{transform:rotate(90deg);}
		.deals-content{margin-top:7px;}
		.deal{display:grid;grid-template-columns:1fr auto;align-items:center;gap:10px;padding:6px 0;border-top:1px solid var(--cx-border-soft);}
		.deal:first-of-type{border-top:none;padding-top:1px;}
		.deal-main{min-width:0;}
		.deal-w{display:block;color:var(--cx-text-2);font-size:11.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
		.deal-perk{display:block;margin-top:1px;color:var(--cx-text-3);font-size:9px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
		.deal-right{text-align:right;white-space:nowrap;}
		.deal-roi{color:var(--cx-good);font:700 13px/1.1 var(--cx-mono);}
		.deal-v{display:block;margin-top:1px;color:var(--cx-text-muted);font:500 9px/1 var(--cx-mono);}
		.notice{padding:12px;margin-bottom:10px;border:1px solid var(--cx-border);border-radius:6px;background:var(--cx-surface);color:var(--cx-text-2);}
		.notice .primary{display:block;margin-top:9px;}
		.notice strong{display:block;color:var(--cx-text);margin-bottom:3px;}
		.cards{display:grid;gap:10px;}
		.card{position:relative;border:1px solid var(--cx-border);border-radius:6px;background:var(--cx-surface);padding:12px 13px 13px;overflow:hidden;}
		.card.indicative{background:var(--cx-surface-2);}
		/* Rarity as a small colored tag inline with the weapon name \u2014 clean and modern,
		   no full-card border glow that clutters the layout. */
		.c-rarity-tag{display:inline-block;width:6px;height:14px;border-radius:2px;margin-right:6px;vertical-align:middle;position:relative;top:-1px;}
		.c-rarity-tag[data-rarity="yellow" i]{background:var(--cx-rarity-yellow);}
		.c-rarity-tag[data-rarity="orange" i]{background:var(--cx-rarity-orange);}
		.c-rarity-tag[data-rarity="red" i]{background:var(--cx-rarity-red);}
		.c-head{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;}
		.c-id{min-width:0;}
		.c-weapon{font-size:13px;font-weight:700;color:var(--cx-text);line-height:1.2;}
		.c-perk{margin-top:2px;color:var(--cx-accent);font-size:11px;font-weight:600;}
		.c-stats{display:flex;flex-wrap:wrap;gap:1px 10px;margin-top:3px;color:var(--cx-text-muted);font:600 9px/1.4 var(--cx-mono);letter-spacing:.02em;}
		/* Held to just under half the head so the name and its stat line keep enough room to
		   sit on one line each; at 58% the stats wrapped after a separator. */
		.c-chips{display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end;align-items:center;max-width:48%;}
		.chip{padding:2px 7px;border-radius:4px;border:1px solid var(--cx-border);background:transparent;color:var(--cx-text-3);font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.04em;white-space:nowrap;}
		.chip.verified{color:var(--cx-chip-good);border-color:color-mix(in srgb,var(--cx-good) 40%,transparent);}
		.chip.indicative{color:var(--cx-chip-warn);border-color:color-mix(in srgb,var(--cx-warn) 40%,transparent);}
		.chip.close{color:var(--cx-chip-info);border-color:color-mix(in srgb,var(--cx-accent) 40%,transparent);}
		.chip.none{color:var(--cx-chip-muted);border-color:var(--cx-border);}
		.c-tiles{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:9px;}
		.tile{position:relative;padding:9px 11px;border-radius:6px;background:var(--cx-tile);border:1px solid var(--cx-border);min-width:0;}
		.tile.hero{grid-column:1 / -1;padding:11px 13px;background:var(--cx-surface-2);border-color:var(--cx-border-2);}
		.t-label{display:block;color:var(--cx-text-muted);font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:.07em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
		.tile.hero .t-label{font-size:9px;color:var(--cx-text-3);letter-spacing:.09em;}
		.t-val{display:block;margin-top:3px;color:var(--cx-text);font:700 17px/1.05 var(--cx-mono);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
		.tile.hero .t-val{margin-top:5px;font-size:27px;font-weight:800;letter-spacing:-.02em;}
		.t-val.positive{color:var(--cx-good);}.t-val.negative{color:var(--cx-bad);}.t-val.neutral{color:var(--cx-warn);}
		.t-sub{display:block;margin-top:3px;color:var(--cx-text-muted);font-size:9px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
		.tile.hero .t-sub{font-size:10px;}
		.c-trend{margin:10px 0 0;color:var(--cx-text-3);font-size:10px;font-weight:600;}
		.c-trend.up,.c-trend.down{color:var(--cx-text-2);}
		/* One insight grammar. Every row in the Insights drawer is a label column plus a
		   value, on one type scale, one rhythm and one neutral surface \u2014 so five facts read
		   as one panel instead of five competing boxes. Colour is reserved for the two rows
		   where it means something (market direction, caution). */
		.c-ins{display:grid;grid-template-columns:4.5rem 1fr;gap:7px 10px;align-items:baseline;}
		.c-ins-row{display:grid;grid-template-columns:subgrid;grid-column:1/-1;align-items:baseline;}
		.c-ins-k{color:var(--cx-text-muted);font:700 8px/1.6 var(--cx-font);text-transform:uppercase;letter-spacing:.07em;}
		.c-ins-v{margin:0;color:var(--cx-text-2);font-size:10.5px;font-weight:500;line-height:1.45;}
		.c-ins-v b{color:var(--cx-text);font-family:var(--cx-mono);font-weight:700;}
		.c-ins-row.warn .c-ins-k{color:var(--cx-warn);}
		/* Fallback for engines without subgrid: the row becomes its own two-column grid on
		   the same track sizes, so the columns still line up. */
		@supports not (grid-template-columns: subgrid){
			.c-ins{display:flex;flex-direction:column;gap:7px;}
			.c-ins-row{display:grid;grid-template-columns:4.5rem 1fr;gap:10px;}
		}
		.c-details-toggle{display:flex;align-items:center;gap:5px;width:100%;margin:10px 0 0;padding:7px 0;background:none;border:none;border-top:1px solid var(--cx-border-soft);color:var(--cx-text-3);font:600 10px/1 var(--cx-font);text-transform:uppercase;letter-spacing:.05em;cursor:pointer;transition:color .12s;}
		.c-details-toggle:hover,.c-details-toggle:focus-visible{color:var(--cx-text-2);outline:none;}
		.c-details-toggle::before{content:'\\203a';display:inline-block;font-size:13px;line-height:1;color:var(--cx-accent);transition:transform .15s ease;}
		.c-details-toggle.open::before{transform:rotate(90deg);}
		.c-details{margin-top:2px;}
		.c-note{margin:10px 0 0;padding:9px 11px;border-radius:6px;background:var(--cx-surface-2);border:1px solid var(--cx-border);color:var(--cx-text-2);font-size:10.5px;line-height:1.5;font-weight:400;}
		.c-empty-sales{margin:10px 0 0;color:var(--cx-text-muted);font-size:10px;font-style:italic;text-align:center;line-height:1.4;}
		.sales{margin-top:9px;padding-top:8px;border-top:1px solid var(--cx-border);}
		.sales-title{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;color:var(--cx-text-2);font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;}
		.sales-title span{color:var(--cx-text-muted);font-size:9px;font-weight:500;text-transform:none;letter-spacing:0;}
		/* Fixed px, not rem: this grid sits in a Shadow DOM on Torn's own page, whose
		   root font-size Cortex does not control. rem widths here would silently
		   rescale with whatever the host page sets, re-creating the exact column
		   overlap this fix removes; px stays correct regardless of the host page. */
		.sale > *{min-width:0;overflow:hidden;text-overflow:ellipsis;}
		.sale:first-of-type{border-top:none;}
		.sale b{color:var(--cx-text);font:700 11px/1 var(--cx-mono);text-align:right;}
		.sale em{color:var(--cx-text-3);font-style:normal;font:500 9px/1 var(--cx-mono);text-align:right;}
		.sale .s-perk{color:var(--cx-text-2);}
		/* A sale the value was not priced from: still real history, so it is dimmed rather than
		   hidden, and marked on the date so the reason reads as "too old" rather than "unimportant".
		   Removing these rows would be the wrong fix \u2014 the trader is entitled to see them. */
		.sale.cx-unpriced{opacity:.5;}
		.sale.cx-unpriced .s-date::after{content:'\\00a0*';color:var(--cx-text-muted);}
		.sales-foot{margin:5px 0 0;color:var(--cx-text-muted);font-size:9px;line-height:1.45;}
		.sale-h{border-top:none;padding:0 0 3px;color:var(--cx-text-muted);font-size:8px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;}
		.sale-h span{text-align:right;}.sale-h span:first-child{text-align:left;}
		.sales-expand{margin-top:2px;}
		.sales-more{display:block;width:100%;padding:6px 0;border:none;background:none;color:var(--cx-accent);font:600 9px/1 var(--cx-mono);text-transform:uppercase;letter-spacing:.04em;cursor:pointer;text-align:center;transition:color .12s;}
		.sales-more:hover{color:var(--cx-text);}
		/* This exact item's own past sales \u2014 first in the drawer, because when it exists
		   it is the strongest evidence there is for this listing. */
		/* Sits in the value column of its own insight row, so it needs no box of its own \u2014
		   just the price and the date it fetched, stacked. */
		.c-history{display:flex;flex-direction:column;gap:2px;}
		.c-history-row{display:flex;align-items:baseline;gap:8px;}
		.c-history-row b{min-width:4.25rem;color:var(--cx-text);font-family:var(--cx-mono);font-weight:700;}
		.c-history-row .s-date{color:var(--cx-text-muted);font-size:10.5px;font-weight:500;}
		/* Value-by-roll ladder: bars are compared with each other, so the current roll
		   is the only one that needs to stand out. */
		/* Direction is the one value here that reads differently to a buyer than a seller, so
		   it keeps its colour \u2014 on the text alone, no filled block. */
		.c-trend-line.trend-up{color:var(--cx-good);font-weight:600;}
		.c-trend-line.trend-down{color:var(--cx-bad);font-weight:600;}
		/* Sortable header */
		.sort-btn{position:relative;background:none;border:none;padding:0 10px 0 0;margin:0;color:var(--cx-text-muted);font:700 8px/1 var(--cx-font);text-transform:uppercase;letter-spacing:.04em;cursor:pointer;text-align:right;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:color .1s;}
		.sort-btn:first-child{text-align:left;}
		.sort-btn:hover,.sort-btn.active{color:var(--cx-accent);}
		/* Sort caret drawn from borders. Nothing here depends on a font having
		   geometric shapes, which PDA's fallback stack does not. */
		.sort-btn.active::after{content:'';position:absolute;right:0;top:50%;transform:translateY(-50%);width:0;height:0;border-left:3px solid transparent;border-right:3px solid transparent;}
		.sort-btn.active.desc::after{border-top:4px solid currentColor;}
		.sort-btn.active.asc::after{border-bottom:4px solid currentColor;}
		/* Profile links */
		.s-profile{color:var(--cx-text-3);font:500 9px/1 var(--cx-mono);text-decoration:none;text-align:right;overflow:hidden;text-overflow:ellipsis;}
		.s-profile:hover{color:var(--cx-accent);text-decoration:underline;}
		a.s-profile{cursor:pointer;}
		.s-date{color:var(--cx-text-3);font-size:9px;}
		/* Updated sale grid for new columns (Date/Price/Perk/Qual/Seller/Buyer) */
		.sales.no-perk .sale{grid-template-columns:52px 64px 36px 1fr 1fr;}
		.sale{display:grid;grid-template-columns:52px 64px 36px 36px 1fr 1fr;align-items:center;gap:4px;padding:4px 0;border-top:1px solid var(--cx-border-soft);color:var(--cx-text-3);font-size:10px;min-width:0;}
		.sale.k-armor{grid-template-columns:52px 64px 36px 36px 1fr 1fr;}
		/* Drawer animation \u2014 slightly longer for noticeable smoothness */
		@keyframes cx-drawer-in{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:translateY(0)}}
		@keyframes cx-row-in{from{opacity:0;transform:translateX(-4px)}to{opacity:1;transform:translateX(0)}}
		/* Class-gated, so a drawer fades in every time it is OPENED and never merely because it
		   was rebuilt while already open. Unconditionally on .c-details it did the opposite: the
		   content animated whenever it was built, which is during a re-render, and an open drawer
		   re-opening after a deliberate toggle got nothing at all because the content was only
		   ever built once. */
		.c-details.cx-in{animation:cx-drawer-in .22s cubic-bezier(.16,1,.3,1);}
		.c-section-label{color:var(--cx-text-muted);font:700 8px/1 var(--cx-font);text-transform:uppercase;letter-spacing:.06em;margin:12px 0 6px;padding-bottom:4px;border-bottom:1px solid var(--cx-border-soft);}
		.c-section-label:first-child{margin-top:0;}
		/* "Go to listing" lives inside the bid tile (position:relative from .tile), top-right.
		   Quiet muted link that accents on hover; does not crowd the header chip row. */
		.jump{position:absolute;top:9px;right:11px;padding:3px 0;background:none;color:var(--cx-text-muted);border:none;cursor:pointer;font:700 8px/1.2 var(--cx-font);letter-spacing:.07em;text-transform:uppercase;white-space:nowrap;transition:color .12s;}
		.jump:hover,.jump:focus-visible{color:var(--cx-accent);outline:none;}
		.key{padding:12px;border:1px solid var(--cx-border);border-radius:6px;background:var(--cx-surface);color:var(--cx-text-2);}
		.key label{display:block;color:var(--cx-text);font-weight:700;margin-bottom:3px;}.key p{margin:0;color:var(--cx-text-3);font-size:10px;line-height:1.5;}
		.key input{width:100%;margin:9px 0 7px;padding:9px;background:var(--cx-input);border:1px solid var(--cx-border);border-radius:6px;color:var(--cx-text);outline:none;}
		.key input:focus{border-color:var(--cx-accent);}
		.primary{background:var(--cx-accent);color:var(--cx-on-accent);border-radius:6px;padding:8px 13px;font-weight:700;font-size:10px;cursor:pointer;}
		.primary:hover,.primary:focus-visible{filter:brightness(1.08);outline:none;}
		.error{margin-top:6px;color:var(--cx-bad);font-size:10px;}
		.key .get-key{margin:10px 0 4px;display:inline-block;}
		.key-trust{display:flex;flex-wrap:wrap;gap:12px;margin-top:11px;padding-top:10px;border-top:1px solid var(--cx-border-soft);}
		.key-trust a,.key-trust .linkish{color:var(--cx-accent);font-size:10px;font-weight:600;text-decoration:none;background:none;border:0;padding:0;cursor:pointer;}
		.key-trust a:hover,.key-trust .linkish:hover{text-decoration:underline;}
		.key-pop{margin:9px 0 0;color:var(--cx-text-3);font-size:10px;line-height:1.55;}
		/* --- Settings view --- */
		.settings{display:flex;flex-direction:column;gap:11px;}
		.set-card{padding:12px;border:1px solid var(--cx-border);border-radius:6px;background:var(--cx-surface);display:flex;flex-direction:column;gap:9px;}
		/* Underlined, not accent-coloured alone: colour by itself is not a link signal, and the site's
		   own pass measured the accent at 1.19-2.05:1 against surrounding text where 3:1 is asked for.
		   min-height keeps it a 24px tap target on a phone. */
		.site-link{display:inline-flex;align-items:center;min-height:24px;align-self:flex-start;color:var(--cx-accent);font:600 11px/1.4 var(--cx-mono);text-decoration:underline;text-underline-offset:2px;}
		.site-link:hover{color:var(--cx-accent-hover);}
		.set-h{color:var(--cx-text);font-size:11px;font-weight:700;letter-spacing:.02em;text-transform:uppercase;}
		.set-copy{margin:0;color:var(--cx-text-3);font-size:10px;line-height:1.5;}
		.set-row{display:flex;align-items:center;justify-content:space-between;gap:10px;}
		.set-key{padding:12px;border:1px solid var(--cx-border);border-radius:6px;background:var(--cx-surface);display:flex;flex-direction:column;gap:8px;}
		.key-row{display:flex;align-items:center;gap:8px;}
		.key-ok{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border-radius:50%;background:color-mix(in srgb,var(--cx-good) 20%,transparent);color:var(--cx-good);font-size:11px;font-weight:700;flex:none;}
		.key-mask{font:600 13px/1 var(--cx-mono);color:var(--cx-text-2);letter-spacing:.1em;background:var(--cx-input);border:1px solid var(--cx-border);border-radius:4px;padding:7px 10px;}
		.key-actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:2px;}
		.set-key input{width:100%;padding:9px;background:var(--cx-input);border:1px solid var(--cx-border);border-radius:6px;color:var(--cx-text);outline:none;}
		.set-key input:focus{border-color:var(--cx-accent);}
		.ghost{background:transparent;color:var(--cx-text-2);border:1px solid var(--cx-border);border-radius:6px;padding:7px 13px;font-weight:600;font-size:10px;cursor:pointer;transition:background .12s,color .12s;}
		.ghost:hover,.ghost:focus-visible{background:var(--cx-accent-bg);color:var(--cx-text);border-color:var(--cx-accent-border);outline:none;}
		.ghost.danger{color:var(--cx-bad);border-color:color-mix(in srgb,var(--cx-bad) 40%,var(--cx-border));}
		.ghost.danger:hover,.ghost.danger:focus-visible{background:color-mix(in srgb,var(--cx-bad) 14%,transparent);color:var(--cx-bad);}
		/* segmented control (theme toggle) */
		.seg{display:inline-flex;border:1px solid var(--cx-border);border-radius:6px;background:var(--cx-input);overflow:hidden;}
		.seg button{padding:6px 13px;font-weight:700;font-size:10px;color:var(--cx-text-3);background:transparent;cursor:pointer;}
		.seg button.on{background:var(--cx-accent-bg);color:var(--cx-accent);}
		.legend{display:flex;flex-direction:column;gap:0;padding:12px;border:1px solid var(--cx-border);border-radius:6px;background:var(--cx-surface);}
		.legend .set-h{margin-bottom:8px;}
		.legend-row{display:grid;grid-template-columns:8.5rem 1fr;gap:8px 12px;padding:7px 0;border-top:1px solid var(--cx-border-soft);}
		.legend-row:first-of-type{border-top:none;padding-top:0;}
		.legend-term{color:var(--cx-text-2);font-size:10px;font-weight:700;line-height:1.35;}
		.legend-desc{color:var(--cx-text-3);font-size:10px;line-height:1.45;font-weight:400;}
		.set-foot{margin:0;color:var(--cx-text-muted);font-size:9px;line-height:1.5;}
		.cx-report{display:block;width:100%;height:120px;margin-top:8px;box-sizing:border-box;font:9px/1.3 ui-monospace,monospace;color:var(--cx-text);background:transparent;border:1px solid var(--cx-border,#444);}
		.cx-report[hidden]{display:none;}
		@media (max-width:520px){.panel{right:6px;bottom:6px;width:calc(100vw - 12px);max-height:80vh}.panel-body{padding:9px}.panel-head{padding:12px}.status{font-size:8px}.legend-row{grid-template-columns:1fr}.legend-desc{margin-top:1px}}
		/* Everything that moves has to stop here, not just the panel and the pulse.
		   The drawer, its rows and the first-run hint were still animating. */
		@media (prefers-reduced-motion:reduce){
			.status-dot.checking,.cx-progress-track.indet .cx-progress-fill{animation:none}
			/* Named after what actually animates. This listed c-drawer, which never had an
			   animation, while the drawer's real one sat on its c-details child \u2014 so the opt-out
			   missed it entirely. The sale rows need !important because their animation is set
			   inline, and an inline style beats a stylesheet rule without it: the opt-out was
			   being ignored for exactly the rows that animate most. */
			.panel.cx-enter,.c-details.cx-in{animation:none}
			.sale{animation:none!important}
			.panel{transition:none}
			.deals-arrow,.c-details-toggle::before,.tab,.icon-btn,.sales-more,.sort-btn{transition:none}
		}
	`;
    shadow.appendChild(cstyle);
    const chromeMount = document.createElement("div");
    shadow.appendChild(chromeMount);
    let panelOpen = false;
    let panelView = "main";
    let panelEntered = false;
    let pendingFocusRow = null;
    let focusCardEl = null;
    let focusResumeMs = 0;
    let liveHighlight = null;
    const HIGHLIGHT_MS = 1300;
    const HIGHLIGHT_RGB = "178,150,255";
    let lastRenderAt = 0;
    let lastRenderedState = null;
    let pendingRenderTimer = null;
    const RENDER_THROTTLE_MS = 900;
    const DRAG_THRESHOLD_PX = 6;
    const ONSCREEN_MARGIN_PX = 32;
    function viewportSize() {
      const w = window.innerWidth || document.documentElement?.clientWidth || 0;
      const h = window.innerHeight || document.documentElement?.clientHeight || 0;
      return { w, h };
    }
    function zoomFactor(el) {
      const own = el.offsetWidth;
      const painted = el.getBoundingClientRect().width;
      if (!(own > 0) || !(painted > 0)) return 1;
      const factor = painted / own;
      return Number.isFinite(factor) && factor > 0.1 && factor < 10 ? factor : 1;
    }
    function clampToViewport(x, y, elW, elH, zoom = 1) {
      const { w, h } = viewportSize();
      if (!(w > 0) || !(h > 0)) return { x, y };
      const z = zoom > 0 ? zoom : 1;
      const vw = w / z;
      const vh = h / z;
      const margin = ONSCREEN_MARGIN_PX / z;
      const maxX = Math.max(0, vw - Math.max(elW, margin));
      const maxY = Math.max(0, vh - Math.max(elH, margin));
      const safeX = Number.isFinite(x) ? x : 0;
      const safeY = Number.isFinite(y) ? y : 0;
      return { x: Math.min(Math.max(0, safeX), maxX), y: Math.min(Math.max(0, safeY), maxY) };
    }
    function applyFloatPos(el, pos) {
      const { x, y } = clampToViewport(pos.x, pos.y, el.offsetWidth, el.offsetHeight, zoomFactor(el));
      el.style.left = x + "px";
      el.style.top = y + "px";
      el.style.right = "auto";
      el.style.bottom = "auto";
      el.style.transform = "none";
    }
    function readFloatPos(el) {
      const rect = el.getBoundingClientRect();
      const z = zoomFactor(el);
      return { x: Math.round(rect.left / z), y: Math.round(rect.top / z) };
    }
    function clearFloatPos(el) {
      el.style.left = "";
      el.style.top = "";
      el.style.right = "";
      el.style.bottom = "";
      el.style.transform = "";
    }
    function makeDraggable(el, handle, onEnd, enabled = () => true) {
      handle.addEventListener("pointerdown", (e) => {
        if (!enabled()) return;
        if (e.target?.closest("button, a, input, select") && e.currentTarget !== e.target) return;
        if (e.button != null && e.button !== 0) return;
        const startX = e.clientX;
        const startY = e.clientY;
        const origin = readFloatPos(el);
        const zoom = zoomFactor(el);
        let dragging = false;
        const onMove = (ev) => {
          const dx = ev.clientX - startX;
          const dy = ev.clientY - startY;
          if (!dragging) {
            if (Math.abs(dx) < DRAG_THRESHOLD_PX && Math.abs(dy) < DRAG_THRESHOLD_PX) return;
            dragging = true;
            handle.style.cursor = "grabbing";
          }
          if (ev.cancelable) ev.preventDefault();
          applyFloatPos(el, { x: origin.x + dx / zoom, y: origin.y + dy / zoom });
        };
        const finish = () => {
          handle.removeEventListener("pointermove", onMove);
          handle.removeEventListener("pointerup", finish);
          handle.removeEventListener("pointercancel", finish);
          handle.style.cursor = "";
          if (!dragging) return;
          const swallow = (ce) => {
            ce.stopPropagation();
            ce.preventDefault();
          };
          handle.addEventListener("click", swallow, { capture: true, once: true });
          setTimeout(() => handle.removeEventListener("click", swallow, { capture: true }), 0);
          onEnd(readFloatPos(el));
        };
        try {
          handle.setPointerCapture(e.pointerId);
        } catch {
        }
        handle.addEventListener("pointermove", onMove);
        handle.addEventListener("pointerup", finish);
        handle.addEventListener("pointercancel", finish);
      });
    }
    function pricedWindowPhrase(view) {
      if (view.pricedSinceTs == null) return "";
      const days = Math.round((Date.now() / 1e3 - view.pricedSinceTs) / 86400);
      if (!(days > 0)) return "";
      const months = Math.round(days / 30);
      if (months < 12 || months % 12 !== 0) return `${months} months`;
      const years = months / 12;
      return years === 1 ? "a year" : `${years} years`;
    }
    function notCountedSummary(view) {
      const parts = [];
      if (view.olderRollComps > 0) {
        const window2 = pricedWindowPhrase(view) || "the priced window";
        const n = view.olderRollComps;
        parts.push(`${n} ${n === 1 ? "sale" : "sales"} older than ${window2}`);
      }
      if (view.outlierRollComps > 0) {
        parts.push(`${view.outlierRollComps} ${view.outlierRollComps === 1 ? "outlier" : "outliers"}`);
      }
      return parts.length ? parts.join(" \xB7 ") : null;
    }
    function rangeSourceSummary(view) {
      if (!view.rollDerived || view.exactRollComps <= 0) return null;
      return view.rollBlockRolls > 1 ? `${view.rollBlockRolls} nearby rolls` : "Nearby rolls";
    }
    function boundSourceRoll(view) {
      if (view.perkBound == null || view.valueRolls.length !== 1 || view.bonuses.length !== 1) return null;
      const own = view.bonuses[0].percent;
      const source = view.valueRolls[0];
      if (own == null || !Number.isFinite(source) || Math.round(source) === Math.round(own)) return null;
      return source;
    }
    function boundSourceSummary(view) {
      const source = boundSourceRoll(view);
      if (source == null) return null;
      const edge = view.perkBound === "floor" ? "highest" : "lowest";
      const n = view.comps;
      const copies = view.valueRollDistinctItems;
      const copyNote = copies != null && copies > 0 && copies < n ? copies === 1 ? ", all the same item" : `, from ${copies} different items` : "";
      return `${formatPerkRoll(view.bonuses[0].name, source)}, the ${edge} roll that has sold (${n} ${n === 1 ? "sale" : "sales"}${copyNote})`;
    }
    function qualityBasisSummary(view) {
      const q = view.pricedQuality;
      if (q == null || !Number.isFinite(q)) return null;
      const qt = `q${Number(q.toFixed(1))}`;
      if (view.typicalQuality) {
        if (!view.qualitySensitive) return null;
        return `Priced at ${qt}, typical for this roll, not this item's own`;
      }
      return `Priced at this item's own ${qt}`;
    }
    function replayDrawerIn(drawer) {
      const inner = drawer.firstElementChild;
      if (!inner) return;
      inner.classList.remove("cx-in");
      void inner.offsetWidth;
      inner.classList.add("cx-in");
    }
    function flashHighlight(el, resumeMs = 0) {
      if (resumeMs <= 0 && typeof el.scrollIntoView === "function") el.scrollIntoView({ behavior: "smooth", block: "center" });
      if (typeof el.animate !== "function") return;
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      const c = (alpha) => `rgba(${HIGHLIGHT_RGB},${alpha})`;
      const layers = (ring, tint) => `0 0 0 2px ${c(ring)}, inset 0 0 0 999px ${c(tint)}`;
      const peak = layers(0.5, reduce ? 0 : 0.07);
      const none = layers(0, 0);
      el.animate(
        [
          { boxShadow: none, offset: 0 },
          { boxShadow: none, offset: 0.14, easing: "ease-out" },
          { boxShadow: peak, offset: 0.32, easing: "ease-in-out" },
          { boxShadow: none, offset: 1 }
        ],
        { duration: HIGHLIGHT_MS, delay: -Math.max(0, resumeMs), composite: "add", fill: "none" }
      );
    }
    function enforceSingleRoot() {
      const roots = [...document.querySelectorAll(`#${ROOT_ID}`)];
      const newerOwner = roots.find(
        (node) => node !== host && !!node.dataset.cxVersion && compareVersions(node.dataset.cxVersion, UI_VERSION) >= 0
      );
      if (newerOwner) return false;
      roots.forEach((node) => {
        if (node !== host) node.remove();
      });
      if (!host.isConnected && document.body) document.body.appendChild(host);
      return true;
    }
    function retryChecks() {
      catalogFailed = false;
      failedItems.clear();
      renderChrome();
      if (catalogReady) annotateAll();
      else void boot();
    }
    function text(tag, className, value) {
      const el = document.createElement(tag);
      el.className = className;
      el.textContent = value;
      return el;
    }
    function scanState() {
      if (catalogFailed && !catalogReady) return "problem";
      if (catalogLoading || !catalogReady) return "checking";
      if (failedItems.size > 0) return "problem";
      if (candidates > 0 && checkedCount() < candidates) return "checking";
      if (settleMs === 0 && candidates > 0) settleMs = Date.now() - bootStart;
      if (unavailable > 0) return "partial";
      return "ready";
    }
    function scanStatusLabel(state = scanState()) {
      if (state === "ready") return lakeResolved > 0 ? `${valued} priced` : "Ready";
      if (state === "partial") return `${valued} priced \xB7 ${unavailable} no sales`;
      if (state === "checking") {
        if (lakeResolved > 0 && lakeResolved < candidates) return `${lakeResolved} instant \xB7 ${candidates - lakeResolved} checking`;
        return "Checking page";
      }
      if (state === "problem") return "Try again";
      return "API key needed";
    }
    function statusDot(state = scanState()) {
      const cls = state === "ready" ? "ready" : state === "checking" ? "checking" : "";
      return text("span", `status-dot ${cls}`, "");
    }
    function bonusLabel(bonuses) {
      return bonuses.map((bonus) => `${bonus.name.replace(/\b\w/g, (c) => c.toUpperCase())}${bonus.percent != null ? ` ${formatPerkRoll(bonus.name, bonus.percent)}` : ""}`).join(" + ");
    }
    const SALE_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    function saleDate(timestamp) {
      const d = new Date(timestamp * 1e3);
      const month = SALE_MONTHS[d.getMonth()];
      if (!month) return new Date(timestamp * 1e3).toISOString().slice(0, 10);
      return `${month} ${d.getDate()} '${String(d.getFullYear() % 100).padStart(2, "0")}`;
    }
    function aavText2(view) {
      return aavText(view, moneyC);
    }
    function aavRangeText2(view) {
      return aavRangeText(view, moneyC);
    }
    function bidVsAav2(view) {
      return bidVsAav(view);
    }
    function vsTileContent(view, vs) {
      if (view.price == null) return { val: "\u2014", cls: "", sub: "no bid yet" };
      if (vs) {
        if (vs.within) return { val: "In range", cls: "neutral", sub: "bid within the estimate" };
        if (vs.pct === 0) return { val: "At value", cls: "neutral", sub: "bid matches AAV" };
        const cls = vs.below ? vs.pct >= 10 ? "positive" : "neutral" : "negative";
        return { val: `${vs.pct}% ${vs.below ? "below" : "above"}`, cls, sub: `${moneyC(vs.delta)} ${vs.below ? "under" : "over"}` };
      }
      if (view.matchTier === "rare") return { val: "\u2014", cls: "", sub: "too rare to call" };
      if (view.perkBound === "ceiling") return { val: "\u2014", cls: "", sub: "bid is under the cap" };
      return { val: "\u2014", cls: "", sub: "no bid yet" };
    }
    function matchChip(view) {
      if (view.rarityBasis === "ambiguous") {
        const tiers = view.rarityCandidates.join(" or ");
        return {
          label: "Tier not stated",
          cls: "close",
          title: `This roll is sold as ${tiers}, so the tier cannot be read from the roll alone. The range covers both. Click the listing to see the tier and get one value.`
        };
      }
      if (view.matchTier === "exact")
        return { label: "Exact roll", cls: "verified", title: `${view.comps} past sales of this exact ${gearNoun(view.kind)}, rarity and roll.` };
      if (view.matchTier === "rare")
        return { label: "Not enough history", cls: "none", title: "Few sales at this exact version, so this is a floor from more common ones." };
      const edge = boundSourceRoll(view);
      if (edge != null) {
        const edgeRoll = formatPerkRoll(view.bonuses[0].name, edge);
        return {
          label: "Range estimate",
          cls: "close",
          title: view.perkBound === "ceiling" ? `Nothing has sold at this roll. ${edgeRoll} is the lowest that has, and a worse roll is never priced above a better one, so the value is a cap rather than a reading.` : `Nothing has sold at this roll. Estimated from ${edgeRoll}, the highest roll that has, so the real price could land either side of this range.`
        };
      }
      return { label: "Range estimate", cls: "close", title: `From ${view.comps} similar recent sales.` };
    }
    function rollChips(view) {
      if (!view.rarity) return [];
      const single = view.bonuses.length === 1;
      const out = [];
      for (const b of view.bonuses) {
        if (b.percent == null) continue;
        const id = bonusIdByTitle(b.name);
        if (id == null) continue;
        const c = classifyRollPosition(id, view.rarity, b.percent);
        if (!c) continue;
        const cls = c.position === "high" ? "verified" : c.position === "mid" ? "close" : "none";
        const bandTxt = c.min === c.max ? `${c.min}%` : `${c.min}\u2013${c.max}%`;
        const tierWord = c.label.replace(" roll", "");
        const perkName = b.name.replace(/\b\w/g, (ch) => ch.toUpperCase());
        const suffix = c.inBand ? "" : " (outside the usual band)";
        out.push({
          label: single ? `${tierWord} roll` : `${perkName}: ${tierWord}`,
          cls,
          title: `${perkName} ${b.percent}% is a ${c.label} for ${view.rarity} (usual range ${bandTxt})${suffix}. Higher rolls sell for more.`
        });
      }
      return out;
    }
    function chip(label, cls, title = "") {
      const el = text("span", `chip ${cls}`, label);
      if (title) el.title = title;
      return el;
    }
    function tile(label, value, valueCls = "", sub = "") {
      const t = document.createElement("div");
      t.className = "tile";
      t.append(text("span", "t-label", label), text("b", `t-val ${valueCls}`, value));
      if (sub) t.append(text("span", "t-sub", sub));
      return t;
    }
    function renderDecisionCard(view) {
      const tier = venue ? "plain" : roiTier(view);
      const card = document.createElement("article");
      const rare = view.matchTier === "rare";
      const loose = view.matchTier === "rough" || rare || view.perkBound != null;
      card.className = `card ${tier}${loose ? " indicative" : ""}`;
      if (pendingFocusRow && view.row === pendingFocusRow) {
        focusCardEl = card;
        focusResumeMs = 0;
        liveHighlight = { row: view.row, startedAt: Date.now() };
      } else if (panelEntered && liveHighlight && view.row === liveHighlight.row) {
        const done = Date.now() - liveHighlight.startedAt;
        if (done < HIGHLIGHT_MS - 60) {
          focusCardEl = card;
          focusResumeMs = done;
        }
      }
      const head = document.createElement("div");
      head.className = "c-head";
      const id = document.createElement("div");
      id.className = "c-id";
      const nameRow = document.createElement("div");
      nameRow.className = "c-weapon";
      if (view.rarity) {
        const tag = document.createElement("span");
        tag.className = "c-rarity-tag";
        tag.dataset.rarity = view.rarity;
        nameRow.appendChild(tag);
      }
      nameRow.appendChild(document.createTextNode(view.weaponName));
      id.append(nameRow, text("div", "c-perk", bonusLabel(view.bonuses)));
      const q1 = (n) => Math.round(n * 10) / 10;
      const statBits = [];
      if (view.rowArmor != null) statBits.push(`${q1(view.rowArmor)}\xA0Armor`);
      if (view.rowDamage != null) statBits.push(`${q1(view.rowDamage)}\xA0Damage`);
      if (view.rowAccuracy != null) statBits.push(`${q1(view.rowAccuracy)}\xA0Accuracy`);
      if (view.quality != null) statBits.push(`${q1(view.quality)}\xA0Quality`);
      if (statBits.length) {
        const stats = document.createElement("div");
        stats.className = "c-stats";
        for (const bit of statBits) stats.appendChild(text("span", "", bit));
        id.appendChild(stats);
      }
      const chips = document.createElement("div");
      chips.className = "c-chips";
      const mc = matchChip(view);
      const mcTitle = `${mc.title} ${evidenceSummary(view)}.`;
      chips.appendChild(chip(mc.label, mc.cls, mcTitle));
      for (const rc of rollChips(view)) chips.appendChild(chip(rc.label, rc.cls, rc.title));
      head.append(id, chips);
      card.appendChild(head);
      const tiles = document.createElement("div");
      tiles.className = "c-tiles";
      const rareSub = view.doublePerk && !view.crossedRarity && view.matchedRarity ? `at least, from ${view.matchedRarity} sales` : "at least this";
      const worthTile = tile(AAV_FULL, aavRangeText2(view), "", rare ? rareSub : "");
      worthTile.classList.add("hero");
      worthTile.title = view.predLow != null && view.predHigh != null ? `${AAV_FULL}. The typical price this roll sells at, from completed auction sales. Open the details for the range a single sale usually lands in, which is wider.` : `${AAV_FULL}. The typical price this roll sells at, from completed auction sales.`;
      const vs = bidVsAav2(view);
      const vt = vsTileContent(view, vs);
      const vsTile = tile("vs AAV", vt.val, vt.cls, vt.sub);
      vsTile.title = "Current bid against AAV.";
      const timeLeft = formatTimeRemaining(view.endsInSeconds);
      const bidTile = tile("Current bid", view.price != null ? money(view.price) : "\u2014", "", timeLeft ? `Ends in ${timeLeft}` : "");
      const jump = document.createElement("button");
      jump.type = "button";
      jump.className = "jump";
      jump.textContent = "Go to listing";
      jump.addEventListener("click", () => {
        panelOpen = false;
        renderChrome();
        flashHighlight(view.row);
      });
      bidTile.appendChild(jump);
      if (venue) {
        jump.textContent = "Show item";
        worthTile.appendChild(jump);
        tiles.append(worthTile);
      } else tiles.append(worthTile, bidTile, vsTile);
      card.appendChild(tiles);
      if (rare) {
        const doubleRange = view.doublePerk && !view.crossedRarity ? doublePerkRangeText(view.matchedRarity) : null;
        const note = view.doublePerk && !view.crossedRarity && view.matchedRarity ? `Priced from single-perk ${view.matchedRarity} sales, so it is a floor. ${doubleRange ?? "A second perk adds to it."}` : `Floor from more common versions. Few sales at this rarity.`;
        card.appendChild(text("p", "c-note", note));
      } else if (view.perkBound === "floor") {
        card.appendChild(text("p", "c-note", "Nothing has sold at this roll yet, so the value comes from the highest roll that has."));
      } else if (view.perkBound === "ceiling") {
        card.appendChild(text("p", "c-note", "This roll is below every recent sale, so the value below is a cap from the lowest roll that has sold."));
      }
      const insightsKey = view.dealKey + ":insights";
      const salesKey = view.dealKey + ":sales";
      function makeDrawer(label, stateKey, buildFn) {
        const wrap = document.createElement("div");
        wrap.className = "c-section";
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "c-details-toggle";
        const drawer = document.createElement("div");
        drawer.className = "c-drawer";
        let built = false;
        const setOpen = (open, animate = false) => {
          if (open && !built) {
            drawer.appendChild(buildFn());
            built = true;
          }
          drawer.style.display = open ? "block" : "none";
          btn.textContent = open ? `Hide ${label.toLowerCase()}` : label;
          btn.classList.toggle("open", open);
          btn.setAttribute("aria-expanded", open ? "true" : "false");
          if (open && animate) replayDrawerIn(drawer);
        };
        btn.addEventListener("click", () => {
          const open = !expandedCards.has(stateKey);
          if (open) expandedCards.add(stateKey);
          else expandedCards.delete(stateKey);
          autoOpened.delete(stateKey);
          setOpen(open, true);
        });
        setOpen(expandedCards.has(stateKey));
        drawerToggles.set(stateKey, setOpen);
        wrap.append(btn, drawer);
        return wrap;
      }
      const hasSalesDrawer = view.recentSales.length > 0 || view.comps > 0;
      const sections = [
        { section: "insights", key: insightsKey, exists: true },
        { section: "sales", key: salesKey, exists: hasSalesDrawer }
      ];
      for (const { section, key, exists } of sections) {
        if (!exists || !prefs.autoOpen[section] || autoOpenApplied.has(key)) continue;
        autoOpenApplied.add(key);
        if (!expandedCards.has(key)) {
          expandedCards.add(key);
          autoOpened.add(key);
        }
      }
      card.appendChild(makeDrawer("Insights", insightsKey, () => buildInsights(view, rare)));
      if (hasSalesDrawer) {
        card.appendChild(makeDrawer("Sales", salesKey, () => buildSalesSection(view, rare)));
      }
      return card;
    }
    function evidenceSummary(view) {
      const single = view.bonuses.length === 1 && view.bonuses[0]?.percent != null;
      const roll = single ? view.bonuses[0].percent : null;
      const rollText = roll != null ? formatPerkRoll(view.bonuses[0].name, roll) : "";
      const parts = [];
      const copies = view.rollDistinctItems;
      const copiesNote = copies > 0 && copies < view.exactRollComps ? copies === 1 ? ", all the same item" : `, from ${copies} different items` : "";
      if (view.pair) {
        const laddered = view.pair.basis !== "own" ? ", with this tier laddered from the one below" : "";
        parts.push(`No sales of this perk pair, so each perk is priced on its own${laddered}`);
      } else if (view.bridge) {
        const to = view.rarity ? view.rarity.toLowerCase() : "this tier";
        parts.push(`Too few ${to} sales of this weapon and perk, so this is estimated from the tier below`);
      } else if (roll != null && view.exactRollComps > 0) {
        const n = view.exactRollComps;
        parts.push(`${n} ${n === 1 ? "sale" : "sales"} at exactly ${rollText}${copiesNote}`);
      } else if (roll != null) {
        parts.push(
          boundSourceRoll(view) != null ? `No sales at exactly ${rollText}` : `No sales at exactly ${rollText}, so nearby rolls set the range`
        );
      } else if (view.bonuses.length === 1 && view.comps > 0) {
        const tierWord = view.rarity ? view.rarity.toLowerCase() : "tier";
        const across = `the ${tierWord} range across ${view.comps} ${view.comps === 1 ? "sale" : "sales"}`;
        parts.push(
          NO_STATED_ROLL.has(normalizePerk(view.bonuses[0].name)) ? `Torn states no roll for this perk, so this is ${across}` : `The roll could not be read from the page, so this is ${across}`
        );
      } else {
        parts.push(`${view.comps} comparable ${view.comps === 1 ? "sale" : "sales"}`);
      }
      const rollScoped = roll != null && view.exactRollComps > 0;
      const dateDays = rollScoped ? (
        view.rollNewestTs != null ? calendarDaysAgo(view.rollNewestTs, Math.floor(Date.now() / 1e3)) : null
      ) : view.confidence.freshDays;
      const phrase = freshnessPhrase(dateDays);
      if (phrase) {
        const one = rollScoped ? view.exactRollComps === 1 : view.comps === 1;
        parts.push(one ? phrase : `latest ${phrase}`);
      }
      const span = spanPhrase(view.windowDays);
      if (span) parts.push(span);
      return parts.join(", ");
    }
    function insightRow(label, value, opts = {}) {
      const row = document.createElement("div");
      row.className = `c-ins-row${opts.tone ? ` ${opts.tone}` : ""}`;
      row.appendChild(text("span", "c-ins-k", label));
      if (typeof value === "string") {
        row.appendChild(text("span", `c-ins-v${opts.valueClass ? ` ${opts.valueClass}` : ""}`, value));
      } else {
        value.classList.add("c-ins-v");
        if (opts.valueClass) value.classList.add(...opts.valueClass.split(" "));
        row.appendChild(value);
      }
      if (opts.title) row.title = opts.title;
      return row;
    }
    function buildInsights(view, rare) {
      const details = document.createElement("div");
      details.className = "c-details";
      const list = document.createElement("div");
      list.className = "c-ins";
      list.appendChild(insightRow("Evidence", evidenceSummary(view), { valueClass: "c-meta" }));
      const rangeSource = rangeSourceSummary(view);
      if (rangeSource) {
        list.appendChild(
          insightRow("Range from", rangeSource, {
            valueClass: "c-meta",
            title: "Too few sales at this exact roll to price it on their own, so the range is taken from the rolls either side of it. A higher roll is never priced below a lower one."
          })
        );
      }
      const boundSource = boundSourceSummary(view);
      if (boundSource) {
        list.appendChild(
          insightRow("Estimated from", boundSource, {
            valueClass: "c-meta",
            title: view.perkBound === "floor" ? "Nothing has sold at this roll, so the value is carried over from the highest roll that has. Its sales are listed below. A better roll should fetch more, but measured against sales it had never seen this figure is beaten from below about as often as from above, so treat it as an estimate and not a minimum." : "Nothing has sold at this roll, so the value is carried over from the lowest roll that has. Its sales are listed below. A worse roll should fetch less, but measured against sales it had never seen this figure is not a reliable maximum, so treat it as an estimate."
          })
        );
      }
      const notCounted = notCountedSummary(view);
      if (notCounted) {
        list.appendChild(
          insightRow("Not counted", notCounted, {
            valueClass: "c-meta",
            title: "Sales at this roll that exist in the database but did not set this value: older than the window it is priced from, or rejected as price outliers. They are still listed under Sales, marked with an asterisk."
          })
        );
      }
      const qualityNote = qualityBasisSummary(view);
      if (qualityNote) {
        list.appendChild(
          insightRow("Quality", qualityNote, {
            valueClass: "c-meta",
            title: "Torn prints a listing's quality only in the expanded item panel. Where this exact item has sold before, or where Cortex has looked it up, its own quality is used and the value does not wait for you to expand anything. Otherwise this roll is priced at the quality its own sales typically carry, which is a different item from the one in front of you. Expanding will move the figure, but measured against sales the model had not seen it does not make it more accurate. Quality turns out to be a weak price signal."
          })
        );
      }
      if (view.history && view.history.sales.length > 0) {
        const wrap = document.createElement("div");
        wrap.className = "c-history";
        for (const sale of view.history.sales.slice(0, 4)) {
          const row = document.createElement("div");
          row.className = "c-history-row";
          row.append(text("b", "", money(sale.price)), text("span", "s-date", saleDate(sale.ts)));
          wrap.appendChild(row);
        }
        list.appendChild(
          insightRow("This item", wrap, {
            title: "This same item, matched by rarity, perk roll and quality, and only shown when that identifies exactly one item. Prices it actually fetched, not a forecast."
          })
        );
      }
      if (view.pair) {
        list.appendChild(
          insightRow("Estimate basis", view.pair.wide ? `${view.pair.text} Wide estimate${venue ? "." : " \u2014 the live bid is often the better guide here."}` : view.pair.text, {
            valueClass: "c-meta",
            title: "This exact pair of perks has almost never sold. The value is what one of the perks sells for alone on this weapon, times the lift a second perk is measured to add across thousands of two-perk sales. The published range is the measured error of that method on sales held back from it."
          })
        );
      }
      if (view.bridge) {
        list.appendChild(
          insightRow("Estimate basis", view.bridge.wide ? `${view.bridge.text} Wide estimate${venue ? "." : " \u2014 the live bid is often the better guide here."}` : view.bridge.text, {
            valueClass: "c-meta",
            title: "This tier has no completed sales of its own for this weapon and perk, so the value is laddered up from the tier below by a step measured on real sales. The published range is the measured error of that method, not a guess."
          })
        );
      }
      if (view.perkSensitivity != null && view.bonuses.length === 1) {
        const perk = view.bonuses[0].name.replace(/\b\w/g, (c) => c.toUpperCase());
        let line = `+${moneyC(view.perkSensitivity)} per ${formatPerkRoll(view.bonuses[0].name, 1)} ${perk}`;
        if (view.qualitySensitivity != null && view.qualitySensitivity > 0) {
          line += ` \xB7 +${moneyC(view.qualitySensitivity)} per quality point`;
        }
        if (view.sensitivityFit === "rough") line += " \xB7 rough guide";
        list.appendChild(
          insightRow("Drivers", line, {
            title: view.sensitivityFit === "rough" ? "Fitted across this group\u2019s completed sales, but the fit is loose, so the rate is a rough guide. Rates that disagree with this weapon\u2019s own roll ladder are not shown at all." : "Fitted across this group\u2019s completed sales, and cross-checked against this weapon\u2019s own roll ladder."
          })
        );
      }
      if (view.saleSpread && view.matchTier === "exact") {
        list.appendChild(
          insightRow("Sale range", `${moneyC(view.saleSpread.low)} \u2013 ${moneyC(view.saleSpread.high)}`, {
            valueClass: "c-meta",
            title: "The range this exact roll's own completed sales actually covered."
          })
        );
      }
      if (view.predLow != null && view.predHigh != null && view.predHigh > view.predLow) {
        list.appendChild(
          insightRow("One sale lands", `${moneyC(view.predLow)} \u2013 ${moneyC(view.predHigh)}`, {
            valueClass: "c-meta",
            title: "Where a single further sale of this exact roll usually ends up, about nine times in ten. Wider than the value range above on purpose: that one says how well the typical price is known, and individual copies scatter much further than the typical price moves."
          })
        );
      }
      if (view.trend && view.trend.direction !== "flat" && view.comps >= 8) {
        const pct = Math.abs(Math.round(view.trend.changePct * 100));
        const dir = view.trend.direction === "up" ? "up" : "down";
        const days = view.trendCi?.horizonDays ?? 90;
        list.appendChild(
          insightRow("Market", `Trending ${dir} ${pct}% over ${days} days`, {
            valueClass: `c-trend-line trend-${dir}`,
            title: view.trendCi ? `95% interval: ${Math.round(view.trendCi.low * 100)}% to ${Math.round(view.trendCi.high * 100)}%` : ""
          })
        );
      }
      if (!rare && view.concentration) {
        const msg = view.concentration === "wash" ? "Same seller and buyer recur across recent sales" : "Most recent sales are from one seller";
        list.appendChild(insightRow("Caution", msg, { tone: "warn" }));
      }
      details.appendChild(list);
      return details;
    }
    function rollSalesKeysFor(view) {
      if (view.bonuses.length !== 1 || !view.rarity) return [];
      const roll = view.bonuses[0].percent;
      if (roll == null || !Number.isFinite(roll)) return [];
      const bonusId = perkIdForRow(view.itemId, view.bonuses[0].name);
      if (bonusId == null) return [];
      const prefix = `${view.itemId}:${bonusId}:${view.rarity.toLowerCase()}`;
      const rolls = [Math.round(roll)];
      for (const source of view.valueRolls) {
        if (!Number.isFinite(source)) continue;
        const r = Math.round(source);
        if (!rolls.includes(r)) rolls.push(r);
      }
      return rolls.slice(0, ROLL_SALES_MAX_PAIRS).map((r) => `${prefix}:${r}`);
    }
    async function fetchRollSales(keys, onDone) {
      const wanted = keys.filter((k) => !rollSalesCache.has(k) && !rollSalesPending.has(k));
      if (wanted.length === 0) return;
      if (typeof location === "undefined" || !location.hostname?.includes("torn.com")) return;
      for (const k of wanted) rollSalesPending.add(k);
      try {
        const parsed = await crossOriginGet(
          `${LAKE_BASE}${LAKE_ROLL_SALES_PATH}?pairs=${encodeURIComponent(wanted.join(","))}&limit=${ROLL_SALES_LIMIT}`,
          LAKE_TIMEOUT_MS
        );
        if (stopped) return;
        let answered = false;
        for (const key of wanted) {
          const rows = parsed?.groups?.[key];
          if (!Array.isArray(rows)) continue;
          answered = true;
          const mapped = [];
          for (const ls of rows) {
            if (!Number.isFinite(ls?.price) || ls.price <= 0 || !Number.isFinite(ls?.timestamp)) continue;
            mapped.push({
              saleId: ls.id ?? null,
              timestamp: ls.timestamp,
              price: ls.price,
              quality: Number.isFinite(ls.quality) ? ls.quality : null,
              damage: null,
              accuracy: null,
              armor: null,
              perks: (ls.bonuses ?? []).map((b) => b.value).filter((v) => Number.isFinite(v)),
              sellerId: Number.isFinite(ls.sellerId) ? ls.sellerId : null,
              buyerId: Number.isFinite(ls.buyerId) ? ls.buyerId : null,
              sellerName: ls.sellerName ?? null,
              buyerName: ls.buyerName ?? null
            });
          }
          mapped.sort((a, b) => b.timestamp - a.timestamp);
          rollSalesCache.set(key, mapped);
        }
        if (answered) onDone();
      } catch {
      } finally {
        for (const k of wanted) rollSalesPending.delete(k);
      }
    }
    function mergeSalesById(a, b) {
      const seen = /* @__PURE__ */ new Set();
      const out = [];
      for (const s of [...a, ...b]) {
        const key = s.saleId != null ? `id:${s.saleId}` : `tp:${s.timestamp}:${s.price}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(s);
      }
      return out.sort((x, y) => y.timestamp - x.timestamp);
    }
    function buildSalesSection(view, rare) {
      const details = document.createElement("div");
      details.className = "c-details";
      const rollKeys = rollSalesKeysFor(view);
      const fetched = (() => {
        const answered = rollKeys.map((k) => rollSalesCache.get(k)).filter((v) => v !== void 0);
        if (answered.length === 0) return void 0;
        return answered.reduce((acc, cur) => mergeSalesById(acc, cur), []);
      })();
      const canFetch = rollKeys.length > 0 && rollKeys.some((k) => !rollSalesCache.has(k));
      const localRows = view.recentSales;
      const rows = !fetched || fetched.length === 0 ? localRows : view.matchTier === "exact" ? fetched.length >= localRows.length ? fetched : localRows : mergeSalesById(localRows, fetched);
      if (rows.length === 0 && !canFetch && view.comps > 0) {
        const empty = document.createElement("p");
        empty.className = "c-empty-sales";
        empty.textContent = `${view.comps} sale${view.comps === 1 ? "" : "s"} in full history (none cached locally)`;
        details.appendChild(empty);
        return details;
      }
      if (rows.length > 0 || canFetch) {
        let sortedSales2 = function() {
          const arr = [...currentRows];
          const dir = sortDir === "asc" ? 1 : -1;
          if (sortCol === "date") return arr.sort((a, b) => dir * (a.timestamp - b.timestamp));
          if (sortCol === "price") return arr.sort((a, b) => dir * (a.price - b.price));
          if (sortCol === "perk") return arr.sort((a, b) => dir * ((a.perks[0] ?? 0) - (b.perks[0] ?? 0)));
          if (sortCol === "qual") return arr.sort((a, b) => dir * ((a.quality ?? 0) - (b.quality ?? 0)));
          if (sortCol === "seller") return arr.sort((a, b) => dir * ((a.sellerId ?? 0) - (b.sellerId ?? 0)));
          if (sortCol === "buyer") return arr.sort((a, b) => dir * ((a.buyerId ?? 0) - (b.buyerId ?? 0)));
          return arr;
        }, renderTitle2 = function() {
          const shown = currentRows.length;
          const saleWord = shown === 1 ? "sale" : "sales";
          if (rollKeys.some((k) => rollSalesPending.has(k)) && shown === 0) {
            titleCount.textContent = "loading";
            return;
          }
          const rollTxt = exactTier && view.bonuses.length === 1 && view.bonuses[0].percent != null ? ` at ${formatPerkRoll(view.bonuses[0].name, view.bonuses[0].percent)}` : "";
          titleCount.textContent = `${shown} ${saleWord}${rollTxt}`;
        }, buildTable2 = function() {
          tableWrap.innerHTML = "";
          const cols = [
            { key: "date", label: "Date" },
            { key: "price", label: "Price" },
            ...showPerk ? [{ key: "perk", label: "Perk" }] : [],
            { key: "qual", label: "Qual" },
            { key: "seller", label: "Seller" },
            { key: "buyer", label: "Buyer" }
          ];
          const header = document.createElement("div");
          header.className = "sale sale-h";
          for (const col of cols) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "sort-btn";
            btn.textContent = col.label;
            if (sortCol === col.key) {
              btn.classList.add("active");
              btn.classList.add(sortDir === "asc" ? "asc" : "desc");
            }
            btn.addEventListener("click", () => {
              if (sortCol === col.key) {
                sortDir = sortDir === "desc" ? "asc" : sortDir === "asc" ? null : "desc";
                if (sortDir === null) {
                  sortCol = "date";
                  sortDir = "desc";
                }
              } else {
                sortCol = col.key;
                sortDir = "desc";
              }
              buildTable2();
            });
            header.appendChild(btn);
          }
          tableWrap.appendChild(header);
          const q1 = (n) => Math.round(n * 10) / 10;
          const stat = (n) => n != null ? String(q1(n)) : "\u2014";
          const profileLink = (pid, name, cls) => {
            if (!pid) return text("span", cls, "\u2014");
            const a = document.createElement("a");
            a.className = cls;
            a.href = `https://www.torn.com/profiles.php?XID=${pid}`;
            a.target = "_blank";
            a.rel = "noopener";
            a.textContent = name || `#${String(pid).slice(-4)}`;
            a.title = name ? `${name} [${pid}]` : `Player ${pid}`;
            return a;
          };
          const allSorted = sortedSales2();
          const visible = allSorted.slice(0, showCount);
          for (const sale of visible) {
            const row = document.createElement("div");
            row.className = "sale";
            if (view.pricedSinceTs != null && sale.timestamp < view.pricedSinceTs) {
              row.classList.add("cx-unpriced");
              row.title = "Older than the window this value was priced from, so it is history rather than evidence for the figure above.";
            }
            if (isFirstBuild) row.style.animation = "cx-row-in .18s ease-out";
            const single = view.bonuses.length === 1 ? view.bonuses[0].name : null;
            const perkTxt = sale.perks.length ? sale.perks.map((p) => single ? formatPerkRoll(single, p) : `${p}%`).join("/") : "\u2014";
            row.append(text("span", "s-date", saleDate(sale.timestamp)), text("b", "", money(sale.price)));
            if (showPerk) row.appendChild(text("em", "s-perk", perkTxt));
            row.append(
              text("em", "", stat(sale.quality)),
              profileLink(sale.sellerId, sale.sellerName, "s-profile"),
              profileLink(sale.buyerId, sale.buyerName, "s-profile")
            );
            tableWrap.appendChild(row);
          }
          if (allSorted.length > showCount) {
            if (!moreBtn) {
              moreBtn = document.createElement("button");
              moreBtn.type = "button";
              moreBtn.className = "sales-more";
              moreBtn.addEventListener("click", () => {
                showCount += PAGE_SIZE;
                buildTable2();
              });
            }
            moreBtn.textContent = `Show ${Math.min(PAGE_SIZE, allSorted.length - showCount)} more`;
            tableWrap.appendChild(moreBtn);
          }
          const unpriced = visible.filter((s) => view.pricedSinceTs != null && s.timestamp < view.pricedSinceTs).length;
          const window2 = pricedWindowPhrase(view);
          if (unpriced > 0 && window2) {
            tableWrap.appendChild(text("p", "sales-foot", `* Older than ${window2}. Shown as history, not counted in the value.`));
          }
        };
        var sortedSales = sortedSales2, renderTitle = renderTitle2, buildTable = buildTable2;
        const sales = document.createElement("div");
        const exactTier = view.matchTier === "exact";
        let sortCol = "date";
        let sortDir = "desc";
        let currentRows = rows;
        const salesTitle = document.createElement("div");
        salesTitle.className = "sales-title";
        const titleMain = rare ? "Sales history" : exactTier ? "Sales history" : "Comparable sales";
        const titleCount = text("span", "", "");
        renderTitle2();
        salesTitle.append(document.createTextNode(titleMain), titleCount);
        sales.appendChild(salesTitle);
        const tableWrap = document.createElement("div");
        tableWrap.className = "sales-table";
        const PAGE_SIZE = 5;
        let showCount = PAGE_SIZE;
        let moreBtn = null;
        let isFirstBuild = true;
        const showPerk = true;
        sales.className = "sales";
        buildTable2();
        isFirstBuild = false;
        sales.appendChild(tableWrap);
        details.appendChild(sales);
        if (canFetch) {
          renderTitle2();
          void fetchRollSales(rollKeys, () => {
            const got = rollKeys.map((k) => rollSalesCache.get(k)).filter((v) => v !== void 0).reduce((acc, cur) => mergeSalesById(acc, cur), []);
            if (got.length === 0) {
              renderTitle2();
              return;
            }
            const next = exactTier ? got.length >= currentRows.length ? got : currentRows : mergeSalesById(currentRows, got);
            if (next.length <= currentRows.length) {
              renderTitle2();
              return;
            }
            currentRows = next;
            showCount = PAGE_SIZE;
            moreBtn = null;
            renderTitle2();
            buildTable2();
          });
        }
      }
      return details;
    }
    function renderPanel() {
      const panel = document.createElement("section");
      panel.className = "panel";
      panel.setAttribute("aria-label", PRODUCT_NAME);
      const head = document.createElement("header");
      head.className = "panel-head";
      const heading = document.createElement("div");
      heading.className = "panel-brand";
      const brandMark = document.createElement("span");
      brandMark.className = "brand-mark";
      brandMark.innerHTML = cortexMarkSvg(20);
      const headingText = document.createElement("div");
      headingText.className = "panel-titles";
      headingText.append(
        text("div", "panel-title", PRODUCT_NAME),
        text("div", "panel-sub", "Auction values from completed sales")
      );
      heading.append(brandMark, headingText);
      const headActions = document.createElement("div");
      headActions.className = "head-actions";
      const state = scanState();
      const status = document.createElement("div");
      status.className = "status";
      status.setAttribute("role", "status");
      status.append(statusDot(state), document.createTextNode(scanStatusLabel(state)));
      const inSettings = panelView === "settings";
      const gear = document.createElement("button");
      gear.type = "button";
      gear.className = `icon-btn${inSettings ? " active" : ""}`;
      if (inSettings) {
        gear.textContent = "\u2039";
      } else {
        gear.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"></path><circle cx="16" cy="7" r="2.1"></circle><circle cx="10" cy="17" r="2.1"></circle></svg>';
      }
      const backLabel = venue ? "Back to values" : "Back to auctions";
      gear.title = inSettings ? backLabel : "Settings & legend";
      gear.setAttribute("aria-label", inSettings ? backLabel : "Open settings and legend");
      gear.addEventListener("click", () => {
        panelView = inSettings ? "main" : "settings";
        renderChrome();
      });
      const close = document.createElement("button");
      close.type = "button";
      close.className = "icon-btn";
      close.textContent = "\xD7";
      close.title = "Close Cortex";
      close.setAttribute("aria-label", "Close Cortex");
      close.addEventListener("click", () => {
        panelOpen = false;
        panelView = "main";
        renderChrome();
      });
      headActions.append(status, gear, close);
      head.append(heading, headActions);
      panel.appendChild(head);
      const body = document.createElement("div");
      body.className = "panel-body";
      if (inSettings) {
        body.appendChild(renderSettings());
        panel.appendChild(body);
        return panel;
      }
      if (!catalogReady) {
        if (catalogFailed) {
          const failedNotice = document.createElement("div");
          failedNotice.className = "notice";
          failedNotice.append(text("strong", "", "Couldn't load catalog"), document.createTextNode("Cortex couldn't reach the data service. Check your connection."));
          const retry = document.createElement("button");
          retry.type = "button";
          retry.className = "primary";
          retry.textContent = "Try again";
          retry.addEventListener("click", retryChecks);
          failedNotice.appendChild(retry);
          body.appendChild(failedNotice);
        } else {
          body.appendChild(renderProgress());
        }
        panel.appendChild(body);
        return panel;
      }
      if (state === "checking") body.appendChild(renderProgress());
      const views = [...rowViews.values()];
      if (failedItems.size > 0) {
        const failed = document.createElement("div");
        failed.className = "notice";
        failed.append(text("strong", "", `${failedItems.size} item${failedItems.size === 1 ? "" : "s"} could not be checked`), document.createTextNode("The official Torn API did not return completed sales for every item."));
        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "primary";
        retry.textContent = "Try again";
        retry.addEventListener("click", retryChecks);
        failed.appendChild(retry);
        body.appendChild(failed);
      }
      if (venue) {
        const views2 = [...rowViews.values()];
        if (views2.length === 0) {
          const empty = document.createElement("div");
          empty.className = "notice";
          empty.append(text("strong", "", "No ranked-war gear valued here"), document.createTextNode("Cortex values yellow, orange and red weapons and armor that carry a perk, where it can tell the tier."));
          body.appendChild(empty);
        } else {
          const cards = document.createElement("div");
          cards.className = "cards";
          views2.forEach((view) => cards.appendChild(renderDecisionCard(view)));
          body.appendChild(cards);
        }
        panel.appendChild(body);
        const vh = panel.querySelector(".panel-head");
        if (vh) makeDraggable(panel, vh, (pos) => {
          prefs.panelPos = pos;
          savePrefs(prefs);
        }, () => prefs.panelMode === "undocked");
        if (prefs.panelMode === "undocked" && prefs.panelPos) {
          applyFloatPos(panel, prefs.panelPos);
          requestAnimationFrame(() => {
            if (panel.isConnected && prefs.panelMode === "undocked" && prefs.panelPos) applyFloatPos(panel, prefs.panelPos);
          });
        }
        return panel;
      }
      if (state === "partial" && hasSearchableGap()) {
        const partial = document.createElement("div");
        partial.className = "notice";
        partial.append(
          text("strong", "", `${checkedCount()} of ${candidates} checked \xB7 ${valued} priced`),
          document.createTextNode("One or more uncommon perks still have older completed-sale history available beyond the automatic six-page search.")
        );
        const more = document.createElement("button");
        more.type = "button";
        more.className = "primary";
        more.textContent = "Search older sales";
        more.addEventListener("click", checkRemaining);
        partial.appendChild(more);
        body.appendChild(partial);
      } else if (state === "partial") {
        const partial = document.createElement("div");
        partial.className = "notice";
        partial.append(
          text("strong", "", `${checkedCount()} of ${candidates} checked \xB7 ${valued} priced`),
          document.createTextNode(`${unavailable} ${unavailable === 1 ? "listing has" : "listings have"} no comparable completed sales. Cortex marks the row instead of inventing a value.`)
        );
        body.appendChild(partial);
      }
      const positive = views.filter((view) => {
        const vs = bidVsAav2(view);
        return !!vs && vs.below && !vs.within && vs.pct > 0;
      }).length;
      const bestDiscount = views.reduce((max, v) => {
        const vs = bidVsAav2(v);
        return vs && vs.below && !vs.within && vs.pct > max ? vs.pct : max;
      }, 0);
      const kpis = document.createElement("div");
      kpis.className = "kpis";
      const kpiData = [
        [`${valued}/${candidates}`, "Priced"],
        [`${positive}`, "Below AAV"],
        [bestDiscount > 0 ? `${bestDiscount}%` : "\u2014", "Biggest discount"]
      ];
      for (const [value, label] of kpiData) {
        const kpi = document.createElement("div");
        kpi.className = "kpi";
        kpi.append(text("b", "", value), text("span", "", label));
        kpis.appendChild(kpi);
      }
      body.appendChild(kpis);
      const dealNow = Date.now();
      for (const [k, d] of sessionDeals) if (dealNow - d.seenAt >= SESSION_DEAL_TTL_MS) sessionDeals.delete(k);
      const topDeals = [...sessionDeals.values()].filter((d) => activeKind == null || d.kind === activeKind).sort((a, b) => b.below - a.below).slice(0, 5);
      if (topDeals.length > 0) {
        const deals = document.createElement("div");
        deals.className = "deals";
        const bestBuysOpen = storageGet(BEST_BUYS_KEY) === "open";
        const header = document.createElement("button");
        header.type = "button";
        header.className = "deals-header";
        header.textContent = `Best buys (${topDeals.length})`;
        header.title = bestBuysOpen ? "Collapse best buys" : "Expand best buys";
        header.setAttribute("aria-expanded", bestBuysOpen ? "true" : "false");
        const arrow = text("span", `deals-arrow${bestBuysOpen ? " open" : ""}`, "\u203A");
        header.prepend(arrow);
        const content = document.createElement("div");
        content.className = "deals-content";
        content.style.display = bestBuysOpen ? "block" : "none";
        header.addEventListener("click", () => {
          const isOpen = content.style.display !== "none";
          content.style.display = isOpen ? "none" : "block";
          arrow.className = `deals-arrow${isOpen ? "" : " open"}`;
          header.title = isOpen ? "Expand best buys" : "Collapse best buys";
          header.setAttribute("aria-expanded", isOpen ? "false" : "true");
          storageSet(BEST_BUYS_KEY, isOpen ? "closed" : "open");
        });
        for (const d of topDeals) {
          const rowEl = document.createElement("div");
          rowEl.className = "deal";
          const main2 = document.createElement("div");
          main2.className = "deal-main";
          main2.append(text("span", "deal-w", d.weapon), text("span", "deal-perk", d.perk));
          const right = document.createElement("div");
          right.className = "deal-right";
          right.append(text("b", "deal-roi", `${Math.round(d.below * 100)}% under`), text("span", "deal-v", `AAV ${moneyC(d.worth)}`));
          rowEl.append(main2, right);
          content.appendChild(rowEl);
        }
        deals.append(header, content);
        body.appendChild(deals);
      }
      if (views.length === 0) {
        const empty = document.createElement("div");
        empty.className = "notice";
        const { noun, verb } = gearPluralForm(activeKind);
        empty.append(
          text("strong", "", candidates > 0 ? "Checking recent sales" : `No ranked-war ${noun} here`),
          document.createTextNode(
            candidates > 0 ? "Rare rolls may not have a value until more sales come in." : `Cortex values yellow, orange and red ${noun} that ${verb} a perk.`
          )
        );
        body.appendChild(empty);
      } else {
        views.sort((a, b) => {
          const ar = a.projection?.roi ?? Number.NEGATIVE_INFINITY;
          const br = b.projection?.roi ?? Number.NEGATIVE_INFINITY;
          return br - ar || Number(b.evidence === "verified") - Number(a.evidence === "verified") || b.comps - a.comps;
        });
        const cards = document.createElement("div");
        cards.className = "cards";
        views.forEach((view) => cards.appendChild(renderDecisionCard(view)));
        body.appendChild(cards);
      }
      panel.appendChild(body);
      const h = panel.querySelector(".panel-head");
      if (h) {
        makeDraggable(panel, h, (pos) => {
          prefs.panelPos = pos;
          savePrefs(prefs);
        }, () => prefs.panelMode === "undocked");
      }
      if (prefs.panelMode === "undocked" && prefs.panelPos) {
        applyFloatPos(panel, prefs.panelPos);
        requestAnimationFrame(() => {
          if (panel.isConnected && prefs.panelMode === "undocked" && prefs.panelPos) applyFloatPos(panel, prefs.panelPos);
        });
      }
      return panel;
    }
    function segControl(options, isOn, onPick) {
      const seg = document.createElement("div");
      seg.className = "seg";
      const buttons = [];
      const sync = () => {
        for (const { value, el } of buttons) {
          const on = isOn(value);
          el.classList.toggle("on", on);
          el.setAttribute("aria-pressed", on ? "true" : "false");
        }
      };
      for (const opt of options) {
        const el = document.createElement("button");
        el.type = "button";
        el.textContent = opt.label;
        el.addEventListener("click", () => {
          onPick(opt.value);
          sync();
        });
        buttons.push({ value: opt.value, el });
        seg.appendChild(el);
      }
      sync();
      segSyncs.push(sync);
      return seg;
    }
    function settingsRow(label, control) {
      const row = document.createElement("div");
      row.className = "set-row";
      row.appendChild(text("div", "set-h", label));
      row.appendChild(control);
      return row;
    }
    function sectionOfKey(stateKey) {
      const tail = stateKey.slice(stateKey.lastIndexOf(":") + 1);
      return tail === "insights" || tail === "sales" ? tail : null;
    }
    function setAutoOpenSection(section, on) {
      prefs.autoOpen[section] = on;
      savePrefs(prefs);
      applyAutoOpen();
    }
    function clearAutoOpen() {
      for (const section of DRAWER_SECTIONS) prefs.autoOpen[section] = false;
      savePrefs(prefs);
      applyAutoOpen();
    }
    function applyAutoOpen() {
      for (const section of DRAWER_SECTIONS) {
        if (prefs.autoOpen[section]) continue;
        for (const key of [...autoOpenApplied]) {
          if (sectionOfKey(key) !== section) continue;
          autoOpenApplied.delete(key);
          if (!autoOpened.has(key)) continue;
          autoOpened.delete(key);
          expandedCards.delete(key);
          drawerToggles.get(key)?.(false, true);
        }
      }
      for (const [key, toggle] of drawerToggles) {
        const section = sectionOfKey(key);
        if (!section || !prefs.autoOpen[section] || autoOpenApplied.has(key)) continue;
        autoOpenApplied.add(key);
        if (expandedCards.has(key)) continue;
        expandedCards.add(key);
        autoOpened.add(key);
        toggle(true, true);
      }
      syncSettingsUi();
    }
    function renderAppearance() {
      const card = document.createElement("div");
      card.className = "set-card";
      segSyncs.length = 0;
      card.appendChild(settingsRow("Theme", segControl(
        [{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }],
        (v) => v === prefs.theme,
        (v) => {
          prefs.theme = v;
          savePrefs(prefs);
          applyTheme(v);
        }
      )));
      card.appendChild(settingsRow("Panel", segControl(
        [{ value: "docked", label: "Docked" }, { value: "undocked", label: "Undocked" }],
        (v) => v === prefs.panelMode,
        (v) => {
          prefs.panelMode = v;
          if (v === "docked") {
            prefs.panelPos = null;
            prefs.tabPos = null;
          }
          savePrefs(prefs);
          applyPrefs();
        }
      )));
      panelHintEl = text("p", "set-copy", "Undocking is for desktop. On a phone the panel fills most of the screen, so there is almost nowhere to move it to.");
      card.appendChild(panelHintEl);
      card.appendChild(settingsRow("Tab", segControl(
        [{ value: "true", label: "Visible" }, { value: "false", label: "Hidden" }],
        (v) => v === (prefs.tabVisible ? "true" : "false"),
        (v) => {
          prefs.tabVisible = v === "true";
          savePrefs(prefs);
          applyPrefs();
        }
      )));
      tabHintEl = text("p", "set-copy", "The tab is hidden. Open Cortex from the value badge on any listing.");
      card.appendChild(tabHintEl);
      card.appendChild(settingsRow("Badge size", segControl(
        [{ value: "small", label: "S" }, { value: "medium", label: "M" }, { value: "large", label: "L" }],
        (v) => v === prefs.badgeSize,
        (v) => {
          prefs.badgeSize = v;
          savePrefs(prefs);
          applyPrefs();
        }
      )));
      card.appendChild(settingsRow("Auto-open", segControl(
        [{ value: "none", label: "None" }, { value: "insights", label: "Insights" }, { value: "sales", label: "Sales" }],
        (v) => v === "none" ? !prefs.autoOpen.insights && !prefs.autoOpen.sales : prefs.autoOpen[v],
        (v) => {
          if (v === "none") clearAutoOpen();
          else setAutoOpenSection(v, !prefs.autoOpen[v]);
        }
      )));
      card.appendChild(text("p", "set-copy", "AAV on other pages. Just the value, no bid comparison. Applies the next time the page opens."));
      for (const group of VENUE_GROUPS) {
        card.appendChild(settingsRow(VENUE_GROUP_LABEL[group], segControl(
          [{ value: "on", label: "On" }, { value: "off", label: "Off" }],
          (v) => v === (prefs.venues[group] ? "on" : "off"),
          (v) => {
            prefs.venues = { ...prefs.venues, [group]: v === "on" };
            savePrefs(prefs);
          }
        )));
      }
      const reset = document.createElement("button");
      reset.type = "button";
      reset.className = "ghost";
      reset.textContent = "Reset position";
      reset.addEventListener("click", () => {
        prefs.panelPos = null;
        prefs.tabPos = null;
        savePrefs(prefs);
        applyPrefs();
      });
      resetPosEl = reset;
      card.appendChild(reset);
      syncSettingsUi();
      return card;
    }
    function syncSettingsUi() {
      for (const sync of segSyncs) sync();
      if (tabHintEl) tabHintEl.hidden = prefs.tabVisible;
      if (resetPosEl) resetPosEl.hidden = !(prefs.panelMode === "undocked" && (prefs.panelPos || prefs.tabPos));
      if (panelHintEl) panelHintEl.hidden = isDesktopView();
    }
    function applyPrefs() {
      host.classList.toggle("cx-undocked", prefs.panelMode === "undocked");
      const docEl = document.documentElement;
      if (docEl) {
        const sizeBefore = docEl.className;
        docEl.classList.toggle("cx-badge-sm", prefs.badgeSize === "small");
        docEl.classList.toggle("cx-badge-lg", prefs.badgeSize === "large");
        if (docEl.className !== sizeBefore) scheduleSeat();
      }
      const tabEl = shadow.querySelector(".tab");
      if (tabEl) tabEl.style.display = prefs.tabVisible ? "" : "none";
      const undocked = prefs.panelMode === "undocked";
      const panelEl = shadow.querySelector(".panel");
      if (panelEl) {
        if (undocked && prefs.panelPos) applyFloatPos(panelEl, prefs.panelPos);
        else clearFloatPos(panelEl);
      }
      if (tabEl) {
        if (undocked && prefs.tabPos) applyFloatPos(tabEl, prefs.tabPos);
        else clearFloatPos(tabEl);
      }
      syncSettingsUi();
    }
    function renderSiteCard() {
      const card = document.createElement("div");
      card.className = "set-card";
      card.appendChild(text("div", "set-h", "AH Database"));
      card.appendChild(text("p", "set-copy", "Look up the full sale history for any item."));
      const link = document.createElement("a");
      link.className = "site-link";
      link.href = SITE_URL;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "torncortex.com";
      link.title = "Open the AH Database in a new tab";
      card.appendChild(link);
      return card;
    }
    function renderDataCard() {
      const card = document.createElement("div");
      card.className = "set-card";
      card.appendChild(text("div", "set-h", "Data"));
      const saved = [...jobs.values()].filter((j) => j.sales.length > 0).length;
      card.appendChild(text("p", "set-copy", `${saved} item${saved === 1 ? "" : "s"} cached on this device. Each page you open asks for the newest sales.`));
      const actions = document.createElement("div");
      actions.className = "key-actions";
      const refresh = document.createElement("button");
      refresh.type = "button";
      refresh.className = "ghost";
      refresh.textContent = "Refresh now";
      refresh.addEventListener("click", () => {
        for (const v of rowViews.values()) {
          const c = valueCache.get(v.itemId);
          if (c) c.at = 0;
        }
        panelView = "main";
        renderChrome();
        if (catalogReady) annotateAll();
        else void boot();
      });
      const clear = document.createElement("button");
      clear.type = "button";
      clear.className = "ghost danger";
      clear.textContent = "Clear cached sales";
      clear.addEventListener("click", () => {
        clearSalesData();
      });
      actions.append(refresh, clear);
      card.appendChild(actions);
      return card;
    }
    function clearSalesData() {
      void deleteDbPayload();
      jobs.clear();
      valueCache.clear();
      pageLimitByItem.clear();
      requirementsByItem.clear();
      failedItems.clear();
      queue.clear();
      rowViews.clear();
      sessionDeals.clear();
      lakeAttempted.clear();
      lakeInFlight.clear();
      lakeAttemptedItems.clear();
      lakeItemIds.clear();
      cohortSurfaces.clear();
      lakeRetryBudget = LAKE_RETRY_BUDGET;
      valued = 0;
      unavailable = 0;
      document.querySelectorAll(`.${BADGE_CLASS}`).forEach((node) => node.remove());
      document.querySelectorAll(`[${BADGE_ATTR}]`).forEach((node) => node.removeAttribute(BADGE_ATTR));
      panelView = "main";
      renderChrome();
      if (catalogReady) schedule(0);
      else void boot();
    }
    function renderSettings() {
      const wrap = document.createElement("div");
      wrap.className = "settings";
      wrap.appendChild(renderAppearance());
      wrap.appendChild(renderDataCard());
      wrap.appendChild(renderSiteCard());
      const legend = document.createElement("div");
      legend.className = "legend";
      legend.appendChild(text("div", "set-h", "Reference"));
      const items = [
        [`${AAV_WORD}`, `${AAV_FULL}. Typical sale price from completed auctions.`],
        ...venue ? [] : [["vs AAV", "Current bid against AAV."]],
        ["Exact roll", "Same item, rarity and roll."],
        ["Range estimate", "From similar sales; shown as a range."],
        ["Not enough history", "Floor from more common versions."],
        venue ? ["Tier not stated", "This roll sells at two tiers, so no value is shown unless the item shows its rarity."] : ["Tier not stated", "This roll sells at two tiers; click the listing to resolve it."],
        ["High / medium / low", "Where the perk % sits in its range."],
        ["Trend", "Recent sales against older."],
        ["Flag", "One dominant seller, or a repeat buyer/seller pair."]
      ];
      for (const [term, desc] of items) {
        const row = document.createElement("div");
        row.className = "legend-row";
        row.append(text("div", "legend-term", term), text("div", "legend-desc", desc));
        legend.appendChild(row);
      }
      wrap.appendChild(legend);
      wrap.appendChild(text("p", "set-foot", "Prices from completed Auction House sales. No API key needed."));
      wrap.appendChild(text("p", "set-foot", `${PRODUCT_NAME} v${UI_VERSION}`));
      wrap.appendChild(text("p", "set-foot", `Data source: ${lakeDiag}`));
      if (venue) {
        const copy = document.createElement("button");
        copy.type = "button";
        copy.className = "primary";
        copy.textContent = "Copy diagnostic report";
        const out = document.createElement("textarea");
        out.className = "cx-report";
        out.readOnly = true;
        out.hidden = !lastVenueReport;
        out.value = lastVenueReport;
        copy.addEventListener("click", () => {
          const report = venueReport();
          lastVenueReport = report;
          out.value = report;
          out.hidden = false;
          out.focus();
          out.select();
          let done = false;
          try {
            done = document.execCommand("copy");
          } catch {
            done = false;
          }
          const said = (ok) => {
            copy.textContent = ok ? "Copied. Paste it to Cortex support" : "Select the text below and copy it";
          };
          if (done) said(true);
          else if (navigator.clipboard?.writeText) navigator.clipboard.writeText(report).then(() => said(true), () => said(false));
          else said(false);
        });
        wrap.append(copy, out);
      }
      return wrap;
    }
    function slotProbe(row, name) {
      const text2 = ownTextRect(name);
      if (!text2) return "no-name-text";
      const stand = document.createElement("span");
      stand.setAttribute(CX_OWNED_ATTR, "venue-probe");
      stand.className = `${BADGE_CLASS} cx-below`;
      stand.textContent = "AAV $000.0m";
      const anchor = venueAnchor(row);
      anchor.appendChild(stand);
      try {
        const out = [];
        for (const gap of UNDER_GAPS) {
          placeAbsoluteAt(stand, text2.left, text2.bottom + gap);
          const rect = stand.getBoundingClientRect();
          out.push({ gap, box: [rect.left, rect.top, rect.width, rect.height].map((n) => Math.round(n)), sound: venueLabelSound(stand, row), on: coveredBy(row, rect, false).map((c) => c.what).slice(0, 4) });
        }
        return out;
      } finally {
        anchor.remove();
      }
    }
    function venueReport() {
      const r4 = (b) => b ? [b.left, b.top, b.width, b.height].map((n) => Math.round(n)) : null;
      const desc = (el) => el ? `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}.${String(el.getAttribute("class") ?? "").trim().split(/\s+/).slice(0, 3).join(".")}` : null;
      const style = (el) => {
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { d: cs.display, v: cs.visibility, o: cs.opacity, c: cs.color, fs: cs.fontSize, pos: cs.position, z: cs.zIndex, ov: `${cs.overflowX}/${cs.overflowY}`, clip: cs.clipPath, tf: cs.transform };
      };
      const rows = venue ? venue.rows(document).filter((row) => rowBonuses(row, false).length > 0).slice(0, 12) : [];
      const hostWas = host.style.visibility;
      host.style.visibility = "hidden";
      try {
        const report = {
          v: UI_VERSION,
          surface: venue?.id ?? null,
          at: location.pathname + location.search + location.hash,
          view: [innerWidth, innerHeight, devicePixelRatio],
          ua: navigator.userAgent.slice(0, 160),
          html: document.documentElement.className,
          body: document.body?.className ?? "",
          counts: { candidates, valued, rowViews: rowViews.size },
          lake: lakeDiag,
          rows: rows.map((row) => {
            const badge = row.querySelector(`.${BADGE_CLASS}`);
            const b = badge?.getBoundingClientRect();
            const name = venue?.nameEl(row) ?? null;
            const cx = b ? b.left + b.width / 2 : 0;
            const cy = b ? b.top + b.height / 2 : 0;
            const offscreen = !!b && (cy < 0 || cy > innerHeight || cx < 0 || cx > innerWidth);
            const top = b && b.width > 0 && !offscreen ? document.elementFromPoint(cx, cy) : null;
            const chain = [];
            for (let el = badge?.parentElement ?? null; el && el !== row.parentElement; el = el.parentElement) chain.push([desc(el), r4(el.getBoundingClientRect()), style(el)]);
            const covering = b ? coveredBy(row, b, false, badge ? chipOverlay(badge) : null).map((c) => [c.what, r4(c.rect)]) : [];
            const slots = badge || !name ? null : slotProbe(row, name);
            return {
              why: row.getAttribute(WHY_ATTR),
              sig: row.getAttribute(BADGE_ATTR),
              perks: rowBonuses(row, false).map((p) => `${p.name} ${p.percent ?? "?"}`),
              row: [desc(row), r4(row.getBoundingClientRect()), style(row)],
              name: [desc(name), r4(name?.getBoundingClientRect()), r4(name ? ownTextRect(name) : null)],
              badge: badge ? { cls: badge.className, box: r4(b), text: badge.textContent, style: style(badge), fig: style(badge.querySelector(".cx-v")), inline: badge.getAttribute("style") } : null,
              onTop: offscreen ? "offscreen" : top ? { el: desc(top), ours: !!badge && (top === badge || badge.contains(top)) } : null,
              covering,
              forced: badge?.getAttribute(FORCED_ATTR) ?? null,
              slots,
              chain,
              markup: row.outerHTML.replace(/<svg[\s\S]*?<\/svg>/g, "<svg/>").replace(/XID=\d+/g, "XID=N").replace(/>[^<]{1,40}<\/a>/g, ">[name]</a>").replace(/ title="[^"]*"/g, "").slice(0, 4e3)
            };
          })
        };
        return JSON.stringify(report);
      } finally {
        host.style.visibility = hostWas;
      }
    }
    let lastChromeDataSignature = "";
    function chromeDataSignature() {
      const rows = [...rowViews.values()].map((view) => {
        const recent = view.recentSales.map((sale) => `${sale.saleId ?? ""}:${sale.timestamp}:${sale.price}:${sale.quality ?? ""}`).join(",");
        return `${view.itemId}:${view.sigKey}:${view.price ?? ""}:${Math.round(view.fair)}:${view.comps}:${view.evidence}:${view.estimateReason ?? ""}:${recent}`;
      }).sort().join("|");
      return `${scanState()}:${"ok"}:${catalogReady}:${valued}:${unavailable}:${candidates}:${rows}`;
    }
    function renderChromeIfDataChanged() {
      if (venue && !panelOpen) return;
      if (panelOpen && panelView === "settings") return;
      const next = chromeDataSignature();
      if (next === lastChromeDataSignature) return;
      const state = scanState();
      if (panelOpen && state === "checking" && lastRenderedState === "checking") {
        progressTick();
        return;
      }
      if (state === "checking" && !panelOpen && state === lastRenderedState) {
        const sinceLast = Date.now() - lastRenderAt;
        if (sinceLast < RENDER_THROTTLE_MS) {
          if (!pendingRenderTimer) {
            pendingRenderTimer = setTimeout(() => {
              pendingRenderTimer = null;
              if (!stopped) renderChrome();
            }, RENDER_THROTTLE_MS - sinceLast);
          }
          return;
        }
      }
      renderChrome();
    }
    function renderChrome() {
      if (stopped) return;
      if (venue && !panelOpen) {
        chromeMount.textContent = "";
        panelEntered = false;
        return;
      }
      if (pendingRenderTimer) {
        clearTimeout(pendingRenderTimer);
        pendingRenderTimer = null;
      }
      lastRenderAt = Date.now();
      lastRenderedState = scanState();
      syncScanClock();
      ensureProgressTimer();
      lastChromeDataSignature = chromeDataSignature();
      const prevScroll = shadow.querySelector(".panel-body")?.scrollTop ?? 0;
      drawerToggles.clear();
      chromeMount.textContent = "";
      if (!panelOpen) {
        panelEntered = false;
        const state = scanState();
        const tab = document.createElement("button");
        tab.type = "button";
        tab.className = "tab";
        tab.title = `${scanStatusLabel(state)}. Open ${PRODUCT_NAME}`;
        tab.setAttribute("aria-label", `${scanStatusLabel(state)}. Open ${PRODUCT_NAME}`);
        const tabMark = document.createElement("span");
        tabMark.className = "brand-mark";
        tabMark.innerHTML = cortexMarkSvg(15);
        tab.append(
          statusDot(state),
          tabMark,
          text("span", "cx-arrow", "\u2039"),
          text("span", "cx-name", "CORTEX")
        );
        if (candidates > 0) tab.append(text("span", "cx-count", `${checkedCount()}/${candidates}`));
        tab.addEventListener("click", () => {
          panelOpen = true;
          renderChrome();
        });
        makeDraggable(tab, tab, (pos) => {
          prefs.tabPos = pos;
          savePrefs(prefs);
        }, () => prefs.panelMode === "undocked");
        if (prefs.panelMode === "undocked" && prefs.tabPos) {
          applyFloatPos(tab, prefs.tabPos);
          requestAnimationFrame(() => {
            if (tab.isConnected && prefs.panelMode === "undocked" && prefs.tabPos) applyFloatPos(tab, prefs.tabPos);
          });
        }
        if (!prefs.tabVisible) tab.style.display = "none";
        chromeMount.appendChild(tab);
        return;
      }
      const panelEl = renderPanel();
      if (!panelEntered) {
        panelEl.classList.add("cx-enter");
        panelEntered = true;
      }
      chromeMount.appendChild(panelEl);
      const body = shadow.querySelector(".panel-body");
      if (body && prevScroll > 0) body.scrollTop = prevScroll;
      if (focusCardEl) {
        const target = focusCardEl;
        const resume = focusResumeMs;
        requestAnimationFrame(() => flashHighlight(target, resume));
        focusCardEl = null;
        focusResumeMs = 0;
        pendingFocusRow = null;
      }
    }
    let scheduledAt = 0;
    function schedule(delay = 300) {
      if (stopped) return;
      if (renderTimer && Date.now() - scheduledAt > PASS_MAX_WAIT_MS) return;
      if (renderTimer) clearTimeout(renderTimer);
      else scheduledAt = Date.now();
      renderTimer = setTimeout(() => {
        renderTimer = null;
        if (!catalogReady && catalogRequest) prefetchLake();
        if (catalogReady && lakeTargets().targets.length > 0) {
          lakePending = true;
          annotateAll();
          void tryLakeBatch().catch(() => {
          }).finally(() => {
            lakePending = false;
            if (stopped) return;
            annotateAll();
            scheduleFollowUp();
          });
        } else {
          annotateAll();
          if (Date.now() - lastInteractionAt < INTERACTION_GRACE_MS) {
            scheduleFollowUp();
          }
        }
      }, delay);
    }
    let followUpTimer = null;
    let followUpStep = 0;
    function scheduleFollowUp() {
      if (stopped) return;
      followUpStep = 0;
      runFollowUp();
    }
    function runFollowUp() {
      if (stopped || followUpStep >= 3) return;
      const delays = [500, 1e3, 2e3];
      const delay = delays[followUpStep] ?? 2e3;
      if (followUpTimer) clearTimeout(followUpTimer);
      followUpTimer = setTimeout(() => {
        followUpTimer = null;
        if (stopped) return;
        followUpStep++;
        const { targets } = lakeTargets();
        if (targets.length > 0) {
          lakePending = true;
          annotateAll();
          void tryLakeBatch().catch(() => {
          }).finally(() => {
            lakePending = false;
            if (!stopped) {
              annotateAll();
              runFollowUp();
            }
          });
        } else {
          annotateAll();
        }
      }, delay);
    }
    function pairKey(itemId, bonusId) {
      return `${itemId}:${bonusId ?? "?"}`;
    }
    function lakeTargets(plan) {
      const byItem = /* @__PURE__ */ new Map();
      const covered = /* @__PURE__ */ new Set();
      let allResolved = true;
      pageRows().forEach((row) => {
        if (!rowIsVisible(row)) return;
        const titleEl = rowTitleEl(row);
        if (!titleEl) return;
        const bonuses = rowBonuses(row, !plan);
        if (bonuses.length === 0) return;
        const weaponId = plan ? plannedRowItemId(row, titleEl, plan) : resolveRowWeapon(row, titleEl)?.id ?? null;
        if (weaponId == null) return;
        const weapon = { id: weaponId };
        for (const b of bonuses) {
          const ids = bonusIdsByTitle(b.name);
          if (ids.length === 0) allResolved = false;
          const key = pairKey(weapon.id, ids[0] ?? null);
          if (lakeAttempted.has(key)) {
            covered.add(weapon.id);
            continue;
          }
          let target = byItem.get(weapon.id);
          if (!target) {
            target = { itemId: weapon.id, perkIds: [], pairs: [] };
            byItem.set(weapon.id, target);
          }
          if (!target.pairs.includes(key)) target.pairs.push(key);
          for (const id of ids) if (!target.perkIds.includes(id)) target.perkIds.push(id);
        }
      });
      if (!plan) {
        for (const id of covered) if (!byItem.has(id)) lakeItemIds.add(id);
      }
      return { targets: [...byItem.values()], allResolved };
    }
    async function tryLakeBatch() {
      if (stopped || !catalogReady || !pageIsActive()) return;
      if (typeof location === "undefined" || !location.hostname?.includes("torn.com")) return;
      const { targets, allResolved } = lakeTargets();
      if (targets.length === 0) {
        await tryInstanceHistory();
        return;
      }
      for (const target of targets) {
        for (const key of target.pairs) {
          lakeAttempted.add(key);
          lakeInFlight.add(key);
        }
        lakeAttemptedItems.add(target.itemId);
      }
      const uidPass = tryInstanceHistory("uid");
      let failed = false;
      let merged = false;
      await forEachConcurrent(chunkTargets(targets), LAKE_MAX_CONCURRENT, async (chunk) => {
        const ok = await requestLakeChunk(chunk, allResolved);
        merged = merged || ok;
        for (const target of chunk) {
          for (const key of target.pairs) lakeInFlight.delete(key);
          if (ok) continue;
          for (const key of target.pairs) lakeAttempted.delete(key);
          lakeAttemptedItems.delete(target.itemId);
        }
        failed = failed || !ok;
        if (stopped) return;
        if (ok && targets.length > LAKE_MAX_ITEMS_PER_REQUEST) annotateAll();
      });
      if (stopped) return;
      if (merged) schedulePersist();
      if (failed) scheduleLakeRetry();
      await uidPass;
      await tryInstanceHistory("fp");
    }
    async function forEachConcurrent(items, limit, fn) {
      let next = 0;
      const lane = async () => {
        while (next < items.length) {
          const item = items[next++];
          try {
            await fn(item);
          } catch {
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
    }
    async function tryInstanceHistory(scope = "all") {
      if (stopped || !catalogReady || !pageIsActive()) return;
      if (typeof location === "undefined" || !location.hostname?.includes("torn.com")) return;
      if (venue) {
        if (scope === "fp") return;
        scope = "uid";
      }
      const wantedUids = [];
      const wanted = [];
      pageRows().forEach((row) => {
        if (!rowIsVisible(row)) return;
        const titleEl = rowTitleEl(row);
        if (!titleEl) return;
        if (venue && rowBonuses(row, false).length === 0) return;
        const identity = rowIdentity(row, titleEl);
        if (!identity) return;
        if (venue && (identity.statedTier || identity.uid == null)) return;
        const weapon = identity.weapon;
        if (identity.uid != null) {
          const key = String(identity.uid);
          if (scope === "fp" || instanceInFlight.has(key)) return;
          if (!instanceHistory.has(key) && !wantedUids.includes(key)) wantedUids.push(key);
          return;
        }
        if (scope === "uid") return;
        const fp = instanceFingerprint(
          weapon.id,
          resolveRowRarity(weapon.id, identity.bonuses, row, valueCache.get(weapon.id)?.sales ?? [], identity.statedTier).rarity,
          identity.quality,
          identity.bonuses.map((b) => ({ id: perkIdForRow(weapon.id, b.name), value: b.percent }))
        );
        if (fp && !instanceInFlight.has(fp) && !instanceHistory.has(fp) && !wanted.includes(fp)) wanted.push(fp);
      });
      if (venue) {
        wantedUids.splice(INSTANCE_BATCH_SIZE * VENUE_INSTANCE_BATCHES);
      }
      if (wanted.length === 0 && wantedUids.length === 0) return;
      const batches = [];
      for (let i = 0; i < wantedUids.length; i += INSTANCE_BATCH_SIZE) batches.push({ kind: "uid", keys: wantedUids.slice(i, i + INSTANCE_BATCH_SIZE) });
      for (let i = 0; i < wanted.length; i += INSTANCE_BATCH_SIZE) batches.push({ kind: "fp", keys: wanted.slice(i, i + INSTANCE_BATCH_SIZE) });
      let answered = false;
      await forEachConcurrent(batches, LAKE_MAX_CONCURRENT, async ({ kind, keys }) => {
        for (const key of keys) instanceInFlight.add(key);
        try {
          const parsed = await lakeGet(instancePath(kind, keys));
          if (stopped || !parsed || !Array.isArray(parsed.instances)) return;
          answered = true;
          if (kind === "uid") recordUidInstances(parsed.instances);
          else recordFpInstances(parsed.instances);
        } finally {
          for (const key of keys) instanceInFlight.delete(key);
        }
      });
      if (!stopped && answered) annotateAll();
    }
    function recordUidInstances(instances) {
      for (const inst of instances) {
        if (!inst || typeof inst.key !== "string") continue;
        const sales = (inst.matched && Array.isArray(inst.sales) ? inst.sales : []).filter((s) => Number.isFinite(s?.ts) && Number.isFinite(s?.price) && s.price > 0).sort((a, b) => b.ts - a.ts);
        instanceHistory.set(inst.key, inst.matched === true && sales.length > 0 ? { sales } : null);
        if (typeof inst.quality === "number" && Number.isFinite(inst.quality) && inst.quality > 0) {
          instanceQuality.set(inst.key, inst.quality);
        }
        if (typeof inst.rarity === "string" && RARITY_TIERS.includes(inst.rarity)) {
          instanceRarity.set(inst.key, inst.rarity);
        }
      }
    }
    function recordFpInstances(instances) {
      for (const inst of instances) {
        if (!inst || typeof inst.key !== "string") continue;
        const sales = (inst.matched && Array.isArray(inst.sales) ? inst.sales : []).filter((s) => Number.isFinite(s?.ts) && Number.isFinite(s?.price) && s.price > 0).sort((a, b) => b.ts - a.ts);
        instanceHistory.set(inst.key, inst.matched === true && sales.length > 0 ? { sales } : null);
      }
    }
    function batchPath(chunk, allResolved) {
      const itemIds = chunk.map((t) => t.itemId);
      const perkIds = [...new Set(chunk.flatMap((t) => t.perkIds))];
      const perkParam = perkIds.length > 0 ? `&perks=${perkIds.join(",")}${allResolved ? "&scopeSales=1" : ""}` : "";
      return `${LAKE_BATCH_PATH}?items=${itemIds.join(",")}&months=24&perCohort=12${perkParam}`;
    }
    function instancePath(kind, keys) {
      const query = kind === "uid" ? `uids=${keys.join(",")}` : `fp=${keys.map(encodeURIComponent).join(",")}`;
      return `${LAKE_INSTANCE_PATH}?${query}`;
    }
    const earlyLake = /* @__PURE__ */ new Map();
    const EARLY_LAKE_ROUNDS = 2;
    let earlyLakeRounds = 0;
    function lakeGet(path) {
      const early = earlyLake.get(path);
      if (early) {
        earlyLake.delete(path);
        return early;
      }
      return crossOriginGet(`${LAKE_BASE}${path}`, LAKE_TIMEOUT_MS);
    }
    function prefetchLake() {
      if (stopped || catalogReady || earlyLakeRounds >= EARLY_LAKE_ROUNDS || !pageIsActive()) return;
      if (typeof location === "undefined" || !location.hostname?.includes("torn.com")) return;
      const plan = provisionalCatalogIndex();
      const paths = [];
      const { targets, allResolved } = lakeTargets(plan);
      for (const chunk of chunkTargets(targets).slice(0, LAKE_MAX_CONCURRENT)) paths.push(batchPath(chunk, allResolved));
      const uids = [];
      if (!venue) document.querySelectorAll(AUCTION_ROW_SEL).forEach((row) => {
        if (!rowIsVisible(row)) return;
        const titleEl = row.querySelector(TITLE_SEL);
        if (!titleEl) return;
        const prev = identityByRow.get(row);
        if (plannedRowItemId(row, titleEl, plan) == null && !prev) return;
        const uid = rowItemUid(row) ?? prev?.uid ?? null;
        if (uid == null) return;
        const key = String(uid);
        if (!instanceHistory.has(key) && !instanceInFlight.has(key) && !uids.includes(key)) uids.push(key);
      });
      for (let i = 0, n = 0; i < uids.length && n < LAKE_MAX_CONCURRENT; i += INSTANCE_BATCH_SIZE, n++) {
        paths.push(instancePath("uid", uids.slice(i, i + INSTANCE_BATCH_SIZE)));
      }
      let sent = false;
      for (const path of paths) {
        if (earlyLake.has(path)) continue;
        earlyLake.set(path, crossOriginGet(`${LAKE_BASE}${path}`, LAKE_TIMEOUT_MS));
        sent = true;
      }
      if (sent) earlyLakeRounds++;
    }
    function chunkTargets(targets) {
      const chunks = [];
      let current = [];
      let perks = /* @__PURE__ */ new Set();
      for (const target of targets) {
        const wouldBe = /* @__PURE__ */ new Set([...perks, ...target.perkIds]);
        const full = current.length >= LAKE_MAX_ITEMS_PER_REQUEST || current.length > 0 && wouldBe.size > LAKE_MAX_PERKS_PER_REQUEST;
        if (full) {
          chunks.push(current);
          current = [];
          perks = /* @__PURE__ */ new Set();
        }
        current.push(target);
        for (const id of target.perkIds) perks.add(id);
      }
      if (current.length > 0) chunks.push(current);
      return chunks;
    }
    function scheduleLakeRetry() {
      if (stopped || lakeRetryBudget <= 0 || lakeRetryTimer) return;
      lakeRetryBudget--;
      lakeRetryTimer = setTimeout(() => {
        lakeRetryTimer = null;
        if (!stopped) schedule(0);
      }, LAKE_RETRY_DELAY_MS);
    }
    async function requestLakeChunk(chunk, allResolved) {
      const itemIds = chunk.map((t) => t.itemId);
      const lakeStart = Date.now();
      const transport = pdaBridge() ? "pda" : gmRequest() ? "gm" : "fetch";
      try {
        const parsed = await lakeGet(batchPath(chunk, allResolved));
        const ms = Date.now() - lakeStart;
        if (!parsed || !Array.isArray(parsed.sales)) {
          lakeDiag = `${transport} failed ${ms}ms (${itemIds.length} items)`;
          return false;
        }
        const data = parsed;
        const itemMeta = parsed?.itemMeta ?? {};
        const perkTitles = parsed?.perkTitles ?? {};
        const cohorts = parsed?.cohorts;
        if (Array.isArray(cohorts)) {
          for (const c of cohorts) {
            if (!c.rarity || !Array.isArray(c.priceByValue)) continue;
            const key = `${c.itemId}:${c.bonusId}:${c.rarity.toLowerCase()}`;
            cohortSurfaces.delete(key);
            cohortSurfaces.set(key, c);
            lakeItemIds.add(c.itemId);
          }
        }
        const lakeBridges = parsed?.bridges;
        if (Array.isArray(lakeBridges)) {
          for (const b of lakeBridges) {
            if (!Number.isFinite(b.itemId) || !Number.isFinite(b.bonusId)) continue;
            if (!(b.fromMedian > 0) || !Number.isFinite(b.fromComps)) continue;
            if (typeof b.from !== "string" || typeof b.to !== "string") continue;
            bridgeRatios.set(bridgeKey(b.itemId, b.bonusId, b.from, b.to), b);
          }
        }
        const lakeTierMedians = parsed?.tierMedians;
        if (Array.isArray(lakeTierMedians)) {
          for (const t of lakeTierMedians) {
            if (!Number.isFinite(t.itemId) || !Number.isFinite(t.bonusId) || typeof t.rarity !== "string") continue;
            if (!(t.median > 0) || !Number.isFinite(t.sales)) continue;
            tierMedians.set(`${t.itemId}:${t.bonusId}:${t.rarity.toLowerCase()}`, t);
          }
        }
        if (stopped || data.sales.length === 0) {
          lakeDiag = `${transport} empty ${ms}ms (${itemIds.length} items)`;
          return !stopped;
        }
        lakeDiag = `${transport} ${data.sales.length} sales ${ms}ms`;
        const byItem = /* @__PURE__ */ new Map();
        for (const ls of data.sales) {
          if (!Number.isFinite(ls.itemId) || !Number.isFinite(ls.price) || ls.price <= 0) continue;
          if (!Number.isFinite(ls.timestamp)) continue;
          const meta = itemMeta[String(ls.itemId)];
          const sale = {
            saleId: ls.id ?? null,
            price: ls.price,
            timestamp: ls.timestamp,
            quality: Number.isFinite(ls.quality) ? ls.quality : null,
            damage: null,
            accuracy: null,
            armor: null,
            sellerId: Number.isFinite(ls.sellerId) ? ls.sellerId : null,
            buyerId: Number.isFinite(ls.buyerId) ? ls.buyerId : null,
            sellerName: ls.sellerName ?? null,
            buyerName: ls.buyerName ?? null,
            rarity: ls.rarity ?? null,
            bonuses: (ls.bonuses ?? []).map((b) => ({ id: b.id, title: b.title ?? perkTitles[String(b.id)] ?? "", value: b.value })),
            uid: null,
            itemId: ls.itemId,
            name: ls.name ?? meta?.name ?? null,
            type: ls.type ?? meta?.type ?? "Weapon",
            subType: ls.subType ?? meta?.subType ?? null
          };
          const arr = byItem.get(ls.itemId);
          if (arr) arr.push(sale);
          else byItem.set(ls.itemId, [sale]);
        }
        const now = Date.now();
        const limits = dbLimits();
        for (const [itemId, sales] of byItem) {
          if (sales.length === 0) continue;
          const existingJob = jobs.get(itemId);
          const merged = existingJob ? mergeSales(existingJob.sales, sales, now, limits.windowMs, limits.maxSalesPerItem) : sales;
          const oldest = merged.reduce((min, s) => s.timestamp < min ? s.timestamp : min, merged[0].timestamp);
          jobs.set(itemId, {
            itemId,
            sales: merged,
            seen: new Set(merged.filter((s) => s.saleId != null).map((s) => s.saleId)),
            to: oldest,
            pagesPulled: existingJob ? existingJob.pagesPulled : 1,
            requestsThisRun: 0,
            exhausted: existingJob ? existingJob.exhausted : false,
            completedAt: now,
            category: catalogById.get(itemId)?.category ?? null
          });
          lakeItemIds.add(itemId);
          rebuildValue(itemId, now);
        }
        return true;
      } catch (e) {
        lakeDiag = `${transport} error ${Date.now() - lakeStart}ms: ${e instanceof Error ? e.message.slice(0, 40) : "unknown"}`;
        return false;
      }
    }
    let catalogRequest = null;
    async function boot() {
      if (stopped) return;
      if (!catalogReady && !catalogRequest && pageIsActive()) {
        catalogRequest = loadCatalog();
        catalogRequest.catch(() => {
        });
        prefetchLake();
      }
      await ensureRestored();
      if (stopped) return;
      renderChrome();
      if (catalogReady || catalogLoading || !pageIsActive()) return;
      catalogLoading = true;
      catalogFailed = false;
      renderChromeIfDataChanged();
      try {
        catalog = await (catalogRequest ?? loadCatalog());
        if (stopped) return;
        catalogReady = catalog.length > 0;
        catalogFailed = !catalogReady;
        catalogById.clear();
        for (const entry of catalog) catalogById.set(entry.id, entry);
      } catch {
        if (!stopped) {
          catalogReady = false;
          catalogFailed = true;
        }
      } finally {
        catalogLoading = false;
        catalogRequest = null;
      }
      if (stopped) return;
      if (catalogReady) {
        lakePending = true;
        annotateAll();
        try {
          await tryLakeBatch();
        } catch {
        }
        earlyLake.clear();
        lakePending = false;
        if (stopped) return;
        annotateAll();
      } else {
        earlyLake.clear();
        earlyLakeRounds = 0;
        renderChromeIfDataChanged();
      }
    }
    let catalogRefreshTried = false;
    function refreshCatalogForUnmatched() {
      if (catalogRefreshTried || !catalogReady || !catalogFromCache || stopped) return;
      catalogRefreshTried = true;
      void loadCatalog(true).then((fresh) => {
        if (stopped) return;
        const added = fresh.filter((e) => !catalogById.has(e.id));
        if (added.length === 0 && catalogPerksAdded === 0) return;
        for (const entry of added) catalogById.set(entry.id, entry);
        if (added.length > 0) catalog = sortForMatch([...catalog, ...added]);
        schedule(0);
      }).catch(() => {
      });
    }
    function rowHasUnknownPerk(row) {
      if (!venue) return false;
      return venue.perks(row).some((p) => !NOT_A_PERK.test(p.name) && bonusIdsByTitle(p.name).length === 0);
    }
    function onPageActive() {
      if (stopped || !pageIsActive()) return;
      if (catalogReady) {
        annotateAll();
        return;
      }
      if (!catalogLoading) void boot();
    }
    function teardown() {
      if (stopped) return;
      stopped = true;
      observer?.disconnect();
      observer = null;
      if (renderTimer) clearTimeout(renderTimer);
      renderTimer = null;
      if (pendingRenderTimer) clearTimeout(pendingRenderTimer);
      pendingRenderTimer = null;
      if (lakeRetryTimer) clearTimeout(lakeRetryTimer);
      lakeRetryTimer = null;
      if (followUpTimer) clearTimeout(followUpTimer);
      followUpTimer = null;
      stopProgressTimer();
      void flushSalesDb();
      queue.clear();
      document.removeEventListener("visibilitychange", onPageActive);
      document.removeEventListener("visibilitychange", onVisibilityPersist);
      document.removeEventListener("click", onPageInteract, true);
      window.removeEventListener("focus", onPageActive);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("resize", onViewportResize);
      window.removeEventListener("orientationchange", onViewportResize);
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = null;
      document.removeEventListener(OWNER_EVENT, onNewOwner);
      document.querySelectorAll(`.${BADGE_CLASS}`).forEach((node) => node.remove());
      document.querySelectorAll(`[${BADGE_ATTR}]`).forEach((node) => node.removeAttribute(BADGE_ATTR));
      document.querySelectorAll(`.${POSITIONED_CLASS}`).forEach((node) => node.classList.remove(POSITIONED_CLASS));
      document.querySelectorAll(".cx-anchor").forEach((node) => node.remove());
      document.querySelectorAll(`[${WHY_ATTR}]`).forEach((node) => node.removeAttribute(WHY_ATTR));
      if (venueVerifyTimer) clearInterval(venueVerifyTimer);
      venueVerifyTimer = null;
      document.documentElement?.classList.remove("cx-badge-sm", "cx-badge-lg", "cx-on-light");
      host.remove();
      document.getElementById(STYLE_ID)?.remove();
    }
    function onPageHide() {
      teardown();
    }
    let resizeTimer = null;
    let venueWidth = typeof window !== "undefined" ? window.innerWidth : 0;
    let venueVerifyTimer = null;
    function onViewportResize() {
      if (stopped) return;
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        resizeTimer = null;
        if (stopped) return;
        applyPrefs();
        scheduleSeat();
        if (venue && window.innerWidth !== venueWidth) {
          venueWidth = window.innerWidth;
          document.querySelectorAll(`[${BADGE_ATTR}]`).forEach((node) => node.removeAttribute(BADGE_ATTR));
          if (catalogReady) annotateAll();
        }
      }, 150);
    }
    function onPageInteract(event) {
      const target = event.target;
      if (target && target.nodeType === 1 && target.closest?.(`#${ROOT_ID}`)) return;
      lastInteractionAt = Date.now();
      schedule(350);
    }
    function onNewOwner(event) {
      const version = event.detail?.version;
      if (version && compareVersions(version, UI_VERSION) >= 0) teardown();
    }
    ensureFont();
    injectStyle();
    enforceSingleRoot();
    applyPrefs();
    observer = new MutationObserver((mutations) => {
      if (stopped) return;
      for (const m of mutations) {
        const t = m.target;
        if (t && t.nodeType === 1 && (t.closest?.(`.${BADGE_CLASS}`) || t.id === ROOT_ID)) continue;
        if (m.type === "attributes") {
          if (!t || t === document.body) continue;
          if (!(t.closest?.(VENUE_ITEMISH) || t.querySelector?.(VENUE_ITEMISH))) continue;
          if (m.attributeName === "class") {
            const strip = (v) => String(v ?? "").split(/\s+/).filter((c) => c && c !== POSITIONED_CLASS).sort().join(" ");
            if (strip(m.oldValue) === strip(t.getAttribute("class"))) continue;
          }
        }
        schedule(300);
        return;
      }
    });
    observer.observe(
      document.body,
      venue ? { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ["style", "class", "hidden", "aria-expanded", "aria-hidden"] } : { childList: true, subtree: true }
    );
    document.addEventListener("visibilitychange", onPageActive);
    document.addEventListener("visibilitychange", onVisibilityPersist);
    document.addEventListener(OWNER_EVENT, onNewOwner);
    document.addEventListener("click", onPageInteract, true);
    window.addEventListener("focus", onPageActive);
    window.addEventListener("pagehide", onPageHide, { once: true });
    window.addEventListener("resize", onViewportResize);
    window.addEventListener("orientationchange", onViewportResize);
    if (venue) {
      venueVerifyTimer = setInterval(() => {
        if (stopped || !catalogReady || !pageIsActive() || !hasLayout()) return;
        for (const b of document.querySelectorAll(`[${CX_OWNED_ATTR}="venue-value"]`)) {
          const row = b.closest(`[${BADGE_ATTR}]`);
          if (row && !venueLabelWhole(b, row, b.hasAttribute(FORCED_ATTR))) {
            schedule(0);
            return;
          }
        }
        for (const row of pageRows()) {
          const held = row.getAttribute(BADGE_ATTR);
          if (held && !held.includes(":nofit") && !row.querySelector(`.${BADGE_CLASS}`)) {
            schedule(0);
            return;
          }
        }
      }, VENUE_VERIFY_MS);
    }
    void boot();
  }
  var NAV_POLL_MS = 500;
  function unmountAuctionUi() {
    if (!document.querySelector(`#${ROOT_ID}`)) return;
    document.dispatchEvent(new CustomEvent(OWNER_EVENT, { detail: { version: UI_VERSION } }));
    document.querySelectorAll(`#${ROOT_ID}`).forEach((node) => node.remove());
    document.getElementById(STYLE_ID)?.remove();
  }
  function syncToLocation() {
    if (activeSurface()) main();
    else unmountAuctionUi();
  }
  var lastHref = location.href;
  function onNavigation() {
    if (location.href === lastHref) return;
    lastHref = location.href;
    syncToLocation();
  }
  var navTimer = null;
  function watchNavigation() {
    const w = window;
    if (w.__cxAuctionRouter && compareVersions(w.__cxAuctionRouter, UI_VERSION) >= 0) return;
    w.__cxAuctionRouter = UI_VERSION;
    window.addEventListener("popstate", onNavigation);
    window.addEventListener("hashchange", onNavigation);
    navTimer = setInterval(onNavigation, NAV_POLL_MS);
    window.addEventListener(
      "pagehide",
      () => {
        if (navTimer) clearInterval(navTimer);
        navTimer = null;
        w.__cxAuctionRouter = void 0;
      },
      { once: true }
    );
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      watchNavigation();
      syncToLocation();
    });
  } else {
    watchNavigation();
    syncToLocation();
  }
})();