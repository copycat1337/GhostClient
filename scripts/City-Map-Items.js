// ==UserScript==
// @name         TT — City Map Items
// @namespace    torntools-userscript
// @version      1.0.0
// @description  Highlight city items on the Torn city map (no API key needed)
// @match        https://*.torn.com/city.php*
// @run-at       document-idle
// ==/UserScript==

(function () {
	"use strict";

	const log = (...a) => console.log("[TT CityMap]", ...a);
	const BASE_HIGHLIGHT_SIZE = 38;
	const SYNC_ATTEMPT_INTERVAL = 250;
	const SYNC_ATTEMPT_LIMIT = 80;

	// Cross-world event names (same as TornTools) — so this script also picks up
	// the extension's items if it's running alongside.
	const CH = {
		SET_ITEMS: "CITY_ITEMS_MAP__SET_ITEMS",
		REQUEST_MODEL: "CITY_ITEMS_MAP__REQUEST_MODEL_ITEMS",
		MODEL_ITEMS: "CITY_ITEMS_MAP__MODEL_ITEMS",
		CLEAR: "CITY_ITEMS_MAP__CLEAR",
	};

	const state = {
		entries: [],
		overlays: new Map(), // entryId -> { entry, marker, latLng }
		syncTimer: undefined,
	};

	/* ---------- helpers ---------- */
	function isRecord(v) { return typeof v === "object" && v !== null; }
	function isLeafletMap(v) { return isRecord(v) && typeof v.addLayer === "function"; }
	function isLeafletOverlay(v) { return isRecord(v) && typeof v.divIcon === "function" && typeof v.marker === "function"; }
	function normalizeLatLng(ll) {
		if (!ll) return null;
		if (Array.isArray(ll)) return ll.length >= 2 && Number.isFinite(ll[0]) && Number.isFinite(ll[1]) ? [ll[0], ll[1]] : null;
		return Number.isFinite(ll.lat) && Number.isFinite(ll.lng) ? ll : null;
	}
	function getItemImageUrl(id) { return `https://www.torn.com/images/items/${id}/small.png`; }
	function isEntry(v) {
		return isRecord(v)
			&& typeof v.entryId === "string"
			&& typeof v.itemId === "number" && Number.isFinite(v.itemId)
			&& typeof v.name === "string"
			&& typeof v.td === "string"
			&& typeof v.x === "number" && Number.isFinite(v.x)
			&& typeof v.y === "number" && Number.isFinite(v.y);
	}

	/* ---------- CSS (matches TornTools city-item overlay) ---------- */
	const style = document.createElement("style");
	style.textContent = `
		.tt-city-item-overlay {
			background: transparent !important;
			border: none !important;
			display: flex !important;
			align-items: center;
			justify-content: center;
			pointer-events: auto;
		}
		.tt-city-item-overlay-content {
			display: flex;
			align-items: center;
			justify-content: center;
			width: ${BASE_HIGHLIGHT_SIZE}px;
			height: ${BASE_HIGHLIGHT_SIZE}px;
			border-radius: 50%;
			background: rgba(255, 255, 255, 0.9);
			border: 2px solid #4a90e2;
			box-shadow: 0 0 6px rgba(0, 0, 0, 0.4);
			overflow: hidden;
		}
		.tt-city-item-overlay-content img {
			width: 30px;
			height: 30px;
			object-fit: contain;
		}
		.dark-mode .tt-city-item-overlay-content {
			background: rgba(30, 30, 30, 0.9);
			border-color: #4a90e2;
		}
	`;
	document.head.appendChild(style);

	/* ---------- map / torn runtime ---------- */
	function getTornRuntime() {
		const t = window.torn;
		return isRecord(t) ? t : null;
	}
	function getMap() {
		const mapElement = document.querySelector("#map");
		const torn = getTornRuntime();
		const map = torn?.map?.lmap ?? mapElement?._leaflet_map;
		return isLeafletMap(map) ? map : null;
	}
	function getLatLngForEntry(entry) {
		if (!Number.isFinite(entry.x) || !Number.isFinite(entry.y)) return null;
		const tornMap = getTornRuntime()?.map;
		const L = window.L;
		try {
			if (tornMap?.getLPoint && L?.CRS?.EPSG3857?.pointToLatLng) {
				const point = [entry.x / 2, entry.y / 2];
				const leafletPoint = tornMap.getLPoint(point);
				return normalizeLatLng(L.CRS.EPSG3857.pointToLatLng(leafletPoint, tornMap.minZoom));
			}
		} catch (e) { log("latlng error", e); }
		return null;
	}

	/* ---------- items source ---------- */
	function getModelItems() {
		const model = getTornRuntime()?.model;
		if (!model) return [];
		try {
			const fullModel = model.get();
			if (Array.isArray(fullModel?.territoryUserItems)) return fullModel.territoryUserItems;
		} catch {}
		try {
			const userItems = model.get("territoryUserItems");
			if (Array.isArray(userItems)) return userItems;
		} catch {}
		return [];
	}

	// Map Torn's territoryUserItems shape into our entry shape.
	// Torn's item fields (as used by TornTools extension) typically include:
	//   ID (item id), armoryID / unique id, name, x, y, td, qty...
	// We accept a wide set of field names to be robust.
	function modelItemsToEntries(items) {
		const out = [];
		for (const it of items) {
			if (!isRecord(it)) continue;
			const itemId = Number(it.ID ?? it.itemId ?? it.itemID ?? it.item_id ?? it.id);
			if (!Number.isFinite(itemId)) continue;
			const x = Number(it.x ?? it.posX ?? it.pos_x);
			const y = Number(it.y ?? it.posY ?? it.pos_y);
			if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
			const entryId = String(it.armoryID ?? it.entryId ?? it.uniqueID ?? it.uid ?? `${itemId}-${x}-${y}`);
			out.push({
				entryId,
				itemId,
				name: String(it.name ?? it.itemName ?? ""),
				td: String(it.td ?? it.timeDetected ?? ""),
				x,
				y,
			});
		}
		return out;
	}

	/* ---------- overlays ---------- */
	function ensureOverlay(record, map, L) {
		const latLng = record.latLng;
		if (!latLng) return;
		try {
			if (record.marker?._map && record.marker._map !== map) removeOverlay(record);
			if (record.marker) {
				record.marker.setLatLng?.(latLng);
				updateOverlayElement(record);
				return;
			}
			const icon = L.divIcon({
				className: "tt-city-item-overlay city-item",
				html: `<span class="tt-city-item-overlay-content"><img src="${getItemImageUrl(record.entry.itemId)}" alt=""></span>`,
				iconSize: [BASE_HIGHLIGHT_SIZE, BASE_HIGHLIGHT_SIZE],
				iconAnchor: [BASE_HIGHLIGHT_SIZE / 2, BASE_HIGHLIGHT_SIZE / 2],
			});
			const marker = L.marker(latLng, {
				icon, interactive: true, keyboard: false, zIndexOffset: 1000,
			});
			if (typeof marker.addTo !== "function") return;
			marker.addTo(map);
			record.marker = marker;
			updateOverlayElement(record);
		} catch (e) {
			record.marker = null;
		}
	}

	function updateOverlayElement(record) {
		const element = record.marker?.getElement?.();
		if (!element) return;
		element.classList.add("tt-city-item-overlay", "city-item");
		element.dataset.id = record.entry.itemId.toString();
		element.dataset.itemId = record.entry.itemId.toString();
		element.dataset.entryId = record.entry.entryId;
		element.dataset.td = record.entry.td;
		element.removeAttribute("title");
		// Optional tooltip with name
		if (record.entry.name) element.setAttribute("title", record.entry.name);
	}

	function removeOverlay(record) {
		if (!record.marker) return;
		try {
			if (record.marker.remove) record.marker.remove();
			else record.marker.removeFrom?.(getMap());
		} catch {
			try { record.marker._map?.removeLayer?.(record.marker); } catch {}
		}
		record.marker = null;
	}

	function syncOverlays() {
		const map = getMap();
		const L = window.L;
		if (!map || !isLeafletOverlay(L)) return false;

		const activeIds = new Set(state.entries.map((e) => e.entryId));

		// remove stale
		for (const [id, rec] of state.overlays) {
			if (!activeIds.has(id)) { removeOverlay(rec); state.overlays.delete(id); }
		}
		// add / update
		for (const entry of state.entries) {
			let rec = state.overlays.get(entry.entryId);
			const latLng = getLatLngForEntry(entry);
			if (!latLng) continue;
			if (!rec) {
				rec = { entry, marker: null, latLng };
				state.overlays.set(entry.entryId, rec);
			} else {
				rec.entry = entry;
				rec.latLng = latLng;
			}
			ensureOverlay(rec, map, L);
		}
		return state.entries.every((e) => !!state.overlays.get(e.entryId)?.marker);
	}

	function scheduleSync() {
		let attempts = 0;
		syncOverlays();
		if (state.syncTimer) return;
		state.syncTimer = window.setInterval(() => {
			attempts++;
			if (syncOverlays() || attempts >= SYNC_ATTEMPT_LIMIT || !state.entries.length) {
				if (state.syncTimer) { window.clearInterval(state.syncTimer); state.syncTimer = undefined; }
			}
		}, SYNC_ATTEMPT_INTERVAL);
	}

	function clearOverlays() {
		state.entries = [];
		if (state.syncTimer) { window.clearInterval(state.syncTimer); state.syncTimer = undefined; }
		for (const rec of state.overlays.values()) removeOverlay(rec);
		state.overlays.clear();
	}

	function setEntries(entries) {
		state.entries = Array.isArray(entries) ? entries.filter(isEntry) : [];
		log("Set entries:", state.entries.length);
		scheduleSync();
	}

	/* ---------- sources of items ---------- */

	// 1. TornTools cross-world protocol (works if TornTools extension is also installed,
	//    or if you later add a "sender" script).
	window.addEventListener(CH.SET_ITEMS, (event) => {
		try {
			const raw = event.detail;
			const data = typeof raw === "string" ? JSON.parse(raw) : raw;
			if (data && Array.isArray(data.entries)) setEntries(data.entries);
		} catch (e) { log("bad SET_ITEMS payload", e); }
	});
	window.addEventListener(CH.CLEAR, () => clearOverlays());

	// 2. Request model items from whoever can supply them (extension or a helper).
	function requestModelItems() {
		try {
			window.dispatchEvent(new CustomEvent(CH.REQUEST_MODEL));
		} catch {}
	}
	// Also listen for responses on the model channel, though it's for the sender direction
	window.addEventListener(CH.MODEL_ITEMS, () => {});
	window.addEventListener("tt-information-response--modelItems", (e) => {
		try {
			const items = e.detail?.data?.items;
			if (Array.isArray(items)) setEntries(modelItemsToEntries(items));
		} catch {}
	});

	// 3. Direct read from Torn's own model (the game's own state).
	//    This is the primary no-API source — city items are in the page's model already.
	let triedDirect = 0;
	const directTimer = setInterval(() => {
		triedDirect++;
		const items = getModelItems();
		if (Array.isArray(items) && items.length) {
			const entries = modelItemsToEntries(items);
			if (entries.length) {
				log("Read", entries.length, "items directly from Torn's model");
				clearInterval(directTimer);
				setEntries(entries);
				// Continue to refresh from the model every 5s (items appear/disappear)
				setInterval(() => {
					const fresh = getModelItems();
					if (Array.isArray(fresh) && fresh.length) {
						const freshEntries = modelItemsToEntries(fresh);
						if (freshEntries.length) setEntries(freshEntries);
					}
				}, 5000);
			}
		} else if (triedDirect > 40) {
			clearInterval(directTimer);
			log("No items in Torn model yet; still listening for TornTools protocol events.");
			// Keep trying requestModelItems every 10s in case the helper appears later
			setInterval(() => requestModelItems(), 10000);
		}
	}, 500);

	// 4. Also try reading from Leaflet map markers already present (some Torn updates
	//    render item markers as Leaflet markers we could mirror). But better to rely on
	//    the model; the extension uses the model too.

	/* ---------- periodic sync (in case the map re-renders) ---------- */
	window.setInterval(() => {
		if (state.entries.length) syncOverlays();
	}, 1000);

	log("City Map Items ready");
})();