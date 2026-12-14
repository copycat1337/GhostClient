/**
 * Page-level enhancements injected into the Torn browser view after the GM
 * polyfill but before any user scripts.
 *
 * Currently:
 *   - Ctrl + wheel zoom in/out on the Torn page (Chromium's native Ctrl+wheel
 *     zoom is sometimes suppressed by Torn's own event handlers; this forces
 *     it to work by calling the main-process zoom IPC directly).
 *
 * This file runs in the page's main world and has access to `window.__gmBridge`
 * exposed by torn-preload.js.
 */
(function () {
  if (window.__tornPageEnhancementsLoaded) return;
  window.__tornPageEnhancementsLoaded = true;

  // Ctrl + wheel -> zoom
  window.addEventListener(
    'wheel',
    function (e) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!window.__gmBridge || !window.__gmBridge.zoomBy) return;
      // Wheel up (deltaY < 0) -> zoom in; wheel down -> zoom out.
      const delta = e.deltaY < 0 ? 0.1 : -0.1;
      window.__gmBridge.zoomBy(delta);
    },
    { passive: false, capture: true },
  );

  // Also block Torn's own Ctrl+= / Ctrl+- handlers from cancelling the zoom
  // (the main process already handles these via before-input-event, but this
  // stops the page from doing something else on top).
  window.addEventListener(
    'keydown',
    function (e) {
      if (!e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      if (e.key === '=' || e.key === '+' || e.key === '-' || e.key === '_' || e.key === '0') {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    { capture: true },
  );

  console.log('[Page Enhancements] Ctrl+wheel zoom + Ctrl+key guard installed.');
})();
