// Treasury L20 help tab: what a helper sends so a player at level N reaches level 20.
// Costs are the standard Treasury costs (levels 11-20), identical to the first levels seen in game.
(function () {
  const TM = window.TurkMap; if (!TM) return;
  const COST = {11: [29045, 27635, 26020, 9985], 12: [36600, 34820, 32785, 12580], 13: [46115, 43875, 41310, 15850], 14: [58105, 55280, 52050, 19975],
    15: [73210, 69655, 65585, 25165], 16: [92245, 87760, 82640, 31710], 17: [116230, 110580, 104125, 39955], 18: [146450, 139330, 131195, 50340],
    19: [184530, 175560, 165305, 63430], 20: [232505, 221205, 208285, 79925]};
  const T = {
    en: {tab: 'Treasury', title: 'Treasury to level 20: what each helper sends',
      intro: 'Standard Treasury costs. Pick the number of helpers, the capacity of one trip and the number of trips. A red trip count means the helpers cannot cover it.',
      helpers: 'Helpers', trip: 'Capacity per trip', trips: 'Trips per helper', lang: 'Language',
      from: 'Current level', w: 'Wood', c: 'Clay', i: 'Iron', cr: 'Crop', tot: 'Total', per: 'Per helper (W / C / I / Cr)', perT: 'Per helper', tr: 'Trips',
      minh: 'Min. helpers', mix: 'Mix per trip', mixTxt: 'Wood {w}%, clay {c}%, iron {i}%, crop {cr}%. For a {n} trip: {a} wood, {b} clay, {d} iron, {e} crop.',
      lv: 'Cost of each level', level: 'Level', notes: 'Notes',
      n1: 'Fund one level at a time (L11, L12, ...). The receiver\'s Warehouse and Granary must hold the amount; L20 alone costs 232,505 wood.',
      n2: 'Build time at 2x server speed is about 63 hours from L10 to L20 (the last level alone is 11h20m, with Main Building level 20). Sending in waves keeps the builder busy.',
      n3: 'Commerce alliance bonus and Trade Office make each merchant carry more, so players with them need fewer trips. Tell us the real capacity and we adjust.',
      n4: 'Everyone can post their current Treasury level, then the matching row gives the exact share.'},
    tr: {tab: 'Hazine', title: 'Hazine 20. seviye: yardımcı başına gönderim',
      intro: 'Standart Hazine (Treasury) maliyetleri. Yardımcı sayısını, tek sefer kapasitesini ve sefer sayısını seç. Kırmızı sefer sayısı, yardımcıların yetmediği anlamına gelir.',
      helpers: 'Yardımcı', trip: 'Sefer kapasitesi', trips: 'Kişi başı sefer', lang: 'Dil',
      from: 'Mevcut seviye', w: 'Odun', c: 'Kil', i: 'Demir', cr: 'Tahıl', tot: 'Toplam', per: 'Kişi başı (O / K / D / T)', perT: 'Kişi başı', tr: 'Sefer',
      minh: 'Min. yardımcı', mix: 'Sefer karışımı', mixTxt: 'Odun %{w}, kil %{c}, demir %{i}, tahıl %{cr}. {n} sefer için: {a} odun, {b} kil, {d} demir, {e} tahıl.',
      lv: 'Her seviyenin maliyeti', level: 'Seviye', notes: 'Notlar',
      n1: 'Seviye seviye gönderin (L11, L12, ...). Alıcının depo ve ambarı sığdırmalı; sadece L20 232.505 odun tutuyor.',
      n2: '2x hızda yapım süresi L10\'dan L20\'ye yaklaşık 63 saat (son seviye tek başına 11s20dk, Ana Bina 20 ile). Dalgalar halinde göndermek inşaatı meşgul tutar.',
      n3: 'Ticaret ittifak bonusu ve Ticaret Ofisi her tüccarın taşıdığını artırır, olanlar daha az sefer yapar. Gerçek kapasiteyi söylerseniz düzeltiriz.',
      n4: 'Herkes mevcut Hazine seviyesini yazarsa, ilgili satır tam payı verir.'}
  };
  let lang = localStorage.getItem('treasuryLang') || ((navigator.language || '').startsWith('tr') ? 'tr' : 'en');
  const t = k => T[lang][k];
  const fmt = n => Math.round(n).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US');
  const st = {n: 50, cap: 32000, trips: 3};

  const css = document.createElement('style');
  css.textContent = `#tview{position:absolute;inset:0;background:var(--bg);overflow:auto;padding:14px 16px;z-index:4}
  #tview h2{margin:0 0 4px;font-size:18px} #tview h3{margin:18px 0 6px;font-size:15px} #tview .note{color:var(--mut);font-size:12px;margin:4px 0}
  #tview table{border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums;min-width:760px;width:100%}
  #tview th{background:#161b22;text-align:right;padding:6px 8px;border-bottom:1px solid var(--line);white-space:nowrap;color:var(--mut);font-weight:600}
  #tview td{padding:4px 8px;border-bottom:1px solid #1d232c;text-align:right;white-space:nowrap}
  #tview th:first-child,#tview td:first-child{text-align:left} #tview tr.sum td{font-weight:600;background:#1b222c}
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
      rows += `<tr><td>L${s}</td>${x.map(v => `<td>${fmt(v)}</td>`).join('')}<td><b>${fmt(tot)}</b></td><td>${x.map(v => fmt(v / n)).join(' / ')}</td><td>${fmt(per)}</td><td class="${tr > trips ? 'bad' : 'good'}">${tr.toFixed(1)}</td><td>${minh}</td></tr>`;
    }
    const sum = totAll.reduce((a, b) => a + b, 0), pc = totAll.map(v => (v / sum * 100));
    const mix = t('mixTxt').replace('{w}', pc[0].toFixed(1)).replace('{c}', pc[1].toFixed(1)).replace('{i}', pc[2].toFixed(1)).replace('{cr}', pc[3].toFixed(1))
      .replace('{n}', fmt(cap)).replace('{a}', fmt(cap * pc[0] / 100)).replace('{b}', fmt(cap * pc[1] / 100)).replace('{d}', fmt(cap * pc[2] / 100)).replace('{e}', fmt(cap * pc[3] / 100));
    let lv = '';
    for (let l = 11; l <= 20; l++) lv += `<tr><td>L${l}</td>${COST[l].map(v => `<td>${fmt(v)}</td>`).join('')}<td>${fmt(COST[l].reduce((a, b) => a + b, 0))}</td></tr>`;
    lv += `<tr class="sum"><td>L11–L20</td>${totAll.map(v => `<td>${fmt(v)}</td>`).join('')}<td>${fmt(sum)}</td></tr>`;
    wrap.innerHTML = `<h2>${t('title')}</h2><div class="note">${t('intro')}</div>
      <table><thead><tr><th>${t('from')}</th><th>${t('w')}</th><th>${t('c')}</th><th>${t('i')}</th><th>${t('cr')}</th><th>${t('tot')}</th><th>${t('per')}</th><th>${t('perT')}</th><th>${t('tr')}</th><th>${t('minh')}</th></tr></thead><tbody>${rows}</tbody></table>
      <h3>${t('mix')}</h3><div class="note">${mix}</div>
      <h3>${t('lv')}</h3><table style="min-width:560px"><thead><tr><th>${t('level')}</th><th>${t('w')}</th><th>${t('c')}</th><th>${t('i')}</th><th>${t('cr')}</th><th>${t('tot')}</th></tr></thead><tbody>${lv}</tbody></table>
      <h3>${t('notes')}</h3><ul><li>${t('n1')}</li><li>${t('n2')}</li><li>${t('n3')}</li><li>${t('n4')}</li></ul>`;
  }

  function build(el) {
    el.innerHTML = `<div class="tr-ctl">
      <label>${t('helpers')} <input type="number" id="trn" min="1" max="500" value="${st.n}"></label>
      <label>${t('trip')} <input type="number" id="trc" min="1000" step="500" value="${st.cap}"></label>
      <label>${t('trips')} <input type="number" id="trt" min="1" max="10" value="${st.trips}"></label>
      <label>${t('lang')} <select id="trl"><option value="en" ${lang === 'en' ? 'selected' : ''}>English</option><option value="tr" ${lang === 'tr' ? 'selected' : ''}>Türkçe</option></select></label></div>`;
    const bind = (id, k) => el.querySelector(id).addEventListener('input', e => { st[k] = parseInt(e.target.value) || 1; render(); });
    bind('#trn', 'n'); bind('#trc', 'cap'); bind('#trt', 'trips');
    el.querySelector('#trl').addEventListener('change', e => { lang = e.target.value; localStorage.setItem('treasuryLang', lang); document.querySelector('#tabs button[data-tab=treasury]').textContent = t('tab'); build(el); });
    wrap.hidden = false; render();
  }

  TM.registerTab('treasury', t('tab'), build);
  new MutationObserver(() => { const on = document.querySelector('#tabs button.on'); wrap.hidden = !(on && on.dataset.tab === 'treasury'); }).observe(document.getElementById('tabs'), {subtree: true, attributes: true, attributeFilter: ['class']});
  if (/treasury/.test(location.hash)) TM.setTab('treasury');
})();
