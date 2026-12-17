/**
 * War panel renderer logic.
 */
(function () {
  const els = {
    factionName: document.getElementById('faction-name'),
    onlineLine: document.getElementById('online-line'),
    onlineCount: document.getElementById('online-count'),
    energyVal: document.getElementById('energy-val'),
    energyFill: document.getElementById('energy-fill'),
    nerveVal: document.getElementById('nerve-val'),
    nerveFill: document.getElementById('nerve-fill'),
    lifeVal: document.getElementById('life-val'),
    lifeFill: document.getElementById('life-fill'),
    travelDest: document.getElementById('travel-dest'),
    travelEta: document.getElementById('travel-eta'),
    cellTravel: document.getElementById('cell-travel'),
    drugCd: document.getElementById('drug-cd'),
    drugBar: document.getElementById('drug-bar'),
    boosterCd: document.getElementById('booster-cd'),
    boosterBar: document.getElementById('booster-bar'),
    medicalCd: document.getElementById('medical-cd'),
    medicalBar: document.getElementById('medical-bar'),
    chainCount: document.getElementById('chain-count'),
    chainNextTier: document.getElementById('chain-next-tier'),
    chainBarFill: document.getElementById('chain-bar-fill'),
    chainWindow: document.getElementById('chain-window'),
    enemyChainRow: document.getElementById('chain-enemy-row'),
    enemyChainCount: document.getElementById('enemy-chain-count'),
    enemyChainTimer: document.getElementById('enemy-chain-timer'),
    warUsName: document.getElementById('war-us-name'),
    warUsScore: document.getElementById('war-us-score'),
    warThemName: document.getElementById('war-them-name'),
    warThemScore: document.getElementById('war-them-score'),
    warBarUs: document.getElementById('war-bar-us'),
    warBarThem: document.getElementById('war-bar-them'),
    warEnds: document.getElementById('war-ends'),
    warTemplate: document.getElementById('war-template'),
    statusPill: document.getElementById('status-pill'),
    statusDot: document.getElementById('status-dot'),
    statusText: document.getElementById('status-text'),
    btnRefresh: document.getElementById('btn-refresh'),
    btnSettings: document.getElementById('btn-settings'),
    toast: document.getElementById('toast'),
    alarmOverlay: document.getElementById('chain-alarm-overlay'),
    alarmSeconds: document.getElementById('chain-alarm-seconds'),
    cellFaction: document.getElementById('cell-faction'),
    cellPlayer: document.getElementById('cell-player'),
    cellTravel: document.getElementById('cell-travel'),
    cellChain: document.getElementById('cell-chain'),
    cellWar: document.getElementById('cell-war'),
    newsTicker: document.getElementById('news-ticker'),
    newsContent: document.getElementById('news-ticker-content'),
    splitBtn: document.getElementById('split-btn'),
    tabList: document.getElementById('tab-list'),
    btnNewTab: document.getElementById('btn-new-tab'),
    btnDashboard: document.getElementById('btn-dashboard'),
    urlField: document.getElementById('url-field'),
  };

  let lastPayload = null;
  let lastSettings = null;
  let chainAlarmFired = false;
  let prevChainTimeoutAt = 0;
  let audioCtx = null;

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
    if (!els.toast) return;
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => els.toast.classList.add('hidden'), ms);
  }

  function setStatus(state, text) {
    if (!els.statusPill || !els.statusText) return;
    els.statusPill.classList.remove('ok', 'error', 'warn');
    if (state) els.statusPill.classList.add(state);
    els.statusText.textContent = text;
  }

  function clearWarnClasses() {
    [els.chainWindow, els.warEnds, els.enemyChainTimer].forEach((el) =>
      el && el.classList.remove('warn-amber', 'warn-red', 'cooldown', 'idle'),
    );
  }

  const CD_MAX = { drug: 3600, booster: 1800, medical: 900 };

  function renderCooldown(el, barEl, secondsLeft, maxSec) {
    if (!el) return;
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
    if (els.cellPlayer) els.cellPlayer.classList.toggle('hidden', show.player === false);
    if (els.cellTravel) els.cellTravel.classList.toggle('hidden', show.travel === false);
    if (els.cellFaction) els.cellFaction.classList.toggle('hidden', show.faction === false);
    if (els.cellChain) els.cellChain.classList.toggle('hidden', show.chain === false);
    if (els.cellWar) els.cellWar.classList.toggle('hidden', show.war === false);
    if (els.newsTicker) els.newsTicker.classList.toggle('hidden', show.news === false);
    if (els.urlField) els.urlField.classList.toggle('hidden', show.urlBar === false);
  }

  function setBar(fillEl, valEl, bar) {
    if (!fillEl || !valEl) return;
    if (!bar || bar.current == null || bar.max == null || bar.max === 0) {
      fillEl.style.width = '0%';
      valEl.textContent = '—';
      return;
    }
    const pct = Math.min(100, Math.max(0, (bar.current / bar.max) * 100));
    fillEl.style.width = pct + '%';
    valEl.textContent = `${bar.current}/${bar.max}`;
  }

  function render(payload) {
    clearWarnClasses();

    if (!payload) {
      setStatus('error', 'No data');
      return;
    }

    if (payload.show) applyShowToggles(payload.show);

    if (payload.status === 'no_key') {
      setStatus('', 'No API key');
      if (els.factionName) els.factionName.textContent = '—';
      if (els.onlineCount) els.onlineCount.textContent = '—/—';
      [els.energyFill, els.nerveFill, els.lifeFill].forEach((el) => el && (el.style.width = '0%'));
      [els.energyVal, els.nerveVal, els.lifeVal].forEach((el) => el && (el.textContent = '—'));
      if (els.travelDest) els.travelDest.textContent = '—';
      if (els.travelEta) els.travelEta.textContent = '—';
      if (els.warUsName) els.warUsName.textContent = '—';
      if (els.warThemName) els.warThemName.textContent = '—';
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

      if (els.factionName) els.factionName.textContent = (payload.faction && payload.faction.name) || '—';

      if (payload.onlineMembers) {
        const om = payload.onlineMembers;
        if (els.onlineCount) els.onlineCount.textContent = `${om.online}/${om.total}`;
        if (els.onlineLine) els.onlineLine.classList.remove('error');
      } else if (payload.membersError) {
        if (els.onlineCount) els.onlineCount.textContent = 'err';
        if (els.onlineLine) els.onlineLine.classList.add('error');
        if (!render._lastMembersErr || render._lastMembersErr !== payload.membersError) {
          showToast(
            'Faction members: ' + payload.membersError +
            ' — grant your API key Limited Access OR ask your faction leader for the Faction API Access permission.',
            9000,
          );
          render._lastMembersErr = payload.membersError;
        }
      } else {
        if (els.onlineCount) els.onlineCount.textContent = '—/—';
        if (els.onlineLine) els.onlineLine.classList.remove('error');
      }

      const p = payload.player;
      if (p) {
        setBar(els.energyFill, els.energyVal, p.energy);
        setBar(els.nerveFill, els.nerveVal, p.nerve);
        setBar(els.lifeFill, els.lifeVal, p.life);
        const cd = p.cooldowns || {};
        renderCooldown(els.drugCd, els.drugBar, cd.drug || 0, CD_MAX.drug);
        renderCooldown(els.boosterCd, els.boosterBar, cd.booster || 0, CD_MAX.booster);
        renderCooldown(els.medicalCd, els.medicalBar, cd.medical || 0, CD_MAX.medical);
      } else {
        [els.energyFill, els.nerveFill, els.lifeFill].forEach((el) => el && (el.style.width = '0%'));
        [els.energyVal, els.nerveVal, els.lifeVal].forEach((el) => el && (el.textContent = '—'));
        [els.drugCd, els.boosterCd, els.medicalCd].forEach((el) => el && (el.textContent = '—'));
        [els.drugBar, els.boosterBar, els.medicalBar].forEach((el) => el && (el.style.width = '0%'));
      }
      if (payload.playerError) {
        if (render._lastPlayerErr !== payload.playerError) {
          showToast('Player stats: ' + payload.playerError, 8000);
          render._lastPlayerErr = payload.playerError;
        }
      } else {
        render._lastPlayerErr = null;
      }

      const t = p && p.travel;
      if (t && p.isTravelling) {
        if (els.travelDest) els.travelDest.textContent = t.destination || 'Travelling';
        const now = Math.floor(Date.now() / 1000);
        const left = Math.max(0, (t.timestamp || 0) - now);
        if (els.travelEta) els.travelEta.textContent = fmtSeconds(left);
        if (els.cellTravel) els.cellTravel.classList.add('travelling');
      } else {
        if (els.travelDest) els.travelDest.textContent = 'In city';
        if (els.travelEta) els.travelEta.textContent = '—';
        if (els.cellTravel) els.cellTravel.classList.remove('travelling');
      }

      const c = payload.chain;
      if (c && els.chainCount) {
        els.chainCount.textContent = String(c.current);
        if (els.chainNextTier) els.chainNextTier.textContent = c.nextTier ? String(c.nextTier) : 'MAX';
        const pct = Math.min(100, Math.max(0, (c.progressToNext || 0) * 100));
        if (els.chainBarFill) els.chainBarFill.style.width = pct + '%';

        if (c.secondsLeft > 0) {
          if (els.chainWindow) {
            els.chainWindow.textContent = fmtSeconds(c.secondsLeft);
            els.chainWindow.classList.remove('cooldown', 'idle');
            if (c.secondsLeft <= 60) els.chainWindow.classList.add('warn-red');
            else if (c.secondsLeft <= 180) els.chainWindow.classList.add('warn-amber');
          }
        } else if (c.cooldownLeft > 0) {
          if (els.chainWindow) {
            els.chainWindow.textContent = fmtSeconds(c.cooldownLeft);
            els.chainWindow.classList.remove('warn-amber', 'warn-red', 'idle');
            els.chainWindow.classList.add('cooldown');
          }
        } else if (c.current > 0) {
          if (els.chainWindow) {
            els.chainWindow.textContent = '-:--';
            els.chainWindow.classList.remove('warn-amber', 'warn-red', 'cooldown');
            els.chainWindow.classList.add('idle');
          }
        } else if (els.chainWindow) {
          els.chainWindow.textContent = 'idle';
          els.chainWindow.classList.remove('warn-amber', 'warn-red', 'cooldown');
          els.chainWindow.classList.add('idle');
        }
      }

      const ec = payload.enemyChain;
      if (els.enemyChainRow) {
        els.enemyChainRow.style.display = '';
        if (ec) {
          if (els.enemyChainCount) els.enemyChainCount.textContent = String(ec.current);
          if (els.enemyChainTimer) {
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
          }
        } else {
          // No enemy chain data yet — keep the row visible with placeholders.
          if (els.enemyChainCount) els.enemyChainCount.textContent = '—';
          if (els.enemyChainTimer) {
            els.enemyChainTimer.textContent = '—';
            els.enemyChainTimer.classList.remove('warn-amber', 'warn-red', 'cooldown', 'idle');
          }
        }
      }

      const w = payload.war;
      if (w && w.our && w.opp) {
        if (els.warUsName) els.warUsName.textContent = w.our.name;
        if (els.warThemName) els.warThemName.textContent = w.opp.name;
        if (els.warUsScore) els.warUsScore.textContent = String(w.our.score);
        if (els.warThemScore) els.warThemScore.textContent = String(w.opp.score);
        if (els.warTemplate) {
          els.warTemplate.textContent = w.warType || '—';
          els.warTemplate.title = 'War type: ' + (w.warType || 'unknown');
        }
        const total = w.our.score + w.opp.score;
        const usPct = total > 0 ? (w.our.score / total) * 100 : 50;
        if (els.warBarUs) els.warBarUs.style.width = usPct + '%';
        if (els.warBarThem) els.warBarThem.style.width = 100 - usPct + '%';
        if (els.warEnds) {
          els.warEnds.classList.remove('warn-amber', 'warn-red');
          if (w.warState === 'ended') {
            els.warEnds.textContent = 'ended';
          } else if (w.secondsLeft > 0) {
            els.warEnds.textContent = 'ends in ' + fmtSeconds(w.secondsLeft);
            if (w.secondsLeft <= 300) els.warEnds.classList.add('warn-red');
            else if (w.secondsLeft <= 900) els.warEnds.classList.add('warn-amber');
          } else if (w.elapsedSeconds > 0) {
            els.warEnds.textContent = fmtSeconds(w.elapsedSeconds) + ' elapsed';
          } else {
            els.warEnds.textContent = '—';
          }
        }
      } else {
        if (els.warUsName) els.warUsName.textContent = 'No active war';
        if (els.warThemName) els.warThemName.textContent = '—';
        if (els.warUsScore) els.warUsScore.textContent = '0';
        if (els.warThemScore) els.warThemScore.textContent = '0';
        if (els.warTemplate) els.warTemplate.textContent = '—';
        if (els.warBarUs) els.warBarUs.style.width = '50%';
        if (els.warBarThem) els.warBarThem.style.width = '50%';
        if (els.warEnds) els.warEnds.textContent = '—';
      }

      try {
        if (els.newsContent) {
          const headlines = (payload && payload.headlines) ? payload.headlines : (payload && payload.news);
          if (Array.isArray(headlines) && headlines.length > 0) {
            const items = headlines.map(function (n) {
              return String((n && n.headline) || '').replace(/<[^>]*>/g, '');
            });
            els.newsContent.textContent = items.join('  \u2022  ');
          } else if (payload && payload.error) {
            els.newsContent.textContent = 'No recent faction news.';
          } else {
            els.newsContent.textContent = 'No recent faction news.';
          }
        }
      } catch (e) {
        if (els.newsContent) els.newsContent.textContent = 'No recent faction news.';
      }
    }
  }

  function tickCountdowns() {
    if (!lastPayload || lastPayload.status !== 'ok') return;
    const now = Math.floor(Date.now() / 1000);

    const p = lastPayload.player;
    const t = p && p.travel;
    if (t && p.isTravelling && els.travelEta) {
      const left = Math.max(0, (t.timestamp || 0) - now);
      els.travelEta.textContent = fmtSeconds(left);
    }

    const c = lastPayload.chain;
    if (c && c.timeoutAt && els.chainWindow) {
      const left = c.timeoutAt - now;
      if (c.timeoutAt > prevChainTimeoutAt) {
        chainAlarmFired = false;
        if (els.alarmOverlay) els.alarmOverlay.classList.add('hidden');
      }
      prevChainTimeoutAt = c.timeoutAt;

      if (left > 0) {
        els.chainWindow.textContent = fmtSeconds(left);
        els.chainWindow.classList.remove('warn-amber', 'warn-red');
        if (left <= 60) els.chainWindow.classList.add('warn-red');
        else if (left <= 180) els.chainWindow.classList.add('warn-amber');

        const alarmCfg = lastSettings && lastSettings.chainAlarm;
        const alarmEnabled = alarmCfg && alarmCfg.enabled !== false;
        const threshold = (alarmCfg && alarmCfg.secondsLeft) || 60;
        if (alarmEnabled && left <= threshold && !chainAlarmFired) {
          chainAlarmFired = true;
          triggerChainAlarm(left, c.current);
        }

        if (els.alarmOverlay && !els.alarmOverlay.classList.contains('hidden') && els.alarmSeconds) {
          els.alarmSeconds.textContent = fmtSeconds(left);
        }
      } else if (c.cooldownUntil && c.cooldownUntil - now > 0) {
        const cdLeft = c.cooldownUntil - now;
        els.chainWindow.textContent = fmtSeconds(cdLeft);
        els.chainWindow.classList.remove('warn-amber', 'warn-red', 'idle');
        els.chainWindow.classList.add('cooldown');
        chainAlarmFired = false;
        if (els.alarmOverlay) els.alarmOverlay.classList.add('hidden');
      } else if (c.current > 0) {
        els.chainWindow.textContent = '-:--';
        els.chainWindow.classList.remove('warn-amber', 'warn-red', 'cooldown');
        els.chainWindow.classList.add('idle');
      } else {
        els.chainWindow.textContent = 'idle';
        els.chainWindow.classList.remove('warn-amber', 'warn-red', 'cooldown');
        els.chainWindow.classList.add('idle');
        chainAlarmFired = false;
        if (els.alarmOverlay) els.alarmOverlay.classList.add('hidden');
      }
    }

    const ec = lastPayload.enemyChain;
    if (els.enemyChainTimer) {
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
      } else if (!ec) {
        // No enemy chain — don't leave a stale countdown on screen.
        els.enemyChainTimer.textContent = '—';
        els.enemyChainTimer.classList.remove('warn-amber', 'warn-red', 'cooldown', 'idle');
      }
    }

    const w = lastPayload.war;
    if (w && els.warEnds) {
      els.warEnds.classList.remove('warn-amber', 'warn-red');
      if (w.warState === 'ended') {
        els.warEnds.textContent = 'ended';
      } else if (w.endsAt && w.endsAt > now) {
        const left = w.endsAt - now;
        els.warEnds.textContent = fmtSeconds(left);
        if (left <= 300) els.warEnds.classList.add('warn-red');
        else if (left <= 900) els.warEnds.classList.add('warn-amber');
      } else if (w.start) {
        const elapsed = Math.max(0, now - w.start);
        els.warEnds.textContent = fmtSeconds(elapsed) + ' elapsed';
      }
    }

    const cd = p && p.cooldowns;
    if (cd) {
      const elapsed = Math.floor((Date.now() - lastPayload.timestamp) / 1000);
      renderCooldown(els.drugCd, els.drugBar, Math.max(0, (cd.drug || 0) - elapsed), CD_MAX.drug);
      renderCooldown(els.boosterCd, els.boosterBar, Math.max(0, (cd.booster || 0) - elapsed), CD_MAX.booster);
      renderCooldown(els.medicalCd, els.medicalBar, Math.max(0, (cd.medical || 0) - elapsed), CD_MAX.medical);
    }
  }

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
    const cfg = lastSettings && lastSettings.chainAlarm;
    const vol = cfg && cfg.volume != null ? cfg.volume : 50;
    const peakGain = 0.25 * (vol / 100);
    if (peakGain <= 0) return;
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
    if (cfg && cfg.visual && els.alarmSeconds && els.alarmOverlay) {
      els.alarmSeconds.textContent = fmtSeconds(secondsLeft);
      els.alarmOverlay.classList.remove('hidden');
    }
    if (cfg && cfg.sound) {
      playChainAlarmBeep();
    }
  }

  function showChainAlarm(payload) {
    if (chainAlarmFired) return;
    chainAlarmFired = true;
    triggerChainAlarm(payload.secondsLeft, payload.current);
  }

  if (window.tornAPI) {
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
  }

  if (els.btnRefresh) {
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
  }

  if (els.btnSettings) {
    els.btnSettings.addEventListener('click', () => {
      window.tornAPI.openSettings();
    });
  }

  document.querySelectorAll('.quick-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const url = btn.getAttribute('data-url');
      if (url) {
        window.tornAPI.openTornUrl(url);
        window.tornAPI.focusTorn();
      }
    });
  });

  if (els.alarmOverlay) {
    els.alarmOverlay.addEventListener('click', () => {
      els.alarmOverlay.classList.add('hidden');
    });
  }

  document.addEventListener(
    'click',
    () => { getAudioCtx(); },
    { once: true },
  );

  if (els.urlField) {
    els.urlField.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        let url = els.urlField.value.trim();
        if (!url) return;
        if (!url.startsWith('http://') && !url.startsWith('https://')) {
          url = 'https://' + url;
        }
        window.tornAPI.navigateTab(url);
        window.tornAPI.focusTorn();
        els.urlField.blur();
      }
    });
  }

  if (window.tornAPI && window.tornAPI.onActiveTabUrl) {
    window.tornAPI.onActiveTabUrl((payload) => {
      if (!els.urlField) return;
      if (payload.type === 'browser') {
        els.urlField.value = payload.url || '';
        els.urlField.classList.remove('readonly');
        els.urlField.readOnly = false;
        els.urlField.placeholder = 'https://www.torn.com/…';
      } else {
        els.urlField.value = payload.title || payload.type;
        els.urlField.classList.add('readonly');
        els.urlField.readOnly = true;
      }
    });
  }

  if (els.splitBtn) {
    els.splitBtn.addEventListener('click', async () => {
      const res = await window.tornAPI.toggleSplit();
      if (res.splitView) {
        els.splitBtn.classList.add('active');
      } else {
        els.splitBtn.classList.remove('active');
      }
    });
  }

  if (els.btnNewTab) {
    els.btnNewTab.addEventListener('click', () => {
      window.tornAPI.createTab('https://www.torn.com/');
    });
  }

  function renderTabs(payload) {
    if (!els.tabList) return;
    const tabs = (payload && payload.tabs) || [];
    els.tabList.innerHTML = '';
    for (const t of tabs) {
      const item = document.createElement('div');
      item.className = 'tab-item';
      if (t.active) item.classList.add('active');
      if (t.split) item.classList.add('split');

      if (t.type === 'settings' || t.type === 'dashboard') {
        item.classList.add('internal');
      }

      const title = document.createElement('span');
      title.className = 'tab-item-title';
      title.textContent = t.title || 'Torn';

      const close = document.createElement('span');
      close.className = 'tab-item-close';
      close.textContent = '\u00d7';
      close.addEventListener('click', (e) => {
        e.stopPropagation();
        window.tornAPI.closeTab(t.id);
      });

      item.appendChild(title);
      item.appendChild(close);
      item.addEventListener('click', () => {
        window.tornAPI.activateTab(t.id);
      });
      els.tabList.appendChild(item);
    }
    if (els.splitBtn) {
      if (payload && payload.splitView) {
        els.splitBtn.classList.add('active');
      } else {
        els.splitBtn.classList.remove('active');
      }
    }
  }

  if (window.tornAPI && window.tornAPI.onTabsUpdated) {
    window.tornAPI.onTabsUpdated((payload) => {
      renderTabs(payload);
    });
  }

  if (window.tornAPI && window.tornAPI.listTabs) {
    window.tornAPI.listTabs().then((tabs) => {
      renderTabs({ tabs, splitView: false });
    }).catch(() => {});
  }

  if (els.btnDashboard) {
    els.btnDashboard.addEventListener('click', () => {
      window.tornAPI.openDashboard();
    });
  }

  render(null);

  if (window.tornAPI && window.tornAPI.getSettings) {
    window.tornAPI.getSettings().then((s) => {
      lastSettings = s;
      if (s && s.show) applyShowToggles(s.show);
    }).catch(() => {});
  }

  setInterval(tickCountdowns, 1000);
})();