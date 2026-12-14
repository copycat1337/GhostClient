// ==UserScript==
// @name         TornTools (userscript port)
// @namespace    torntools-userscript
// @version      1.0.0
// @description  Ported from TornTools extension (sidebar timers, item values, faction infobox, stocks, stats estimate, net worth)
// @author       port of TornTools by Gregor Kaljulaid - Mephiles[2087524]
// @match        https://*.torn.com/*
// @exclude      https://*.torn.com/logout.php*
// @exclude      https://*.torn.com/api.html*
// @exclude      https://*.torn.com/swagger.php*
// @exclude      https://*.torn.com/swagger/openapi.json*
// @exclude      https://*.torn.com/joblisting.php*
// @exclude      https://*.torn.com/*__cf_chl_tk*
// @exclude      https://wiki.torn.com/*
// @exclude      https://api.torn.com/*
// @exclude      https://api-playground.torn.com/*
// @exclude      https://editor.torn.com/*
// @exclude      https://captures.torn.com/*
// @run-at       document-start
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @connect      api.torn.com
// ==/UserScript==

(function () {
	"use strict";

	/* ============================================================
	 * CONSTANTS
	 * ============================================================ */

	const TO_MILLIS = { SECONDS: 1000, MINUTES: 60000, HOURS: 3600000, DAYS: 86400000 };

	const LINKS = {
		auction: "https://www.torn.com/amarket.php",
		bank: "https://www.torn.com/bank.php",
		bazaar: "https://www.torn.com/bazaar.php",
		bounties: "https://www.torn.com/bounties.php#!p=main",
		chain: "https://www.torn.com/factions.php?step=your#/war/chain",
		church: "https://www.torn.com/church.php",
		committee: "https://www.torn.com/committee.php",
		companies: "https://www.torn.com/companies.php",
		companyEmployees: "https://www.torn.com/companies.php#/option=employees",
		crimes: "https://www.torn.com/crimes.php",
		donator: "https://www.torn.com/donator.php",
		education: "https://www.torn.com/page.php?sid=education",
		events: "https://www.torn.com/events.php#/step=all",
		faction: "https://www.torn.com/factions.php",
		faction__ranked_war: "https://www.torn.com/factions.php?step=your&type=1#/war/rank",
		faction_oc: "https://www.torn.com/factions.php?step=your#/tab=crimes",
		gym: "https://www.torn.com/gym.php",
		home: "https://www.torn.com/index.php",
		homepage: "https://www.torn.com/index.php",
		hospital: "https://www.torn.com/hospitalview.php",
		itemmarket: "https://www.torn.com/page.php?sid=ItemMarket",
		items: "https://www.torn.com/item.php",
		jailview: "https://www.torn.com/jailview.php",
		jobs: "https://www.torn.com/companies.php",
		loan: "https://www.torn.com/loan.php",
		messages: "https://www.torn.com/messages.php",
		missions: "https://www.torn.com/page.php?sid=missions",
		organizedCrimes: "https://www.torn.com/factions.php?step=your#/tab=crimes",
		points: "https://www.torn.com/page.php?sid=points",
		pointsmarket: "https://www.torn.com/pmarket.php",
		properties: "https://www.torn.com/properties.php",
		raceway: "https://www.torn.com/page.php?sid=racing",
		stocks: "https://www.torn.com/page.php?sid=stocks",
		trade: "https://www.torn.com/trade.php",
		travelagency: "https://www.torn.com/page.php?sid=travel",
	};

	const RANK_TRIGGERS = {
		level: [2, 6, 11, 26, 31, 50, 71, 100],
		crimes: [100, 5000, 10000, 20000, 30000, 50000],
		networth: [5000000, 50000000, 500000000, 5000000000, 50000000000],
		stats: ["under 2k", "2k - 25k", "20k - 250k", "200k - 2.5m", "2m - 25m", "20m - 250m", "over 200m"],
	};

	const RANKS = {
		"Absolute beginner": 1, "Beginner": 2, "Inexperienced": 3, "Rookie": 4, "Novice": 5,
		"Below average": 6, "Average": 7, "Reasonable": 8, "Above average": 9, "Competent": 10,
		"Highly competent": 11, "Veteran": 12, "Distinguished": 13, "Highly distinguished": 14,
		"Professional": 15, "Star": 16, "Master": 17, "Outstanding": 18, "Celebrity": 19,
		"Supreme": 20, "Idolized": 21, "Champion": 22, "Heroic": 23, "Legendary": 24,
		"Elite": 25, "Invincible": 26,
	};

	const ITEM_TYPES = ["Alcohol","Artifact","Book","Booster","Candy","Car","Clothing","Collectible","Defensive","Drug","Energy Drink","Enhancer","Flower","Jewelry","Material","Medical","Melee","Other","Plushie","Primary","Secondary","Special","Supply Pack","Temporary","Tool"];

	const EVENT_CHANNELS = {
		ITEM_AMOUNT: "item-amount",
		ITEM_ITEMS_LOADED: "item-items-loaded",
		ITEM_SWITCH_TAB: "item-switch-tab",
		ITEM_EQUIPPED: "item-equipped",
		FACTION_INFO: "faction-info",
		FACTION_MAIN: "faction-main",
		FACTION_CRIMES: "faction-crimes",
		PROFILE_FETCHED: "profile-fetched",
		STATS_ESTIMATED: "stats-estimated",
		FEATURE_ENABLED: "feature-enabled",
		FEATURE_RELOADED: "feature-reloaded",
	};

	/* ============================================================
	 * LOGGER
	 * ============================================================ */

	const logger = {
		error: (...args) => console.error("[TornTools]", ...args),
		warn: (...args) => console.warn("[TornTools]", ...args),
		info: (...args) => console.log("[TornTools]", ...args),
		debug: (...args) => console.debug("[TornTools]", ...args),
	};

	/* ============================================================
	 * UTILITIES
	 * ============================================================ */

	function noop() {}
	function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

	function isIntNumber(number) {
		if (number === null) return false;
		if (number.match(/[a-zA-Z]/)) return false;
		const n = parseFloat(number);
		return !Number.isNaN(n) && Number.isFinite(n) && n % 1 === 0;
	}

	function getCookie(cname) {
		const name = `${cname}=`;
		for (let cookie of decodeURIComponent(document.cookie).split(";")) {
			cookie = cookie.trimStart();
			if (cookie.includes(name)) return cookie.slice(name.length);
		}
		return "";
	}

	function usingFirefox() { return navigator.userAgent.includes("Firefox"); }

	function arraysEquals(a1, a2) {
		if (a1.length !== a2.length) return false;
		for (let i = 0; i < a1.length; i++) if (!valueEquals(a1[i], a2[i])) return false;
		return true;
	}
	function objectsEquals(o1, o2) {
		if (Object.is(o1, o2)) return true;
		const e1 = new Map(Object.entries(o1)), e2 = new Map(Object.entries(o2));
		if (e1.size !== e2.size) return false;
		for (const [p, x1] of e1) {
			const x2 = e2.get(p);
			if (x2 === undefined && !e2.has(p)) return false;
			if (!valueEquals(x1, x2)) return false;
		}
		return true;
	}
	function valueEquals(x1, x2) {
		if (typeof x1 !== typeof x2) return false;
		if (Array.isArray(x1) && Array.isArray(x2)) return arraysEquals(x1, x2);
		else if (typeof x1 === "object" && typeof x2 === "object" && x1 !== null && x2 !== null) return objectsEquals(x1, x2);
		else return x1 === x2;
	}

	function pushUniqueById(list, entry) { if (list.some((e) => e.id === entry.id)) return; list.push(entry); }
	function dedupeById(list) { const ids = new Set(); return list.filter((e) => { if (ids.has(e.id)) return false; ids.add(e.id); return true; }); }
	function isTabFocused() { return document.hasFocus(); }

	function toNumericVersion(version) {
		return parseInt(version.split(".").map((p) => p.padStart(3, "0")).join("").padEnd(9, "9"));
	}

	/* ============================================================
	 * DOM — elementBuilder / find / require
	 * ============================================================ */

	function elementBuilder(options) {
		if (typeof options === "string") return document.createElement(options);
		if (typeof options !== "object") throw new Error("Invalid options provided to elementBuilder.");
		const opt = {
			id: undefined, class: undefined, text: undefined, html: undefined, value: undefined, href: undefined,
			children: [], attributes: {}, events: {}, style: {}, dataset: {}, ...options,
		};
		const el = document.createElement(opt.type);
		if (opt.id) el.id = opt.id;
		if (opt.class) el.className = Array.isArray(opt.class) ? opt.class.filter(Boolean).join(" ") : opt.class.trim();
		if (opt.text !== undefined) el.textContent = opt.text.toString();
		if (opt.html) el.innerHTML = opt.html;
		if (opt.value && "value" in el) el.value = typeof opt.value === "function" ? opt.value() : opt.value;
		if (opt.href && "href" in el) el.href = opt.href;
		for (const child of opt.children?.filter(Boolean) || []) {
			if (typeof child === "string") el.appendChild(document.createTextNode(child));
			else el.appendChild(child);
		}
		if (opt.attributes) {
			let attrs = opt.attributes;
			if (typeof attrs === "function") attrs = attrs();
			for (const attr in attrs) el.setAttribute(attr, attrs[attr].toString());
		}
		Object.entries(opt.events || {}).filter(Boolean).forEach(([event, handler]) => el.addEventListener(event, handler));
		Object.entries(opt.style || {}).forEach(([key, value]) =>
			el.style.setProperty(key.replaceAll(/[A-Z]/g, (l) => `-${l.toLowerCase()}`), value)
		);
		Object.entries(opt.dataset || {}).forEach(([key, value]) => {
			if (typeof value === "object") el.dataset[key] = JSON.stringify(value);
			else el.dataset[key] = value.toString();
		});
		return el;
	}

	function findAllElements(selector, parent = document) {
		return Array.from(parent.querySelectorAll(selector));
	}

	function findElement(selector, parentOrOptional = document, optionalParameter = false) {
		const parent = typeof parentOrOptional === "boolean" ? document : parentOrOptional;
		const optional = typeof parentOrOptional === "boolean" ? parentOrOptional : optionalParameter;
		const element = parent.querySelector(selector);
		if (!element && !optional) throw new Error(`No element found for selector ${selector}`);
		return element;
	}

	function findElementWithText(tag, text, optional = false) {
		const node = document.evaluate(`//${tag}[contains(text(), '${text}')]`, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
		if (!node) {
			if (!optional) throw new Error(`No element found for //${tag}[contains(text(), '${text}')]`);
			return null;
		}
		return node;
	}

	function findParent(element, partialOptions = {}) {
		if (!element) return null;
		const options = { tag: undefined, class: undefined, partialClass: undefined, id: undefined, hasAttribute: undefined, maxAttempts: -1, currentAttempt: 1, ...partialOptions };
		if (!element?.parentElement) return undefined;
		if (options.maxAttempts !== -1 && options.currentAttempt > options.maxAttempts) return null;
		const p = element.parentElement;
		if (options.tag && p.tagName === options.tag) return p;
		if (options.id && p.id === options.id) return p;
		if (options.class) {
			if ((Array.isArray(options.class) && options.class.some((c) => p.classList.contains(c))) ||
				(!Array.isArray(options.class) && p.classList.contains(options.class))) return p;
		}
		if (options.partialClass && Array.from(p.classList).some((c) => c.startsWith(options.partialClass))) return p;
		if (options.hasAttribute && p.getAttribute(options.hasAttribute) !== null) return p;
		return findParent(p, { ...options, currentAttempt: options.currentAttempt + 1 });
	}

	// --- requireElement / requireCondition (MutationObserver-based) ---
	const observerRegistry = new Map();

	function getOrCreateObserverEntry(parent) {
		const existing = observerRegistry.get(parent);
		if (existing) return existing;
		const observer = new MutationObserver(() => {
			const entry = observerRegistry.get(parent);
			if (!entry) return;
			entry.listeners.forEach((listener) => checkListener(listener, entry));
		});
		const entry = { parent, observer, listeners: new Set() };
		observerRegistry.set(parent, entry);
		observer.observe(parent, { childList: true, subtree: true });
		return entry;
	}

	function checkListener(listener, entry) {
		const element = findElement(listener.selector, listener.parent, true);
		const matched = listener.invert ? !element : !!element;
		if (!matched) return false;
		if (listener.timeoutId) clearTimeout(listener.timeoutId);
		entry.listeners.delete(listener);
		listener.resolve(listener.invert ? true : element);
		if (entry.listeners.size === 0) {
			entry.observer.disconnect();
			observerRegistry.delete(entry.parent);
		}
		return true;
	}

	function requireCondition(condition, partialOptions = {}) {
		const options = { delay: 50, maxCycles: 100, ...partialOptions };
		return new Promise((resolve, reject) => {
			if (checkCondition()) return;
			let counter = 0;
			const checker = setInterval(() => {
				if (checkCounter(counter++) || checkCondition()) clearInterval(checker);
			}, options.delay);
			function checkCondition() {
				const response = condition();
				if (!response) return false;
				if (typeof response === "boolean") { if (response) resolve(response); else reject(); }
				else if (typeof response === "object") { if ("success" in response) { if (response.success) resolve(response.value); else reject(response.value); } else resolve(response); }
				return true;
			}
			function checkCounter(count) {
				if (options.maxCycles <= 0) return false;
				if (count > options.maxCycles) { reject(new Error("Maximum cycles reached.")); return true; }
				return false;
			}
		});
	}

	function requireElement(selector, attributes = {}) {
		const options = { invert: false, parent: document, timeout: TO_MILLIS.SECONDS * 5, ...attributes };
		const error = new Error(`Element with selector ${selector} was expected to ${options.invert ? "disappear" : "appear"} but didn't.`);
		return new Promise((resolve, reject) => {
			const element = findElement(selector, options.parent, true);
			if (options.invert && !element) { resolve(true); return; }
			if (!options.invert && element) { resolve(element); return; }
			const timeoutId = options.timeout > 0 ? window.setTimeout(() => {
				const entry = observerRegistry.get(options.parent);
				if (entry) { entry.listeners.delete(listener); if (entry.listeners.size === 0) { entry.observer.disconnect(); observerRegistry.delete(options.parent); } }
				reject(error);
			}, options.timeout) : null;
			const listener = { selector, invert: options.invert, parent: options.parent, resolve, reject, timeoutId };
			getOrCreateObserverEntry(options.parent).listeners.add(listener);
		});
	}

	function requireElementOptionally(selector, attributes) { return requireElement(selector, attributes).catch(() => null); }

	function requireDOMContentLoaded() {
		return new Promise((resolve) => {
			if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => resolve(), { once: true });
			else resolve();
		});
	}
	function requireDOMInteractive() {
		return new Promise((resolve) => {
			if (document.readyState === "loading") document.addEventListener("readystatechange", () => resolve(), { once: true });
			else resolve();
		});
	}

	function requireSidebar() { return requireElement("#sidebar"); }
	function requireContent() { return requireElement(".content-wrapper"); }
	function requireItemsLoaded() { return requireElement(".items-cont[aria-expanded=true] > li > .title-wrap"); }

	/* ============================================================
	 * DEVICE / PAGE / STATE
	 * ============================================================ */

	let mobile, tablet, hasSidebar, tabletHorizontal, tabletVertical;
	async function checkDevice() {
		await requireDOMInteractive();
		const w = window.innerWidth;
		mobile = w <= 600;
		tablet = w <= 1000 && w >= 600;
		hasSidebar = w > 1000;
		tabletHorizontal = tablet && w >= 784;
		tabletVertical = tablet && !tabletHorizontal;
		return { mobile, tablet, tabletHorizontal, tabletVertical, hasSidebar };
	}

	function getSearchParameters(input) {
		if (!input) input = location.href;
		try { return new URL(input).searchParams; } catch { return new URL(location.href).searchParams; }
	}
	function getHashParameters(hash) {
		if (!hash) hash = location.hash;
		if (hash.startsWith("#/") || hash.startsWith("#!")) hash = hash.slice(2);
		else if (hash.startsWith("#") || hash.startsWith("/")) hash = hash.slice(1);
		if (!hash.startsWith("!")) hash = `?${hash}`;
		return new URLSearchParams(hash);
	}

	function getPage() {
		let page = location.pathname.slice(1);
		if (page.endsWith(".php")) page = page.slice(0, -4);
		else if (page.endsWith(".html")) page = page.slice(0, -3);
		switch (page) {
			case "index": {
				const _page = getSearchParameters().get("page");
				if (_page === "hunting") page = "hunting";
				else if (_page === "people") page = "abroad-people";
				else if (_page === "rehab") page = "rehab";
				else page = "home";
				break;
			}
			case "page": {
				const sid = getSearchParameters().get("sid")?.toLowerCase();
				if (sid === "list") page = getSearchParameters().get("type") ?? page;
				else if (sid === "crimes") page = "crimes-v2";
				else if (sid === "holdemfull") page = "poker-fullscreen";
				else if (sid) page = sid;
				break;
			}
			case "properties": {
				const step = getSearchParameters().get("step")?.toLowerCase();
				if (step === "rentalmarket") page = "properties-rentalmarket";
				else if (step === "sellingmarket") page = "properties-sellingmarket";
				break;
			}
			case "hospitalview": page = "hospital"; break;
			case "jailview": page = "jail"; break;
			case "pmarket": page = "points-market"; break;
			case "amarket": page = "auction"; break;
			case "crimes": page = "crimes-v1"; break;
			case "shops": if (getSearchParameters().get("step")?.toLowerCase() === "pawnshop") page = "pawnshop"; break;
			case "war": {
				const step = getSearchParameters().get("step")?.toLowerCase();
				if (step && ["chainreport", "raidreport", "rankreport", "warreport"].includes(step)) page = step;
				break;
			}
		}
		return page;
	}

	function isPageWithSidebar() { return !["attack", "poker-fullscreen", "pc"].includes(getPage()); }
	function isFlying() { return document.body?.dataset.traveling === "true"; }
	function isAbroad() { return !isFlying() && document.body?.dataset.abroad === "true"; }
	function isInCountry(country) { return isAbroad() && document.body.dataset.country === country; }
	function isCaptcha() { return !!findElement(".captcha", true); }

	function getPageStatus() {
		const infoMessage = findElement(".content-wrapper .info-msg-cont", true);
		if (infoMessage?.classList.contains("red")) {
			const message = infoMessage.textContent;
			if (message.includes("items in your inventory")) return { access: true };
			else if (findParent(infoMessage, { class: "no-parcel-wrap" })?.style?.display === "none") return { access: true };
			return { access: false, message };
		}
		if (findElement(".content-wrapper.logged-out", true)) return { access: false, message: "Not logged in." };
		else if (findElement(".captcha", true)) return { access: false, message: "Captcha required" };
		else if (findElement(".dirty-bomb", true)) return { access: false, message: "Dirty bomb screen" };
		else if (findElement(".content-wrapper.logged-out .two-factor-auth-container", true)) return { access: false, message: "2 Factor Authentication" };
		if (isFlying() || isAbroad()) {
			if (getPage() === "item") return { access: false, message: "This area is unavailable while you're traveling. " };
		}
		return { access: true };
	}

	function getUserDetails() {
		let id, name;
		if (!hasAPIData()) {
			const script = findElement("script[uid][name]", true);
			if (!script) return { error: "Couldn't get details" };
			id = parseInt(script.getAttribute("uid"));
			name = script.getAttribute("name");
		} else {
			id = userdata.profile?.id;
			name = userdata.profile?.name;
		}
		return { id, name };
	}

	function isOwnProfile() {
		const details = getUserDetails();
		if ("error" in details) return false;
		const { id, name } = details;
		const params = getSearchParameters();
		return (params.has("XID") && parseInt(params.get("XID")) === id) || (params.has("NID") && params.get("NID") === name);
	}

	function getUserBar(stat) {
		return findElement(`[class*='bar__'][class*='${stat}__'] :is([class*='bar-value___'], [class*='barValue___'])`)
			.textContent.split("/").map((x) => parseInt(x));
	}

	function getRFC() {
		const rfc = getCookie("rfc_v");
		if (!rfc) {
			for (const cookie of document.cookie.split("; ")) {
				const parts = cookie.split("=");
				if (parts[0] === "rfc_v") return parts[1];
			}
		}
		return rfc;
	}

	function millisToNewDay() {
		const now = Date.now();
		const d = new Date();
		d.setUTCHours(0, 0, 0);
		d.setUTCDate(d.getUTCDate() + 1);
		return d.getTime() - now;
	}

	function updateReactInput(input, value, partialOptions = {}) {
		const options = { version: "default", ...partialOptions };
		const valueString = value.toString();
		switch (options.version) {
			case "nativeSetter": {
				const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
				if (nativeSetter) nativeSetter.call(input, valueString);
				input.dispatchEvent(new Event("input", { bubbles: true }));
				break;
			}
			case "doubleDefault":
				input.value = valueString;
				input.dispatchEvent(new Event("input", { bubbles: true }));
				input.dispatchEvent(new Event("change", { bubbles: true }));
				break;
			default:
				input.value = valueString;
				input.dispatchEvent(new Event("input", { bubbles: true }));
		}
	}

	/* ============================================================
	 * FORMATTING
	 * ============================================================ */

	const REGEXES = { convertToNumber: /-?[\d,]+(\.\d+)?/, formatNumber: /\B(?=(\d{3})+(?!\d))/g };

	function dropDecimals(number) { return parseInt(number.toString()); }
	function camelCase(text, lowerCamelCase = true) {
		return (text.trim().charAt(0)[lowerCamelCase ? "toLowerCase" : "toUpperCase"]() + text.slice(1)).trim().replaceAll(" ", "");
	}
	function convertToNumber(string) {
		if (!string) return NaN;
		const match = string.match(REGEXES.convertToNumber);
		return match ? Number(match[0].replaceAll(",", "")) : NaN;
	}
	function toMultipleDigits(number, digits = 2) {
		if (number === undefined) return undefined;
		return number.toString().length < digits ? toMultipleDigits(`0${number}`, digits) : number.toString();
	}
	function applyPlural(check) { return check !== 1 ? "s" : ""; }

	function formatTimeAsWordTimer(millis, options) {
		const date = new Date(millis);
		let hasShownDays = false, hasShownHours = false;
		const parts = [];
		if (options.showDays && dropDecimals(date.getTime() / TO_MILLIS.DAYS) > 0) {
			hasShownDays = true;
			parts.push(formatUnit(Math.floor(date.getTime() / TO_MILLIS.DAYS), { normal: "day", short: "day", extraShort: "d" }));
		}
		if (!options.hideHours && date.getUTCHours()) {
			hasShownHours = true;
			parts.push(formatUnit(date.getUTCHours(), { normal: "hour", short: "hr", extraShort: "h" }));
		}
		if (date.getUTCMinutes()) parts.push(formatUnit(date.getUTCMinutes(), { normal: "minute", short: "min", extraShort: "m" }));
		if (!options.hideSeconds && date.getUTCSeconds() && (!options.truncateSeconds || !(hasShownDays || hasShownHours))) {
			parts.push(formatUnit(date.getUTCSeconds(), { normal: "second", short: "sec", extraShort: "s" }));
		}
		if (parts.length > 1 && !options.extraShort) parts.splice(parts.length - 1, 0, "and");
		function formatUnit(amount, unit) {
			let formatted = `${amount}`;
			if (options.extraShort) formatted += unit.extraShort;
			else if (options.short) formatted += ` ${unit.short}${applyPlural(amount)}`;
			else formatted += ` ${unit.normal}${applyPlural(amount)}`;
			return formatted;
		}
		return parts.join(" ");
	}

	function formatTime(time, partialOptions = {}) {
		if (typeof time === "number") return formatTime({ milliseconds: time }, partialOptions);
		if (typeof time === "string") return formatTime(new Date(time), partialOptions);
		if (time instanceof Date) return formatTime({ milliseconds: time.getTime() }, partialOptions);
		const options = {
			type: "normal", showDays: false, hideHours: false, hideSeconds: false, short: false,
			extraShort: false, agoFilter: undefined, daysToHours: false, truncateSeconds: false, ...partialOptions,
		};
		let millis;
		if ("milliseconds" in time) millis = time.milliseconds;
		else millis = time.seconds * TO_MILLIS.SECONDS;
		let date, parts;
		switch (options.type) {
			case "normal": {
				date = new Date(millis);
				let seconds, minutes, hours;
				// settings.formatting.tct default = false
				seconds = date.getSeconds();
				minutes = date.getMinutes();
				hours = date.getHours();
				const secondsText = options.hideSeconds ? undefined : toMultipleDigits(seconds);
				const minutesText = toMultipleDigits(minutes);
				let hoursText = toMultipleDigits(hours);
				// settings.formatting.time default = "eu"
				return secondsText ? `${hoursText}:${minutesText}:${secondsText}` : `${hoursText}:${minutesText}`;
			}
			case "timer": {
				date = new Date(millis);
				parts = [];
				if (options.showDays) parts.push(Math.floor(date.getTime() / TO_MILLIS.DAYS));
				if (!options.hideHours) parts.push(date.getUTCHours() + (options.daysToHours ? 24 * Math.floor(millis / TO_MILLIS.DAYS) : 0));
				parts.push(date.getUTCMinutes());
				if (!options.hideSeconds) parts.push(date.getUTCSeconds());
				let timerText = parts.map((p) => toMultipleDigits(p, 2)).join(":");
				if (options.short && options.showDays && timerText.startsWith("00:")) timerText = timerText.slice(3);
				return timerText;
			}
			case "wordTimer": return formatTimeAsWordTimer(millis, options);
			case "ago": {
				let timeAgo = Math.floor(Date.now() - millis);
				let token = "ago";
				if (timeAgo < 0) { token = "from now"; timeAgo = Math.abs(timeAgo); }
				const UNITS = [
					{ unit: options.short ? "y" : "year", millis: TO_MILLIS.DAYS * 370 },
					{ unit: options.short ? "mth" : "month", millis: TO_MILLIS.DAYS * 30 },
					{ unit: options.short ? "d" : "day", millis: TO_MILLIS.DAYS },
					{ unit: options.short ? "hr" : "hour", millis: TO_MILLIS.HOURS },
					{ unit: options.short ? "min" : "minute", millis: TO_MILLIS.MINUTES },
					{ unit: options.short ? "sec" : "second", millis: TO_MILLIS.SECONDS },
					{ text: options.short ? "now" : "just now", millis: 0 },
				];
				let units = UNITS;
				if (options.agoFilter) units = UNITS.filter((u) => u.millis <= options.agoFilter);
				for (const unit of units) {
					if (timeAgo < unit.millis) continue;
					if (unit.unit) {
						const amount = Math.floor(timeAgo / unit.millis);
						return `${amount} ${unit.unit}${applyPlural(amount)} ${token}`;
					} else if (unit.text) return unit.text;
				}
				return timeAgo.toString();
			}
			default: throw new Error("Invalid formatTime type.");
		}
	}

	function formatDate(date, partialOptions = {}) {
		if (typeof date === "number") return formatDate({ milliseconds: date }, partialOptions);
		if (typeof date === "string") return formatDate({ milliseconds: new Date(date).getTime() }, partialOptions);
		if (date instanceof Date) return formatDate({ milliseconds: date.getTime() }, partialOptions);
		const options = { showYear: false, ...partialOptions };
		let millis;
		if ("milliseconds" in date) millis = date.milliseconds;
		else millis = date.seconds * 1000;
		const _date = new Date(millis);
		// settings.formatting.tct default = false
		const day = _date.getDate(), month = _date.getMonth() + 1, year = _date.getFullYear();
		const parts = [];
		let separator;
		// settings.formatting.date default = "eu"
		separator = ".";
		parts.push(day, month);
		if (options.showYear) parts.push(year);
		return parts.map((p) => toMultipleDigits(p)).join(separator);
	}

	function formatNumber(number, partialOptions = {}) {
		const options = { shorten: false, formatter: undefined, decimals: 0, currency: false, forceOperation: false, roman: false, ...partialOptions };
		if (typeof number !== "number") {
			if (Number.isNaN(parseInt(number))) return number;
			else number = parseFloat(number);
		}
		if (number === Number.POSITIVE_INFINITY) return "∞";
		if (options.decimals !== undefined) number = parseFloat(number.toFixed(options.decimals));
		if (options.formatter) return options.formatter.format(number);
		const abstract = Math.abs(number);
		const operation = number < 0 ? "-" : options.forceOperation ? "+" : "";
		let text;
		if (options.shorten) {
			const version = options.shorten === true ? 1 : options.shorten;
			const decimals = options.decimals !== -1 ? options.decimals : 3;
			const words = version === 1
				? { thousand: "k", million: "mil", billion: "bill" }
				: { thousand: "k", million: "m", billion: "b" };
			if (version === 1 || version === 2) {
				if (abstract >= 1e9) {
					if (abstract % 1e9 === 0) text = (abstract / 1e9).toString().replaceAll(/\B(?=(\d{3})+(?!\d))/g, ",") + words.billion;
					else text = (abstract / 1e9).toFixed(3) + words.billion;
				} else if (abstract >= 1e6) {
					if (abstract % 1e6 === 0) text = abstract / 1e6 + words.million;
					else text = (abstract / 1e6).toFixed(3) + words.million;
				} else if (abstract >= 1e3 && abstract % 1e3 === 0) {
					text = abstract / 1e3 + words.thousand;
				}
			} else {
				if (abstract >= 1e9) {
					if (abstract % 1e9 === 0) text = abstract / 1e9 + words.billion;
					else text = parseFloat((abstract / 1e9).toFixed(decimals)) + words.billion;
				} else if (abstract >= 1e6) {
					if (abstract % 1e6 === 0) text = abstract / 1e6 + words.million;
					else text = parseFloat((abstract / 1e6).toFixed(decimals)) + words.million;
				} else if (abstract >= 1e3) {
					if (abstract % 1e3 === 0) text = abstract / 1e3 + words.thousand;
					else if (abstract % 100 === 0) text = abstract / 1e3 + words.thousand;
				}
			}
		}
		if (!text) text = abstract.toString().replace(REGEXES.formatNumber, ",");
		return `${operation}${options.currency ? "$" : ""}${text}`;
	}

	/* ============================================================
	 * STOCKS HELPERS
	 * ============================================================ */

	function isDividendStock(id) {
		let _id;
		if (typeof id === "number") _id = id;
		else if (isIntNumber(id)) _id = parseInt(id);
		else return false;
		return [1, 4, 5, 6, 7, 9, 10, 12, 15, 16, 17, 18, 19, 22, 24, 27, 28, 29, 31, 32, 33, 35].includes(_id);
	}
	function getRequiredStocks(required, increment) { return (2 ** increment - 1) * required; }
	function getStockIncrement(required, stocks) { return Math.log2(Math.floor(stocks / required) + 1); }
	function getCostToNextStockBlock(stock, shares) {
		const { requirement } = stock.bonus;
		const { price } = stock.market;
		if (isDividendStock(stock.id)) {
			const nextLevel = Math.floor(getStockIncrement(requirement, shares)) + 1;
			if (nextLevel > 5) return null;
			const sharesNeeded = getRequiredStocks(requirement, nextLevel) - shares;
			return { cost: sharesNeeded * price, sharesNeeded, nextLevel };
		}
		if (shares >= requirement) return null;
		const sharesNeeded = requirement - shares;
		return { cost: sharesNeeded * price, sharesNeeded, nextLevel: 1 };
	}

	/* ============================================================
	 * SETTINGS + STORAGE (GM)
	 * ============================================================ */

	const DEFAULT_SETTINGS = {
		formatting: { tct: false, date: "eu", time: "eu" },
		pages: {
			sidebar: {
				highlightEnergy: true, highlightNerve: false,
				ocTimer: true, oc2Timer: true, oc2TimerPosition: false, oc2TimerLevel: true,
				factionOCTimer: false, barLinks: true, rwTimer: true,
			},
			items: {
				values: true, categoryValueCalculator: false,
			},
			faction: {
				showFullInfobox: true, foldableInfobox: true, ocTimes: true,
			},
			stocks: {
				filter: true, acronyms: true, valueAndProfit: true, moneyInput: true, costToNext: true,
			},
			home: { networthDetails: true, effectiveStats: true },
			profile: { box: true, boxStats: true, boxSpy: true, boxStakeout: true, boxAttackHistory: true, boxFetch: true },
			bazaar: { itemsCost: true },
			global: { keepAttackHistory: true },
		},
		scripts: {
			statsEstimate: {
				global: true, delay: 1500, cachedOnly: true, displayNoResult: false, maxLevel: 100,
				profiles: true, attacks: true,
			},
		},
		apiUsage: {
			comment: "TornTools",
			user: {
				refills: true, networth: true, battlestats: true, personalstats: true, crimes: true,
				icons: true, stocks: true, education: true, bars: true, cooldowns: true,
				travel: true, newevents: true, newmessages: true,
			},
		},
		filters: {
			containers: {},
			profile: { relative: false, stats: [] },
			stocks: {
				enabled: true, name: "",
				investment: { owned: "both", benefit: "both", passive: "both", collectionReady: "both" },
				price: { price: "both", profit: "both" },
			},
		},
	};

	let settings = GM_getValue("tt_settings", null) || structuredClone(DEFAULT_SETTINGS);
	// merge with defaults for forward-compat
	(function mergeDefaults(target, defaults) {
		for (const k in defaults) {
			if (typeof defaults[k] === "object" && defaults[k] !== null && !Array.isArray(defaults[k])) {
				target[k] = target[k] || {};
				mergeDefaults(target[k], defaults[k]);
			} else if (!(k in target)) target[k] = defaults[k];
		}
	})(settings, DEFAULT_SETTINGS);

	function saveSettings() { GM_setValue("tt_settings", settings); }

	let apiKey = GM_getValue("tt_api_key", "");

	// ttCache-like cache
	const cache = GM_getValue("tt_cache", {});

	function cacheGet(section, key) {
		const actualKey = key ?? section;
		const actualSection = key ? section : null;
		let value = null;
		if (actualSection) {
			if (section in cache && actualKey in cache[section]) value = cache[section][actualKey];
		} else if (actualKey in cache) value = cache[actualKey];
		if (value === null || !("value" in value)) return null;
		if ("indefinite" in value) return value;
		return value.timeout > Date.now() ? value : null;
	}
	function cacheHasValue(section, key) { return cacheGet(section, key) !== null; }
	function cacheGetValue(section, key) { return cacheGet(section, key)?.value; }
	function cacheSet(object, ttl, section) {
		const timeout = ttl === null ? null : Date.now() + ttl;
		if (section) {
			if (!(section in cache)) cache[section] = {};
			for (const [key, value] of Object.entries(object)) {
				cache[section][key] = timeout === null ? { value, indefinite: true } : { value, timeout };
			}
		} else {
			for (const [key, value] of Object.entries(object)) {
				cache[key] = timeout === null ? { value, indefinite: true } : { value, timeout };
			}
		}
		GM_setValue("tt_cache", cache);
	}

	const ttCache = {
		get: cacheGetValue,
		hasValue: cacheHasValue,
		set: cacheSet,
	};

	/* ============================================================
	 * EVENT SYSTEM (in-memory)
	 * ============================================================ */

	const CUSTOM_LISTENERS = {};
	for (const ch of Object.values(EVENT_CHANNELS)) CUSTOM_LISTENERS[ch] = [];

	const EVENT_HANDLER = {
		triggerEvent(channel, payload) {
			for (const listener of CUSTOM_LISTENERS[channel] || []) {
				try { listener(payload); } catch (e) { logger.error("Listener error for", channel, e); }
			}
		},
		registerListener(channel, listener) {
			if (!CUSTOM_LISTENERS[channel]) CUSTOM_LISTENERS[channel] = [];
			CUSTOM_LISTENERS[channel].push(listener);
		},
	};

	function triggerCustomListener(channel, payload) { EVENT_HANDLER.triggerEvent(channel, payload); }
	function addCustomListener(channel, listener) { EVENT_HANDLER.registerListener(channel, listener); }

	/* ============================================================
	 * API — fetchData (tornv2 only)
	 * ============================================================ */

	const FETCH_PLATFORMS = { tornv2: "https://api.torn.com/v2/" };

	function buildTornv2Request(options) {
		const params = new URLSearchParams();
		params.append("selections", [...(options.selections || []), ...(options.legacySelections || [])].join(","));
		params.append("legacy", (options.legacySelections || []).join(","));
		if (settings.apiUsage.comment) params.append("comment", settings.apiUsage.comment);
		if (options.params) {
			for (const [key, value] of Object.entries(options.params)) {
				if (Array.isArray(value)) value.forEach((v) => params.append(key, v.toString()));
				else params.append(key, value.toString());
			}
		}
		const path = `${options.section}/${options.id || ""}`;
		return {
			url: `${FETCH_PLATFORMS.tornv2}${path}${params.toString() ? `?${params}` : ""}`,
			headers: {
				"Authorization": `ApiKey ${options.key || apiKey}`,
				"X-Http-Status-Codes": "true",
			},
		};
	}

	function fetchData(location, partialOptions = {}) {
		const options = {
			section: "", id: undefined, selections: [], legacySelections: [], key: undefined, action: undefined,
			method: "GET", body: undefined, silent: false, includeKey: false, params: {}, ...partialOptions,
		};
		if (location !== "tornv2") return Promise.reject(new Error(`Unsupported fetch location in userscript: ${location}`));
		const req = buildTornv2Request(options);
		return new Promise((resolve, reject) => {
			GM_xmlhttpRequest({
				method: req.method,
				url: req.url,
				headers: req.headers,
				timeout: 10000,
				onload: (res) => {
					try {
						const data = JSON.parse(res.responseText);
						if (data && typeof data === "object" && "error" in data) reject(data.error);
						else resolve(data);
					} catch { reject(new Error("Failed to parse response")); }
				},
				onerror: () => reject({ error: "Network issues" }),
				ontimeout: () => reject({ error: "Request cancelled because it took too long." }),
			});
		});
	}

	/* ============================================================
	 * USERDATA / TORNDATA / STOCKDATA / FACTIONDATA — lazy loads
	 * ============================================================ */

	let userdata = {}, torndata = {}, stockdata = { stocks: [] }, factiondata = {};

	function hasAPIData() { return !!apiKey && !!userdata && Object.keys(userdata).length > 0; }
	function hasOC2Data() { if (!hasAPIData() || !("organizedCrime" in userdata)) return false; return userdata.organizedCrime === null || !("error" in userdata.organizedCrime); }
	function hasOC1Data() { if (!hasAPIData() || !("organizedCrime" in userdata)) return false; return userdata.organizedCrime !== null && "code" in userdata.organizedCrime && userdata.organizedCrime.code === 27; }

	let dataLoaded = false;
	let dataPromise = null;

	function loadDatabase() {
		if (dataLoaded) return Promise.resolve();
		if (dataPromise) return dataPromise;
		dataPromise = (async () => {
			if (!apiKey) { dataLoaded = true; return; }
			try {
				// userdata
				const userSel = ["profile", "refills", "icons", "stocks", "organizedcrimes", "networth", "battlestats", "personalstats", "workstats", "education"];
				const [userRes, tornRes, stocksRes, factionRes] = await Promise.all([
					fetchData("tornv2", { section: "user", selections: userSel, silent: true }).catch(() => null),
					fetchData("tornv2", { section: "torn", selections: ["items", "stats"], silent: true }).catch(() => null),
					fetchData("tornv2", { section: "torn", selections: ["stocks"], silent: true }).catch(() => null),
					fetchData("tornv2", { section: "faction", selections: ["crimes", "rankedwars", "basic", "chain"], silent: true }).catch(() => null),
				]);
				if (userRes) userdata = userRes;
				if (tornRes) {
					torndata = { ...tornRes, itemsMap: {} };
					if (Array.isArray(tornRes.items)) for (const item of tornRes.items) torndata.itemsMap[item.id] = item;
				}
				if (stocksRes) stockdata = { ...stockdata, stocks: stocksRes.stocks || [], date: Date.now() };
				if (factionRes) factiondata = { ...factionRes, access: "full_access" };
				else factiondata = { access: "none" };
				dataLoaded = true;
			} catch (e) {
				logger.error("Data load failed", e);
			}
		})();
		return dataPromise;
	}

	/* ============================================================
	 * CSS (inline — matches TornTools class names)
	 * ============================================================ */

	const CSS = `
.tt-sidebar-information { display: flex; flex-direction: column; }
.tt-sidebar-information > section { display: flex; align-items: center; gap: 4px; font-size: 12px; padding: 2px 0; }
.tt-sidebar-information .title { color: inherit; font-weight: 600; text-decoration: none; }
.tt-sidebar-information .title:hover { text-decoration: underline; }
.tt-sidebar-information .countdown.short { color: #e0a800; }
.tt-sidebar-information .countdown.medium { color: #ff6b00; }
.tt-item-price { color: #678c00; margin-left: 4px; }
.tt-item-quantity { color: #888; }
.tt-oc-time { font-size: 11px; color: #678c00; margin-left: 6px; }
.tt-oc-time-date { font-weight: 600; font-size: 11px; padding: 4px 0; color: #555; }
.tt-acronym { color: #678c00; font-weight: 600; }
.tt-cost-to-next { font-size: 11px; color: #678c00; display: block; }
.tt-total-stock-value { margin-left: 12px; font-weight: 600; }
.tt-total-stock-value .profit { color: #678c00; }
.tt-total-stock-value .loss { color: #dc3545; }
.tt-stats-estimate, .tt-stats-estimate-profile { color: #678c00; font-weight: 600; font-size: 11px; }
.tt-stats-estimate-attacks { color: #678c00; font-weight: 600; font-size: 12px; }
.tt-collapse-infobox { margin-left: 6px; cursor: pointer; vertical-align: middle; }
.tt-foldable.folded { display: none; }
.tt-infobox-title { cursor: pointer; }
.tt-options.tt-full-infobox { display: inline-block; margin-left: 12px; font-weight: normal; font-size: 12px; }
.tt-options.tt-full-infobox input { vertical-align: middle; margin-right: 4px; }
.faction-description.prevent-overflow { max-height: none !important; overflow: visible !important; }
.bar-link { cursor: pointer; }
html.tt-highlight-nerve-refill .bar___nerve___ { box-shadow: 0 0 0 2px #00a0ff inset; }
html.tt-highlight-energy-refill .bar___energy___ { box-shadow: 0 0 0 2px #00a0ff inset; }
#tt-total-cost { color: #678c00; font-weight: 600; margin-left: 6px; }
`;

	const styleEl = document.createElement("style");
	styleEl.textContent = CSS;
	(document.head || document.documentElement).appendChild(styleEl);

	/* ============================================================
	 * PAGE SETUP — minimal DOM equivalents of the extension's
	 * item-page.ts / factions-page.ts / global-page.ts
	 * ============================================================ */

	function setupGlobalPage() {
		// set data-page
		requireCondition(() => document.body).then(() => {
			document.body.dataset.page = getPage();
			// 1s timer loop
			setInterval(updateTimers, 1000);
		});
	}

	// countdown timer registry (mirrors TornTools dom/timers.ts)
	const countdownTimers = [];
	function updateTimers() {
		const now = Date.now();
		for (let i = countdownTimers.length - 1; i >= 0; i--) {
			const countdown = countdownTimers[i];
			let seconds;
			if (countdown.dataset.end) seconds = parseInt(((parseInt(countdown.dataset.end) - now) / 1000).toString());
			else seconds = parseInt(countdown.dataset.seconds ?? "0") - 1;
			if (seconds <= 0) {
				countdown.textContent = countdown.dataset.doneText || "Ready";
				delete countdown.dataset.seconds;
				countdownTimers.splice(i, 1);
			} else {
				// For wordTimer we must recompute from milliseconds
				countdown.textContent = formatTime({ milliseconds: parseInt(countdown.dataset.end) - now }, JSON.parse(countdown.dataset.timeSettings));
				countdown.dataset.seconds = seconds.toString();
			}
		}
	}

	// Item page — trigger ITEM_ITEMS_LOADED / ITEM_AMOUNT by observing DOM
	function setupItemPage() {
		requireItemsLoaded().then(() => {
			const tab = findElement("ul.items-cont.tab-menu-cont[style='display: block;'], ul.items-cont.tab-menu-cont:not([style])", true);
			if (tab) triggerCustomListener(EVENT_CHANNELS.ITEM_ITEMS_LOADED, { tab, initial: false });
			// watch tabs
			for (const icon of findAllElements("#categoriesList > li:not(.no-items):not(.m-show):not(.hide)")) {
				icon.addEventListener("click", async () => {
					await requireItemsLoaded();
					const t = findElement("ul.items-cont.tab-menu-cont[style='display: block;'], ul.items-cont.tab-menu-cont:not([style])", true);
					if (t) triggerCustomListener(EVENT_CHANNELS.ITEM_ITEMS_LOADED, { tab: t, initial: false });
				});
			}
		}).catch(noop);
	}

	// Faction page — trigger FACTION_INFO / FACTION_MAIN by observing DOM
	function setupFactionsPage() {
		requireDOMContentLoaded().then(() => {
			const isInternal = getSearchParameters().get("step") === "your";
			if (!isInternal) return;
			// FACTION_INFO on faction info subpage
			requireElementOptionally("#react-root-faction-info").then((root) => {
				if (!root || root.classList.contains("tt-handled")) return;
				root.classList.add("tt-handled");
				requireElement(".faction-description, .members-list").then(() => {
					triggerCustomListener(EVENT_CHANNELS.FACTION_INFO);
				}).catch(noop);
			});
			// FACTION_MAIN on main tab
			requireElementOptionally(".announcement").then((el) => {
				if (el) triggerCustomListener(EVENT_CHANNELS.FACTION_MAIN);
			}).catch(noop);
		});
	}

	/* ============================================================
	 * Placeholder for Part 2 & 3 features (defined below)
	 * ============================================================ */

	const FEATURES = [];

		/* ============================================================
	 * FEATURE: BAR LINKS (nerve bar → crimes, energy bar → gym)
	 * Ported from src/common/features/bar-links/bar-links.ts
	 * ============================================================ */

	function createBarLinksFeature() {
		if (!isPageWithSidebar()) return null;
		if (!settings.pages.sidebar.barLinks) return null;

		const BAR_LINKS = {
			"[class*='bar__'][class*='energy__']": () => {
				return isInCountry("south-africa")
					? "https://www.torn.com/index.php?page=hunting"
					: "https://www.torn.com/gym.php";
			},
			"[class*='bar__'][class*='nerve___']": () => "https://www.torn.com/crimes.php",
		};

		function onClick(event) {
			const bar = event.target.closest("[class*='bar___']");
			if (!bar) return;
			const linkValue = Object.entries(BAR_LINKS).find(([selector]) => bar.matches(selector));
			if (!linkValue) return;
			const link = linkValue[1]();
			let target, features;
			if (event.ctrlKey || event.metaKey) {
				target = "_blank";
				features = "width=1200,height=800";
			} else if (event.button === 1 || event.shiftKey) {
				target = "_blank";
			} else {
				target = "_self";
			}
			window.open(link, target, features);
		}

		return async function barLinksFeature() {
			await requireSidebar();
			Object.keys(BAR_LINKS)
				.map((selector) => findElement(selector, true))
				.filter(Boolean)
				.forEach((barLink) => {
					barLink.removeAttribute("href");
					barLink.addEventListener("click", onClick);
					barLink.addEventListener("mouseup", (event) => {
						if (event.button !== 1) return;
						onClick(event);
					});
					barLink.addEventListener("mousedown", (event) => {
						if (event.button !== 1) return;
						event.preventDefault();
						event.stopImmediatePropagation();
					});
					barLink.classList.add("bar-link");
				});
		};
	}

	/* ============================================================
	 * FEATURE: HIGHLIGHT NERVE / ENERGY REFILL
	 * Ported from src/common/features/highlight-*-refill/*.ts
	 * ============================================================ */

	function createHighlightNerveRefillFeature() {
		if (!isPageWithSidebar()) return null;
		if (!settings.pages.sidebar.highlightNerve) return null;

		return async function highlightNerveRefillFeature() {
			if (!hasAPIData() || !settings.apiUsage.user.refills) return;
			await requireElement("body");
			const applyStyle = () => {
				if (!userdata.refills?.nerve && settings.pages.sidebar.highlightNerve)
					document.documentElement.classList.add("tt-highlight-nerve-refill");
				else document.documentElement.classList.remove("tt-highlight-nerve-refill");
			};
			applyStyle();
		};
	}

	function createHighlightEnergyRefillFeature() {
		if (!isPageWithSidebar()) return null;
		if (!settings.pages.sidebar.highlightEnergy) return null;

		return async function highlightEnergyRefillFeature() {
			if (!hasAPIData() || !settings.apiUsage.user.refills) return;
			await requireElement("body");
			const applyStyle = () => {
				if (!userdata.refills?.energy && settings.pages.sidebar.highlightEnergy)
					document.documentElement.classList.add("tt-highlight-energy-refill");
				else document.documentElement.classList.remove("tt-highlight-energy-refill");
			};
			applyStyle();
		};
	}

	/* ============================================================
	 * FEATURE: OC TIME (OC1 timer in sidebar)
	 * Ported from src/common/features/oc-time/oc-time.ts
	 * ============================================================ */

	function createOCTimeFeature() {
		if (!isPageWithSidebar()) return null;
		if (!settings.pages.sidebar.ocTimer) return null;

		function removeTimer() {
			const timer = findElement("#ocTimer", true);
			if (timer) timer.remove();
		}

		async function showTimer() {
			await requireSidebar();
			removeTimer();
			await addInformationSection();
			showInformationSection();

			const userCrime = "userCrime" in factiondata ? factiondata.userCrime : userdata.userCrime;
			if (!userCrime) return;

			const timeLeft = userCrime - Date.now();
			const timeLeftElement = elementBuilder({ type: "span", class: "countdown" });
			if (userCrime === -1) {
				timeLeftElement.textContent = "No active OC.";
			} else {
				if (timeLeft <= TO_MILLIS.HOURS * 8) timeLeftElement.classList.add("short");
				else if (timeLeft <= TO_MILLIS.HOURS * 12) timeLeftElement.classList.add("medium");

				if (timeLeft > 0) {
					const formatOptions = { type: "wordTimer", extraShort: true, showDays: true, truncateSeconds: true };
					timeLeftElement.textContent = formatTime({ milliseconds: timeLeft }, formatOptions);
					timeLeftElement.dataset.end = userCrime.toString();
					timeLeftElement.dataset.timeSettings = JSON.stringify(formatOptions);
					countdownTimers.push(timeLeftElement);
				} else {
					timeLeftElement.textContent = "Ready";
				}
			}

			findElement(".tt-sidebar-information").appendChild(
				elementBuilder({
					type: "section",
					id: "ocTimer",
					children: [
						elementBuilder({ type: "a", class: "title", text: "OC: ", href: LINKS.organizedCrimes }),
						timeLeftElement,
					],
					style: { order: "1" },
				})
			);
		}

		return async function ocTimeFeature() {
			if (!hasAPIData() || !((settings.apiUsage.user.icons && userdata.userCrime) || "userCrime" in factiondata)) return;
			if (!hasOC1Data()) return;
			if (!(await checkDevice()).hasSidebar) return;
			if (!userdata?.faction) return;
			await showTimer();
		};
	}

	/* ============================================================
	 * FEATURE: OC2 TIME (OC2 timer in sidebar)
	 * Ported from src/common/features/oc2-time/oc2-time.ts
	 * ============================================================ */

	function createOC2TimeFeature() {
		if (!isPageWithSidebar()) return null;
		if (!settings.pages.sidebar.oc2Timer) return null;

		function removeTimer() { findElement("#oc2Timer", true)?.remove(); }

		async function showTimer() {
			await requireSidebar();
			removeTimer();
			await addInformationSection();
			showInformationSection();

			const elements = [];
			const inCrime = userdata.organizedCrime !== null && ["Recruiting", "Planning"].includes(userdata.organizedCrime.status);
			if (inCrime) {
				elements.push(buildTimeLeftElement());
				if (settings.pages.sidebar.oc2TimerPosition) {
					elements.push(elementBuilder({ type: "span", text: " - " }), buildPositionElement());
				}
				if (settings.pages.sidebar.oc2TimerLevel) {
					elements.push(buildLevelElement());
				}
			} else {
				elements.push(elementBuilder({ type: "span", class: "countdown", text: "No crime joined." }));
			}

			findElement(".tt-sidebar-information").appendChild(
				elementBuilder({
					type: "section",
					id: "oc2Timer",
					children: [
						elementBuilder({ type: "a", class: "title", text: "OC: ", href: LINKS.organizedCrimes }),
						...elements,
					],
					style: { order: "1" },
				})
			);
		}

		function buildTimeLeftElement() {
			const timeLeftElement = elementBuilder({ type: "span", class: "countdown" });
			const now = Date.now();
			let readyAt;
			const missingMembers = userdata.organizedCrime.slots.filter(({ user }) => user === null).length;
			if (missingMembers > 0) {
				const missingTime = TO_MILLIS.DAYS * missingMembers;
				readyAt = Math.max((userdata.organizedCrime.ready_at ?? 0) * 1000 + missingTime, now + missingTime);
			} else {
				readyAt = (userdata.organizedCrime.ready_at ?? 0) * 1000;
			}
			const timeLeft = readyAt - now;
			if (timeLeft <= TO_MILLIS.HOURS * 8) timeLeftElement.classList.add("short");
			else if (timeLeft <= TO_MILLIS.HOURS * 12) timeLeftElement.classList.add("medium");

			if (timeLeft > 0) {
				const formatOptions = { type: "wordTimer", extraShort: true, showDays: true, truncateSeconds: true };
				timeLeftElement.textContent = formatTime({ milliseconds: timeLeft }, formatOptions);
				timeLeftElement.title = `Ready at ${formatDate(readyAt, { showYear: true })} at ${formatTime(readyAt)}`;
				timeLeftElement.dataset.end = readyAt.toString();
				timeLeftElement.dataset.timeSettings = JSON.stringify(formatOptions);
				countdownTimers.push(timeLeftElement);
			} else {
				timeLeftElement.textContent = `Ready ${userdata.organizedCrime.status}`;
			}
			return timeLeftElement;
		}

		function buildPositionElement() {
			const position = userdata.organizedCrime.slots.find(({ user }) => user?.id === userdata.profile.id)?.position ?? "???";
			const name = userdata.organizedCrime.name;
			return elementBuilder({ type: "span", class: "position", text: `${position} in ${name}` });
		}

		function buildLevelElement() {
			const level = userdata.organizedCrime.difficulty;
			return elementBuilder({ type: "span", class: "position", text: ` (Lvl ${level})` });
		}

		return async function oc2TimeFeature() {
			if (!hasAPIData()) return;
			if (!hasOC2Data()) return;
			if (!(await checkDevice()).hasSidebar) return;
			if (!userdata?.faction) return;
			await showTimer();
		};
	}

	/* ============================================================
	 * FEATURE: RW TIMER (ranked war timer in sidebar)
	 * Ported from src/common/features/rw-timer/rw-timer.ts
	 * ============================================================ */

	function createRWTimerFeature() {
		if (!isPageWithSidebar()) return null;
		if (!settings.pages.sidebar.rwTimer) return null;

		function removeTimer() { findElement("#rwTimer", true)?.remove(); }

		async function showTimer() {
			if (factiondata.access === "none") return;
			await requireSidebar();
			removeTimer();
			await addInformationSection();
			showInformationSection();

			const hasRWPlanned = (factiondata.rankedwars || []).some((w) => w.end === 0);
			if (!hasRWPlanned) return;

			findElement(".tt-sidebar-information").appendChild(
				elementBuilder({
					type: "section",
					id: "rwTimer",
					children: [
						elementBuilder({ type: "a", class: "title", text: "RW: ", href: LINKS.faction__ranked_war }),
						buildTimeLeftElement(factiondata),
					],
					style: { order: "3" },
				})
			);
		}

		function buildTimeLeftElement(data) {
			const timeLeftElement = elementBuilder({ type: "span", class: "countdown" });
			const now = Date.now();
			const war = data.rankedwars[0];
			const startAt = war.start * TO_MILLIS.SECONDS;
			if (war.end !== 0) {
				timeLeftElement.textContent = `Unexpected, please report!`;
			} else if (startAt > now) {
				const timeLeft = startAt - now;
				if (timeLeft <= TO_MILLIS.HOURS) timeLeftElement.classList.add("short");
				else if (timeLeft <= TO_MILLIS.HOURS * 6) timeLeftElement.classList.add("medium");
				const formatOptions = { type: "wordTimer", extraShort: true, showDays: true, truncateSeconds: true };
				timeLeftElement.textContent = formatTime({ milliseconds: timeLeft }, formatOptions);
				timeLeftElement.title = `Starts at ${formatDate(startAt, { showYear: true })} at ${formatTime(startAt)}`;
				timeLeftElement.dataset.end = startAt.toString();
				timeLeftElement.dataset.timeSettings = JSON.stringify(formatOptions);
				timeLeftElement.dataset.doneText = "Ongoing";
				countdownTimers.push(timeLeftElement);
			} else {
				timeLeftElement.textContent = `Ongoing`;
				timeLeftElement.title = `Started at ${formatDate(startAt, { showYear: true })} at ${formatTime(startAt)}`;
				timeLeftElement.classList.add("short");
			}
			return timeLeftElement;
		}

		return async function rwTimerFeature() {
			if (!hasAPIData()) return;
			if (!(await checkDevice()).hasSidebar) return;
			if (!userdata?.faction) return;
			await showTimer();
		};
	}

	/* ============================================================
	 * FEATURE: FACTION OC TIMER (next available faction OC)
	 * Ported from src/common/features/faction-oc-time/faction-oc-time.ts
	 * ============================================================ */

	function createFactionOCTimerFeature() {
		if (!isPageWithSidebar()) return null;
		if (!settings.pages.sidebar.factionOCTimer) return null;

		function removeTimer() { findElement("#factionOCTimer", true)?.remove(); }

		async function showTimer() {
			await requireSidebar();
			removeTimer();
			await addInformationSection();
			showInformationSection();
			if (factiondata && "crimes" in factiondata) {
				const factionOCElement = elementBuilder({ type: "span", class: "countdown" });
				const ocArray = Object.values(factiondata.crimes || {})
					.filter((oc) => !oc.time_completed)
					.sort((a, b) => a.time_left - b.time_left);
				if (ocArray.length) {
					const nextOC = ocArray[0];
					const nextOCTimeLeft = nextOC.time_ready * 1000 - Date.now();
					if (nextOCTimeLeft <= TO_MILLIS.HOURS * 8) factionOCElement.classList.add("short");
					else if (nextOCTimeLeft <= TO_MILLIS.HOURS * 12) factionOCElement.classList.add("medium");
					if (nextOCTimeLeft > 0) {
						const formatOptions = { type: "wordTimer", extraShort: true, showDays: true, truncateSeconds: true };
						factionOCElement.textContent = formatTime({ milliseconds: nextOCTimeLeft }, formatOptions);
						factionOCElement.dataset.end = (nextOC.time_ready * 1000).toString();
						factionOCElement.dataset.timeSettings = JSON.stringify(formatOptions);
						countdownTimers.push(factionOCElement);
					} else {
						factionOCElement.textContent = "OC Ready";
					}
				} else {
					factionOCElement.textContent = "No OCs planned.";
				}
				findElement(".tt-sidebar-information").appendChild(
					elementBuilder({
						type: "section",
						id: "factionOCTimer",
						children: [
							elementBuilder({ type: "a", class: "title", text: "Faction OC: ", href: LINKS.organizedCrimes }),
							factionOCElement,
						],
						style: { order: "2" },
					})
				);
			}
		}

		return async function factionOCTimerFeature() {
			if (!hasAPIData() || !("crimes" in factiondata) || !factiondata.crimes) return;
			if (!hasOC1Data()) return;
			if (!(await checkDevice()).hasSidebar) return;
			await showTimer();
		};
	}

	/* ============================================================
	 * Shared sidebar-info helpers
	 * ============================================================ */

	async function addInformationSection() {
		if (findElement(".tt-sidebar-information", true)) return;
		const parent = await requireElement(
			"#sidebarroot div[class*='user-information_'] div[class*='toggle-content_'] div[class*='content_'], #sidebarroot div[class*='userInformation___']"
		);
		parent.appendChild(elementBuilder({ type: "hr", class: "tt-sidebar-information-divider tt-delimiter tt-hidden" }));
		parent.appendChild(elementBuilder({ type: "div", class: "tt-sidebar-information tt-hidden" }));
	}
	function showInformationSection() {
		findElement(".tt-sidebar-information-divider", true)?.classList.remove("tt-hidden");
		findElement(".tt-sidebar-information", true)?.classList.remove("tt-hidden");
	}

	/* ============================================================
	 * FEATURE: OC TIMES (faction crimes page — shows OC ready times)
	 * Ported from src/common/features/oc-times/oc-times.ts
	 * ============================================================ */

	function createOCTimesFeature() {
		const isInternalFaction = getSearchParameters().get("step") === "your";
		if (!isInternalFaction) return null;
		if (!settings.pages.faction.ocTimes) return null;

		function showTimes() {
			let oldDate = false;
			for (const crime of findAllElements(".organize-wrap .crimes-list > .item-wrap")) {
				const details = findElement(".details-wrap", crime, true);
				if (!details) continue;
				const id = details.dataset.crime;
				let text;
				if ("crimes" in factiondata && id in factiondata.crimes) {
					const finish = new Date(factiondata.crimes[id].time_ready * 1000);
					const date = formatDate(finish);
					if (oldDate !== date) {
						crime.insertAdjacentElement("beforebegin", elementBuilder({ type: "div", class: "tt-oc-time-date", text: date }));
						oldDate = date;
					}
					text = `${formatTime(finish)} | ${date}`;
				} else {
					text = "N/A";
				}
				findElement(".status", crime).appendChild(elementBuilder({ type: "span", class: "tt-oc-time", text }));
			}
		}

		return async function ocTimesFeature() {
			if (!getPageStatus().access) return;
			if (!hasAPIData() || !factiondata || !("crimes" in factiondata) || !factiondata.crimes) return;
			if (!hasOC1Data()) return;
			// start
			if (!findElement(".faction-crimes-wrap", true)) return;
			showTimes();
			addCustomListener(EVENT_CHANNELS.FACTION_CRIMES, showTimes);
		};
	}

	/* ============================================================
	 * FEATURE: ITEM VALUES (price | quantity x = total)
	 * Ported from src/common/features/item-values/item-values.ts
	 * ============================================================ */

	function createItemValuesFeature() {
		const page = getPage();
		const validPages = ["bazaar", "displaycase", "factions", "item", "itemuseparcel", "trade"];
		if (!validPages.includes(page)) return null;
		if (!settings.pages.items.values) return null;

		function addValue(priceElement, quantity, price) {
			const totalPrice = quantity * price;
			if (totalPrice) {
				if (quantity > 1) {
					priceElement.appendChild(elementBuilder({ type: "span", text: `${formatNumber(price, { currency: true })} | ` }));
					priceElement.appendChild(elementBuilder({ type: "span", text: `${quantity}x = `, class: "tt-item-quantity" }));
				}
				priceElement.appendChild(elementBuilder({ type: "span", text: formatNumber(totalPrice, { currency: true }) }));
			} else if (price === 0) {
				priceElement.textContent = "N/A";
			} else {
				priceElement.textContent = formatNumber(price, { currency: true });
			}
		}

		function showItemValues(list) {
			if (!list.dataset) return;
			for (const item of findAllElements(":scope > li[data-item]", list)) {
				const id = parseInt(item.dataset.item);
				const fullItem = torndata.itemsMap?.[id];
				if (!fullItem) continue;
				const price = fullItem.value?.market_price ?? 0;
				const parent = (mobile || tablet)
					? findElement(".name-wrap", item)
					: (findElement(".bonuses-wrap", item, true) ?? findElement(".name-wrap", item));
				const quantity = parseInt(findElement(".item-amount.qty", item).textContent) || 1;
				const totalPrice = quantity * price;
				if (findElement(".tt-item-price", parent, true)) continue;
				let priceElement;
				if (findElement(".bonuses-wrap", item, true)) {
					priceElement = elementBuilder({ type: "li", class: "tt-item-price fl" });
				} else {
					priceElement = elementBuilder({ type: "span", class: "tt-item-price" });
					if (findElement("button.group-arrow", item, true)) priceElement.style.setProperty("padding-right", "30px", "important");
				}
				if (totalPrice) {
					if (quantity === 1) priceElement.appendChild(elementBuilder({ type: "span", text: formatNumber(price, { currency: true }) }));
					else {
						priceElement.appendChild(elementBuilder({ type: "span", text: `${formatNumber(price, { currency: true })} | ` }));
						priceElement.appendChild(elementBuilder({ type: "span", text: `${quantity}x = `, class: "tt-item-quantity" }));
						priceElement.appendChild(elementBuilder({ type: "span", text: formatNumber(totalPrice, { currency: true }) }));
					}
				} else if (price === 0) priceElement.textContent = "N/A";
				else priceElement.textContent = formatNumber(price, { currency: true });
				parent.appendChild(priceElement);
			}
		}

		return async function itemValuesFeature() {
			if (!getPageStatus().access) return;
			if (page === "item" && !hasAPIData()) return;
			if (page === "item") {
				await requireItemsLoaded();
				showItemValues(findElement(".itemsList[aria-expanded='true']"));
			}
			// Listen for item tab switches
			addCustomListener(EVENT_CHANNELS.ITEM_ITEMS_LOADED, ({ tab }) => showItemValues(tab));
		};
	}

	/* ============================================================
	 * FEATURE: TOTAL ITEM COST (bazaar buy menu)
	 * Ported from src/common/features/total-item-cost/total-item-cost.ts
	 * ============================================================ */

	function createTotalItemCostFeature() {
		if (getPage() !== "bazaar") return null;
		if (!settings.pages.bazaar.itemsCost) return null;

		function changeTotalPrice(amount) {
			const stock = parseInt(
				findElement("[class*='buyMenu_'] [class*='amount_']").textContent.split(")")[0].replaceAll(/\D+/g, "")
			);
			const price = parseInt(
				findElement("[class*='buyMenu_'] [class*='price_']").textContent.split("$")[1].replaceAll(",", "")
			);
			if (amount > stock) amount = stock;
			const el = findElement("#tt-total-cost", true);
			if (el) el.innerHTML = formatNumber(price * amount, { currency: true });
		}

		async function addPrice() {
			const price = await requireElementOptionally("[class*='buyMenu_'] [class*='price_']");
			if (!price) return;
			if (findElement("#tt-total-cost", true)) return;
			findElement("[class*='buyMenu_'] [class*='amount_']").insertAdjacentElement(
				"beforeend",
				elementBuilder({ type: "span", id: "tt-total-cost" })
			);
			const inputElement = findElement("[class*='buyMenu_'] [class*='buyForm_'] input[class*='numberInput_']");
			changeTotalPrice(parseInt(inputElement.value));
			inputElement.addEventListener("input", (event) => changeTotalPrice(parseInt(event.target.value)));
		}

		return async function totalItemCostFeature() {
			if (!getPageStatus().access) return;
			document.addEventListener("click", (event) => {
				const target = event.target;
				if (!(target instanceof Element)) return;
				if (!Array.from(target.classList).some((c) => c.startsWith("controlPanelButton__"))) return;
				if (!target.ariaLabel?.includes("Buy")) return;
				void addPrice();
			});
			await addPrice();
		};
	}

	/* ============================================================
	 * FEATURE: FULL FACTION INFOBOX (Show full page checkbox)
	 * Ported from src/common/features/full-faction-infobox/full-faction-infobox.ts
	 * ============================================================ */

	function createFullFactionInfoboxFeature() {
		const isInternalFaction = getSearchParameters().get("step") === "your";
		if (!settings.pages.faction.showFullInfobox) return null;
		if (!getPageStatus().access) return null;

		async function showFull() {
			let title, description, key;
			if (isInternalFaction) {
				if (getFactionSubpage() === "info") {
					title = findElement(".faction-title", true);
					description = findElement(".faction-description", true);
					key = "faction_description_full";
				} else {
					title = findElement("#faction-main [data-title='announcement'][role='heading']", true);
					description = title?.nextElementSibling ?? null;
					key = "faction_announcement_full";
				}
			} else {
				title = await requireElement(".faction-title").catch(() => null);
				description = findElement(".faction-description", true);
				key = "faction_description_full";
			}
			if (!title || !description || !key) return;
			if (title.classList.contains("tt-infobox-title")) return;
			title.classList.add("tt-infobox-title");

			// create checkbox
			const checkboxId = "tt-checkbox-" + Math.random().toString(36).slice(2, 9);
			const checkbox = elementBuilder({ type: "input", attributes: { type: "checkbox", id: checkboxId } });
			const label = elementBuilder({ type: "label", attributes: { for: checkboxId }, text: "Show full page" });
			label.style.marginLeft = "4px";

			if (settings.filters.containers[key]) {
				checkbox.checked = true;
				description.classList.add("prevent-overflow");
			}

			title.appendChild(elementBuilder({ type: "div", class: "tt-options tt-full-infobox", children: [checkbox, label] }));

			checkbox.addEventListener("change", () => {
				const isChecked = checkbox.checked;
				if (isChecked) description.classList.add("prevent-overflow");
				else description.classList.remove("prevent-overflow");
				settings.filters.containers[key] = isChecked;
				saveSettings();
			});
		}

		return async function fullFactionInfoboxFeature() {
			if (!(isInternalFaction || getSearchParameters().get("step") === "profile")) return;
			if (isInternalFaction && !findElement(".faction-description, .members-list, .announcement", true)) return;
			await showFull();
			if (isInternalFaction) {
				addCustomListener(EVENT_CHANNELS.FACTION_INFO, showFull);
				addCustomListener(EVENT_CHANNELS.FACTION_MAIN, showFull);
			}
		};
	}

	/* ============================================================
	 * FEATURE: FOLD FACTION INFOBOX (collapse/expand)
	 * Ported from src/common/features/fold-faction-infobox/fold-faction-infobox.ts
	 * ============================================================ */

	// SVG caret factories (from phosphor-icons; same paths as TornTools)
	function PHFillCaretRight(attrs = {}) {
		const ns = "http://www.w3.org/2000/svg";
		const svg = document.createElementNS(ns, "svg");
		svg.setAttribute("viewBox", "0 0 256 256");
		svg.setAttribute("fill", "currentColor");
		svg.setAttribute("width", attrs.size || "1em");
		svg.setAttribute("height", attrs.size || "1em");
		if (attrs.class) svg.setAttribute("class", attrs.class);
		const path = document.createElementNS(ns, "path");
		path.setAttribute("d", "M181.66,133.66l-80,80A8,8,0,0,1,88,208V48a8,8,0,0,1,13.66-5.66l80,80A8,8,0,0,1,181.66,133.66Z");
		svg.appendChild(path);
		return svg;
	}
	function PHFillCaretDown(attrs = {}) {
		const ns = "http://www.w3.org/2000/svg";
		const svg = document.createElementNS(ns, "svg");
		svg.setAttribute("viewBox", "0 0 256 256");
		svg.setAttribute("fill", "currentColor");
		svg.setAttribute("width", attrs.size || "1em");
		svg.setAttribute("height", attrs.size || "1em");
		if (attrs.class) svg.setAttribute("class", attrs.class);
		const path = document.createElementNS(ns, "path");
		path.setAttribute("d", "M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,48,88H208a8,8,0,0,1,5.66,13.66Z");
		svg.appendChild(path);
		return svg;
	}

	function getFactionSubpage() {
		const hash = location.hash.replace("#/", "");
		if (!hash || hash.includes("war/")) return "main";
		const params = getHashParameters();
		if (params.has("tab")) return params.get("tab");
		if (hash.startsWith("#faction-")) return hash.slice("#faction-".length);
		return "";
	}

	function createFoldFactionInfoboxFeature() {
		const isInternalFaction = getSearchParameters().get("step") === "your";
		if (!settings.pages.faction.foldableInfobox) return null;
		if (!getPageStatus().access) return null;

		async function foldInfobox() {
			let title, description, key;
			if (isInternalFaction) {
				if (getFactionSubpage() === "info") {
					title = await requireElement(".faction-title").catch(() => null);
					description = findElement(".faction-description", true);
					key = "faction_description_fold";
				} else {
					title = await requireElement("#faction-main [data-title='announcement'][role='heading']").catch(() => null);
					description = title?.nextElementSibling;
					key = "faction_announcement_fold";
				}
			} else {
				title = await requireElement(".faction-title").catch(() => null);
				description = findElement(".faction-description", true);
				key = "faction_description_fold";
			}
			if (!title || !description || !key) return;
			if (title.classList.contains("tt-foldable-infobox")) return;
			title.classList.add("tt-foldable-infobox");
			description.classList.add("tt-foldable");

			const arrow = PHFillCaretRight({ class: "tt-collapse-infobox", size: "15px" });
			title.appendChild(arrow);

			const folded = settings.filters.containers[key] ?? false;
			fold(folded);

			if (!title.classList.contains(`tt-${key}`)) {
				title.classList.add(`tt-${key}`);
				title.addEventListener("click", () => fold(null));
			}

			function fold(state) {
				if (!description) return;
				if (state === null) state = description.classList.toggle("folded");
				else description.classList.toggle("folded", state);
				if (state) {
					arrow.innerHTML = PHFillCaretRight().innerHTML;
					title.classList.add("folded");
				} else {
					arrow.innerHTML = PHFillCaretDown().innerHTML;
					title.classList.remove("folded");
				}
				settings.filters.containers[key] = state;
				saveSettings();
			}
		}

		return async function foldFactionInfoboxFeature() {
			if (!(isInternalFaction || getSearchParameters().get("step") === "profile")) return;
			if (isInternalFaction && !findElement(".faction-description, .members-list, .announcement", true)) return;
			await foldInfobox();
			if (isInternalFaction) {
				addCustomListener(EVENT_CHANNELS.FACTION_INFO, foldInfobox);
				addCustomListener(EVENT_CHANNELS.FACTION_MAIN, foldInfobox);
			}
		};
	}

	/* ============================================================
	 * REGISTER PART-2 FEATURES
	 * ============================================================ */

	[
		createBarLinksFeature,
		createHighlightNerveRefillFeature,
		createHighlightEnergyRefillFeature,
		createOCTimeFeature,
		createOC2TimeFeature,
		createRWTimerFeature,
		createFactionOCTimerFeature,
		createOCTimesFeature,
		createItemValuesFeature,
		createTotalItemCostFeature,
		createFullFactionInfoboxFeature,
		createFoldFactionInfoboxFeature,
	].forEach((factory) => {
		const fn = factory();
		if (fn) FEATURES.push(fn);
	});
	/* __PART3__ */

	/* ============================================================
	 * BOOTSTRAP
	 * ============================================================ */

	async function main() {
		setupGlobalPage();

		const page = getPage();
		if (page === "item") setupItemPage();
		if (page === "factions") setupFactionsPage();

		await loadDatabase();

		// run registered features
		for (const feat of FEATURES) {
			if (typeof feat === "function") {
				feat().catch((e) => logger.error("Feature failed", e));
			}
		}
	}

	requireDOMContentLoaded().then(main).catch((e) => logger.error("Boot failed", e));
})();