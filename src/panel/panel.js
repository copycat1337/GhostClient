/**
 * War panel renderer logic.
 * - Listens for war-data-update events from main process
 * - Renders faction, player bars, travel, chain, war, timers, online members
 * - Respects settings.show.* toggles to hide/show cells
 * - 1s local ticker re-formats countdowns without extra API calls
 */
(function () {
  const els = {
    // faction + online
    factionName: document.getElementById('faction-name'),
    onlineLine: document.getElementById('online-line'),
    onlineCount: document.getElementById('online-count'),
    // player bars
    energyVal: document.getElementById('energy-val'),
    energyFill: document.getElementById('energy-fill'),
    nerveVal: document.getElementById('nerve-val'),
    nerveFill: document.getElementById('nerve-fill'),
    lifeVal: document.getElementById('life-val'),
    lifeFill: document.getElementById('life-fill'),
    // travel
    travelDest: document.getElementById('travel-dest'),
    travelEta: document.getElementById('travel-eta'),
    cellTravel: document.getElementById('cell-travel'),
    // cooldowns
    drugCd: document.getElementById('drug-cd'),
    drugBar: document.getElementById('drug-bar'),
    boosterCd: document.getElementById('booster-cd'),
    boosterBar: document.getElementById('booster-bar'),
    medicalCd: document.getElementById('medical-cd'),
    medicalBar: document.getElementById('medical-bar'),
    // chain
    chainCount: document.getElementById('chain-count'),
    chainNextTier: document.getElementById('chain-next-tier'),
    chainBarFill: document.getElementById('chain-bar-fill'),
    chainWindow: document.getElementById('chain-window'),
    enemyChainRow: document.getElementById('chain-enemy-row'),
    enemyChainCount: document.getElementById('enemy-chain-count'),
    enemyChainTimer: document.getElementById('enemy-chain-timer'),
    // war
    warUsName: document.getElementById('war-us-name'),
    warUsScore: document.getElementById('war-us-score'),
    warThemName: document.getElementById('war-them-name'),
    warThemScore: document.getElementById('war-them-score'),
    warBarUs: document.getElementById('war-bar-us'),
    warBarThem: document.getElementById('war-bar-them'),
    warEnds: document.getElementById('war-ends'),
    warTemplate: document.getElementById('war-template'),
    // alerts / status
    statusPill: document.getElementById('status-pill'),
    statusDot: document.getElementById('status-dot'),
    statusText: document.getElementById('status-text'),
    // buttons
    btnRefresh: document.getElementById('btn-refresh'),
    btnSettings: document.getElementById('btn-settings'),
    // toast + alarm
    toast: document.getElementById('toast'),
    alarmOverlay: document.getElementById('chain-alarm-overlay'),
    alarmSeconds: document.getElementById('chain-alarm-seconds'),
    // cells (for show/hide)
    cellFaction: document.getElementById('cell-faction'),
    cellPlayer: document.getElementById('cell-player'),
    cellTravel: document.getElementById('cell-travel'),
    cellChain: document.getElementById('cell-chain'),
    cellWar: document.getElementById('cell-war'),
    // news ticker
    newsTicker: document.getElementById('news-ticker'),
    newsContent: document.getElementById('news-ticker-content'),
  };

  let lastPayload = null;
  let lastSettings = null;

  // ---- Chain alarm state (tracked locally so it fires at exactly 60s, ----
  // ---- not at the next 30s API fetch)                                ----
  let chainAlarmFired = false;
  let prevChainTimeoutAt = 0;
  let audioCtx = null;

  // ---- Helpers ----
  function fmtSeconds(total) {
    if (total == null) return '—';
    if (total <= 0) return '0s';
    const m = Math.floor(total / 60);
    const s = total % 60;
    if (m >= 60) {
      const h = Math.floor(m / 60);
      const mm = m % 60;
      return `${h}h ${mm}m ${s}s`;
    }
    return `${m}m ${s}s`;
  }

  // Cooldown format — no seconds, just minutes/hours for a cleaner display.
  function fmtCooldown(total) {
    if (total == null) return '—';
    if (total <= 0) return 'ready';
    const m = Math.floor(total / 60);
    if (m >= 60) {
      const h = Math.floor(m / 60);
      const mm = m % 60;
      return `${h}h ${mm}m`;
    }
    return `${m}m`;
  }

  function fmtTimeAgo(ts) {
    if (!ts) return '—';
    const diff = Math.floor((Date.now() - ts) / 1000);
    if (diff < 5) return 'just now';
    if (diff < 60) return `${diff}s ago`;
    return `${Math.floor(diff / 60)}m ago`;
  }

  function showToast(msg, ms = 5000) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => els.toast.classList.add('hidden'), ms);
  }

  function setStatus(state, text) {
    els.statusPill.classList.remove('ok', 'error', 'warn');
    if (state) els.statusPill.classList.add(state);
    els.statusText.textContent = text;
  }

  function clearWarnClasses() {
    [els.chainWindow, els.warEnds, els.enemyChainTimer].forEach((el) =>
      el && el.classList.remove('warn-amber', 'warn-red', 'cooldown', 'idle'),
    );
  }

  // Assumed max cooldown durations for bar fill proportions.
  // Actual cooldowns vary by item, but these give a reasonable visual.
  const CD_MAX = { drug: 3600, booster: 1800, medical: 900 };

  function renderCooldown(el, barEl, secondsLeft, maxSec) {
    if (!secondsLeft || secondsLeft <= 0) {
      el.textContent = 'ready';
      el.classList.remove('active');
      el.classList.add('ready');
      if (barEl) barEl.style.width = '0%';
      return;
    }
    el.classList.remove('ready');
    el.classList.add('active');
    el.textContent = fmtCooldown(secondsLeft);
    if (barEl) {
      const pct = Math.min(100, Math.max(0, (secondsLeft / maxSec) * 100));
      barEl.style.width = pct + '%';
    }
  }

  function applyShowToggles(show) {
    if (!show) return;
    els.cellPlayer.classList.toggle('hidden', show.player === false);
    els.cellTravel.classList.toggle('hidden', show.travel === false);
    // Faction card — hide the ENTIRE cell (not just the online line).
    els.cellFaction.classList.toggle('hidden', show.faction === false);
    els.cellChain.classList.toggle('hidden', show.chain === false);
    els.cellWar.classList.toggle('hidden', show.war === false);
    els.newsTicker.classList.toggle('hidden', show.news === false);
  }

  function setBar(fillEl, valEl, bar) {
    if (!bar || bar.current == null || bar.max == null || bar.max === 0) {
      fillEl.style.width = '0%';
      valEl.textContent = '—';
      return;
    }
    const pct = Math.min(100, Math.max(0, (bar.current / bar.max) * 100));
    fillEl.style.width = pct + '%';
    valEl.textContent = `${bar.current}/${bar.max}`;
  }

  // ---- Render ----
  function render(payload) {
    clearWarnClasses();

    if (!payload) {
      setStatus('error', 'No data');
      return;
    }

    // Always apply show toggles if present.
    if (payload.show) applyShowToggles(payload.show);

    if (payload.status === 'no_key') {
      setStatus('', 'No API key');
      els.factionName.textContent = '—';
      els.onlineCount.textContent = '—/—';
      [els.energyFill, els.nerveFill, els.lifeFill].forEach((el) => (el.style.width = '0%'));
      [els.energyVal, els.nerveVal, els.lifeVal].forEach((el) => (el.textContent = '—'));
      els.travelDest.textContent = '—';
      els.travelEta.textContent = '—';
      els.warUsName.textContent = '—';
      els.warThemName.textContent = '—';
      showToast('Add your Torn API key in Settings to start tracking.');
      return;
    }

    if (payload.status === 'error') {
      setStatus('error', 'Error');
      showToast(payload.message || 'Unknown error', 8000);
      return;
    }

    if (payload.status === 'ok') {
      setStatus(
        payload.playerError || payload.membersError ? 'warn' : 'ok',
        payload.playerError || payload.membersError ? 'Partial' : 'Live',
      );

      // Faction
      els.factionName.textContent = (payload.faction && payload.faction.name) || '—';

      // Online members — show error dot if it failed.
      if (payload.onlineMembers) {
        const om = payload.onlineMembers;
        els.onlineCount.textContent = `${om.online}/${om.total}`;
        els.onlineLine.classList.remove('error');
      } else if (payload.membersError) {
        els.onlineCount.textContent = 'err';
        els.onlineLine.classList.add('error');
        // Surface the error once.
        if (!render._lastMembersErr || render._lastMembersErr !== payload.membersError) {
          showToast(
            'Faction members: ' + payload.membersError +
            ' — grant your API key Limited Access OR ask your faction leader for the Faction API Access permission.',
            9000,
          );
          render._lastMembersErr = payload.membersError;
        }
      } else {
        els.onlineCount.textContent = '—/—';
        els.onlineLine.classList.remove('error');
      }

      // Player bars + cooldowns
      const p = payload.player;
      if (p) {
        setBar(els.energyFill, els.energyVal, p.energy);
        setBar(els.nerveFill, els.nerveVal, p.nerve);
        setBar(els.lifeFill, els.lifeVal, p.life);
        // Cooldowns (drug / booster / medical) with bar fills
        const cd = p.cooldowns || {};
        renderCooldown(els.drugCd, els.drugBar, cd.drug || 0, CD_MAX.drug);
        renderCooldown(els.boosterCd, els.boosterBar, cd.booster || 0, CD_MAX.booster);
        renderCooldown(els.medicalCd, els.medicalBar, cd.medical || 0, CD_MAX.medical);
      } else {
        [els.energyFill, els.nerveFill, els.lifeFill].forEach((el) => (el.style.width = '0%'));
        [els.energyVal, els.nerveVal, els.lifeVal].forEach((el) => (el.textContent = '—'));
        [els.drugCd, els.boosterCd, els.medicalCd].forEach((el) => (el.textContent = '—'));
        [els.drugBar, els.boosterBar, els.medicalBar].forEach((el) => (el.style.width = '0%'));
      }
      if (payload.playerError) {
        if (render._lastPlayerErr !== payload.playerError) {
          showToast('Player stats: ' + payload.playerError, 8000);
          render._lastPlayerErr = payload.playerError;
        }
      } else {
        render._lastPlayerErr = null;
      }

      // Travel
      const t = p && p.travel;
      if (t && p.isTravelling) {
        els.travelDest.textContent = t.destination || 'Travelling';
        const now = Math.floor(Date.now() / 1000);
        const left = Math.max(0, (t.timestamp || 0) - now);
        els.travelEta.textContent = fmtSeconds(left);
        els.cellTravel.classList.add('travelling');
      } else {
        els.travelDest.textContent = 'In city';
        els.travelEta.textContent = '—';
        els.cellTravel.classList.remove('travelling');
      }

      // Chain
      const c = payload.chain;
      if (c) {
        els.chainCount.textContent = String(c.current);
        els.chainNextTier.textContent = c.nextTier ? String(c.nextTier) : 'MAX';
        const pct = Math.min(100, Math.max(0, c.progressToNext * 100));
        els.chainBarFill.style.width = pct + '%';

        if (c.secondsLeft > 0) {
          els.chainWindow.textContent = fmtSeconds(c.secondsLeft);
          els.chainWindow.classList.remove('cooldown', 'idle');
          if (c.secondsLeft <= 60) els.chainWindow.classList.add('warn-red');
          else if (c.secondsLeft <= 180) els.chainWindow.classList.add('warn-amber');
        } else if (c.cooldownLeft > 0) {
          els.chainWindow.textContent = fmtSeconds(c.cooldownLeft);
          els.chainWindow.classList.remove('warn-amber', 'warn-red', 'idle');
          els.chainWindow.classList.add('cooldown');
        } else if (c.current > 0) {
          // Chain is active but API returned end=0 (can happen briefly when
          // a chain just started). Show -:-- instead of "idle" so the user
          // knows a chain is running — matches the Chain Watcher script.
          els.chainWindow.textContent = '-:--';
          els.chainWindow.classList.remove('warn-amber', 'warn-red', 'cooldown');
          els.chainWindow.classList.add('idle');
        } else {
          els.chainWindow.textContent = 'idle';
          els.chainWindow.classList.remove('warn-amber', 'warn-red', 'cooldown');
          els.chainWindow.classList.add('idle');
        }
      }

      // Enemy chain (when at war)
      const ec = payload.enemyChain;
      if (ec) {
        els.enemyChainRow.style.display = '';
        els.enemyChainCount.textContent = String(ec.current);
        if (ec.secondsLeft > 0) {
          els.enemyChainTimer.textContent = fmtSeconds(ec.secondsLeft);
          els.enemyChainTimer.classList.remove('cooldown', 'idle');
          if (ec.secondsLeft <= 60) els.enemyChainTimer.classList.add('warn-red');
          else if (ec.secondsLeft <= 180) els.enemyChainTimer.classList.add('warn-amber');
        } else if (ec.cooldownLeft > 0) {
          els.enemyChainTimer.textContent = fmtSeconds(ec.cooldownLeft);
          els.enemyChainTimer.classList.remove('warn-amber', 'warn-red', 'idle');
          els.enemyChainTimer.classList.add('cooldown');
        } else {
          els.enemyChainTimer.textContent = 'idle';
          els.enemyChainTimer.classList.remove('warn-amber', 'warn-red', 'cooldown');
          els.enemyChainTimer.classList.add('idle');
        }
      } else {
        els.enemyChainRow.style.display = 'none';
      }

      // War
      const w = payload.war;
      if (w) {
        els.warUsName.textContent = w.our.name;
        els.warThemName.textContent = w.opp.name;
        els.warUsScore.textContent = String(w.our.score);
        els.warThemScore.textContent = String(w.opp.score);
        // War template / type (e.g. "Tug of War")
        els.warTemplate.textContent = w.warType || '—';
        els.warTemplate.title = 'War type: ' + (w.warType || 'unknown');
        const total = w.our.score + w.opp.score;
        const usPct = total > 0 ? (w.our.score / total) * 100 : 50;
        els.warBarUs.style.width = usPct + '%';
        els.warBarThem.style.width = 100 - usPct + '%';
        if (w.secondsLeft > 0) {
          els.warEnds.textContent = fmtSeconds(w.secondsLeft);
          if (w.secondsLeft <= 300) els.warEnds.classList.add('warn-red');
          else if (w.secondsLeft <= 900) els.warEnds.classList.add('warn-amber');
        } else {
          els.warEnds.textContent = 'ended';
        }
      } else {
        els.warUsName.textContent = 'No active war';
        els.warThemName.textContent = '—';
        els.warUsScore.textContent = '0';
        els.warThemScore.textContent = '0';
        els.warTemplate.textContent = '—';
        els.warBarUs.style.width = '50%';
        els.warBarThem.style.width = '50%';
        els.warEnds.textContent = '—';
      }

      // Organized Crime data is still fetched in the payload but no longer
      // displayed (alerts card was removed per user request).

      // News ticker — faction headlines
      if (payload.news && payload.news.length > 0) {
        const items = payload.news.map(function (n) {
          // Strip HTML tags from headline if present
          const text = String(n.headline || '').replace(/<[^>]*>/g, '');
          return text;
        });
        const separator = '  \u2022  '; // bullet separator
        els.newsContent.textContent = items.join(separator);
      } else if (payload.status === 'ok') {
        els.newsContent.textContent = 'No recent faction news.';
      }

    }
  }

  // ---- Local countdown ticker (so timers tick every second without API hits) ----
  function tickCountdowns() {
    if (!lastPayload || lastPayload.status !== 'ok') return;
    const now = Math.floor(Date.now() / 1000);

    // Travel ETA
    const p = lastPayload.player;
    const t = p && p.travel;
    if (t && p.isTravelling) {
      const left = Math.max(0, (t.timestamp || 0) - now);
      els.travelEta.textContent = fmtSeconds(left);
    }

    // Chain window + LOCAL chain alarm trigger
    // The alarm fires locally every second when the chain timer crosses the
    // threshold (default 60s), NOT at API fetch time — so it fires at exactly
    // 60s instead of up to 30s late.
    const c = lastPayload.chain;
    if (c && c.timeoutAt) {
      const left = c.timeoutAt - now;
      // Detect chain window reset (someone hit → timeoutAt increased).
      // Reset the alarm flag so it can re-fire next time.
      if (c.timeoutAt > prevChainTimeoutAt) {
        chainAlarmFired = false;
        els.alarmOverlay.classList.add('hidden');
      }
      prevChainTimeoutAt = c.timeoutAt;

      if (left > 0) {
        els.chainWindow.textContent = fmtSeconds(left);
        els.chainWindow.classList.remove('warn-amber', 'warn-red');
        if (left <= 60) els.chainWindow.classList.add('warn-red');
        else if (left <= 180) els.chainWindow.classList.add('warn-amber');

        // ---- CHAIN ALARM CHECK (local, every second) ----
        const alarmCfg = lastSettings && lastSettings.chainAlarm;
        const alarmEnabled = alarmCfg && alarmCfg.enabled !== false;
        const threshold = (alarmCfg && alarmCfg.secondsLeft) || 60;
        if (alarmEnabled && left <= threshold && !chainAlarmFired) {
          chainAlarmFired = true;
          triggerChainAlarm(left, c.current);
        }

        // Update overlay countdown if visible
        if (!els.alarmOverlay.classList.contains('hidden')) {
          els.alarmSeconds.textContent = fmtSeconds(left);
        }
      } else if (c.cooldownUntil && c.cooldownUntil - now > 0) {
        const cdLeft = c.cooldownUntil - now;
        els.chainWindow.textContent = fmtSeconds(cdLeft);
        els.chainWindow.classList.remove('warn-amber', 'warn-red', 'idle');
        els.chainWindow.classList.add('cooldown');
        // Chain died — hide overlay + reset alarm
        chainAlarmFired = false;
        els.alarmOverlay.classList.add('hidden');
      } else if (c.current > 0) {
        // Chain active but timer expired or not yet set — show -:--
        els.chainWindow.textContent = '-:--';
        els.chainWindow.classList.remove('warn-amber', 'warn-red', 'cooldown');
        els.chainWindow.classList.add('idle');
      } else {
        els.chainWindow.textContent = 'idle';
        els.chainWindow.classList.remove('warn-amber', 'warn-red', 'cooldown');
        els.chainWindow.classList.add('idle');
        chainAlarmFired = false;
        els.alarmOverlay.classList.add('hidden');
      }
    }

    // Enemy chain timer (local countdown)
    const ec = lastPayload.enemyChain;
    if (ec && ec.timeoutAt) {
      const eLeft = ec.timeoutAt - now;
      if (eLeft > 0) {
        els.enemyChainTimer.textContent = fmtSeconds(eLeft);
        els.enemyChainTimer.classList.remove('cooldown', 'idle');
        els.enemyChainTimer.classList.toggle('warn-red', eLeft <= 60);
        els.enemyChainTimer.classList.toggle('warn-amber', eLeft > 60 && eLeft <= 180);
      } else if (ec.cooldownUntil && ec.cooldownUntil - now > 0) {
        els.enemyChainTimer.textContent = fmtSeconds(ec.cooldownUntil - now);
        els.enemyChainTimer.classList.remove('warn-amber', 'warn-red', 'idle');
        els.enemyChainTimer.classList.add('cooldown');
      } else {
        els.enemyChainTimer.textContent = 'idle';
        els.enemyChainTimer.classList.remove('warn-amber', 'warn-red', 'cooldown');
        els.enemyChainTimer.classList.add('idle');
      }
    }

    // War end
    const w = lastPayload.war;
    if (w && w.endsAt) {
      const left = w.endsAt - now;
      if (left > 0) {
        els.warEnds.textContent = fmtSeconds(left);
        els.warEnds.classList.remove('warn-amber', 'warn-red');
        if (left <= 300) els.warEnds.classList.add('warn-red');
        else if (left <= 900) els.warEnds.classList.add('warn-amber');
      } else {
        els.warEnds.textContent = 'ended';
      }
    }

    // OC data is still in the payload but not displayed (alerts card removed).

    // Drug / booster / medical cooldowns (countdown from absolute timestamps
    // we got at last fetch — not perfectly accurate across the 30s refresh
    // window, but good enough until the next refresh resets them).
    const cd = p && p.cooldowns;
    if (cd) {
      // Cooldowns are seconds-remaining at fetch time; we approximate by
      // subtracting elapsed seconds since last payload timestamp.
      const elapsed = Math.floor((Date.now() - lastPayload.timestamp) / 1000);
      renderCooldown(els.drugCd, els.drugBar, Math.max(0, (cd.drug || 0) - elapsed), CD_MAX.drug);
      renderCooldown(els.boosterCd, els.boosterBar, Math.max(0, (cd.booster || 0) - elapsed), CD_MAX.booster);
      renderCooldown(els.medicalCd, els.medicalBar, Math.max(0, (cd.medical || 0) - elapsed), CD_MAX.medical);
    }
  }

  // ---- Chain alarm: visual overlay + audio beep ----
  // Fires locally from tickCountdowns() when the chain timer crosses the
  // threshold. Also listens for the main-process 'chain-alarm' IPC event as
  // a backup, but the local trigger fires first (every 1s vs every 30s).
  function getAudioCtx() {
    if (!audioCtx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        audioCtx = new AC();
      } catch (e) {
        return null;
      }
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(function () {});
    }
    return audioCtx;
  }

  function playChainAlarmBeep() {
    const ctx = getAudioCtx();
    if (!ctx) return;
    // Volume from settings (0-100, default 50). Scale the peak gain.
    const cfg = lastSettings && lastSettings.chainAlarm;
    const vol = cfg && cfg.volume != null ? cfg.volume : 50;
    const peakGain = 0.25 * (vol / 100);
    if (peakGain <= 0) return; // volume at 0 = silent
    // 3 ascending square-wave beeps for urgency
    const freqs = [880, 1100, 1320];
    const t0 = ctx.currentTime;
    freqs.forEach(function (freq, i) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'square';
      osc.frequency.value = freq;
      const start = t0 + i * 0.28;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(peakGain, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.start(start);
      osc.stop(start + 0.25);
    });
  }

  function triggerChainAlarm(secondsLeft, currentChain) {
    const cfg = lastSettings && lastSettings.chainAlarm;
    if (cfg && cfg.visual) {
      els.alarmSeconds.textContent = fmtSeconds(secondsLeft);
      els.alarmOverlay.classList.remove('hidden');
    }
    if (cfg && cfg.sound) {
      playChainAlarmBeep();
    }
  }

  function showChainAlarm(payload) {
    // Backup trigger from main process IPC — only fires if local ticker hasn't.
    if (chainAlarmFired) return;
    chainAlarmFired = true;
    triggerChainAlarm(payload.secondsLeft, payload.current);
  }

  // ---- Wire up IPC ----
  window.tornAPI.onDataUpdate((payload) => {
    lastPayload = payload;
    render(payload);
  });

  window.tornAPI.onSettingsUpdated((settings) => {
    lastSettings = settings;
    if (settings && settings.show) applyShowToggles(settings.show);
  });

  window.tornAPI.onChainAlarm((payload) => {
    showChainAlarm(payload);
  });

  // ---- Buttons ----
  els.btnRefresh.addEventListener('click', async () => {
    els.btnRefresh.disabled = true;
    try {
      await window.tornAPI.refreshNow();
      showToast('Refreshed.');
    } catch (e) {
      showToast('Refresh failed: ' + e.message);
    } finally {
      setTimeout(() => (els.btnRefresh.disabled = false), 800);
    }
  });

  els.btnSettings.addEventListener('click', () => {
    window.tornAPI.openSettings();
  });

  // ---- Quick-access buttons (Items / Travel / Faction) ----
  document.querySelectorAll('.quick-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const url = btn.getAttribute('data-url');
      if (url) {
        window.tornAPI.openTornUrl(url);
        window.tornAPI.focusTorn();
      }
    });
  });

  // ---- Chain alarm overlay: click to dismiss ----
  els.alarmOverlay.addEventListener('click', () => {
    els.alarmOverlay.classList.add('hidden');
    // Don't reset chainAlarmFired — so it won't re-fire until the chain
    // window resets (new hit) or the chain dies.
  });

  // ---- Unlock audio on first user interaction ----
  // Chromium requires a user gesture before AudioContext can play sound.
  // We create + resume the context on the first click anywhere in the panel.
  document.addEventListener(
    'click',
    () => {
      getAudioCtx();
    },
    { once: true },
  );

  // Initial render
  render(null);

  // Try to load cached settings so show/hide is correct before first data arrives.
  window.tornAPI.getSettings().then((s) => {
    lastSettings = s;
    if (s && s.show) applyShowToggles(s.show);
  });

  // Ticker
  setInterval(tickCountdowns, 1000);
})();
