// ==UserScript==
// @name         TT — Bar Links
// @namespace    torntools-userscript
// @version      1.0.0
// @description  Nerve bar → crimes.php, Energy bar → gym.php (or hunting in South Africa)
// @match        https://*.torn.com/*
// @run-at       document-idle
// ==/UserScript==

(function () {
	"use strict";

	const LINKS = {
		gym: "https://www.torn.com/gym.php",
		hunting: "https://www.torn.com/index.php?page=hunting",
		crimes: "https://www.torn.com/crimes.php",
	};

	const isFlying = () => document.body?.dataset.traveling === "true";
	const isAbroad = () => !isFlying() && document.body?.dataset.abroad === "true";
	const isInSouthAfrica = () => isAbroad() && document.body.dataset.country === "south-africa";

	const BAR_LINKS = {
		"[class*='bar__'][class*='energy__']": () => (isInSouthAfrica() ? LINKS.hunting : LINKS.gym),
		"[class*='bar__'][class*='nerve___']": () => LINKS.crimes,
	};

	function onClick(event) {
		const bar = event.target.closest("[class*='bar___']");
		if (!bar) return;

		const entry = Object.entries(BAR_LINKS).find(([selector]) => bar.matches(selector));
		if (!entry) return;

		const link = entry[1]();
		let target = "_self";
		let features;

		if (event.ctrlKey || event.metaKey) {
			target = "_blank";
			features = "width=1200,height=800";
		} else if (event.button === 1 || event.shiftKey) {
			target = "_blank";
		}

		window.open(link, target, features);
	}

	function applyBarLinks() {
		for (const selector of Object.keys(BAR_LINKS)) {
			const bar = document.querySelector(selector);
			if (!bar || bar.dataset.ttBarLink) continue;
			bar.dataset.ttBarLink = "1";

			bar.removeAttribute("href");
			bar.addEventListener("click", onClick);
			bar.addEventListener("mouseup", (e) => {
				if (e.button !== 1) return;
				onClick(e);
			});
			bar.addEventListener("mousedown", (e) => {
				if (e.button !== 1) return;
				e.preventDefault();
				e.stopImmediatePropagation();
			});

			bar.classList.add("bar-link");
			bar.style.cursor = "pointer";
		}
	}

	function start() {
		// Wait until at least one bar exists, then attach.
		const timer = setInterval(() => {
			const bar = document.querySelector("[class*='bar__'][class*='nerve___'], [class*='bar__'][class*='energy__']");
			if (!bar) return;
			clearInterval(timer);
			applyBarLinks();
			// Re-apply on DOM changes (sidebar re-renders)
			new MutationObserver(() => applyBarLinks()).observe(document.body, { childList: true, subtree: true });
		}, 200);
	}

	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
	else start();
})();