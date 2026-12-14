// ==UserScript==
// @name         TT — Company Stock Fill
// @namespace    torntools-userscript
// @version      1.0.0
// @description  Fill company stock order inputs with the previous day's sold quantities
// @match        https://*.torn.com/companies.php*
// @run-at       document-idle
// ==/UserScript==

(function () {
	"use strict";

	const log = (...a) => console.log("[TT CompanyFill]", ...a);

	/* ---------- styles ---------- */
	const style = document.createElement("style");
	style.textContent = `
		.tt-fill-stock-wrapper { position: relative; }
		.tt-fill-stock {
			letter-spacing: 0; font-size: 14px; font-weight: 700;
			position: absolute; bottom: 0; right: 10px;
			cursor: pointer; color: #678c00; user-select: none;
		}
		.tt-fill-stock:hover { text-decoration: underline; }
		.tt-fill-stock:active { transform: translateY(1px); }
	`;
	document.head.appendChild(style);

	/* ---------- react-friendly input setter ---------- */
	function updateReactInput(input, value) {
		const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
		if (nativeSetter) nativeSetter.call(input, value.toString());
		else input.value = value.toString();
		input.dispatchEvent(new Event("input", { bubbles: true }));
		input.dispatchEvent(new Event("change", { bubbles: true }));
		input.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true }));
		// Torn also listens to jQuery events on some pages
		if (window.jQuery) {
			try { window.jQuery(input).trigger("input").trigger("change"); } catch {}
		}
	}

	/* ---------- parse a number from text ---------- */
	function giveMeNumber(text) {
		if (!text) return 0;
		const n = parseInt(text.replace(/[^0-9]/g, ""));
		return Number.isFinite(n) ? n : 0;
	}

	/* ---------- fill all stock inputs with sold-daily ---------- */
	function fillStock() {
		// Company stock rows: .stock-list li:not(.total)
		const rows = document.querySelectorAll(".stock-list li:not(.total), .stock-list > li:not(.total)");
		if (!rows.length) { log("No stock rows found"); return; }

		let filled = 0;
		for (const row of rows) {
			const soldDailyEl = row.querySelector(".sold-daily");
			if (!soldDailyEl) continue;

			const soldDaily = giveMeNumber(soldDailyEl.textContent);
			if (soldDaily <= 0) continue;

			const input = row.querySelector("input[type='text'], input[type='number'], input.quantity, input[class*='quantity']");
			if (!input) continue;

			updateReactInput(input, soldDaily);
			filled++;
		}

		log("Filled", filled, "stock rows with previous day's sales");
	}

	/* ---------- add the Fill Stock button ---------- */
	function addFillButton() {
		if (document.querySelector(".tt-fill-stock")) return;

		// The TornTools version wraps the stock list title / header area
		const wrapper = document.querySelector(".stock-list-title, .stock-list")?.closest("div, section, form") || document.querySelector(".stock-list")?.parentElement;
		if (!wrapper) { log("No wrapper found for button"); return; }

		wrapper.classList.add("tt-fill-stock-wrapper");

		const btn = document.createElement("span");
		btn.className = "tt-fill-stock";
		btn.textContent = "Fill Stock";
		btn.title = "Fill with previous day's sold quantities";
		btn.addEventListener("click", (e) => {
			e.preventDefault();
			e.stopPropagation();
			fillStock();
		});

		wrapper.appendChild(btn);
		log("Fill Stock button added");
	}

	/* ---------- wait for the company stock page to render ---------- */
	function waitForStockPage() {
		let tries = 0;
		const t = setInterval(() => {
			tries++;
			const stockList = document.querySelector(".stock-list");
			if (stockList && stockList.querySelector("li:not(.total)")) {
				clearInterval(t);
				addFillButton();
				// Re-add button if the stock list re-renders (e.g. after ordering)
				new MutationObserver(() => {
					if (!document.querySelector(".tt-fill-stock")) {
						setTimeout(addFillButton, 200);
					}
				}).observe(document.body, { childList: true, subtree: true });
				return;
			}
			if (tries > 100) {
				clearInterval(t);
				log("Company stock page not detected (or no stock rows)");
			}
		}, 300);
	}

	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", waitForStockPage, { once: true });
	else waitForStockPage();
})();