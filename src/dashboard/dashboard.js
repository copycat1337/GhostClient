/** Dashboard HQ — personal Torn account statistics with themed cards. */
(function () {
  const content = document.getElementById('dash-content');
  const errorEl = document.getElementById('dash-error');
  const btnRefresh = document.getElementById('btn-refresh');

  // ---- Formatters ----
  function fmtNum(n) {
    if (n == null || n === '' || isNaN(Number(n))) return '—';
    return Number(n).toLocaleString();
  }
  function fmtMoney(n) {
    if (n == null || n === '' || isNaN(Number(n))) return '—';
    return '$' + Number(n).toLocaleString();
  }
  function fmtDuration(seconds) {
    if (!seconds || isNaN(Number(seconds))) return '—';
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (d > 0) return d + 'd ' + h + 'h';
    if (h > 0) return h + 'h ' + m + 'm';
    return m + 'm';
  }
  function fmtRatio(won, lost) {
    const w = Number(won);
    const l = Number(lost);
    if (isNaN(w) && isNaN(l)) return '—';
    const ww = isNaN(w) ? 0 : w;
    const ll = isNaN(l) ? 0 : l;
    if (ww + ll === 0) return '—';
    return (ww / (ww + ll) * 100).toFixed(1) + '%';
  }

  function pick(obj) {
    if (!obj) return null;
    const keys = Array.prototype.slice.call(arguments, 1);
    for (const k of keys) {
      if (obj[k] != null && obj[k] !== '') return obj[k];
    }
    return null;
  }

  function row(label, val, fmt) {
    if (val == null || val === '') return '';
    const display = fmt ? fmt(val) : fmtNum(val);
    return '<div class="dash-stat"><span class="dash-stat-key">' + label + '</span><span class="dash-stat-val">' + display + '</span></div>';
  }

  function themedCard(title, obj, specs) {
    let rows = '';
    for (let i = 0; i < specs.length; i++) {
      const s = specs[i];
      if (s.compute) {
        rows += s.compute(obj);
      } else {
        const val = s.fields ? pick.apply(null, [obj].concat(s.fields)) : obj[s.field];
        rows += row(s.label, val, s.fmt);
      }
    }
    if (!rows) rows = '<div class="dash-stat-key">No data available</div>';
    return '<div class="dash-card"><div class="dash-card-title">' + title + '</div><div class="dash-card-body">' + rows + '</div></div>';
  }

  function renderBars(bars) {
    if (!bars) return '<div class="dash-stat-key">No bar data</div>';
    const items = [
      { key: 'energy', label: 'Energy', cls: 'energy' },
      { key: 'nerve', label: 'Nerve', cls: 'nerve' },
      { key: 'happy', label: 'Happy', cls: 'happy' },
      { key: 'life', label: 'HP', cls: 'life' },
      { key: 'chain', label: 'Chain', cls: 'chain' },
    ];
    return items.map(function (item) {
      const b = bars[item.key];
      if (!b) return '';
      const pct = b.maximum && b.maximum > 0 ? Math.min(100, (b.current / b.maximum) * 100) : 0;
      return '<div class="dash-bar-row">' +
        '<span class="dash-bar-label">' + item.label + '</span>' +
        '<div class="dash-bar"><div class="dash-bar-fill ' + item.cls + '" style="width:' + pct + '%"></div></div>' +
        '<span class="dash-bar-val">' + (b.current || 0) + '/' + (b.maximum || 0) + '</span>' +
        '</div>';
    }).join('');
  }

  // ---- Specs ----
  const ATTACKING = [
    { label: 'Attacks Won', fields: ['attackswon'] },
    { label: 'Attacks Lost', fields: ['attackslost'] },
    { label: 'Attacks Stalemated', fields: ['attacksdraw', 'attacksstalemated', 'attacksdrawn'] },
    { label: 'Attacks Assisted', fields: ['attacksassisted', 'attackshelped'] },
    { label: 'Win/Loss Ratio', compute: function (ps) {
      const w = pick(ps, 'attackswon');
      const l = pick(ps, 'attackslost');
      if (w == null) return '';
      return row('Win/Loss Ratio', fmtRatio(w, l == null ? 0 : l));
    }},
    { label: 'Best Kill Streak', fields: ['bestkillstreak', 'bestKillStreak', 'maxkillstreak'] },
    { label: 'Hits', fields: ['attackshits', 'hits', 'attackhit'] },
    { label: 'Misses', fields: ['attacksmisses', 'misses', 'attacksmiss'] },
    { label: 'Highest Level Beaten', fields: ['highestbeaten', 'highestlevelbeaten', 'highestlevel'] },
  ];

  const DEFENDING = [
    { label: 'Defends Won', fields: ['defendswon'] },
    { label: 'Defends Lost', fields: ['defendslost'] },
    { label: 'Defends Stalemated', fields: ['defendsdraw', 'defendsstalemated', 'defendsdrawn'] },
    { label: 'Money Mugged', fields: ['moneymugged', 'mugging', 'muggingmoney'], fmt: fmtMoney },
    { label: 'Largest Mug', fields: ['largestmug', 'largestmugging', 'biggestmug'], fmt: fmtMoney },
  ];

  const TRADING = [
    { label: 'Items Bought from Market', fields: ['itemsbought', 'marketbought', 'itemsboughtmarket'] },
    { label: 'Auctions Won', fields: ['auctionswon'] },
    { label: 'Items Auctioned', fields: ['itemsauctioned', 'auctionssold', 'auctionitems'] },
    { label: 'Items Sent', fields: ['itemssent', 'itemssended', 'itemssentcount'] },
    { label: 'Shop Purchases', fields: ['shoppurchases', 'shopitemsbought', 'shopbought'] },
    { label: 'Points Bought', fields: ['pointsbought', 'pointsboughtcount'] },
  ];

  const ITEMS = [
    { label: 'Items Found', fields: ['itemsfound'] },
    { label: 'Items Trashed', fields: ['itemstrashed', 'trasheditems'] },
    { label: 'Items Found in Dump', fields: ['dumpfinds', 'itemsdumpfinds', 'dumpfind'] },
    { label: 'Books Read', fields: ['booksread', 'booksreadcount'] },
    { label: 'Boosters Used', fields: ['boostersused', 'boosterused'] },
    { label: 'Consumables Used', fields: ['consumablesused', 'consumableused'] },
    { label: 'Candy Eaten', fields: ['candyeaten', 'candy eaten', 'candyconsumed'] },
    { label: 'Alcohol Drunk', fields: ['alcoholdrunk', 'alcohol drunk', 'alcoholconsumed'] },
    { label: 'Energy Drinks Drunk', fields: ['energydrinkdrunk', 'energydrinksused', 'energydrinkconsumed'] },
    { label: 'Stat Enhancers Used', fields: ['statenhancersused', 'statenhancerused'] },
    { label: 'Viruses Coded', fields: ['virusescoded', 'viruscoded'] },
  ];

  const DRUGS = [
    { label: 'Drugs Used', fields: ['drugsused', 'drugs taken', 'drugused'] },
    { label: 'Times Overdosed', fields: ['overdosed', 'overdoses', 'timesoverdosed'] },
    { label: 'Rehabilitations', fields: ['rehabilitations', 'rehab', 'rehabs', 'rehabilitationscount'] },
    { label: 'Rehabilitation Fees', fields: ['rehabilitationfee', 'rehabfees', 'rehabilitationfees'], fmt: fmtMoney },
    { label: 'Xanax Taken', fields: ['xantaken', 'xanaxtaken'] },
  ];

  const MISSIONS = [
    { label: 'Missions Completed', fields: ['missionscompleted', 'missionscompletedcount'] },
    { label: 'Duke Contracts Completed', fields: ['dukecontractscompleted', 'dukecontracts', 'dukecontract'] },
    { label: 'Contracts Completed', fields: ['contractscompleted', 'contracts', 'contractcompleted'] },
    { label: 'Mission Credits Earned', fields: ['missioncredits', 'missioncreditsearned'] },
  ];

  const RACING = [
    { label: 'Racing Skill', fields: ['racingskill', 'racingskilllevel', 'raceskill'] },
    { label: 'Racing Points Earned', fields: ['racingpoints', 'racingpointsearned', 'racingpoint'] },
    { label: 'Races Entered', fields: ['racesentered', 'racesjoined'] },
    { label: 'Races Won', fields: ['raceswon'] },
  ];

  // Broader fallbacks + compute from networth.bank if personalstats lacks it
  function investmentRows(ps, nw) {
    const invested = pick(ps, 'invested', 'totalinvested', 'bankinvested', 'totalbankinvested', 'bamount', 'bank');
    const profit = pick(ps, 'investmentprofit', 'bankprofit', 'profit', 'investedprofit');
    const current = pick(ps, 'currentinvestment', 'bankinvestment', 'currentbankinvestment', 'investedamount', 'bamount');
    const time = pick(ps, 'investmenttimeremaining', 'investmenttime', 'investmenttimeleft', 'investment_time');
    const bankVal = nw ? pick(nw, 'bank', 'vaults', 'vault') : null;

    let rows = '';
    if (invested != null) rows += row('Total Invested in Bank', invested, fmtMoney);
    if (profit != null) rows += row('Bank Investment Profit', profit, fmtMoney);
    if (current != null) rows += row('Current Bank Investment', current, fmtMoney);
    if (time != null) rows += row('Investment Time Remaining', time, fmtDuration);
    if (!rows && bankVal != null) rows += row('Bank Balance', bankVal, fmtMoney);
    return rows;
  }

  async function load() {
    content.innerHTML = '<div class="dash-loading">Loading personal stats…</div>';
    errorEl.classList.add('hidden');
    try {
      const data = await window.dashAPI.getData();
      if (data.status === 'no_key') {
        errorEl.textContent = 'No API key set. Open Settings and add your Torn API key.';
        errorEl.classList.remove('hidden');
        content.innerHTML = '';
        return;
      }
      if (data.status === 'error') {
        errorEl.textContent = data.message || 'Unknown error';
        errorEl.classList.remove('hidden');
        content.innerHTML = '';
        return;
      }

      const p = data.profile || {};
      const bars = data.bars || {};
      const bs = data.battlestats || {};
      const ps = data.personalstats || {};
      const nw = data.networth || {};
      const ws = data.workstats || {};

      const cards = [];

      // ---- Profile ----
      const ageNum = Number(p.age);
      const ageDisplay = (p.age != null && !isNaN(ageNum)) ? ageNum + ' days' : null;
      cards.push(
        '<div class="dash-card">' +
        '<div class="dash-card-title">Profile</div>' +
        '<div class="dash-card-body">' +
        '<div class="dash-profile">' +
        '<span class="dash-profile-name">' + (p.name || '—') + '</span>' +
        '<span class="dash-profile-level">Level ' + (p.level || '—') + '</span>' +
        '</div>' +
        '<div class="dash-profile-rank">' + (p.rank || '') + '</div>' +
        row('Player ID', p.player_id) +
        row('Age', ageDisplay) +
        '</div></div>'
      );

      // ---- Bars ----
      cards.push('<div class="dash-card"><div class="dash-card-title">Bars</div><div class="dash-card-body">' + renderBars(bars) + '</div></div>');

      // ---- Battle Stats ----
      cards.push(
        '<div class="dash-card"><div class="dash-card-title">Battle Stats</div><div class="dash-card-body">' +
        row('Strength', bs.strength) +
        row('Defense', bs.defense) +
        row('Speed', bs.speed) +
        row('Dexterity', bs.dexterity) +
        row('Total', bs.total) +
        '</div></div>'
      );

      // ---- Networth ----
      cards.push(
        '<div class="dash-card"><div class="dash-card-title">Networth</div><div class="dash-card-body">' +
        row('Total Networth', pick(nw, 'total', 'networth'), fmtMoney) +
        row('In Wallet', pick(nw, 'wallet', 'pocket'), fmtMoney) +
        row('In Vault', pick(nw, 'vault', 'vaults'), fmtMoney) +
        row('In Bank', pick(nw, 'bank'), fmtMoney) +
        row('In Inventory', pick(nw, 'inventory', 'items'), fmtMoney) +
        row('In Bazaar', pick(nw, 'bazaar'), fmtMoney) +
        row('In Display Case', pick(nw, 'displaycase', 'display'), fmtMoney) +
        '</div></div>'
      );

      // ---- Work Stats ----
      var wsRows = '';
      var wsTotal = 0;
      var hasWs = false;
      for (var wsKey in ws) {
        if (ws[wsKey] != null && typeof ws[wsKey] === 'number' && ws[wsKey] > 0) {
          wsRows += row(wsKey.charAt(0).toUpperCase() + wsKey.slice(1), ws[wsKey]);
          wsTotal += ws[wsKey];
          hasWs = true;
        }
      }
      if (hasWs) wsRows += row('Total Work Stats', wsTotal);
      if (!wsRows) wsRows = '<div class="dash-stat-key">No work stats available</div>';
      cards.push('<div class="dash-card"><div class="dash-card-title">Work Stats</div><div class="dash-card-body">' + wsRows + '</div></div>');

      // ---- Sales ----
      cards.push(
        '<div class="dash-card"><div class="dash-card-title">Sales</div><div class="dash-card-body">' +
        row('Bazaar Customers', pick(ps, 'bazaarcustomers', 'bazaarcustomer')) +
        row('Bazaar Sales', pick(ps, 'bazaarsales', 'bazaarsold')) +
        row('Bazaar Revenue', pick(ps, 'bazaarrevenue'), fmtMoney) +
        row('Item Market Customers', pick(ps, 'itemmarketcustomers', 'itemmarketcustomer')) +
        row('Item Market Sales', pick(ps, 'itemmarketsales', 'itemmarketsold')) +
        row('Item Market Revenue', pick(ps, 'itemmarketrevenue'), fmtMoney) +
        '</div></div>'
      );

      // ---- Attacking ----
      cards.push(themedCard('Attacking', ps, ATTACKING));

      // ---- Defending ----
      cards.push(themedCard('Defending', ps, DEFENDING));

      // ---- Trading ----
      cards.push(themedCard('Trading', ps, TRADING));

      // ---- Items ----
      cards.push(themedCard('Items', ps, ITEMS));

      // ---- Drugs ----
      cards.push(themedCard('Drugs', ps, DRUGS));

      // ---- Missions ----
      cards.push(themedCard('Missions', ps, MISSIONS));

      // ---- Racing ----
      cards.push(themedCard('Racing', ps, RACING));

      // ---- Investments (custom, with fallback) ----
      const invRows = investmentRows(ps, nw);
      cards.push(
        '<div class="dash-card"><div class="dash-card-title">Investments</div><div class="dash-card-body">' +
        (invRows || '<div class="dash-stat-key">No data available</div>') +
        '</div></div>'
      );

      content.innerHTML = cards.join('');
    } catch (e) {
      errorEl.textContent = e.message || 'Failed to load data';
      errorEl.classList.remove('hidden');
      content.innerHTML = '';
    }
  }

  btnRefresh.addEventListener('click', load);
  load();
})();