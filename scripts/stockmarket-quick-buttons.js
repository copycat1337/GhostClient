// ==UserScript==
// @name         TT — Stocks Quick Buttons
// @namespace    torntools-userscript
// @version      1.0.0
// @description  Adds 300K / 1M / 3M quick-fill buttons under the TornTools money input on the stocks page
// @match        https://*.torn.com/page.php?sid=stocks*
// @run-at       document-idle
// ==/UserScript==

(function () {
	"use strict";

	const log = (...a) => console.log("[TT StockQuick]", ...a);
	const PRESETS = [
		{ label: "300K", value: "300k" },
		{ label: "1M",   value: "1m"   },
		{ label: "3M",   value: "3m"   },
	];

	/* ---------- styles ---------- */
	const style = document.createElement("style");
	style.textContent = `
		.tt-money-presets { display: flex; gap: 4px; margin-top: 3px; }
		.tt-money-presets button {
			flex: 1; cursor: pointer; padding: 2px 6px; font-size: 11px; font-weight: 600;
			border: 1px solid #6a8a2a; border-radius: 3px; background: #3a4a1a; color: #dfe8c8;
			transition: background 0.1s;
		}
		.tt-money-presets button:hover { background: #5a7a1a; color: #fff; }
		.tt-money-presets button:active { transform: translateY(1px); }
	`;
	document.head.appendChild(style);

	/* ---------- find the TornTools money input fields ---------- */
	function findMoneyInputs() {
		return Array.from(document.querySelectorAll(".tt-money-input input"));
	}

	/* ---------- attach preset buttons to one money-input wrapper ---------- */
	function attachPresets(wrapper) {
		if (!wrapper || wrapper.dataset.ttPresetsAttached) return;
		const input = wrapper.querySelector("input");
		if (!input) return;

		wrapper.dataset.ttPresetsAttached = "1";

		const row = document.createElement("div");
		row.className = "tt-money-presets";

		for (const preset of PRESETS) {
			const btn = document.createElement("button");
			btn.type = "button";
			btn.textContent = preset.label;
			btn.title = `Fill ${preset.value}`;
			btn.addEventListener("click", (e) => {
				e.preventDefault();
				e.stopPropagation();

				// Set value + fire input so the money-input script recalculates
				const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
				if (nativeSetter) nativeSetter.call(input, preset.value);
				else input.value = preset.value;
				input.dispatchEvent(new Event("input", { bubbles: true }));
				input.dispatchEvent(new Event("change", { bubbles: true }));

				// Visual feedback
				btn.style.background = "#7c9a2a";
				setTimeout(() => { btn.style.background = ""; }, 200);
			});
			row.appendChild(btn);
		}

		wrapper.appendChild(row);
	}

	/* ---------- scan all money inputs and attach presets ---------- */
	function scan() {
		const inputs = findMoneyInputs();
		for (const input of inputs) {
			const wrapper = input.closest(".tt-money-input");
			if (wrapper) attachPresets(wrapper);
		}
	}

	/* ---------- watch for the money inputs appearing (dropdowns open/close) ---------- */
	function observe() {
		new MutationObserver(() => {
			// debounce a touch
			clearTimeout(observe._t);
			observe._t = setTimeout(scan, 150);
		}).observe(document.body, { childList: true, subtree: true });
		scan();
		log("Quick-buttons watcher started");
	}

	/* ---------- wait for the stocks page, then start ---------- */
	function waitForStocksPage() {
		let tries = 0;
		const t = setInterval(() => {
			tries++;
			if (document.querySelector("[class*='stockMarket__']") || document.querySelector("li[class*='stockOwned__']")) {
				clearInterval(t);
				observe();
				return;
			}
			if (tries > 100) { clearInterval(t); log("Stocks page not detected"); }
		}, 300);
	}

	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", waitForStocksPage, { once: true });
	else waitForStocksPage();
})();