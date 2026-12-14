// ==UserScript==
// @name         TT — Item Values
// @namespace    torntools-userscript
// @version      1.7.0
// @description  Item prices on item page + one Total Value at top of bazaar/display case
// @match        https://*.torn.com/item.php*
// @match        https://*.torn.com/bazaar.php*
// @match        https://*.torn.com/displaycase.php*
// @run-at       document-idle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_xmlhttpRequest
// @connect      api.torn.com
// ==/UserScript==

(function () {
	"use strict";

	const log = (...a) => console.log("[TT ItemValues]", ...a);
	const API_KEY = () => GM_getValue("tt_api_key", "");
	const PRICE_COLOR = "#39ff14";

	const isMobile = () => window.innerWidth <= 1000;
	function el(o) {
		const e = document.createElement(o.type);
		if (o.class) e.className = o.class;
		if (o.text !== undefined) e.textContent = o.text;
		if (o.children) for (const c of o.children) e.appendChild(c);
		if (o.style) for (const [k, v] of Object.entries(o.style)) e.style.setProperty(k, v);
		return e;
	}
	function fmt(n, opts = {}) {
		if (typeof n !== "number") n = parseFloat(n) || 0;
		return (n < 0 ? "-" : "") + (opts.currency ? "$" : "") + Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
	}
	function getPage() { return location.pathname.slice(1).replace(/\.php$/, ""); }

	const style = document.createElement("style");
	style.textContent = `
		.tt-item-price { color: ${PRICE_COLOR} !important; margin-left: 4px; font-weight: normal; }
		.tt-item-quantity { color: #aaa !important; }
		.tt-total-value { color: ${PRICE_COLOR} !important; font-weight: 600; padding: 6px 10px; margin: 6px 0; font-size: 14px; background: rgba(0,0,0,0.25); border-radius: 4px; display: inline-block; }
		.tt-iv-key-panel { position: fixed; top: 36px; right: 8px; z-index: 99999; background: #fff; color: #333; border: 1px solid #ccc; border-radius: 6px; box-shadow: 0 2px 10px rgba(0,0,0,0.2); padding: 8px; font-size: 12px; width: 230px; font-family: Arial, sans-serif; }
	`;
	document.head.appendChild(style);

	/* ---------- tiny key panel ---------- */
	let keyPanel = null;
	function ensureKeyPanel() {
		if (API_KEY() || keyPanel) return;
		const p = el({ type: "div", class: "tt-iv-key-panel" });
		p.style.cssText = "position:fixed;top:36px;right:8px;z-index:99999;background:#fff;color:#333;border:1px solid #ccc;border-radius:6px;box-shadow:0 2px 10px rgba(0,0,0,0.2);padding:8px;font-size:12px;width:230px;font-family:Arial,sans-serif;";
		p.appendChild(el({ type: "div", text: "Torn API key (item prices)", style: { fontWeight: "600", marginBottom: "4px" } }));
		const input = el({ type: "input", style: { width: "100%", boxSizing: "border-box", padding: "4px", fontSize: "12px", marginBottom: "6px" } });
		input.type = "text"; input.placeholder = "API key";
		p.appendChild(input);
		const row = el({ type: "div", style: { display: "flex", gap: "4px" } });
		const save = el({ type: "button", text: "Save + load", style: { flex: "1", cursor: "pointer", padding: "4px" } });
		save.addEventListener("click", async () => {
			GM_setValue("tt_api_key", input.value.trim());
			save.disabled = true; save.textContent = "Loading...";
			const ok = await loadItems(true);
			if (ok) { if (p.parentElement) p.remove(); keyPanel = null; applyToPage(); }
			else { save.disabled = false; save.textContent = "Save + load"; }
		});
		const close = el({ type: "button", text: "Close", style: { cursor: "pointer", padding: "2px 8px" } });
		close.addEventListener("click", () => { p.remove(); keyPanel = null; });
		row.appendChild(save); row.appendChild(close);
		p.appendChild(row);
		document.body.appendChild(p);
		keyPanel = p;
	}

	/* ---------- fetch torn/items (cached 30m) ---------- */
	let itemsMap = GM_getValue("tt_items_map", null);
	let itemsLoadedAt = GM_getValue("tt_items_loaded_at", 0);

	function loadItems(force = false) {
		const apiKey = API_KEY();
		if (!apiKey) return Promise.resolve(!!itemsMap);
		const fresh = Date.now() - itemsLoadedAt < 30 * 60 * 1000;
		if (itemsMap && fresh && !force) return Promise.resolve(true);
		log("Fetching torn/items ...");
		const url = "https://api.torn.com/v2/torn/items?selections=items&comment=TornTools-userscript";
		return new Promise((resolve) => {
			GM_xmlhttpRequest({
				method: "GET", url,
				headers: { Authorization: `ApiKey ${apiKey}`, "X-Http-Status-Codes": "true" },
				timeout: 15000,
				onload: (res) => {
					try {
						const data = JSON.parse(res.responseText);
						if (data.error) { log("API error:", data.error); return resolve(false); }
						if (!Array.isArray(data.items)) { log("No items array"); return resolve(false); }
						const map = {};
						for (const it of data.items) map[it.id] = it;
						itemsMap = map;
						GM_setValue("tt_items_map", map);
						GM_setValue("tt_items_loaded_at", Date.now());
						log("Loaded", Object.keys(map).length, "items");
						resolve(true);
					} catch (e) { log("Parse error", e); resolve(false); }
				},
				onerror: () => { log("Network error"); resolve(false); },
				ontimeout: () => { log("Timeout"); resolve(false); },
			});
		});
	}

	/* ---------- extract item id + qty ---------- */
	function extractItemInfo(row) {
		if (!row || !row.querySelectorAll) return null;
		let id = null;
		const dataItem = row.dataset?.item || row.dataset?.itemid || row.dataset?.itemId || row.dataset?.itemID;
		if (dataItem) id = parseInt(dataItem);
		if (!id) {
			const img = row.querySelector("img[src*='/images/items/']");
			if (img) {
				const m = img.src.match(/\/images\/items\/(\d+)\//);
				if (m) id = parseInt(m[1]);
			}
		}
		if (!id) return null;

		let qty = 1;
		const qtyCandidates = [
			row.querySelector(".item-amount.qty"),
			row.querySelector("[class*='itemAmount'][class*='qty']"),
			row.querySelector(".item-amount"),
			row.querySelector("[class*='qty']"),
			row.querySelector("[class*='amount']"),
			row.querySelector("[data-amount]"),
			row.querySelector("[data-qty]"),
		].filter(Boolean);
		for (const el of qtyCandidates) {
			const txt = el.textContent?.replace(/[^\d]/g, "") || "";
			const v = parseInt(txt);
			if (Number.isFinite(v) && v > 0) { qty = v; break; }
			const attr = el.getAttribute?.("data-amount") || el.getAttribute?.("data-qty");
			if (attr) { const v2 = parseInt(attr); if (Number.isFinite(v2) && v2 > 0) { qty = v2; break; } }
		}
		if (qty === 1) {
			const m = row.textContent.match(/(?:×|x)\s*(\d+)/i) || row.textContent.match(/(\d+)\s*x\b/i);
			if (m) { const v = parseInt(m[1]); if (v > 0) qty = v; }
		}
		return { id, qty };
	}

	/* ---------- per-item price (item page only) ---------- */
	function addPriceToRow(row, force = false) {
		if (!row || !itemsMap) return false;
		const info = extractItemInfo(row);
		if (!info) return false;
		const { id, qty } = info;
		const fullItem = itemsMap[id];
		if (!fullItem) return false;

		const price = fullItem.value?.market_price ?? 0;
		const nameWrap = row.querySelector(".name-wrap") || row.querySelector("[class*='nameWrap']") || row.querySelector("[class*='name-wrap']");
		const bonusesWrap = row.querySelector(".bonuses-wrap") || row.querySelector("[class*='bonusesWrap']") || row.querySelector("[class*='bonuses-wrap']");
		const parent = isMobile() ? (nameWrap || bonusesWrap) : (bonusesWrap || nameWrap);
		if (!parent) return false;

		const existing = parent.querySelector(".tt-item-price");
		if (existing) { if (!force) return true; existing.remove(); }

		let pe;
		if (bonusesWrap) pe = el({ type: "li", class: "tt-item-price fl" });
		else {
			pe = el({ type: "span", class: "tt-item-price" });
			if (row.querySelector("button.group-arrow")) pe.style.setProperty("padding-right", "30px", "important");
		}
		pe.style.cssText = `color:${PRICE_COLOR} !important;margin-left:4px;font-weight:normal;`;
		const total = qty * price;
		if (total) {
			if (qty === 1) pe.appendChild(el({ type: "span", text: fmt(price, { currency: true }) }));
			else {
				pe.appendChild(el({ type: "span", text: fmt(price, { currency: true }) + " | " }));
				pe.appendChild(el({ type: "span", class: "tt-item-quantity", text: `${qty}x = `, style: { color: "#aaa" } }));
				pe.appendChild(el({ type: "span", text: fmt(total, { currency: true }) }));
			}
		} else if (price === 0) pe.textContent = "N/A";
		else pe.textContent = fmt(price, { currency: true });
		parent.appendChild(pe);
		return true;
	}

	/* ---------- ITEM PAGE ---------- */
	function applyItemPage() {
		const getVisibleTab = () =>
			document.querySelector("ul.items-cont.tab-menu-cont[style='display: block;'], ul.items-cont.tab-menu-cont:not([style])");
		const scanVisibleTab = () => {
			const tab = getVisibleTab();
			if (!tab) return;
			for (const r of tab.querySelectorAll(":scope > li[data-item]")) addPriceToRow(r);
		};
		let tries = 0;
		const wait = setInterval(() => {
			const tab = getVisibleTab();
			if (tab && tab.querySelector("li[data-item]")) { clearInterval(wait); scanVisibleTab(); attachItemPageObservers(); return; }
			if (++tries > 100) clearInterval(wait);
		}, 300);

		function attachItemPageObservers() {
			const menu = document.querySelector("ul.items-cont.tab-menu-cont");
			if (menu) new MutationObserver(() => setTimeout(scanVisibleTab, 100))
				.observe(menu, { attributes: true, attributeFilter: ["style"], subtree: true });
			document.addEventListener("click", (e) => {
				if (e.target.closest("#categoriesList > li")) setTimeout(scanVisibleTab, 400);
			});
		}
	}

	/* ---------- BAZAAR / DISPLAY CASE — ONE total at the top ---------- */
	function applyInventoryPage() {
		const page = getPage();

		// Collect item rows: for each /images/items/ image, climb up to its row
		// element, stopping before we hit a container that holds many images.
		function getItemRows() {
			const imgs = Array.from(document.querySelectorAll("img[src*='/images/items/']"));
			const rows = new Set();
			for (const img of imgs) {
				let node = img;
				while (node && node.parentElement) {
					const p = node.parentElement;
					const imgCount = p.querySelectorAll("img[src*='/images/items/']").length;
					if (imgCount > 1) break;
					node = p;
				}
				if (node) rows.add(node);
			}
			return Array.from(rows);
		}

		// Find the single highest common ancestor of all item rows, but stop before
		// going above the "main content" — this is where we put the one total.
		function findMainListContainer(rows) {
			if (!rows.length) return null;
			let common = rows[0].parentElement;
			for (const row of rows) {
				// climb common until it contains this row
				while (common && !common.contains(row)) {
					common = common.parentElement;
				}
			}
			if (!common) return null;
			// Climb a little further so the total sits above the list, not inside it
			while (common && common.parentElement && !common.parentElement.matches("body, .content-wrapper, #mainContainer")) {
				common = common.parentElement;
			}
			return common;
		}

		function removeOldTotal() {
			for (const el of document.querySelectorAll(".tt-total-value")) el.remove();
		}

		function addTotal() {
			const rows = getItemRows();
			if (!rows.length) return;

			let total = 0, count = 0;
			for (const row of rows) {
				const info = extractItemInfo(row);
				if (!info) continue;
				const fullItem = itemsMap[info.id];
				if (!fullItem) continue;
				total += (fullItem.value?.market_price ?? 0) * info.qty;
				count++;
			}
			if (count === 0) return;

			const container = findMainListContainer(rows);
			if (!container) return;

			removeOldTotal();

			const totalEl = el({ type: "div", class: "tt-total-value" });
			totalEl.style.cssText = `color:${PRICE_COLOR} !important;font-weight:600;padding:6px 10px;margin:6px 0;font-size:14px;background:rgba(0,0,0,0.25);border-radius:4px;display:inline-block;`;
			totalEl.textContent = `Total Value: ${fmt(total, { currency: true })} (${count} items)`;
			container.insertBefore(totalEl, container.firstChild);
		}

		// Initial scan
		setTimeout(() => {
			addTotal();
			log(`[${page}] rows:`, getItemRows().length);
		}, 600);

		// Debounced rescans (no freeze)
		let timer = null;
		new MutationObserver(() => {
			if (timer) return;
			timer = setTimeout(() => { timer = null; addTotal(); }, 900);
		}).observe(document.body, { childList: true, subtree: true });

		setInterval(addTotal, 4000);
	}

	/* ---------- entry ---------- */
	function applyToPage() {
		const page = getPage();
		if (page === "item") applyItemPage();
		else if (page === "bazaar") applyInventoryPage();
		else if (page === "displaycase") applyInventoryPage();
	}

	async function main() {
		const ok = await loadItems();
		if (!ok && !itemsMap) { ensureKeyPanel(); return; }
		applyToPage();
	}

	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", main, { once: true });
	else main();
})();