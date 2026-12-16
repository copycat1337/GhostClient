/** Settings dialog logic. */
(function () {
  const keyInput = document.getElementById('api-key');
  const btnSave = document.getElementById('btn-save');
  const btnCancel = document.getElementById('btn-cancel');
  const btnClear = document.getElementById('btn-clear');
  const msg = document.getElementById('message');
  const link = document.getElementById('api-key-link');

  // Toggle inputs
  const toggleIds = [
    'show-player',
    'show-travel',
    'show-faction',
    'show-chain',
    'show-war',
    'show-news',
    'show-urlBar',
    'alarm-enabled',
    'alarm-sound',
    'alarm-visual',
    'travel-alerts',
  ];
  const toggles = {};
  for (const id of toggleIds) toggles[id] = document.getElementById(id);
  const alarmSeconds = document.getElementById('alarm-seconds');
  const alarmVolume = document.getElementById('alarm-volume');
  const alarmVolumeVal = document.getElementById('alarm-volume-val');

  function showMsg(text, kind) {
    msg.textContent = text;
    msg.className = 'message ' + kind;
  }
  function clearMsg() {
    msg.className = 'message hidden';
    msg.textContent = '';
  }

  // Map settings -> toggle inputs
  function applySettings(s) {
    if (!s) return;
    if (s.show) {
      toggles['show-player'].checked = !!s.show.player;
      toggles['show-travel'].checked = !!s.show.travel;
      toggles['show-faction'].checked = !!s.show.faction;
      toggles['show-chain'].checked = !!s.show.chain;
      toggles['show-war'].checked = !!s.show.war;
      toggles['show-news'].checked = !!s.show.news;
      toggles['show-urlBar'].checked = !!s.show.urlBar;
    }
    if (s.chainAlarm) {
      toggles['alarm-enabled'].checked = !!s.chainAlarm.enabled;
      toggles['alarm-sound'].checked = !!s.chainAlarm.sound;
      toggles['alarm-visual'].checked = !!s.chainAlarm.visual;
      alarmSeconds.value = s.chainAlarm.secondsLeft || 60;
      const vol = s.chainAlarm.volume != null ? s.chainAlarm.volume : 50;
      alarmVolume.value = vol;
      alarmVolumeVal.textContent = vol;
    }
    toggles['travel-alerts'].checked = !!s.travelAlerts;
  }

  // Pre-fill with existing key + settings.
  window.settingsAPI.getApiKey().then((k) => {
    if (k) keyInput.value = k;
  });
  window.settingsAPI.getSettings().then((s) => applySettings(s));
  window.settingsAPI.onSettingsUpdated((s) => applySettings(s));

  // Live-update toggles back to main process.
  function pushSettings() {
    window.settingsAPI.setSettings({
      show: {
        player: toggles['show-player'].checked,
        travel: toggles['show-travel'].checked,
        faction: toggles['show-faction'].checked,
        chain: toggles['show-chain'].checked,
        war: toggles['show-war'].checked,
        news: toggles['show-news'].checked,
        urlBar: toggles['show-urlBar'].checked,
      },
      chainAlarm: {
        enabled: toggles['alarm-enabled'].checked,
        sound: toggles['alarm-sound'].checked,
        visual: toggles['alarm-visual'].checked,
        secondsLeft: parseInt(alarmSeconds.value, 10) || 60,
        volume: parseInt(alarmVolume.value, 10) || 0,
      },
      travelAlerts: toggles['travel-alerts'].checked,
    });
  }
  for (const id of toggleIds) {
    toggles[id].addEventListener('change', pushSettings);
  }
  alarmSeconds.addEventListener('change', pushSettings);
  // Live-update volume label + push immediately
  alarmVolume.addEventListener('input', () => {
    alarmVolumeVal.textContent = alarmVolume.value;
  });
  alarmVolume.addEventListener('change', pushSettings);

  link.addEventListener('click', (e) => {
    e.preventDefault();
    window.settingsAPI.openExternal('https://www.torn.com/preferences.php#tab=api');
  });

  btnSave.addEventListener('click', async () => {
    clearMsg();
    const val = keyInput.value.trim();
    if (!val) {
      showMsg('Please paste your API key first.', 'err');
      return;
    }
    btnSave.disabled = true;
    btnSave.textContent = 'Validating…';
    try {
      const res = await window.settingsAPI.saveApiKey(val);
      if (res.ok) {
        showMsg('API key saved and validated. War panel will refresh shortly.', 'ok');
        setTimeout(() => window.settingsAPI.close(), 900);
      } else {
        showMsg(res.error || 'Could not validate the key.', 'err');
      }
    } catch (e) {
      showMsg(e.message || 'Unexpected error.', 'err');
    } finally {
      btnSave.disabled = false;
      btnSave.textContent = 'Save & Validate';
    }
  });

  btnClear.addEventListener('click', async () => {
    await window.settingsAPI.clearApiKey();
    keyInput.value = '';
    showMsg('API key cleared.', 'ok');
  });

  btnCancel.addEventListener('click', () => window.settingsAPI.close());

  keyInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') btnSave.click();
  });

  // ---- Userscript manager ----
  const scriptNameInput = document.getElementById('script-name');
  const scriptContentInput = document.getElementById('script-content');
  const btnSaveScript = document.getElementById('btn-save-script');
  const btnNewScript = document.getElementById('btn-new-script');
  const scriptList = document.getElementById('script-list');

  function fmtSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  async function refreshScriptList() {
    let scripts = [];
    try {
      scripts = await window.settingsAPI.listScripts();
    } catch {
      scripts = [];
    }
    scriptList.innerHTML = '';
    if (scripts.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'script-item';
      empty.style.color = 'var(--text-dim)';
      empty.style.fontStyle = 'italic';
      empty.textContent = 'No scripts saved yet.';
      scriptList.appendChild(empty);
      return;
    }
    for (const s of scripts) {
      const item = document.createElement('div');
      item.className = 'script-item';
      if (s.filename === scriptNameInput.value.trim()) {
        item.classList.add('active');
      }
      const name = document.createElement('span');
      name.className = 'script-item-name';
      name.textContent = s.filename;
      name.title = 'Click to load into editor';
      name.addEventListener('click', async () => {
        const res = await window.settingsAPI.readScript(s.filename);
        if (res.ok) {
          scriptNameInput.value = s.filename;
          scriptContentInput.value = res.content;
          refreshScriptList();
        } else {
          showMsg(res.error || 'Could not read script.', 'err');
        }
      });
      const size = document.createElement('span');
      size.className = 'script-item-size';
      size.textContent = fmtSize(s.size);
      const del = document.createElement('button');
      del.className = 'script-item-delete';
      del.textContent = 'Delete';
      del.addEventListener('click', async () => {
        const res = await window.settingsAPI.deleteScript(s.filename);
        if (res.ok) {
          if (scriptNameInput.value.trim() === s.filename) {
            scriptNameInput.value = '';
            scriptContentInput.value = '';
          }
          refreshScriptList();
          showMsg('Script deleted: ' + s.filename, 'ok');
        } else {
          showMsg(res.error || 'Could not delete.', 'err');
        }
      });
      item.appendChild(name);
      item.appendChild(size);
      item.appendChild(del);
      scriptList.appendChild(item);
    }
  }

  btnSaveScript.addEventListener('click', async () => {
    clearMsg();
    const name = scriptNameInput.value.trim();
    const content = scriptContentInput.value;
    if (!name) {
      showMsg('Please enter a script filename.', 'err');
      return;
    }
    if (!content.trim()) {
      showMsg('Script content cannot be empty.', 'err');
      return;
    }
    btnSaveScript.disabled = true;
    btnSaveScript.textContent = 'Saving…';
    try {
      const res = await window.settingsAPI.saveScript(name, content);
      if (res.ok) {
        scriptNameInput.value = res.filename; // show sanitized name
        showMsg('Script saved: ' + res.filename + '. It will load on next page navigation.', 'ok');
        refreshScriptList();
      } else {
        showMsg(res.error || 'Could not save script.', 'err');
      }
    } catch (e) {
      showMsg(e.message || 'Unexpected error.', 'err');
    } finally {
      btnSaveScript.disabled = false;
      btnSaveScript.textContent = 'Save Script';
    }
  });

  btnNewScript.addEventListener('click', () => {
    scriptNameInput.value = '';
    scriptContentInput.value = '';
    scriptNameInput.focus();
    refreshScriptList();
  });

  // Load script list on dialog open.
  refreshScriptList();
})();
