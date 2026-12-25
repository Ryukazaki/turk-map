// Confederation score tab (SAD + TÜRK): (pop x factor + attack + defence) / 2, top 50. Data: score.json built daily by scripts/build_score.py.
(function () {
  const TM = window.TurkMap; if (!TM) return;
  const T = {
    en: {tab: 'Score', title: 'Confederation score', rule: 'Score = (population × factor + attack + defence) / 2. Top {n} stay. Review: {rev}.',
      factor: 'Population factor', now: 'this week', next: 'next week', custom: 'custom', compare: 'Compare with', search: 'Search player…', all: 'All alliances',
      rank: '#', drank: 'Δ rank', player: 'Player', al: 'Alliance', pop: 'Pop', att: 'Attack', def: 'Defence', score: 'Score', gap: 'To cutoff', need: 'Needs', dpop: 'Δ pop', dpts: 'Δ A+D',
      proj: 'Proj. score', prank: 'Proj. rank', read: 'Last read', cut: 'Cutoff (rank {n}) score',
      warn: 'Provisional: {r} members have been read, {u} more SAD/TÜRK players have no attack/defence read yet (listed below). Unread TÜRK members may hold many attack points, so the real cutoff can be higher.',
      unread: 'Not read yet ({n})', unreadNote: 'Pop only. They are not ranked until their attack and defence points are read.',
      proj_note: 'Projection: pop keeps its last-3-day daily growth until the review date, points stay as they are.',
      above: 'margin', pts: 'pts', popu: 'pop', ad: 'A+D', links: 'Data and change history', csv: 'points.csv (raw)', log: 'Change log (git)', built: 'Built', none: 'none',
      needA: '+{x} pop or +{y} A+D', safe: 'safe by {x}'},
    tr: {tab: 'Skor', title: 'Konfederasyon skoru', rule: 'Skor = (nüfus × çarpan + saldırı + savunma) / 2. İlk {n} kalır. Değerlendirme: {rev}.',
      factor: 'Nüfus çarpanı', now: 'bu hafta', next: 'gelecek hafta', custom: 'özel', compare: 'Karşılaştır', search: 'Oyuncu ara…', all: 'Tüm ittifaklar',
      rank: '#', drank: 'Δ sıra', player: 'Oyuncu', al: 'İttifak', pop: 'Nüfus', att: 'Saldırı', def: 'Savunma', score: 'Skor', gap: 'Eşiğe fark', need: 'Gerekli', dpop: 'Δ nüfus', dpts: 'Δ S+S',
      proj: 'Tahmini skor', prank: 'Tahmini sıra', read: 'Son okuma', cut: '{n}. sıra eşik skoru',
      warn: 'Geçici: {r} üye okundu, {u} SAD/TÜRK oyuncusunun saldırı/savunma puanı henüz okunmadı (altta). Okunmamış TÜRK üyelerinin çok saldırı puanı olabilir, gerçek eşik daha yüksek olabilir.',
      unread: 'Henüz okunmayanlar ({n})', unreadNote: 'Sadece nüfus. Saldırı ve savunma puanları okunana kadar sıralanmazlar.',
      proj_note: 'Tahmin: nüfus son 3 günlük günlük artışıyla değerlendirme gününe kadar büyür, puanlar sabit kalır.',
      above: 'pay', pts: 'puan', popu: 'nüfus', ad: 'S+S', links: 'Veri ve değişim geçmişi', csv: 'points.csv (ham)', log: 'Değişim geçmişi (git)', built: 'Oluşturuldu', none: 'yok',
      needA: '+{x} nüfus veya +{y} S+S', safe: '{x} güvende'}
  };
  let lang = (localStorage.getItem('scoreLang') || ((navigator.language || '').startsWith('tr') ? 'tr' : 'en'));
  const t = k => T[lang][k];
  const fmt = (n, d) => n == null || isNaN(n) ? '–' : Number(n).toLocaleString(lang === 'tr' ? 'tr-TR' : 'en-US', {maximumFractionDigits: d || 0});
  const sgn = (n, d) => n == null || isNaN(n) ? '–' : (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n), d);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const st = {fac: 'now', custom: 1.25, win: '', q: '', alf: '', sort: 'score', dir: -1};
  let S = null, view = null;

  const css = document.createElement('style');
  css.textContent = `#scoreview{position:absolute;inset:0;background:var(--bg);overflow:auto;padding:14px 16px;z-index:4}
  #scoreview h2{margin:0 0 4px;font-size:18px} #scoreview .note{color:var(--mut);font-size:12px;margin:4px 0}
  #scoreview .warn{background:#2a2312;border:1px solid #5a4a1a;border-radius:7px;padding:8px 10px;margin:8px 0;font-size:13px}
  #scoreview .kpi{display:flex;gap:18px;flex-wrap:wrap;margin:8px 0;font-size:13px} #scoreview .kpi b{color:var(--acc)}
  #scoreview table{border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums;min-width:900px;width:100%}
  #scoreview th{position:sticky;top:-14px;background:#161b22;text-align:right;padding:6px 8px;border-bottom:1px solid var(--line);cursor:pointer;white-space:nowrap;color:var(--mut);font-weight:600;z-index:1}
  #scoreview th.l,#scoreview td.l{text-align:left}
  #scoreview td{padding:4px 8px;border-bottom:1px solid #1d232c;text-align:right;white-space:nowrap}
  #scoreview tr.cut td{border-bottom:2px solid var(--acc)} #scoreview tr:hover td{background:#1b222c}
  #scoreview .up{color:#3fb950} #scoreview .dn{color:#f85149} #scoreview .mut{color:var(--mut)} #scoreview .old{color:#d29922}
  #scoreview details{margin-top:14px} #scoreview details summary{cursor:pointer;color:var(--acc)}
  #scoreview .ul{columns:3 220px;font-size:12px;margin-top:6px} #scoreview a{color:#58a6ff}
  .sc-ctl{display:flex;flex-direction:column;gap:8px;font-size:13px} .sc-ctl label{display:flex;gap:6px;align-items:center}
  .sc-ctl input[type=number]{width:70px;background:#0b0e13;color:var(--fg);border:1px solid var(--line);border-radius:6px;padding:4px 6px}`;
  document.head.appendChild(css);
  const wrap = document.createElement('div'); wrap.id = 'scoreview'; wrap.hidden = true; document.getElementById('stage').appendChild(wrap);

  const factor = () => st.fac === 'now' ? S.factors.now : st.fac === 'next' ? S.factors.next : (parseFloat(st.custom) || 1);
  const stateAt = (p, ts) => { let r = null; for (const e of p.s) { if (e[0] <= ts) r = e; else break; } return r; };
  const cur = p => p.s[p.s.length - 1];
  const nowT = () => S.players.reduce((m, p) => cur(p)[0] > m ? cur(p)[0] : m, '');
  const toMs = s => Date.parse(s.length === 17 ? s.slice(0, 16) + ':00Z' : s);

  function compute() {
    const f = factor(), n = S.cutoff;
    const sc = (pop, a, d) => (pop * f + a + d) / 2;
    const rows = S.players.map(p => { const c = cur(p); return {p, pop: c[1], a: c[2], d: c[3], score: sc(c[1], c[2], c[3])}; });
    rows.sort((x, y) => y.score - x.score); rows.forEach((r, i) => r.rank = i + 1);
    const cutoff = rows.length >= n ? rows[n - 1].score : null;
    // baseline
    const base = st.win ? new Map(S.players.map(p => [p.uid, stateAt(p, st.win)])) : null;
    if (base) {
      const br = rows.map(r => { const b = base.get(r.p.uid); return b && b[2] != null ? {r, s: sc(b[1], b[2], b[3])} : null; }).filter(Boolean).sort((x, y) => y.s - x.s);
      br.forEach((x, i) => x.r.brank = i + 1);
    }
    // projection
    const latest = toMs(nowT()), rev = toMs(S.review), days = Math.max(0, (rev - latest) / 864e5);
    rows.forEach(r => {
      const p = r.p, c = cur(p); let o = null;
      for (const e of p.s) { if (toMs(e[0]) >= latest - 3 * 864e5 && latest - toMs(e[0]) >= 0.5 * 864e5) { o = e; break; } }
      const rate = o ? (c[1] - o[1]) / ((toMs(c[0]) - toMs(o[0])) / 864e5) : 0;
      r.rate = rate; r.pp = c[1] + rate * days; r.ps = sc(r.pp, r.a, r.d);
      const b = base && base.get(p.uid); r.dpop = b ? c[1] - b[1] : null; r.dpts = b && b[2] != null ? (r.a + r.d) - (b[2] + b[3]) : null;
    });
    const pr = rows.slice().sort((x, y) => y.ps - x.ps); pr.forEach((r, i) => r.prank = i + 1);
    const pcut = pr.length >= n ? pr[n - 1].ps : null;
    return {rows, cutoff, pcut, f, n};
  }

  function render() {
    if (!S) { wrap.innerHTML = '<p class="note">…</p>'; return; }
    const C = compute(), n = C.n;
    const q = st.q.trim().toLowerCase();
    let list = C.rows.filter(r => (!q || r.p.name.toLowerCase().includes(q)) && (!st.alf || r.p.al === st.alf));
    const key = {rank: r => r.rank, name: r => r.p.name.toLowerCase(), al: r => r.p.al, pop: r => r.pop, a: r => r.a, d: r => r.d, score: r => r.score, gap: r => r.score, dpop: r => r.dpop == null ? -1e9 : r.dpop, dpts: r => r.dpts == null ? -1e9 : r.dpts, ps: r => r.ps, prank: r => r.prank, read: r => r.p.last_read}[st.sort] || (r => r.score);
    list.sort((x, y) => { const a = key(x), b = key(y); return (a < b ? -1 : a > b ? 1 : 0) * st.dir; });
    const nowT_ = nowT();
    const rowHtml = r => {
      const p = r.p, up = r.rank <= n;
      const gap = C.cutoff == null ? null : r.score - C.cutoff;
      let need = '';
      if (gap != null) need = gap >= 0 ? `<span class="up">${t('safe').replace('{x}', fmt(gap))}</span>` : t('needA').replace('{x}', fmt(Math.ceil(-gap * 2 / C.f))).replace('{y}', fmt(Math.ceil(-gap * 2)));
      const dr = r.brank != null ? r.brank - r.rank : null;
      const old = (toMs(nowT_) - toMs(p.last_read)) / 864e5; const oc = old > 4 ? 'old' : 'mut';
      return `<tr class="${r.rank === n ? 'cut' : ''}"><td>${r.rank}</td><td class="${dr > 0 ? 'up' : dr < 0 ? 'dn' : 'mut'}">${dr == null ? '–' : dr === 0 ? '=' : (dr > 0 ? '▲' : '▼') + Math.abs(dr)}</td><td class="l">${esc(p.name)}</td><td class="l mut">${esc(p.al)}</td>
        <td>${fmt(r.pop)}</td><td>${fmt(r.a)}</td><td>${fmt(r.d)}</td><td><b>${fmt(r.score, 1)}</b></td><td class="${gap >= 0 ? 'up' : 'dn'}">${sgn(gap, 1)}</td><td class="l">${need}</td>
        <td class="${r.dpop > 0 ? 'up' : 'mut'}">${sgn(r.dpop)}</td><td class="${r.dpts > 0 ? 'up' : 'mut'}">${sgn(r.dpts)}</td><td>${fmt(r.ps, 1)}</td><td>${r.prank}${r.prank <= n && r.rank > n ? ' <span class="up">▲</span>' : r.prank > n && r.rank <= n ? ' <span class="dn">▼</span>' : ''}</td><td class="${oc}">${p.last_read.slice(5, 10)}</td></tr>`;
    };
    const th = (k, label, l) => `<th class="${l ? 'l' : ''}" data-k="${k}">${t(label)}${st.sort === k ? (st.dir < 0 ? ' ▼' : ' ▲') : ''}</th>`;
    const reads = S.players.length, un = S.unread_n;
    const rev = new Date(S.review).toUTCString().slice(5, 16);
    wrap.innerHTML = `<h2>${t('title')}</h2><div class="note">${t('rule').replace('{n}', n).replace('{rev}', rev)} ${t('proj_note')}</div>
      <div class="kpi"><span>${t('factor')}: <b>${fmt(C.f, 2)}</b></span><span>${t('cut').replace('{n}', n)}: <b>${fmt(C.cutoff, 1)}</b></span><span>${esc(t('built'))}: ${esc(S.built)} UTC</span></div>
      <div class="warn">${t('warn').replace('{r}', reads).replace('{u}', un)}</div>
      <table><thead><tr>${th('rank', 'rank')}${th('drank', 'drank')}${th('name', 'player', 1)}${th('al', 'al', 1)}${th('pop', 'pop')}${th('a', 'att')}${th('d', 'def')}${th('score', 'score')}${th('gap', 'gap')}<th class="l">${t('need')}</th>${th('dpop', 'dpop')}${th('dpts', 'dpts')}${th('ps', 'proj')}${th('prank', 'prank')}${th('read', 'read')}</tr></thead><tbody>${list.map(rowHtml).join('')}</tbody></table>
      <details><summary>${t('unread').replace('{n}', un)}</summary><div class="note">${t('unreadNote')}</div><div class="ul">${S.unread.map(u => `${esc(u[0])} <span class="mut">${esc(u[1])} · ${fmt(u[2])}</span><br>`).join('')}</div></details>
      <p class="note">${t('links')}: <a href="https://raw.githubusercontent.com/Ryukazaki/turk-map/main/data/points.csv" target="_blank" rel="noopener">${t('csv')}</a> · <a href="https://github.com/Ryukazaki/turk-map/commits/main/data/points.csv" target="_blank" rel="noopener">${t('log')}</a></p>`;
    wrap.querySelectorAll('th[data-k]').forEach(h => h.addEventListener('click', () => { const k = h.dataset.k === 'drank' ? 'rank' : h.dataset.k; if (st.sort === k) st.dir *= -1; else { st.sort = k; st.dir = k === 'name' || k === 'al' || k === 'rank' || k === 'prank' ? 1 : -1; } render(); }));
  }

  function build(el) {
    const wins = S ? [...new Set(S.players.flatMap(p => p.s.map(e => e[0])))].sort().slice(0, -1) : [];
    if (S && st.win === '' && !st.winSet && wins.length) { st.win = wins[0]; st.winSet = true; }
    el.innerHTML = `<div class="sc-ctl">
      <div><b>${t('factor')}</b></div>
      <label><input type="radio" name="scf" value="now" ${st.fac === 'now' ? 'checked' : ''}> 1 (${t('now')})</label>
      <label><input type="radio" name="scf" value="next" ${st.fac === 'next' ? 'checked' : ''}> 1,5 (${t('next')})</label>
      <label><input type="radio" name="scf" value="custom" ${st.fac === 'custom' ? 'checked' : ''}> ${t('custom')} <input type="number" id="scc" step="0.05" min="0" max="5" value="${st.custom}"></label>
      <label>${t('compare')} <select id="scw"><option value="">–</option>${wins.map(w => `<option value="${w}" ${w === st.win ? 'selected' : ''}>${w.replace('T', ' ').replace('Z', '')} UTC</option>`).join('')}</select></label>
      <input id="scq" type="search" placeholder="${t('search')}" value="${esc(st.q)}">
      <select id="sca"><option value="">${t('all')}</option>${S ? [...new Set(S.players.map(p => p.al))].sort().map(a => `<option ${a === st.alf ? 'selected' : ''}>${esc(a)}</option>`).join('') : ''}</select>
      <label>Language <select id="scl"><option value="en" ${lang === 'en' ? 'selected' : ''}>English</option><option value="tr" ${lang === 'tr' ? 'selected' : ''}>Türkçe</option></select></label></div>`;
    el.querySelectorAll('input[name=scf]').forEach(i => i.addEventListener('change', () => { st.fac = i.value; render(); }));
    el.querySelector('#scc').addEventListener('input', e => { st.custom = e.target.value; if (st.fac === 'custom') render(); });
    el.querySelector('#scw').addEventListener('change', e => { st.win = e.target.value; st.winSet = true; render(); });
    el.querySelector('#scq').addEventListener('input', e => { st.q = e.target.value; render(); });
    el.querySelector('#sca').addEventListener('change', e => { st.alf = e.target.value; render(); });
    el.querySelector('#scl').addEventListener('change', e => { lang = e.target.value; localStorage.setItem('scoreLang', lang); document.querySelector('#tabs button[data-tab=score]').textContent = t('tab'); build(el); render(); });
    wrap.hidden = false; render();
    if (!S) fetch('score.json').then(r => r.json()).then(d => { S = d; build(el); render(); }).catch(e => { wrap.innerHTML = '<p class="note">score.json: ' + esc(e) + '</p>'; });
  }

  TM.registerTab('score', t('tab'), build);
  new MutationObserver(() => { const on = document.querySelector('#tabs button.on'); wrap.hidden = !(on && on.dataset.tab === 'score'); }).observe(document.getElementById('tabs'), {subtree: true, attributes: true, attributeFilter: ['class']});
  if (/score/.test(location.hash)) TM.setTab('score');
})();
