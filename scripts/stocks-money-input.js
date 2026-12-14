// ==UserScript==
// @name         TT — Stocks Money Input
// @namespace    torntools-userscript
// @version      1.0.0
// @description  Convert a $ amount (100k, 1.5m, 2b) into the share quantity on the stocks buy/sell form
// @match        https://*.torn.com/page.php?sid=stocks*
// @run-at       document-idle
// ==/UserScript==

(function () {
	"use strict";

	const log = (...a) => console.log("[TT StockMoney]", ...a);
	const SELL_TAX_RATE = 0.001;

	/* ---------- styles ---------- */
	const style = document.createElement("style");
	style.textContent = `
		.tt-money-input { display: flex; align-items: center; gap: 4px; margin-top: 4px; font-size: 11px; }
		.tt-money-input input { width: 80px; padding: 2px 4px; font-size: 11px; border: 1px solid #888; border-radius: 3px; background: #222; color: #eee; }
		.tt-money-input span { color: #9c9; }
	`;
	document.head.appendChild(style);

	/* ---------- parse money strings ---------- */
	function parseMoneyInput(input) {
		const normalized = input.replaceAll(/[$, ]/g, "").toLowerCase();
		let money;
		if (normalized.endsWith("k")) money = parseFloat(normalized) * 1000;
		else if (normalized.endsWith("m")) money = parseFloat(normalized) * 1_000_000;
		else if (normalized.endsWith("b")) money = parseFloat(normalized) * 1_000_000_000;
		else money = parseFloat(normalized);
		return Number.isNaN(money) ? null : money;
	}

	/* ---------- find the active stock's price on the page ---------- */
	function getActiveStockPrice() {
		// Active "Owned" tab — the row with stockOwned__ and active__
		const owned = document.querySelector("[class*='stockOwned__'][class*='active__']");
		const row = owned?.closest("li[class*='stockOwned__']")?.parentElement
			|| owned?.parentElement
			|| null;
		if (!row) return null;
		const priceEl = row.querySelector("li[class*='stockPrice__'] [class*='price__'], [class*='stockPrice__'] [class*='price__']");
		if (!priceEl) return null;
		// Torn shows the price with commas: "51.96"
		const price = parseFloat(priceEl.textContent.replace(/,/g, "").trim());
		return Number.isNaN(price) ? null : price;
	}

	/* ---------- react-friendly input setter ---------- */
	function updateReactInput(input, value) {
		const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
		if (nativeSetter) nativeSetter.call(input, value.toString());
		else input.value = value.toString();
		input.dispatchEvent(new Event("input", { bubbles: true }));
		input.dispatchEvent(new Event("change", { bubbles: true }));
	}

	/* ---------- create the input handler for a block (buyBlock / sellBlock) ---------- */
	function createMoneyInputHandler(blockType) {
		return (e) => {
			const target = e.target;
			if (!(target instanceof HTMLElement)) return;
			const money = parseMoneyInput(target.value);
			if (money === null) return;
			const stockPrice = getActiveStockPrice();
			if (stockPrice === null) { log("No stock price found"); return; }
			const qty = blockType.includes("buyBlock")
				? Math.floor(money / stockPrice)
				: Math.ceil(money / (1 - SELL_TAX_RATE) / stockPrice);
			if (qty <= 0) return;
			const stockInput = document.querySelector(`[class*='stockDropdown__'] ${blockType} input.input-money:not([type='hidden'])`);
			if (!stockInput) { log("No stock quantity input found in", blockType); return; }
			updateReactInput(stockInput, qty.toString());
		};
	}

	/* ---------- add the money input box inside a block (buy/sell) ---------- */
	const OBSERVERS = {};

	function clearObserver(blockSelector) {
		if (OBSERVERS[blockSelector]) {
			OBSERVERS[blockSelector].disconnect();
			delete OBSERVERS[blockSelector];
		}
	}

	async function addMoneyInputs(event) {
		const target = event?.target;
		if (!(target instanceof HTMLElement)) return;

		const stockOwnedEl = target.closest("li[class*='stockOwned__']");
		if (!stockOwnedEl) return;
		const stockEl = stockOwnedEl.closest("ul[class*='stock___']");
		if (!stockEl) return;

		// Wait for the stock dropdown panel to appear
		const panel = await waitForElement(`[class*='stock___'][id='${stockEl.id}'] + [class*='stockDropdown___']`, 3000);
		if (!panel) { log("Dropdown panel not found for stock", stockEl.id); return; }

		for (const blockSelector of ["[class*='buyBlock__']", "[class*='sellBlock__']"]) {
			if (panel.querySelector(`${blockSelector} .tt-money-input`)) continue;
			clearObserver(blockSelector);

			const blockEl = await waitForElement(blockSelector, 2000, panel);
			if (!blockEl) { log("Block not found:", blockSelector); continue; }

			const manageBlock = blockEl.querySelector("[class*='manageBlock__']");
			if (!manageBlock) { log("manageBlock not found in", blockSelector); continue; }

			const wrap = document.createElement("div");
			wrap.className = "tt-money-input";
			const label = document.createElement("span");
			label.textContent = "TornTools money input:";
			const input = document.createElement("input");
			input.type = "text";
			input.placeholder = "100k / 1.5m / 2b";
			input.addEventListener("input", createMoneyInputHandler(blockSelector));

			wrap.appendChild(label);
			wrap.appendChild(input);
			manageBlock.appendChild(wrap);

			const obs = new MutationObserver(() => {
				if (!panel.querySelector(`${blockSelector} .tt-money-input`)) {
					addMoneyInputs({ target });
				}
			});
			obs.observe(blockEl, { childList: true });
			OBSERVERS[blockSelector] = obs;
		}
	}

	/* ---------- small promise-based element waiter ---------- */
	function waitForElement(selector, timeout = 3000, parent = document) {
		return new Promise((resolve) => {
			const existing = parent.querySelector(selector);
			if (existing) return resolve(existing);
			let done = false;
			const timer = setTimeout(() => { if (!done) { done = true; obs.disconnect(); resolve(null); } }, timeout);
			const obs = new MutationObserver(() => {
				const el = parent.querySelector(selector);
				if (el) { done = true; clearTimeout(timer); obs.disconnect(); resolve(el); }
			});
			obs.observe(parent === document ? document.body : parent, { childList: true, subtree: true });
		});
	}

	/* ---------- wire up the stocks page ---------- */
	async function init() {
		const stockMarket = await waitForElement("[class*='stockMarket__'] ul[class*='stock__'] li[class*='stockOwned__']", 10000);
		if (!stockMarket) { log("Stocks page not detected"); return; }
		const listRoot = document.querySelector("[class*='stockMarket__']") || document.body;

		// Listen for clicks on the stock rows (opens the dropdown)
		listRoot.addEventListener("click", addMoneyInputs);

		// If we load on a URL that already has a stock selected (e.g. #tab=owned or ?stock=...)
		if (location.href.includes("&tab=owned") || location.hash.includes("owned")) {
			const active = document.querySelector("li[class*='stockOwned__'][class*='active__']");
			if (active) addMoneyInputs({ target: active });
		}
		// Some Torn stocks pages show the dropdown by default for the active row — try once
		const active = document.querySelector("li[class*='stockOwned__'][class*='active__']");
		if (active) setTimeout(() => addMoneyInputs({ target: active }), 500);

		log("Stocks money input ready");
	}

	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
	else init();
})();