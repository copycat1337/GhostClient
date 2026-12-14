// ==UserScript==
// @name         TT — Faction Infobox
// @namespace    torntools-userscript
// @version      1.1.0
// @description  Fold/collapse the faction description + "Show more" checkbox (hidden by default)
// @match        https://*.torn.com/factions.php*
// @run-at       document-idle
// ==/UserScript==

(function () {
	"use strict";

	const STATE_KEY = "tt_faction_infobox";
	function getState() { try { return JSON.parse(localStorage.getItem(STATE_KEY) || "{}"); } catch { return {}; } }
	function setState(s) { localStorage.setItem(STATE_KEY, JSON.stringify(s)); }

	function getSearchParameters() { return new URL(location.href).searchParams; }
	function getHashParameters() {
		let hash = location.hash;
		if (hash.startsWith("#/") || hash.startsWith("#!")) hash = hash.slice(2);
		else if (hash.startsWith("#") || hash.startsWith("/")) hash = hash.slice(1);
		if (!hash.startsWith("!")) hash = `?${hash}`;
		return new URLSearchParams(hash);
	}
	function getFactionSubpage() {
		const hash = location.hash.replace("#/", "");
		if (!hash || hash.includes("war/")) return "main";
		const params = getHashParameters();
		if (params.has("tab")) return params.get("tab");
		if (hash.startsWith("#faction-")) return hash.slice("#faction-".length);
		return "";
	}

	function svgCaretRight(size = "15px", cls = "") {
		const ns = "http://www.w3.org/2000/svg";
		const s = document.createElementNS(ns, "svg");
		s.setAttribute("viewBox", "0 0 256 256");
		s.setAttribute("fill", "currentColor");
		s.setAttribute("width", size);
		s.setAttribute("height", size);
		if (cls) s.setAttribute("class", cls);
		const p = document.createElementNS(ns, "path");
		p.setAttribute("d", "M181.66,133.66l-80,80A8,8,0,0,1,88,208V48a8,8,0,0,1,13.66-5.66l80,80A8,8,0,0,1,181.66,133.66Z");
		s.appendChild(p);
		return s;
	}
	function svgCaretDown(size = "15px", cls = "") {
		const ns = "http://www.w3.org/2000/svg";
		const s = document.createElementNS(ns, "svg");
		s.setAttribute("viewBox", "0 0 256 256");
		s.setAttribute("fill", "currentColor");
		s.setAttribute("width", size);
		s.setAttribute("height", size);
		if (cls) s.setAttribute("class", cls);
		const p = document.createElementNS(ns, "path");
		p.setAttribute("d", "M213.66,101.66l-80,80a8,8,0,0,1-11.32,0l-80-80A8,8,0,0,1,48,88H208a8,8,0,0,1,5.66,13.66Z");
		s.appendChild(p);
		return s;
	}

	const style = document.createElement("style");
	style.textContent = `
		.tt-collapse-infobox { margin-left: 6px; cursor: pointer; vertical-align: middle; display: inline-block; }
		.tt-foldable.folded { display: none; }
		.tt-infobox-title { cursor: pointer; }
		.tt-options.tt-full-infobox { display: inline-block; margin-left: 12px; font-weight: normal; font-size: 12px; color: inherit; }
		.tt-options.tt-full-infobox input { vertical-align: middle; margin-right: 4px; cursor: pointer; }
		.tt-options.tt-full-infobox label { color: inherit; cursor: pointer; }
		.faction-description.prevent-overflow { max-height: none !important; overflow: visible !important; }
		.faction-description.tt-hidden-desc { display: none !important; }
	`;
	document.head.appendChild(style);

	function waitFor(selector, timeout = 10000) {
		return new Promise((resolve) => {
			const found = document.querySelector(selector);
			if (found) return resolve(found);
			const timer = setTimeout(() => { observer.disconnect(); resolve(null); }, timeout);
			const observer = new MutationObserver(() => {
				const el = document.querySelector(selector);
				if (el) { clearTimeout(timer); observer.disconnect(); resolve(el); }
			});
			observer.observe(document.body, { childList: true, subtree: true });
		});
	}

	async function applyInfobox() {
		const isInternal = getSearchParameters().get("step") === "your";
		if (!isInternal && getSearchParameters().get("step") !== "profile") return;

		let title, description, key;

		if (isInternal) {
			if (getFactionSubpage() === "info") {
				title = await waitFor(".faction-title");
				description = document.querySelector(".faction-description");
				key = "faction_description";
			} else {
				title = await waitFor("#faction-main [data-title='announcement'][role='heading']");
				description = title?.nextElementSibling ?? null;
				key = "faction_announcement";
			}
		} else {
			title = await waitFor(".faction-title");
			description = document.querySelector(".faction-description");
			key = "faction_description";
		}

		if (!title || !description) return;

		const state = getState();

		// --- Fold caret ---
		if (!title.classList.contains("tt-foldable-infobox")) {
			title.classList.add("tt-foldable-infobox");
			description.classList.add("tt-foldable");

			const arrow = svgCaretRight("15px", "tt-collapse-infobox");
			title.appendChild(arrow);

			const foldKey = key + "_fold";
			fold(state[foldKey] ?? false);

			title.addEventListener("click", (e) => {
				if (e.target.closest(".tt-options.tt-full-infobox")) return;
				fold(null);
			});

			function fold(newState) {
				if (newState === null) newState = description.classList.toggle("folded");
				else description.classList.toggle("folded", newState);

				arrow.innerHTML = "";
				arrow.appendChild(newState ? svgCaretRight("15px") : svgCaretDown("15px"));
				title.classList.toggle("folded", newState);

				const s = getState();
				s[foldKey] = newState;
				setState(s);
			}
		}

		// --- "Show more" checkbox: hide the description by default ---
		if (!title.classList.contains("tt-infobox-title")) {
			title.classList.add("tt-infobox-title");
			const showKey = key + "_show_more";
			const checkboxId = "tt-show-more-cb-" + Math.random().toString(36).slice(2, 9);

			const cb = document.createElement("input");
			cb.type = "checkbox";
			cb.id = checkboxId;
			const label = document.createElement("label");
			label.htmlFor = checkboxId;
			label.textContent = "Show more";

			// Default = hidden (false). Only show if the user has previously checked "Show more".
			let showMore = state[showKey] === true;
			cb.checked = showMore;
			applyVisibility(showMore);

			const wrap = document.createElement("div");
			wrap.className = "tt-options tt-full-infobox";
			wrap.appendChild(cb);
			wrap.appendChild(label);
			title.appendChild(wrap);

			cb.addEventListener("change", () => {
				showMore = cb.checked;
				applyVisibility(showMore);
				const s = getState();
				s[showKey] = showMore;
				setState(s);
			});

			function applyVisibility(show) {
				if (show) {
					description.classList.remove("tt-hidden-desc");
					description.classList.add("prevent-overflow");
				} else {
					description.classList.add("tt-hidden-desc");
					description.classList.remove("prevent-overflow");
				}
			}
		}
	}

	async function start() {
		await applyInfobox();

		let lastUrl = location.href;
		new MutationObserver(() => {
			if (location.href !== lastUrl) {
				lastUrl = location.href;
				applyInfobox().catch(() => {});
			}
		}).observe(document.body, { childList: true, subtree: true });
	}

	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
	else start();
})();