// Treasury L20 help tab: what a helper sends so a player at level N reaches level 20.
// Costs are the standard Treasury costs (levels 11-20), identical to the first levels seen in game.
(function () {
  const TM = window.TurkMap; if (!TM) return;
  const COST = {11: [29045, 27635, 26020, 9985], 12: [36600, 34820, 32785, 12580], 13: [46115, 43875, 41310, 15850], 14: [58105, 55280, 52050, 19975],
    15: [73210, 69655, 65585, 25165], 16: [92245, 87760, 82640, 31710], 17: [116230, 110580, 104125, 39955], 18: [146450, 139330, 131195, 50340],
    19: [184530, 175560, 165305, 63430], 20: [232505, 221205, 208285, 79925]};
  // Build seconds per level L11-L20 at 2x speed, by Main Building level (travian-calc, kirilloid formulas; in game: Treasury L1 41:23 and L2 49:34 at MB14, with video -25% 37:11).
  const TIMES = {"1":[20844,24329,28372,33061,38501,44811,52131,60622,70471,81897],"2":[20094,23453,27350,31871,37115,43198,50254,58439,67934,78948],"3":[19370,22609,26366,30724,35779,41643,48445,56335,65489,76106],"4":[18673,21795,25416,29617,34491,40144,46701,54307,63131,73366],"5":[18001,21010,24501,28551,33249,38698,45020,52352,60858,70725],"6":[17353,20254,23619,27523,32052,37305,43399,50468,58667,68179],"7":[16728,19525,22769,26533,30898,35962,41837,48651,56555,65725],"8":[16126,18822,21949,25577,29786,34668,40330,46899,54519,63358],"9":[15545,18144,21159,24657,28714,33420,38879,45211,52557,61078],"10":[14986,17491,20398,23769,27680,32216,37479,43583,50665,58879],"11":[14446,16861,19663,22913,26683,31057,36130,42014,48841,56759],"12":[13926,16254,18955,22088,25723,29939,34829,40502,47082,54716],"13":[13425,15669,18273,21293,24797,28861,33575,39044,45387,52746],"14":[12941,15105,17615,20527,23904,27822,32366,37638,43754,50847],"15":[12476,14561,16981,19788,23044,26820,31201,36283,42178,49017],"16":[12026,14037,16370,19075,22214,25855,30078,34977,40660,47252],"17":[11593,13532,15780,18389,21414,24924,28995,33718,39196,45551],"18":[11176,13045,15212,17727,20643,24027,27951,32504,37785,43911],"19":[10774,12575,14665,17088,19900,23162,26945,31334,36425,42330],"20":[10386,12122,14137,16473,19184,22328,25975,30206,35114,40806]};
  const STD = [1200, 1700, 2300, 3100, 4000, 5000, 6300, 7800, 9600, 11800, 14400, 17600, 21400, 25900, 31300, 37900, 45700, 55100, 66400, 80000]; // Warehouse/Granary capacity by level; Great = 3x
  const T = {
    en: {tab: 'Treasury', title: 'Treasury to level 20: what each helper sends',
      intro: 'Standard Treasury costs. Pick the number of helpers, the capacity of one trip and the number of trips. A red trip count means the helpers cannot cover it.',
      helpers: 'Helpers', trip: 'Capacity per trip', trips: 'Trips per helper', lang: 'Language',
      from: 'Current level', w: 'Wood', c: 'Clay', i: 'Iron', cr: 'Crop', tot: 'Total', per: 'Per helper (W / C / I / Cr)', perT: 'Per helper', tr: 'Trips',
      minh: 'Min. helpers', mb: 'Receiver Main Building', max1: 'Biggest single resource', wh: 'Warehouse needed', gr: 'Granary needed', tp: 'Build time', tv: 'With video (-25%)', tsum: 'Build time from this level (plain / video)', mix: 'Mix per trip', mixTxt: 'Wood {w}%, clay {c}%, iron {i}%, crop {cr}%. For a {n} trip: {a} wood, {b} clay, {d} iron, {e} crop.',
      lv: 'Cost of each level', level: 'Level', notes: 'Notes',
      n1: 'Fund one level at a time (L11, L12, ...). The receiver\'s storage must hold the biggest single resource of that level. One Warehouse L20 holds only 80,000, so from L16 (92,245 wood) the receiver needs a second Warehouse or a Great Warehouse (Great = 3x capacity). Crop fits a Granary L20 (L20 needs 79,925).',
      n2: 'Build times are for 2x speed and the Main Building level above (default 20). The video bonus takes 25% off. Sending in waves keeps the builder busy.',
      n3: 'Commerce alliance bonus and Trade Office make each merchant carry more, so players with them need fewer trips. Tell us the real capacity and we adjust.',
      n4: 'Everyone can post their current Treasury level, then the matching row gives the exact share.'},
    tr: {tab: 'Hazine', title: 'Hazine 20. seviye: yardımcı başına gönderim',
      intro: 'Standart Hazine (Treasury) maliyetleri. Yardımcı sayısını, tek sefer kapasitesini ve sefer sayısını seç. Kırmızı sefer sayısı, yardımcıların yetmediği anlamına gelir.',
      helpers: 'Yardımcı', trip: 'Sefer kapasitesi', trips: 'Kişi başı sefer', lang: 'Dil',
      from: 'Mevcut seviye', w: 'Odun', c: 'Kil', i: 'Demir', cr: 'Tahıl', tot: 'Toplam', per: 'Kişi başı (O / K / D / T)', perT: 'Kişi başı', tr: 'Sefer',
      minh: 'Min. yardımcı', mb: 'Alıcının Ana Binası', max1: 'En büyük tek kaynak', wh: 'Gereken depo', gr: 'Gereken ambar', tp: 'Yapım süresi', tv: 'Videolu (-25%)', tsum: 'Bu seviyeden süre (normal / videolu)', mix: 'Sefer karışımı', mixTxt: 'Odun %{w}, kil %{c}, demir %{i}, tahıl %{cr}. {n} sefer için: {a} odun, {b} kil, {d} demir, {e} tahıl.',
      lv: 'Her seviyenin maliyeti', level: 'Seviye', notes: 'Notlar',
      n1: 'Seviye seviye gönderin (L11, L12, ...). Alıcının deposu o seviyenin en büyük tek kaynağını almalı. Tek Depo L20 sadece 80.000 alır, L16\'dan (92.245 odun) itibaren ikinci Depo ya da Büyük Depo (3x kapasite) gerekir. Tahıl için Ambar L20 yeter (L20: 79.925).',
      n2: 'Süreler 2x hız ve yukarıdaki Ana Bina seviyesi içindir (varsayılan 20). Video bonusu %25 düşer. Dalgalar halinde göndermek inşaatı meşgul tutar.',
      n3: 'Ticaret ittifak bonusu ve Ticaret Ofisi her tüccarın taşıdığını artırır, olanlar daha az sefer yapar. Gerçek kapasiteyi söylerseniz düzeltiriz.',
      n4: 'Herkes mevcut Hazine seviyesini yazarsa, ilgili satır tam payı verir.'}
  };
  let lang = localStorage.getItem('treasuryLang') || ((navigator.language || '').startsWith('tr') ? 'tr' : 'en');
  const t = k => T[lang][k];
  const fmt = n => Math.round(n).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US');
  const st = {n: 50, cap: 32000, trips: 3, mb: 20};
  const lvl = c => { for (let i = 0; i < 20; i++) if (STD[i] >= c) return i + 1; return null; };
  const hms = sec => { sec = Math.round(sec); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60); return h + ':' + String(m).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0'); };
  const dh = sec => { const h = sec / 3600; return h >= 48 ? (h / 24).toFixed(1) + ' d' : h.toFixed(1) + ' h'; };
  function whNeed(c) {
    if (c <= 80000) return 'WH L' + lvl(c);
    const r = c - 80000, g = lvl(r / 3), w = r <= 80000 ? lvl(r) : null;
    return 'WH L20 + ' + (w ? '2nd WH L' + w + ' or ' : '') + 'Great WH L' + g;
  }

  const css = document.createElement('style');
  css.textContent = `#tview{position:absolute;inset:0;background:var(--bg);overflow:auto;padding:14px 16px;z-index:4}
  #tview h2{margin:0 0 4px;font-size:18px} #tview h3{margin:18px 0 6px;font-size:15px} #tview .note{color:var(--mut);font-size:12px;margin:4px 0}
  #tview table{border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums;min-width:760px;width:100%}
  #tview th{background:#161b22;text-align:right;padding:6px 8px;border-bottom:1px solid var(--line);white-space:nowrap;color:var(--mut);font-weight:600}
  #tview td{padding:4px 8px;border-bottom:1px solid #1d232c;text-align:right;white-space:nowrap}
  #tview th:first-child,#tview td:first-child,#tview th.l,#tview td.l{text-align:left} #tview tr.sum td{font-weight:600;background:#1b222c}
  #tview .bad{color:#f85149;font-weight:600} #tview .good{color:#3fb950} #tview ul{color:var(--mut);font-size:13px;padding-left:18px}
  .tr-ctl{display:flex;flex-direction:column;gap:8px;font-size:13px} .tr-ctl label{display:flex;gap:6px;align-items:center;justify-content:space-between}
  .tr-ctl input[type=number]{width:90px;background:#0b0e13;color:var(--fg);border:1px solid var(--line);border-radius:6px;padding:4px 6px}`;
  document.head.appendChild(css);
  const wrap = document.createElement('div'); wrap.id = 'tview'; wrap.hidden = true; document.getElementById('stage').appendChild(wrap);

  function render() {
    const n = Math.max(1, st.n | 0), cap = Math.max(1, st.cap | 0), trips = Math.max(1, st.trips | 0);
    let rows = '', totAll = [0, 0, 0, 0];
    for (let l = 11; l <= 20; l++) COST[l].forEach((v, i) => totAll[i] += v);
    for (let s = 10; s <= 19; s++) {
      const x = [0, 0, 0, 0]; for (let l = s + 1; l <= 20; l++) COST[l].forEach((v, i) => x[i] += v);
      const tot = x.reduce((a, b) => a + b, 0), per = tot / n, tr = per / cap, minh = Math.ceil(tot / (cap * trips));
      let ts = 0; for (let l = s + 1; l <= 20; l++) ts += TIMES[st.mb][l - 11];
      rows += `<tr><td>L${s}</td>${x.map(v => `<td>${fmt(v)}</td>`).join('')}<td><b>${fmt(tot)}</b></td><td>${x.map(v => fmt(v / n)).join(' / ')}</td><td>${fmt(per)}</td><td class="${tr > trips ? 'bad' : 'good'}">${tr.toFixed(1)}</td><td>${minh}</td><td>${dh(ts)} / ${dh(ts * 0.75)}</td></tr>`;
    }
    const sum = totAll.reduce((a, b) => a + b, 0), pc = totAll.map(v => (v / sum * 100));
    const mix = t('mixTxt').replace('{w}', pc[0].toFixed(1)).replace('{c}', pc[1].toFixed(1)).replace('{i}', pc[2].toFixed(1)).replace('{cr}', pc[3].toFixed(1))
      .replace('{n}', fmt(cap)).replace('{a}', fmt(cap * pc[0] / 100)).replace('{b}', fmt(cap * pc[1] / 100)).replace('{d}', fmt(cap * pc[2] / 100)).replace('{e}', fmt(cap * pc[3] / 100));
    let lv = '', tt = 0;
    for (let l = 11; l <= 20; l++) {
      const c = COST[l], sec = TIMES[st.mb][l - 11]; tt += sec;
      lv += `<tr><td>L${l}</td>${c.map(v => `<td>${fmt(v)}</td>`).join('')}<td>${fmt(c.reduce((a, b) => a + b, 0))}</td><td>${fmt(Math.max(c[0], c[1], c[2]))}</td><td class="l">${whNeed(Math.max(c[0], c[1], c[2]))}</td><td class="l">Granary L${lvl(c[3])}</td><td>${hms(sec)}</td><td>${hms(sec * 0.75)}</td></tr>`;
    }
    lv += `<tr class="sum"><td>L11–L20</td>${totAll.map(v => `<td>${fmt(v)}</td>`).join('')}<td>${fmt(sum)}</td><td></td><td></td><td></td><td>${hms(tt)}</td><td>${hms(tt * 0.75)}</td></tr>`;
    wrap.innerHTML = `<h2>${t('title')}</h2><div class="note">${t('intro')}</div>
      <table><thead><tr><th>${t('from')}</th><th>${t('w')}</th><th>${t('c')}</th><th>${t('i')}</th><th>${t('cr')}</th><th>${t('tot')}</th><th>${t('per')}</th><th>${t('perT')}</th><th>${t('tr')}</th><th>${t('minh')}</th><th>${t('tsum')}</th></tr></thead><tbody>${rows}</tbody></table>
      <h3>${t('mix')}</h3><div class="note">${mix}</div>
      <h3>${t('lv')}</h3><table style="min-width:1000px"><thead><tr><th>${t('level')}</th><th>${t('w')}</th><th>${t('c')}</th><th>${t('i')}</th><th>${t('cr')}</th><th>${t('tot')}</th><th>${t('max1')}</th><th class="l">${t('wh')}</th><th class="l">${t('gr')}</th><th>${t('tp')}</th><th>${t('tv')}</th></tr></thead><tbody>${lv}</tbody></table>
      <h3>${t('notes')}</h3><ul><li>${t('n1')}</li><li>${t('n2')}</li><li>${t('n3')}</li><li>${t('n4')}</li></ul>`;
  }

  function build(el) {
    el.innerHTML = `<div class="tr-ctl">
      <label>${t('helpers')} <input type="number" id="trn" min="1" max="500" value="${st.n}"></label>
      <label>${t('trip')} <input type="number" id="trc" min="1000" step="500" value="${st.cap}"></label>
      <label>${t('trips')} <input type="number" id="trt" min="1" max="10" value="${st.trips}"></label>
      <label>${t('mb')} <input type="number" id="trm" min="1" max="20" value="${st.mb}"></label>
      <label>${t('lang')} <select id="trl"><option value="en" ${lang === 'en' ? 'selected' : ''}>English</option><option value="tr" ${lang === 'tr' ? 'selected' : ''}>Türkçe</option></select></label></div>`;
    const bind = (id, k) => el.querySelector(id).addEventListener('input', e => { st[k] = parseInt(e.target.value) || 1; render(); });
    bind('#trn', 'n'); bind('#trc', 'cap'); bind('#trt', 'trips'); el.querySelector('#trm').addEventListener('input', e => { st.mb = Math.min(20, Math.max(1, parseInt(e.target.value) || 20)); render(); });
    el.querySelector('#trl').addEventListener('change', e => { lang = e.target.value; localStorage.setItem('treasuryLang', lang); document.querySelector('#tabs button[data-tab=treasury]').textContent = t('tab'); build(el); });
    wrap.hidden = false; render();
  }

  TM.registerTab('treasury', t('tab'), build);
  new MutationObserver(() => { const on = document.querySelector('#tabs button.on'); wrap.hidden = !(on && on.dataset.tab === 'treasury'); }).observe(document.getElementById('tabs'), {subtree: true, attributes: true, attributeFilter: ['class']});
  if (/treasury/.test(location.hash)) TM.setTab('treasury');
})();
