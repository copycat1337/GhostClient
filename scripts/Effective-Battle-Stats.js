// ==UserScript==
// @name         TT — Effective Battle Stats
// @namespace    torntools-userscript
// @version      1.3.0
// @description  Effective battle stats = base × modifier, placed under Battle Stats on home, same color
// @match        https://*.torn.com/index.php*
// @match        https://*.torn.com/home.php*
// @run-at       document-idle
// ==/UserScript==

(function () {
	"use strict";

	const log = (...a) => console.log("[TT EBS]", ...a);

	function isHome() {
		const p = location.pathname;
		if (p !== "/index.php" && p !== "/home.php") return false;
		const page = new URL(location.href).searchParams.get("page");
		return !page || page === "home";
	}
	if (!isHome()) return;

	function convertToNumber(s) {
		if (!s) return NaN;
		const m = s.match(/-?[\d,]+(\.\d+)?/);
		return m ? Number(m[0].replaceAll(",", "")) : NaN;
	}
	function dropDecimals(n) { return parseInt(n.toString()); }
	function formatNumber(n) {
		if (typeof n !== "number") n = parseFloat(n) || 0;
		return Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
	}

	/* ---------- read the modifier for a row ---------- */
	// Modifier text examples from Torn:
	//   "+5%"  → +5%
	//   "-2%"  → -2%
	//   "-25%" → -25%
	//   "+0%"  → +0%
	//   ""     → no modifier (×1)
	//   "+100%" etc.
	// Torn sometimes shows the modifier in a `.mod` element; sometimes the row
	// uses a class instead (e.g. .debuff / .buff with title). We check both.
	function readModifier(row) {
		// 1. .mod text
		const modEl = row.querySelector(".mod");
		if (modEl) {
			const t = modEl.textContent.trim();
			const m = t.match(/([+-])\s*(\d+(?:\.\d+)?)\s*%/);
			if (m) {
				const sign = m[1] === "-" ? -1 : 1;
				const pct = parseFloat(m[2]);
				return 1 + (sign * pct) / 100;
			}
			// no % sign but has a number? try the whole text
			const n = parseFloat(t.replace(/[^\d.\-+]/g, ""));
			if (!Number.isNaN(n)) return 1 + n / 100;
			// empty mod → ×1
			return 1;
		}
		// 2. title/aria-label on the row (e.g. debuff "Strength -4%")
		const title = row.getAttribute?.("title") || row.querySelector("[title]")?.getAttribute?.("title");
		if (title) {
			const m = title.match(/([+-])\s*(\d+(?:\.\d+)?)\s*%/);
			if (m) {
				const sign = m[1] === "-" ? -1 : 1;
				const pct = parseFloat(m[2]);
				return 1 + (sign * pct) / 100;
			}
		}
		return 1;
	}

	/* ---------- find the Battle Stats container ---------- */
	function findBattleStatsContainer() {
		// Try to find a heading whose text is exactly "Battle Stats"
		let heading = null;
		for (const el of document.querySelectorAll("h5, h4, .title, [class*='title'], [class*='header']")) {
			if (el.textContent.trim() === "Battle Stats" && el.children.length === 0) { heading = el; break; }
		}
		if (!heading) {
			const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
			let node;
			while ((node = walker.nextNode())) {
				if (node.textContent.trim() === "Battle Stats") { heading = node.parentElement; break; }
			}
		}
		if (!heading) return null;

		// Walk up until a container that has ≥4 .desc AND some .mod (or a `.stats-row`-like row structure)
		let container = heading.parentElement;
		while (container && container !== document.body) {
			const descs = container.querySelectorAll(".desc");
			if (descs.length >= 4) {
				// require either .mod elements or rows with stat-like structure
				if (container.querySelectorAll(".mod").length >= 1) return container;
				// fall back: if the container has "Strength" text, accept
				if (container.textContent.includes("Strength")) return container;
			}
			container = container.parentElement;
		}
		return null;
	}

	/* ---------- row builders ---------- */
	function newRow(name, value) {
		const li = document.createElement("li");
		li.className = "stats-row";
		li.style.cssText = "display:flex;justify-content:space-between;padding:2px 6px;color:inherit;";

		const left = document.createElement("div");
		left.className = "divider";
		left.style.color = "inherit";
		const leftSpan = document.createElement("span");
		leftSpan.textContent = name;
		leftSpan.style.color = "inherit";
		left.appendChild(leftSpan);

		const right = document.createElement("div");
		right.className = "desc";
		right.style.color = "inherit";
		const rightSpan = document.createElement("span");
		rightSpan.textContent = value;
		rightSpan.style.color = "inherit";
		right.appendChild(rightSpan);

		li.appendChild(left);
		li.appendChild(right);
		return li;
	}

	/* ---------- compute + insert ---------- */
	async function run() {
		const container = findBattleStatsContainer();
		if (!container) { log("Battle Stats container not found"); return; }
		if (container.querySelector(".tt-effective-battle-stats")) return;

		const stats = ["Strength", "Defense", "Speed", "Dexterity"];
		const effectiveRows = [];
		let total = 0;

		// Find the actual stat rows: li (or row-like element) containing .desc + .mod
		// plus the row's name in text.
		const statRowEls = [];
		for (const li of container.querySelectorAll("li")) {
			const txt = li.textContent;
			const descEl = li.querySelector(".desc");
			if (!descEl) continue;
			// must contain one of the stat names
			for (const name of stats) {
				if (txt.includes(name) && !li.querySelector(".tt-effective-battle-stats")) {
					statRowEls.push({ li, name });
					break;
				}
			}
		}

		// In case rows are not <li>, look for div rows with .desc + .mod and stat text
		if (!statRowEls.length) {
			for (const div of container.querySelectorAll("div")) {
				if (div.children.length > 6) continue; // skip big containers
				const txt = div.textContent;
				const descEl = div.querySelector(".desc");
				if (!descEl) continue;
				for (const name of stats) {
					if (txt.includes(name)) { statRowEls.push({ li: div, name }); break; }
				}
				if (statRowEls.length >= 4) break;
			}
		}

		// Pair each stat name with its row (first matching row per name)
		const seen = new Set();
		for (const { li, name } of statRowEls) {
			if (seen.has(name)) continue;
			seen.add(name);

			const descEl = li.querySelector(".desc");
			if (!descEl) continue;

			const base = convertToNumber(descEl.textContent);
			if (Number.isNaN(base)) continue;

			const modifier = readModifier(li);
			const effective = dropDecimals(base * modifier);
			total += effective;
			effectiveRows.push(newRow(name, formatNumber(effective)));
		}

		// Fallback: if we couldn't match by name, use the flat .desc ordering (4 stats)
		if (!effectiveRows.length) {
			const descEls = Array.from(container.querySelectorAll(".desc")).slice(0, 4);
			const modEls = Array.from(container.querySelectorAll(".mod")).slice(0, 4);
			for (let i = 0; i < 4; i++) {
				const base = convertToNumber(descEls[i]?.textContent);
				if (Number.isNaN(base)) continue;
				const modifier = modEls[i] ? readModifier({ querySelector: () => modEls[i], getAttribute: () => null }) : 1;
				const effective = dropDecimals(base * modifier);
				total += effective;
				effectiveRows.push(newRow(stats[i], formatNumber(effective)));
			}
		}

		if (!effectiveRows.length) { log("Could not compute effective stats"); return; }

		const wrap = document.createElement("div");
		wrap.className = "tt-effective-battle-stats-wrap";
		wrap.style.cssText = "margin-top:8px;color:inherit;";

		const title = document.createElement("div");
		title.className = "tt-effective-battle-stats-title";
		title.textContent = "Effective Battle Stats";
		title.style.color = "inherit";
		wrap.appendChild(title);

		const ul = document.createElement("ul");
		ul.className = "tt-effective-battle-stats";
		ul.style.cssText = "list-style:none;padding:0;margin:0;color:inherit;";
		for (const row of effectiveRows) ul.appendChild(row);
		ul.appendChild(newRow("Total", formatNumber(total)));
		wrap.appendChild(ul);

		container.appendChild(wrap);
		log("Effective battle stats added. Computed:", effectiveRows.map((r) => r.textContent));
	}

	/* ---------- wait for Battle Stats, then run; re-run on stat change ---------- */
	const timer = setInterval(() => {
		const container = findBattleStatsContainer();
		if (!container) return;
		clearInterval(timer);
		run().catch((e) => console.error("[TT EBS]", e));
	}, 500);

	let lastSig = "";
	setInterval(() => {
		const container = findBattleStatsContainer();
		if (!container) return;
		// signature = stat text + modifier text (so we re-run if either changes)
		const sigParts = [];
		for (const li of container.querySelectorAll("li")) {
			if (!li.querySelector(".desc")) continue;
			sigParts.push(li.querySelector(".desc")?.textContent?.trim() || "");
			sigParts.push(li.querySelector(".mod")?.textContent?.trim() || "");
		}
		const sig = sigParts.join("|");
		if (sig && sig !== lastSig) {
			lastSig = sig;
			container.querySelector(".tt-effective-battle-stats-wrap")?.remove();
			run().catch(() => {});
		}
	}, 2000);
})();