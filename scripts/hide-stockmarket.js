// ==UserScript==
// @name         TT — Hide Unowned Stocks
// @namespace    torntools-userscript
// @version      1.3.0
// @description  Hide stocks you don't own (0 shares) on the stocks page, with a clickable toggle
// @match        https://*.torn.com/page.php?sid=stocks*
// @run-at       document-idle
// ==/UserScript==

(function () {
	"use strict";

	const STATE_KEY = "tt_hide_unowned_stocks";
	const log = (...a) => console.log("[TT HideStocks]", ...a);

	function getHidden() {
		const v = localStorage.getItem(STATE_KEY);
		return v === null ? true : v === "1";
	}
	function setHidden(v) { localStorage.setItem(STATE_KEY, v ? "1" : "0"); }

	// Torn's actual selectors (triple underscore)
	function getStockRows() {
		const root = document.getElementById("stockmarketroot");
		if (root) {
			const list = root.querySelector('[class*="stockMarket___"]');
			if (list) {
				const rows = list.querySelectorAll('ul[class*="stock___"]');
				if (rows.length) return Array.from(rows);
			}
			const rows = root.querySelectorAll('ul[class*="stock___"]');
			if (rows.length) return Array.from(rows);
		}
		return Array.from(document.querySelectorAll('ul[class*="stock___"]'));
	}

	// Cheap check: read the row's owned column text.
	function isRowOwned(row) {
		// Mobile: p[class^='count']
		const mobileEl = row.querySelector("p[class^='count']");
		if (mobileEl) {
			const n = parseFloat(mobileEl.textContent.replace(/,/g, ""));
			return !Number.isNaN(n) && n > 0;
		}
		// Desktop: 5th child is the Owned column
		const cols = row.children;
		if (cols.length >= 5) {
			const text = cols[4].textContent.trim();
			if (/^none/i.test(text)) return false;
			return /\d/.test(text);
		}
		return false;
	}

	// Debounced apply — never runs more than once per 500ms.
	let applyTimer = null;
	function apply() {
		if (applyTimer) return;
		applyTimer = setTimeout(() => {
			applyTimer = null;
			doApply();
		}, 500);
	}

	function doApply() {
		const hidden = getHidden();
		const rows = getStockRows();
		let visible = 0;
		for (const row of rows) {
			const owned = isRowOwned(row);
			const shouldHide = hidden && !owned;
			// Only touch the class if it needs to change — avoids mutations
			if (shouldHide) {
				if (!row.classList.contains("tt-stock-hidden")) row.classList.add("tt-stock-hidden");
			} else {
				if (row.classList.contains("tt-stock-hidden")) row.classList.remove("tt-stock-hidden");
			}
			if (!shouldHide) visible++;
		}
		const stat = document.getElementById("tt-hide-stocks-stat");
		if (stat) stat.textContent = `Showing ${visible} of ${rows.length} stocks.`;
	}

	function buildBox() {
		if (document.getElementById("tt-hide-stocks-box")) return;

		const box = document.createElement("div");
		box.id = "tt-hide-stocks-box";
		box.style.cssText = "background:#5a7a1a;color:#fff;padding:6px 10px;border-radius:4px;margin-bottom:6px;font-size:12px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;";

		const label = document.createElement("label");
		label.style.cssText = "display:flex;align-items:center;gap:4px;cursor:pointer;";
		const cb = document.createElement("input");
		cb.type = "checkbox";
		cb.id = "tt-hide-stocks-toggle";
		cb.checked = getHidden();
		const text = document.createElement("span");
		text.textContent = "Hide unowned stocks";
		label.appendChild(cb);
		label.appendChild(text);
		box.appendChild(label);

		const stat = document.createElement("span");
		stat.id = "tt-hide-stocks-stat";
		stat.style.cssText = "margin-left:auto;font-size:11px;";
		box.appendChild(stat);

		cb.addEventListener("change", () => {
			setHidden(cb.checked);
			doApply(); // immediate on click
		});

		// Insert before the stock list container
		const root = document.getElementById("stockmarketroot");
		let container = null;
		if (root) {
			const list = root.querySelector('[class*="stockMarket___"]');
			if (list && list.parentNode) container = list.parentNode;
			else container = root;
		}
		if (!container) container = document.querySelector(".content-wrapper") || document.body;
		container.insertBefore(box, container.firstChild);

		doApply();
	}

	function waitForPage() {
		let tries = 0;
		const t = setInterval(() => {
			tries++;
			const rows = getStockRows();
			if (rows.length > 0) {
				clearInterval(t);
				log("Rows found after", tries, "tries. Count:", rows.length);
				buildBox();
				// Slow background re-apply — once every 1.5s
				// (handles tick rerenders, tab switches, new rows appearing)
				setInterval(() => {
					if (!document.getElementById("tt-hide-stocks-box")) buildBox();
					doApply();
				}, 1500);
				return;
			}
			if (tries > 100) {
				clearInterval(t);
				log("Timed out waiting for stock rows. URL:", location.href);
			}
		}, 300);
	}

	const style = document.createElement("style");
	style.textContent = `.tt-stock-hidden { display: none !important; }`;
	document.head.appendChild(style);

	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", waitForPage, { once: true });
	else waitForPage();
})();