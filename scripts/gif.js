// ==UserScript==
// @name         Torn Show Images and Gifs in Chat
// @description  Direct inject images and gifs in chat with a tenor/giphy search and Pasteboard image uploads
// @namespace    http://tampermonkey.net/
// @version      3.0
// @author       Deviyl[3722358]
// @icon         https://raw.githubusercontent.com/deviyl/media/refs/heads/main/icons/devicon.png
// @license      MIT
// @match        https://www.torn.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      tenor.com
// @connect      giphy.com
// @connect      prnt.sc
// @connect      pasteboard.co
// @run-at       document-idle
// ==/UserScript==
 
(function () {
    'use strict';
 
    const CHAT_ROOT_ID = 'chatRoot';
    const FETCH_TIMEOUT_MS = 12000;
    const LINK_SETTLE_DELAY_MS = 300;
    const NEAR_BOTTOM_THRESHOLD_PX = 60;
    const SEARCH_RESULTS_LIMIT = 24;
    const PASTEBOARD_UPLOAD_URL = 'https://www.pasteboard.co/api/upload';
    const PASTEBOARD_MAX_FILE_SIZE = 5 * 1024 * 1024;
 
    const GIF_CACHE_STORAGE_KEY = 'dt_tenor_gif_cache_v1';
    const GIF_CACHE_MAX_ENTRIES = 300;
    const SHOW_GIFS_STORAGE_KEY = 'dt_tenor_show_gifs';
    const HIDE_LINK_STORAGE_KEY = 'dt_tenor_hide_link';
    const SEARCH_ENGINE_STORAGE_KEY = 'dt_tenor_search_engine';
    const SUPPRESS_GIF_CLICKING_STORAGE_KEY = 'dt_tenor_suppress_gif_clicking';
 
    const HIDDEN_LINK_CLASS = 'dt-tenor-link-hidden';
 
    const TENOR_ICON_URL = 'https://www.google.com/s2/favicons?sz=64&domain=tenor.com';
    const GIPHY_ICON_URL = 'https://www.google.com/s2/favicons?sz=64&domain=giphy.com';
 
    const POPUP_OFFSET_LEFT = 230;
    const POPUP_OFFSET_TOP_COLLAPSED = 100;
    const POPUP_OFFSET_TOP_EXPANDED = 320;
 
    const SHARE_SCRIPT_URL = 'https://greasyfork.org/en/scripts/596433-torn-show-images-and-gifs-in-chat';
    const SHARE_LINK_HTML = `<a href="${SHARE_SCRIPT_URL}">Download Show Images and Gifs in Chat</a>`;
 
    const TENOR_LINK_PATTERN = /^https?:\/\/([a-z0-9-]+\.)*tenor\.com\//i;
    const GIPHY_LINK_PATTERN = /^https?:\/\/([a-z0-9-]+\.)*giphy\.com\//i;
    const LIGHTSHOT_LINK_PATTERN = /^https?:\/\/([a-z0-9-]+\.)*prnt\.sc\//i;
    const GENERIC_IMAGE_EXT_PATTERN = /\.(jpe?g|png|gif|webp)(\?[^\s"'<>]*)?$/i;
    const TENOR_CDN_GIF_PATTERN = /https:\/\/media[0-9]*\.tenor\.com\/[^\s"'<>\\]+?\.gif/i;
    const TENOR_CDN_GIF_PATTERN_G = /https:\/\/media[0-9]*\.tenor\.com\/[^\s"'<>\\]+?\.gif/gi;
 
    const SITE_IMAGE_RESOLVERS = [
        {
            name: 'pasteboard',
            test: (url) => /(^|\.)pasteboard\.co$/i.test(url.hostname),
            resolve: (url) => {
                const match = url.pathname.match(/\/([A-Za-z0-9_-]+\.(?:jpe?g|png|gif|webp))$/i);
                return match ? `https://gcdnb.pbrd.co/images/${match[1]}` : null;
            },
        },
    ];
 
    let resolvedGifCache;
    try { resolvedGifCache = new Map(Object.entries(JSON.parse(GM_getValue(GIF_CACHE_STORAGE_KEY, '{}')))); }
    catch (e) { resolvedGifCache = new Map(); }
 
    let cacheSaveTimer = null;
    const pendingLinkTimers = new Map();
    const scrollContainerAtBottom = new WeakMap();
    const watchedScrollContainers = new WeakSet();
 
    let showGifs = GM_getValue(SHOW_GIFS_STORAGE_KEY, true);
    let hideLinkText = GM_getValue(HIDE_LINK_STORAGE_KEY, true);
    let searchEngine = GM_getValue(SEARCH_ENGINE_STORAGE_KEY, 'tenor');
    let suppressGifClicking = GM_getValue(SUPPRESS_GIF_CLICKING_STORAGE_KEY, false);
 
    let searchPopup, searchTargetTextarea, searchTriggerBtn;
    let uploadPopup, uploadTargetTextarea, uploadTriggerBtn, uploadFile = null;
 
    function persistGifCache() {
        clearTimeout(cacheSaveTimer);
        cacheSaveTimer = setTimeout(() => {
            if (resolvedGifCache.size > GIF_CACHE_MAX_ENTRIES) {
                const overflow = resolvedGifCache.size - GIF_CACHE_MAX_ENTRIES;
                [...resolvedGifCache.keys()].slice(0, overflow).forEach(key => resolvedGifCache.delete(key));
            }
            GM_setValue(GIF_CACHE_STORAGE_KEY, JSON.stringify(Object.fromEntries(resolvedGifCache)));
        }, 500);
    }
 
    function httpGet(url) {
        return new Promise((resolve) => {
            GM_xmlhttpRequest({
                method: 'GET', url, timeout: FETCH_TIMEOUT_MS,
                onload: (res) => resolve(res.status >= 200 && res.status < 300 ? res.responseText : null),
                onerror: () => resolve(null),
                ontimeout: () => resolve(null),
            });
        });
    }
 
    function uploadToPasteboard(file) {
        return new Promise((resolve, reject) => {
            const formData = new FormData();
            formData.append('file', file, file.name || 'image.png');
            GM_xmlhttpRequest({
                method: 'POST',
                url: PASTEBOARD_UPLOAD_URL,
                data: formData,
                timeout: FETCH_TIMEOUT_MS,
                onload: (res) => {
                    if (res.status < 200 || res.status >= 300) {
                        reject(new Error(`Upload failed (${res.status})`));
                        return;
                    }
                    let data = null;
                    try { data = JSON.parse(res.responseText); } catch (e) {}
                    const url = data?.url || data?.image?.url || data?.result?.url || data?.data?.url || res.responseText.match(/https?:\/\/(?:www\.)?pasteboard\.co\/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9]+)?/)?.[0] || null;
                    if (url) resolve(url.startsWith('/') ? `https://pasteboard.co${url}` : url);
                    else reject(new Error('Pasteboard did not return an image URL.'));
                },
                onerror: () => reject(new Error('Could not connect to Pasteboard.')),
                ontimeout: () => reject(new Error('Pasteboard upload timed out.')),
            });
        });
    }
 
    function resolveDirectImage(href) {
        let parsedUrl;
        try { parsedUrl = new URL(href); } catch (e) { return null; }
        for (const site of SITE_IMAGE_RESOLVERS) {
            if (site.test(parsedUrl)) return site.resolve(parsedUrl) || null;
        }
        return GENERIC_IMAGE_EXT_PATTERN.test(href) ? href : null;
    }
 
    function extractTenorGifUrlFromHtml(html) {
        try {
            const doc = new DOMParser().parseFromString(html, 'text/html');
            const ogImage = doc.querySelector('meta[property="og:image"]')?.getAttribute('content') || '';
            if (TENOR_CDN_GIF_PATTERN.test(ogImage)) return ogImage;
            const contentUrlEl = doc.querySelector('[itemprop="contentUrl"]');
            const contentUrl = contentUrlEl?.getAttribute('content') || contentUrlEl?.getAttribute('src') || '';
            if (TENOR_CDN_GIF_PATTERN.test(contentUrl)) return contentUrl;
        } catch (e) {}
        return html.match(TENOR_CDN_GIF_PATTERN)?.[0] || null;
    }
 
    async function resolveTenorGifUrl(href) {
        if (resolvedGifCache.has(href)) return resolvedGifCache.get(href);
        const html = await httpGet(href);
        const gifUrl = html ? extractTenorGifUrlFromHtml(html) : null;
        resolvedGifCache.set(href, gifUrl);
        persistGifCache();
        return gifUrl;
    }
 
    function deriveGiphyImageUrl(href) {
        try {
            const parsedUrl = new URL(href);
            if (/\.(gif|webp)(\?.*)?$/i.test(parsedUrl.pathname)) return href;
            const match = parsedUrl.pathname.match(/\/(?:gifs|embed|clips|stickers)\/(?:[\w]+-)*([A-Za-z0-9]+)\/?$/);
            return match ? `https://media.giphy.com/media/${match[1]}/giphy.gif` : null;
        } catch (e) {
            return null;
        }
    }
 
    function resolveGiphyGifUrl(href) {
        if (resolvedGifCache.has(href)) return resolvedGifCache.get(href);
        const gifUrl = deriveGiphyImageUrl(href);
        resolvedGifCache.set(href, gifUrl);
        persistGifCache();
        return gifUrl;
    }
 
    function extractLightshotImageUrl(html) {
        try {
            const doc = new DOMParser().parseFromString(html, 'text/html');
            return doc.querySelector('#screenshot-image, img.screenshot-image')?.getAttribute('src') || null;
        } catch (e) {
            return null;
        }
    }
 
    async function resolveLightshotImageUrl(href) {
        if (resolvedGifCache.has(href)) return resolvedGifCache.get(href);
        const html = await httpGet(href);
        const imageUrl = html ? extractLightshotImageUrl(html) : null;
        resolvedGifCache.set(href, imageUrl);
        persistGifCache();
        return imageUrl;
    }
 
    const ASYNC_LINK_SOURCES = [
        { name: 'tenor', test: (href) => TENOR_LINK_PATTERN.test(href), resolve: resolveTenorGifUrl },
        { name: 'giphy', test: (href) => GIPHY_LINK_PATTERN.test(href), resolve: (href) => Promise.resolve(resolveGiphyGifUrl(href)) },
        { name: 'lightshot', test: (href) => LIGHTSHOT_LINK_PATTERN.test(href), resolve: resolveLightshotImageUrl },
    ];
 
    function unescapeJsonSlashes(str) { return str.replace(/\\u002[Ff]/g, '/').replace(/\\\//g, '/'); }
 
    function parseTenorSearchResults(html) {
        const pageLinks = [...html.matchAll(/"itemurl":"([^"]+?)"/g)].map(m => unescapeJsonSlashes(m[1]));
        const thumbs = [...html.matchAll(/"tinygif":\{"url":"([^"]+?)"/g)].map(m => unescapeJsonSlashes(m[1]));
        const fallbackThumbs = [...html.matchAll(TENOR_CDN_GIF_PATTERN_G)].map(m => m[0]);
        const results = [];
        for (let i = 0; i < pageLinks.length && results.length < SEARCH_RESULTS_LIMIT; i++) {
            const thumb = thumbs[i] || fallbackThumbs[i];
            if (thumb) results.push({ link: pageLinks[i], thumb });
        }
        return results;
    }
 
    async function searchTenor(query) {
        const slug = query.trim().toLowerCase().replace(/\s+/g, '-') + '-gifs';
        const html = await httpGet('https://tenor.com/search/' + encodeURIComponent(slug));
        return html ? parseTenorSearchResults(html) : [];
    }
 
    function parseGiphySearchResults(html) {
        const ids = [...new Set([...html.matchAll(/data-giphy-id="([A-Za-z0-9]+)"/g)].map(m => m[1]))].slice(0, SEARCH_RESULTS_LIMIT);
        return ids.map(id => ({ link: `https://giphy.com/gifs/${id}`, thumb: `https://media.giphy.com/media/${id}/200w.gif` }));
    }
 
    async function searchGiphy(query) {
        const slug = query.trim().toLowerCase().replace(/\s+/g, '-');
        const html = await httpGet('https://giphy.com/search/' + encodeURIComponent(slug));
        return html ? parseGiphySearchResults(html) : [];
    }
 
    function getSearchEngineIcon() { return searchEngine === 'giphy' ? GIPHY_ICON_URL : TENOR_ICON_URL; }
    function doSearch(query) { return searchEngine === 'giphy' ? searchGiphy(query) : searchTenor(query); }
 
    function injectStyles() {
        if (document.getElementById('dt-tenor-gif-style')) return;
        const style = document.createElement('style');
        style.id = 'dt-tenor-gif-style';
        style.textContent = `
      .dt-tenor-gif-wrap{display:block;margin-top:4px}
      .dt-tenor-gif-wrap img{max-width:220px;max-height:220px;border-radius:6px;cursor:pointer;display:block}
      .${HIDDEN_LINK_CLASS}{display:none !important}
      .dt-tenor-search-btn,.dt-pasteboard-upload-btn{width:20px;height:20px;cursor:pointer;margin:4px;vertical-align:middle}
      .dt-pasteboard-upload-btn{box-sizing:border-box;border-radius:50%;padding:2px}
      #dt-tenor-search-popup,#dt-pasteboard-upload-popup{display:none;position:fixed;width:260px;max-height:380px;background:#1e1e1e;border:1px solid #444;border-radius:6px;padding:6px;z-index:2147483647;box-shadow:0 4px 12px rgba(0,0,0,.5)}
      .dt-tenor-popup-header{display:flex;align-items:center;gap:6px;margin-bottom:6px}
      .dt-tenor-popup-header input[type="text"]{flex:1;min-width:0;box-sizing:border-box;padding:4px;background:#111;color:#fff;border:1px solid #444;border-radius:4px}
      .dt-tenor-settings-btn{cursor:pointer;font-size:15px;color:#ccc;user-select:none;flex:0 0 auto}
      .dt-tenor-settings-panel-inline{margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid #444;color:#ccc;font-size:11px}
      .dt-tenor-toggle-row{display:flex;align-items:center;gap:4px;margin-bottom:8px}
      .dt-tenor-toggle-row.dt-tenor-toggle-disabled{opacity:.5;cursor:not-allowed}
      .dt-tenor-engine-row{display:flex;gap:10px}
      .dt-share-row{margin-top:8px;padding-top:8px;border-top:1px solid #333}
      .dt-share-row a{color:#8ab4f8;font-size:11px;text-decoration:none;cursor:pointer}
      .dt-share-row a:hover{text-decoration:underline}
      .dt-tenor-results{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;max-height:270px;overflow-y:auto}
      .dt-tenor-results img{width:100%;height:70px;object-fit:cover;border-radius:4px;cursor:pointer}
      .dt-pasteboard-popup-header{margin-bottom:6px}
      .dt-pasteboard-dropzone{border:1px dashed #666;border-radius:5px;padding:20px 10px;text-align:center;color:#aaa;font-size:12px;cursor:pointer}
      .dt-pasteboard-dropzone.dt-pasteboard-dragover{border-color:#aaa;background:#292929;color:#fff}
      .dt-pasteboard-file{margin-top:8px;color:#ddd;font-size:11px;word-break:break-all}
      .dt-pasteboard-upload-action{width:100%;margin-top:10px;padding:6px;background:#333;color:#fff;border:1px solid #555;border-radius:4px;cursor:pointer}
      .dt-pasteboard-upload-action:disabled{opacity:.5;cursor:not-allowed}
      .dt-pasteboard-status{margin-top:8px;color:#aaa;font-size:11px;text-align:center;min-height:14px}
    `;
        document.head.appendChild(style);
    }
 
    function clearInjectedGif(anchor) {
        const next = anchor.nextElementSibling;
        if (next?.classList?.contains('dt-tenor-gif-wrap')) next.remove();
    }
 
    function syncLinkVisibility() {
        const shouldHide = hideLinkText && showGifs;
        document.querySelectorAll('.dt-tenor-gif-wrap').forEach(wrap => {
            const anchor = wrap.previousElementSibling;
            if (anchor?.tagName === 'A') anchor.classList.toggle(HIDDEN_LINK_CLASS, shouldHide);
        });
    }
 
    function findScrollContainer(el) {
        let node = el.parentElement;
        while (node && node !== document.body) {
            const style = getComputedStyle(node);
            if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && node.scrollHeight > node.clientHeight) return node;
            node = node.parentElement;
        }
        return null;
    }
 
    function watchContainer(container) {
        if (!container || watchedScrollContainers.has(container)) return;
        watchedScrollContainers.add(container);
        const updateBottomState = () => {
            const distanceFromBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
            scrollContainerAtBottom.set(container, distanceFromBottom < NEAR_BOTTOM_THRESHOLD_PX);
        };
        updateBottomState();
        container.addEventListener('scroll', updateBottomState, { passive: true });
    }
 
    function displayGif(anchor, href, gifUrl) {
        anchor.dataset.tenorHref = href;
        clearInjectedGif(anchor);
 
        const container = findScrollContainer(anchor);
        watchContainer(container);
 
        const wrap = document.createElement('span');
        wrap.className = 'dt-tenor-gif-wrap';
 
        const img = document.createElement('img');
        img.src = gifUrl;
        img.alt = 'gif';
        img.loading = 'lazy';
 
        img.addEventListener('click', () => {
            if (suppressGifClicking) return;
            const newWindow = window.open(href, '_blank', 'noopener,noreferrer');
            if (newWindow) newWindow.opener = null;
        });
 
        img.addEventListener('error', () => {
            wrap.remove();
            anchor.classList.remove(HIDDEN_LINK_CLASS);
        });
        if (container) {
            new ResizeObserver(() => {
                if (scrollContainerAtBottom.get(container)) {
                    requestAnimationFrame(() => { container.scrollTop = container.scrollHeight - container.clientHeight; });
                }
            }).observe(img);
        }
 
        wrap.appendChild(img);
        anchor.insertAdjacentElement('afterend', wrap);
 
        if (hideLinkText && showGifs) anchor.classList.add(HIDDEN_LINK_CLASS);
    }
 
    async function resolveAndDisplayGif(anchor, href, resolveFn) {
        if (!showGifs) return;
        anchor.dataset.tenorHref = href;
        const gifUrl = await resolveFn(href);
        if (anchor.dataset.tenorHref !== href || !gifUrl || !anchor.isConnected) return;
        displayGif(anchor, href, gifUrl);
    }
 
    function findAnchorByHref(href) {
        return [...getWatchRoot().querySelectorAll('a[href]')].find(a => a.href === href);
    }
 
    function scheduleGifResolve(anchor, href, resolveFn) {
        if (pendingLinkTimers.has(href)) clearTimeout(pendingLinkTimers.get(href));
        const timer = setTimeout(() => {
            pendingLinkTimers.delete(href);
            const liveAnchor = anchor.isConnected ? anchor : findAnchorByHref(href);
            if (liveAnchor) resolveAndDisplayGif(liveAnchor, href, resolveFn);
        }, LINK_SETTLE_DELAY_MS);
        pendingLinkTimers.set(href, timer);
    }
 
    function processAnchor(anchor) {
        const href = anchor.href;
        const asyncSource = ASYNC_LINK_SOURCES.find(source => source.test(href));
        const directImageUrl = !asyncSource ? resolveDirectImage(href) : null;
        const isRelevantLink = !!asyncSource || !!directImageUrl;
        if (!isRelevantLink || anchor.dataset.tenorHref === href) return;
        if (!showGifs) return;
 
        if (directImageUrl) { displayGif(anchor, href, directImageUrl); return; }
 
        if (resolvedGifCache.has(href)) {
            const gifUrl = resolvedGifCache.get(href);
            if (gifUrl) displayGif(anchor, href, gifUrl);
            else anchor.dataset.tenorHref = href;
            return;
        }
 
        scheduleGifResolve(anchor, href, asyncSource.resolve);
    }
 
    function closePopup() { if (searchPopup) searchPopup.style.display = 'none'; }
 
    function closeUploadPopup() { if (uploadPopup) uploadPopup.style.display = 'none'; }
 
    function insertLinkIntoChatInput(link) {
        const textarea = searchTargetTextarea || uploadTargetTextarea;
        if (!textarea) return;
        const nativeValueSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
        const start = textarea.selectionStart ?? textarea.value.length;
        const end = textarea.selectionEnd ?? textarea.value.length;
        const newValue = textarea.value.slice(0, start) + link + textarea.value.slice(end);
        nativeValueSetter.call(textarea, newValue);
        textarea.dispatchEvent(new Event('input', { bubbles: true }));
        textarea.focus();
        const cursorPos = start + link.length;
        textarea.setSelectionRange(cursorPos, cursorPos);
    }
 
    async function performSearch(query, grid) {
        grid.textContent = 'Searching…';
        const results = await doSearch(query);
        grid.innerHTML = '';
        if (!results.length) { grid.textContent = 'No results'; return; }
        results.forEach(result => {
            const thumbImg = document.createElement('img');
            thumbImg.src = result.thumb;
            thumbImg.loading = 'lazy';
            thumbImg.addEventListener('click', () => { insertLinkIntoChatInput(result.link); closePopup(); });
            grid.appendChild(thumbImg);
        });
    }
 
    function repositionPopupForResults() {
        if (!searchTriggerBtn) return;
        const rect = searchTriggerBtn.getBoundingClientRect();
        searchPopup.style.top = Math.max(4, rect.top - POPUP_OFFSET_TOP_EXPANDED) + 'px';
    }
 
    function buildSearchPopup() {
        if (searchPopup) return searchPopup;
 
        searchPopup = document.createElement('div');
        searchPopup.id = 'dt-tenor-search-popup';
        searchPopup.innerHTML = `
      <div class="dt-tenor-popup-header">
        <input type="text" placeholder="Search gifs...">
        <span class="dt-tenor-settings-btn" title="Settings">⚙</span>
      </div>
      <div class="dt-tenor-settings-panel-inline" style="display:none">
        <label class="dt-tenor-toggle-row"><input type="checkbox" id="dt-tenor-toggle-cb"> Show Gifs in Chat</label>
        <label class="dt-tenor-toggle-row"><input type="checkbox" id="dt-tenor-hide-link-cb"> Hide Link Text</label>
        <label class="dt-tenor-toggle-row"><input type="checkbox" id="dt-tenor-suppress-click-cb"> Suppress Gif Clicking</label>
        <div class="dt-tenor-engine-row">
          <label><input type="radio" name="dt-tenor-engine" value="tenor"> Tenor</label>
          <label><input type="radio" name="dt-tenor-engine" value="giphy"> Giphy</label>
        </div>
        <div class="dt-share-row"><a href="#" id="dt-share-link" title="Insert a link to this script into your chat message">Share The Fun</a></div>
      </div>
      <div class="dt-tenor-results"></div>
    `;
        document.body.appendChild(searchPopup);
 
        const searchInput = searchPopup.querySelector('input[type="text"]');
        const resultsGrid = searchPopup.querySelector('.dt-tenor-results');
        const settingsBtn = searchPopup.querySelector('.dt-tenor-settings-btn');
        const settingsPanel = searchPopup.querySelector('.dt-tenor-settings-panel-inline');
        const showGifsToggle = searchPopup.querySelector('#dt-tenor-toggle-cb');
        const hideLinkToggle = searchPopup.querySelector('#dt-tenor-hide-link-cb');
        const shareLink = searchPopup.querySelector('#dt-share-link');
        const suppressGifClickToggle = searchPopup.querySelector('#dt-tenor-suppress-click-cb');
 
        function refreshHideLinkToggle() {
            hideLinkToggle.disabled = !showGifs;
            hideLinkToggle.checked = showGifs && hideLinkText;
            hideLinkToggle.parentElement.classList.toggle('dt-tenor-toggle-disabled', !showGifs);
            suppressGifClickToggle.checked = suppressGifClicking;
        }
 
        showGifsToggle.checked = showGifs;
        showGifsToggle.addEventListener('change', () => {
            showGifs = showGifsToggle.checked;
            GM_setValue(SHOW_GIFS_STORAGE_KEY, showGifs);
            document.querySelectorAll('.dt-tenor-gif-wrap').forEach(wrap => { wrap.style.display = showGifs ? '' : 'none'; });
            refreshHideLinkToggle();
            syncLinkVisibility();
            if (showGifs) scan(getWatchRoot());
        });
 
        refreshHideLinkToggle();
        hideLinkToggle.addEventListener('change', () => {
            hideLinkText = hideLinkToggle.checked;
            GM_setValue(HIDE_LINK_STORAGE_KEY, hideLinkText);
            syncLinkVisibility();
        });
 
        suppressGifClickToggle.addEventListener('change', () => {
            suppressGifClicking = suppressGifClickToggle.checked;
            GM_setValue(SUPPRESS_GIF_CLICKING_STORAGE_KEY, suppressGifClicking);
            document.querySelectorAll('.dt-tenor-gif-wrap img').forEach(img => {
                img.style.cursor = suppressGifClicking ? 'default' : 'pointer';
            });
        });
 
 
        searchPopup.querySelectorAll('input[name="dt-tenor-engine"]').forEach(radio => {
            radio.checked = radio.value === searchEngine;
            radio.addEventListener('change', () => {
                if (!radio.checked) return;
                searchEngine = radio.value;
                GM_setValue(SEARCH_ENGINE_STORAGE_KEY, searchEngine);
                document.querySelectorAll('.dt-tenor-search-btn').forEach(btn => { btn.src = getSearchEngineIcon(); });
            });
        });
 
        settingsBtn.addEventListener('click', () => {
            settingsPanel.style.display = settingsPanel.style.display === 'none' ? 'block' : 'none';
        });
 
        shareLink.addEventListener('click', (e) => {
            e.preventDefault();
            insertLinkIntoChatInput(SHARE_LINK_HTML);
            closePopup();
        });
 
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') { closePopup(); return; }
            if (e.key !== 'Enter') return;
            repositionPopupForResults();
            performSearch(searchInput.value, resultsGrid);
        });
 
        document.addEventListener('click', (e) => {
            const clickedTriggerBtn = e.target.classList.contains('dt-tenor-search-btn');
            if (searchPopup.style.display === 'block' && !searchPopup.contains(e.target) && !clickedTriggerBtn) closePopup();
        });
 
        return searchPopup;
    }
 
    function buildUploadPopup() {
        if (uploadPopup) return uploadPopup;
 
        uploadPopup = document.createElement('div');
        uploadPopup.id = 'dt-pasteboard-upload-popup';
        uploadPopup.innerHTML = `
      <div class="dt-pasteboard-popup-header"><strong style="color:#ccc;font-size:12px">Upload Image</strong></div>
      <div class="dt-pasteboard-dropzone">Click to choose an image<br>or drag and drop here<br>or paste an image with Ctrl+V</div>
      <input type="file" accept="image/*" style="display:none">
      <div class="dt-pasteboard-file"></div>
      <button type="button" class="dt-pasteboard-upload-action" disabled>Upload to Pasteboard</button>
      <div class="dt-pasteboard-status"></div>
    `;
        document.body.appendChild(uploadPopup);
 
        const dropzone = uploadPopup.querySelector('.dt-pasteboard-dropzone');
        const fileInput = uploadPopup.querySelector('input[type="file"]');
        const fileLabel = uploadPopup.querySelector('.dt-pasteboard-file');
        const uploadBtn = uploadPopup.querySelector('.dt-pasteboard-upload-action');
        const status = uploadPopup.querySelector('.dt-pasteboard-status');
 
        function setFile(file) {
            if (!file) return;
            if (!file.type.startsWith('image/')) { status.textContent = 'Please select an image file.'; return; }
            if (file.size > PASTEBOARD_MAX_FILE_SIZE) { status.textContent = 'Image must be 5 MB or smaller.'; return; }
            uploadFile = file;
            fileLabel.textContent = file.name;
            uploadBtn.disabled = false;
            status.textContent = '';
        }
 
        dropzone.addEventListener('click', () => fileInput.click());
        fileInput.addEventListener('change', () => setFile(fileInput.files[0]));
        dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dt-pasteboard-dragover'); });
        dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dt-pasteboard-dragover'));
        dropzone.addEventListener('drop', (e) => { e.preventDefault(); dropzone.classList.remove('dt-pasteboard-dragover'); setFile(e.dataTransfer.files[0]); });
 
        document.addEventListener('paste', (e) => {
            if (!uploadPopup || uploadPopup.style.display !== 'block') return;
 
            const items = [...(e.clipboardData?.items || [])];
            const imageItem = items.find(item => item.kind === 'file' && item.type.startsWith('image/'));
            if (!imageItem) return;
 
            const blob = imageItem.getAsFile();
            if (!blob) return;
 
            e.preventDefault();
 
            const extension = blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
            const pastedFile = new File([blob], `pasted-image.${extension}`, { type: blob.type });
            setFile(pastedFile);
        });
 
        uploadBtn.addEventListener('click', async () => {
            if (!uploadFile || !uploadTargetTextarea) return;
            uploadBtn.disabled = true;
            dropzone.style.pointerEvents = 'none';
            status.textContent = 'Uploading…';
            try {
                const url = await uploadToPasteboard(uploadFile);
                insertLinkIntoChatInput(url);
                status.textContent = 'Uploaded!';
                uploadFile = null;
                fileInput.value = '';
                fileLabel.textContent = '';
                setTimeout(closeUploadPopup, 500);
            } catch (error) {
                status.textContent = error.message || 'Upload failed.';
                uploadBtn.disabled = false;
            } finally {
                dropzone.style.pointerEvents = '';
            }
        });
 
        document.addEventListener('click', (e) => {
            const clickedTriggerBtn = e.target.classList.contains('dt-pasteboard-upload-btn');
            if (uploadPopup.style.display === 'block' && !uploadPopup.contains(e.target) && !clickedTriggerBtn) closeUploadPopup();
        });
 
        return uploadPopup;
    }
 
    function openSearchPopup(triggerBtn, textarea) {
        buildSearchPopup();
        if (!document.body.contains(searchPopup)) document.body.appendChild(searchPopup);
 
        searchTargetTextarea = textarea;
        uploadTargetTextarea = null;
        searchTriggerBtn = triggerBtn;
 
        const rect = triggerBtn.getBoundingClientRect();
        searchPopup.style.display = 'block';
        searchPopup.style.left = Math.max(4, rect.left - POPUP_OFFSET_LEFT) + 'px';
        searchPopup.style.top = Math.max(4, rect.top - POPUP_OFFSET_TOP_COLLAPSED) + 'px';
        searchPopup.querySelector('.dt-tenor-settings-panel-inline').style.display = 'none';
        searchPopup.querySelector('input[type="text"]').value = '';
        searchPopup.querySelector('.dt-tenor-results').innerHTML = '';
        searchPopup.querySelector('input[type="text"]').focus();
    }
 
    function openUploadPopup(triggerBtn, textarea) {
        buildUploadPopup();
        if (!document.body.contains(uploadPopup)) document.body.appendChild(uploadPopup);
 
        uploadTargetTextarea = textarea;
        searchTargetTextarea = null;
        uploadTriggerBtn = triggerBtn;
        uploadFile = null;
 
        const rect = triggerBtn.getBoundingClientRect();
        uploadPopup.style.display = 'block';
        uploadPopup.style.left = Math.max(4, rect.left - 230) + 'px';
        uploadPopup.style.top = Math.max(4, rect.top - 170) + 'px';
 
        const fileInput = uploadPopup.querySelector('input[type="file"]');
        const fileLabel = uploadPopup.querySelector('.dt-pasteboard-file');
        const uploadBtn = uploadPopup.querySelector('.dt-pasteboard-upload-action');
        const status = uploadPopup.querySelector('.dt-pasteboard-status');
 
        fileInput.value = '';
        fileLabel.textContent = '';
        uploadBtn.disabled = true;
        status.textContent = '';
    }
 
    function injectSearchButtons(root) {
        root.querySelectorAll('textarea[class*="textarea__"]').forEach(textarea => {
            if (textarea.dataset.dtGifBtn) return;
            textarea.dataset.dtGifBtn = '1';
 
            const searchBtn = document.createElement('img');
            searchBtn.src = getSearchEngineIcon();
            searchBtn.className = 'dt-tenor-search-btn';
            searchBtn.title = 'Search gifs';
            searchBtn.addEventListener('click', () => openSearchPopup(searchBtn, textarea));
 
            const uploadBtn = document.createElement('span');
            uploadBtn.className = 'dt-pasteboard-upload-btn';
            uploadBtn.title = 'Upload image to Pasteboard';
            uploadBtn.textContent = '+';
            uploadBtn.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;font-size:18px;font-weight:bold;color:#aaa;border:3px solid #777;';
            uploadBtn.addEventListener('click', () => openUploadPopup(uploadBtn, textarea));
 
            textarea.insertAdjacentElement('afterend', searchBtn);
            searchBtn.insertAdjacentElement('afterend', uploadBtn);
        });
    }
 
    function getWatchRoot() { return document.getElementById(CHAT_ROOT_ID) || document.body; }
 
    function scan(root) {
        root.querySelectorAll('a[href]').forEach(processAnchor);
        injectSearchButtons(root);
        syncLinkVisibility();
    }
 
    function startObserver() {
        const root = getWatchRoot();
        const relevantSelector = 'a[href], textarea[class*="textarea__"]';
        new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                if (mutation.type === 'childList') {
                    const hasRelevantNode = [...mutation.addedNodes].some(node =>
                                                                          node.nodeType === 1 && (node.matches?.(relevantSelector) || node.querySelector?.(relevantSelector)));
                    if (hasRelevantNode) { scan(root); return; }
                }
                if (mutation.type === 'attributes' && mutation.attributeName === 'href' && mutation.target.matches?.('a[href]')) {
                    scan(root);
                    return;
                }
            }
        }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
    }
 
    function init() {
        injectStyles();
        scan(getWatchRoot());
        startObserver();
    }
 
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', init) : init();
})();