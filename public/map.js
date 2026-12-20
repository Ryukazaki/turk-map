'use strict';
// data.turk rows: [x, y, player, village, pop, tribe, region, isCapital, popChange|null]
// data.others rows: [x, y, allianceIdx, pop, playerIdx]; data.atab rows: [allianceIdx, villages, pop, popChange|null, nearestFieldsToClan]
const TRIBES = {1: 'Romalı', 2: 'Cermen', 3: 'Galyalı', 6: 'Mısırlı', 7: 'Hun', 8: 'Spartalı'};
const TRIBE_COL = {1: '#e5534b', 2: '#4ac26b', 3: '#58a6ff', 6: '#f0b429', 7: '#bc8cff', 8: '#ff7b72'};
const ALLY_COL = ['#4a5666', '#5b8def', '#e07a5f', '#81b29a', '#d4a5e8', '#e9c46a', '#2ec4b6', '#ff8fab', '#a3b18a', '#c77dff', '#4cc9f0', '#f4a261', '#90be6d', '#b56576', '#6d9dc5'];
const SPEEDS = [['Kuşatma (mancınık/koçbaşı) ~6', 6], ['Piyade ~14', 14], ['Süvari ~28', 28], ['Casus / hızlı süvari ~40', 40]];
const WORLD = 401, GOLD = '#f0b429';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const nf = n => n.toLocaleString('tr');
const pct = n => '%' + String(n).replace('.', ',');
const sgn = n => n == null ? '–' : (n > 0 ? '+' : '') + nf(n);
const cls = n => n == null ? 'fl' : n > 0 ? 'up' : n < 0 ? 'dn' : 'fl';
const cv = $('cv'), ctx = cv.getContext('2d');

let D, hist = [], turk = [], players = [], others = [], regs = [], grid = null, fillCv = null;
let view = {cx: 100, cy: 100, s: 4}, W = 0, H = 0, dpr = 1;
let winEntry = null, winHours = 0;
let sel = null, hover = null, filter = '', pinPlayer = null, hiAlly = -1, tab = 'players', chartRegion = null;
let reach = {on: true, speed: 28, hours: 3, union: false};
const playerCol = new Map(), regionCol = new Map();

const hue = i => `hsl(${Math.round((i * 137.508) % 360)} 70% 60%)`;
const wrapD = (a, b) => { const d = Math.abs(a - b); return Math.min(d, WORLD - d); };
const dist = (x1, y1, x2, y2) => Math.hypot(wrapD(x1, x2), wrapD(y1, y2));
const isFriend = i => i > 0 && D.alliances[i].startsWith('TÜRK');

function colorOf(v) {
  const m = $('colorBy').value;
  if (m === 'region') return regionCol.get(v.reg);
  if (m === 'tribe') return TRIBE_COL[v.t] || '#aaa';
  if (m === 'growth') return v.d == null ? '#566170' : v.d > 0 ? '#4ac26b' : v.d < 0 ? '#ff7b72' : '#9aa4b2';
  return playerCol.get(v.p);
}
const toScreen = (x, y) => [W / 2 + (x - view.cx) * view.s, H / 2 - (y - view.cy) * view.s];
const toMap = (px, py) => [view.cx + (px - W / 2) / view.s, view.cy - (py - H / 2) / view.s];

function hsl2rgb(h, s, l) {
  const f = n => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
function buildRegionLayer(d) {
  const N = d.N; grid = new Uint16Array(N * N);
  let p = 0; for (const [v, n] of d.rle) { grid.fill(v, p, p + n); p += n; }
  fillCv = document.createElement('canvas'); fillCv.width = N; fillCv.height = N;
  const c = fillCv.getContext('2d'), img = c.createImageData(N, N);
  const rgb = regs.map((r, i) => { if (r.ctrl) return [240, 180, 41, 70]; const [R, G, B] = hsl2rgb(((i * 47) % 360) / 360, 0.35, 0.5); return [R, G, B, 26]; });
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const v = grid[j * N + i]; if (!v) continue;
    const col = rgb[v - 1], o = ((N - 1 - j) * N + i) * 4;
    img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = col[3];
  }
  c.putImageData(img, 0, 0);
}
function regionAt(x, y) {
  const i = Math.round(x) + 200, j = Math.round(y) + 200;
  if (!grid || i < 0 || j < 0 || i >= 401 || j >= 401) return null;
  const v = grid[j * 401 + i]; return v ? regs[v - 1] : null;
}
const matches = v => pinPlayer ? v.p === pinPlayer : (!filter || v.p.toLowerCase().includes(filter) || v.n.toLowerCase().includes(filter));

function resize() {
  dpr = window.devicePixelRatio || 1;
  const r = cv.getBoundingClientRect(); W = r.width; H = r.height;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); draw();
}

// ---------- drawing ----------
function seg(list) { for (const s of list) { const a = toScreen(s[0], s[1]), b = toScreen(s[2], s[3]); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); } }
function drawRegions() {
  const [x0, y0] = toScreen(-200.5, 200.5);
  if ($('oFill').checked && fillCv) { ctx.imageSmoothingEnabled = true; ctx.drawImage(fillCv, x0, y0, 401 * view.s, 401 * view.s); }
  if ($('oBorders').checked) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(160,175,195,.22)'; ctx.lineWidth = 1; ctx.beginPath();
    for (const r of regs) if (!r.ctrl) seg(r.seg); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,180,41,.45)'; ctx.lineWidth = 1.2; ctx.beginPath();
    for (const r of regs) if (r.ctrl) seg(r.seg); ctx.stroke();
    const path = () => { ctx.beginPath(); seg(D.empire); };
    ctx.save(); ctx.shadowColor = 'rgba(240,180,41,.9)'; ctx.shadowBlur = 12; ctx.strokeStyle = GOLD; ctx.lineWidth = 3.5; path(); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 1.2; path(); ctx.stroke();
  }
  if ($('oRegNames').checked) {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const r of regs) {
      if (!r.ctrl && view.s < 2.2) continue;
      const [sx, sy] = toScreen(r.cx, r.cy);
      if (sx < -90 || sy < -20 || sx > W + 90 || sy > H + 20) continue;
      const fs = Math.max(10, Math.min(r.ctrl ? 22 : 14, view.s * (r.ctrl ? 4 : 2.4)));
      ctx.font = `${r.ctrl ? '700 ' : ''}${fs}px system-ui`;
      const t = r.ctrl ? `${r.n.toUpperCase()}  ${pct(r.game != null ? r.game : r.s5)}` : r.n;
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,10,14,.85)'; ctx.strokeText(t, sx, sy);
      ctx.fillStyle = r.ctrl ? '#ffe08a' : 'rgba(190,200,215,.55)'; ctx.fillText(t, sx, sy);
    }
    ctx.textAlign = 'start';
  }
}
function reachCircles() {
  const rad = reach.speed * reach.hours; if (!reach.on) return;
  ctx.beginPath();
  const cs = reach.union ? turk : (sel ? [sel] : []);
  for (const c of cs) { const [sx, sy] = toScreen(c.x, c.y); ctx.moveTo(sx + rad * view.s, sy); ctx.arc(sx, sy, rad * view.s, 0, 7); }
  ctx.fillStyle = 'rgba(88,166,255,.10)'; ctx.fill();
  ctx.strokeStyle = 'rgba(88,166,255,.8)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]); ctx.stroke(); ctx.setLineDash([]);
}
function draw() {
  if (!D) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#0b0e13'; ctx.fillRect(0, 0, W, H);
  const [x0, y0] = toScreen(-200.5, 200.5), [x1, y1] = toScreen(200.5, -200.5);
  ctx.fillStyle = '#10151c'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  ctx.strokeStyle = '#2a313c'; ctx.lineWidth = 1; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  drawRegions();
  if ($('oGrid').checked) {
    const step = view.s > 12 ? 10 : view.s > 4 ? 20 : view.s > 1.6 ? 50 : 100;
    ctx.strokeStyle = 'rgba(120,135,155,.12)'; ctx.fillStyle = '#6b7788'; ctx.font = '10px system-ui';
    for (let g = -200; g <= 200; g += step) {
      const [gx] = toScreen(g, 0), [, gy] = toScreen(0, g);
      ctx.beginPath(); ctx.moveTo(gx, y0); ctx.lineTo(gx, y1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); ctx.stroke();
      if (gx > 0 && gx < W) ctx.fillText(g, gx + 2, Math.min(H - 3, Math.max(10, y1 - 3)));
      if (gy > 0 && gy < H) ctx.fillText(g, Math.max(2, x0 + 2), gy - 2);
    }
  }
  reachCircles();
  const r = Math.max(1, Math.min(7, view.s * 0.42)), dimming = !!(filter || pinPlayer || hiAlly >= 0);
  if ($('oOthers').checked) {
    const sz = Math.max(1.4, r * 0.75), byAl = $('oAlly').checked;
    ctx.globalAlpha = dimming ? 0.35 : 1;
    for (const o of others) {
      const [sx, sy] = toScreen(o.x, o.y);
      if (sx < -4 || sy < -4 || sx > W + 4 || sy > H + 4) continue;
      ctx.fillStyle = byAl ? ALLY_COL[o.a ? 1 + (D.rank[o.a] % 14) : 0] : '#3a4452';
      ctx.fillRect(sx - sz / 2, sy - sz / 2, sz, sz);
    }
    ctx.globalAlpha = 1;
  }
  if ($('oNatar').checked) { ctx.fillStyle = '#6b3d3d'; for (const [x, y] of D.natar) { const [sx, sy] = toScreen(x, y); if (sx < 0 || sy < 0 || sx > W || sy > H) continue; ctx.fillRect(sx - 1, sy - 1, 2.4, 2.4); } }
  // highlights on foreign villages: threat ring + selected alliance
  if ($('oThreat').checked || hiAlly >= 0) {
    for (const o of others) {
      const t = $('oThreat').checked && o.thr, h = hiAlly >= 0 && o.a === hiAlly;
      if (!t && !h) continue;
      const [sx, sy] = toScreen(o.x, o.y);
      if (sx < -8 || sy < -8 || sx > W + 8 || sy > H + 8) continue;
      ctx.strokeStyle = h ? '#fff' : '#ff6a4d'; ctx.fillStyle = h ? ALLY_COL[1 + (D.rank[o.a] % 14)] : 'rgba(255,106,77,.35)'; ctx.lineWidth = h ? 1.6 : 1.3;
      const rr = Math.max(3, r + 1.5 + Math.min(4, o.pop / 400));
      ctx.beginPath(); ctx.arc(sx, sy, rr, 0, 7); ctx.fill(); ctx.stroke();
    }
  }
  for (const v of turk) {
    const [sx, sy] = toScreen(v.x, v.y);
    if (sx < -10 || sy < -10 || sx > W + 10 || sy > H + 10) continue;
    ctx.globalAlpha = matches(v) ? 1 : 0.12; ctx.fillStyle = colorOf(v);
    const rr = r + (v.cap ? 1 : 0);
    ctx.beginPath(); ctx.arc(sx, sy, rr, 0, 7); ctx.fill();
    if (v.cap) { ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(sx, sy, rr + 1.5, 0, 7); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
  if ($('oLabels').checked || view.s > 14 || pinPlayer || (filter && view.s > 2.5)) {
    ctx.font = '11px system-ui'; ctx.textBaseline = 'middle';
    for (const v of turk) {
      if (!matches(v) && !$('oLabels').checked && view.s <= 14) continue;
      const [sx, sy] = toScreen(v.x, v.y);
      if (sx < 0 || sy < 0 || sx > W || sy > H) continue;
      ctx.globalAlpha = matches(v) ? 1 : 0.2;
      ctx.lineWidth = 3; ctx.strokeStyle = '#0b0e13'; ctx.strokeText(v.p, sx + r + 4, sy);
      ctx.fillStyle = '#e6edf3'; ctx.fillText(v.p, sx + r + 4, sy);
    }
    ctx.globalAlpha = 1;
  }
  for (const f of ext.overlays) f(ctx, r);
  if (sel) { const [sx, sy] = toScreen(sel.x, sel.y); ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, r + 5, 0, 7); ctx.stroke(); }
}

// ---------- picking / tooltip ----------
function pick(px, py) {
  let best = null, bd = 1e9; const tol = Math.max(7, view.s * 0.6);
  for (const v of turk) { const [sx, sy] = toScreen(v.x, v.y), d = Math.hypot(sx - px, sy - py); if (d < tol && d < bd) { bd = d; best = v; } }
  if (best || view.s < 5) return best;
  for (const o of others) { const [sx, sy] = toScreen(o.x, o.y), d = Math.hypot(sx - px, sy - py); if (d < tol && d < bd) { bd = d; best = o; } }
  return best;
}
function describe(v) {
  if (v.foreign) {
    const al = D.alliances[v.a] || 'ittifaksız';
    return `<b>${esc(D.pnames[v.pi])}</b> · (${v.x}|${v.y})<br>${esc(al)} · nüfus ${nf(v.pop)}<br>klana en yakın: ${v.dClan.toFixed(1)} alan`;
  }
  const pl = players.find(p => p.n === v.p);
  return `<b>${esc(v.p)}</b> · ${esc(v.n)} (${v.x}|${v.y})<br>${TRIBES[v.t] || '?'} · nüfus ${nf(v.pop)}${v.d != null ? ` (<span class="${cls(v.d)}">${sgn(v.d)}</span>)` : ''} · ${esc(v.reg)}${v.cap ? ' · başkent' : ''}` +
    (pl ? `<br>${pl.v} köy · toplam ${nf(pl.pop)}${pl.d != null ? ` · <span class="${cls(pl.d)}">${sgn(pl.d)}</span>` : ''}` : '');
}
function regionTip(rg, mx, my) {
  const g = rg.game != null ? `<br>Oyun tablosu: <b>${pct(rg.game)}</b> (${nf(rg.gamepop)} halk)` : '';
  return `<b>${esc(rg.n)}</b>${rg.ctrl ? ' · bizim bölge' : ''}${g}<br>Top-5 ittifak oranı: <b>${pct(rg.s5)}</b> · nüfus payı ${pct(rg.ps)}<br>` +
    rg.top5.map(a => `${esc(a[0])} ${pct(a[1])}`).join(' · ') + `<br><span style="color:#8b949e">${Math.round(mx)}|${Math.round(my)}</span>`;
}
function showTip(html, px, py) { const t = $('tip'); t.innerHTML = html; t.hidden = false; moveTip(px, py); }
function moveTip(px, py) { const t = $('tip'); t.style.left = Math.max(4, Math.min(W - t.offsetWidth - 6, px + 14)) + 'px'; t.style.top = Math.max(4, Math.min(H - t.offsetHeight - 6, py + 14)) + 'px'; }
const hideTip = () => { $('tip').hidden = true; };

// ---------- info bar ----------
function setInfo() {
  const shown = turk.filter(matches), pop = shown.reduce((a, v) => a + v.pop, 0);
  let t = `<b>${shown.length}</b> köy · nüfus <b>${nf(pop)}</b>`;
  if (sel) t += ` · seçili: <b>${esc(sel.p || D.pnames[sel.pi])}</b> (${sel.x}|${sel.y})`;
  $('info').innerHTML = t;
}

// ---------- panels ----------
function setTab(t) { tab = t; document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t)); buildPanel(); }
const ext = {tabs: {}, overlays: [], hovers: [], clicks: []};
// ---- selectable comparison window: any older entry of history.json can be the baseline ----
const latestT = () => Date.parse(hist[hist.length - 1].t);
function windowOptions() { return hist.slice(0, -1).map(e => ({t: e.t, days: (latestT() - Date.parse(e.t)) / 864e5})); }
function defaultWindow() { const o = hist.slice(0, -1).find(e => (latestT() - Date.parse(e.t)) <= 7 * 864e5); return o ? o.t : (hist.length > 1 ? hist[hist.length - 2].t : null); }
function applyWindow(t) {
  const base = hist.find(e => e.t === t) || null; winEntry = base ? base.t : null; winHours = base ? Math.round((latestT() - Date.parse(base.t)) / 36e5) : 0;
  const vold = new Map(), uold = new Map();
  if (base) for (const [x, y, uid, pop] of base.cv) { vold.set(x + '|' + y, [uid, pop]); uold.set(uid, (uold.get(uid) || 0) + pop); }
  const unew = new Map();
  for (const v of turk) { const o = vold.get(v.x + '|' + v.y); v.d = o && o[0] === v.uid ? v.pop - o[1] : null; unew.set(v.uid, (unew.get(v.uid) || 0) + v.pop); }
  for (const p of players) { const uid = p.vs[0].uid, o = uold.get(uid); p.d = base && o != null ? unew.get(uid) - o : null; p.stag = p.d != null && p.d <= 0 && winHours >= 40; }
  D.atab.forEach(a => { const name = D.alliances[a[0]]; a[3] = base && base.a[name] != null ? a[2] - base.a[name] : null; });
  D.window = winHours;
}
function windowSelect() {
  const opts = windowOptions(); if (!opts.length) return '';
  return `<div class="ctl">Karşılaştırma: <select id="winSel">${opts.map(o => `<option value="${o.t}"${o.t === winEntry ? ' selected' : ''}>son ${o.days.toFixed(1).replace('.', ',')} gün (${new Date(o.t).getUTCDate()}/${new Date(o.t).getUTCMonth() + 1})</option>`).join('')}</select></div>`;
}
function bindWindowSelect() { const s = $('winSel'); if (s) s.addEventListener('change', () => { applyWindow(s.value); buildPanel(); draw(); }); }
function buildPanel() {
  const el = $('panel'); el.textContent = ''; $('legend').textContent = '';
  if (ext.tabs[tab]) ext.tabs[tab].build(el); else if (tab === 'players') panelPlayers(el); else if (tab === 'growth') panelGrowth(el); else if (tab === 'regions') panelRegions(el);
  else if (tab === 'allies') panelAllies(el); else panelReach(el);
}
function row(html, onclick, on) { const d = document.createElement('div'); d.className = 'row' + (on ? ' on' : ''); d.innerHTML = html; d.addEventListener('click', onclick); return d; }
function panelPlayers(el) {
  const f = filter;
  for (const p of players.filter(p => !f || p.n.toLowerCase().includes(f) || p.vs.some(v => v.n.toLowerCase().includes(f)))) {
    el.appendChild(row(`<span class="dot" style="background:${playerCol.get(p.n)}"></span><span class="nm">${esc(p.n)}</span><span class="ct">${p.v} · ${nf(p.pop)}</span>`, () => {
      pinPlayer = pinPlayer === p.n ? null : p.n; if (pinPlayer) fitTo(p.vs, 60); buildPanel(); setInfo(); draw();
    }, pinPlayer === p.n));
  }
}
function panelGrowth(el) {
  el.innerHTML = windowSelect() + `<p class="note">Klan oyuncularının toplam nüfus değişimi, seçilen süre (şu an ${D.window} saat). "Durgun" = en az 40 saattir artış yok, AFK adayı olabilir. Başka ittifak oyuncuları için oyuncu bazlı veri yayınlanmıyor.</p>`;
  bindWindowSelect();
  if (!D.window) { el.innerHTML += '<p class="note">Henüz karşılaştırılacak arşiv yok.</p>'; return; }
  const stag = players.filter(p => p.stag).length;
  el.innerHTML += `<p class="note"><b>${stag}</b> durgun oyuncu · toplam değişim <b class="${cls(players.reduce((a, p) => a + (p.d || 0), 0))}">${sgn(players.reduce((a, p) => a + (p.d || 0), 0))}</b></p>`;
  const t = document.createElement('table'); t.className = 't';
  t.innerHTML = '<tr><th>Oyuncu</th><th>Köy</th><th>Nüfus</th><th>Δ</th></tr>';
  for (const p of players.slice().sort((a, b) => (a.d == null) - (b.d == null) || (a.d || 0) - (b.d || 0))) {
    const tr = document.createElement('tr'); tr.className = 'cl' + (pinPlayer === p.n ? ' on' : '');
    tr.innerHTML = `<td>${esc(p.n)}${p.stag ? '<span class="badge">durgun</span>' : ''}</td><td>${p.v}</td><td>${nf(p.pop)}</td><td class="${cls(p.d)}">${sgn(p.d)}</td>`;
    tr.addEventListener('click', () => { pinPlayer = pinPlayer === p.n ? null : p.n; if (pinPlayer) fitTo(p.vs, 60); buildPanel(); setInfo(); draw(); });
    t.appendChild(tr);
  }
  el.appendChild(t);
}
function panelRegions(el) {
  el.innerHTML = `<p class="note">Bölge hakimiyeti. <b>Top-5 oranı</b> = TÜRK nüfusu / bölgedeki en güçlü 5 ittifakın toplam nüfusu (oyunun formülüne en yakın tahminimiz, >%50 = bizim). <b>Oyun</b> = oyun tablosunun elle girilmiş değerleri (${esc(D.game_at)}), otomatik yenilenmez.</p>`;
  const t = document.createElement('table'); t.className = 't';
  t.innerHTML = '<tr><th>Bölge</th><th>Oyun</th><th>Top-5</th><th>Nüfus</th></tr>';
  const list = regs.filter(r => r.ctrl || r.turk > 0).sort((a, b) => b.s5 - a.s5);
  for (const r of list) {
    const tr = document.createElement('tr'); tr.className = 'cl' + (chartRegion === r.n ? ' on' : '');
    tr.innerHTML = `<td>${r.ctrl ? '<span style="color:' + GOLD + '">●</span> ' : ''}${esc(r.n)}</td><td>${r.game != null ? pct(r.game) : '–'}</td><td>${pct(r.s5)}</td><td>${pct(r.ps)}</td>`;
    tr.addEventListener('click', () => { chartRegion = r.n; view.cx = r.cx; view.cy = r.cy; view.s = Math.max(view.s, 6); draw(); buildPanel(); });
    t.appendChild(tr);
  }
  el.appendChild(t);
  const rg = regs.find(r => r.n === chartRegion) || regs.find(r => r.ctrl);
  chartRegion = rg.n;
  el.insertAdjacentHTML('beforeend', `<p class="note"><b>${esc(rg.n)}</b>: TÜRK payının zaman içindeki seyri (altın = top-5 oranı, gri = nüfus payı, kesikli = %50). Günde bir nokta eklenir.</p><canvas id="chart"></canvas>`);
  requestAnimationFrame(() => drawChart(rg.n));
}
function drawChart(name) {
  const c = $('chart'); if (!c) return;
  const w = c.clientWidth, h = c.clientHeight, d = window.devicePixelRatio || 1; c.width = w * d; c.height = h * d;
  const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
  const pts = hist.filter(e => e.r[name]).map(e => ({t: Date.parse(e.t), a: e.r[name][0], b: e.r[name][1]}));
  g.fillStyle = '#8b949e'; g.font = '10px system-ui';
  if (!pts.length) { g.fillText('veri yok', 10, 20); return; }
  const lo = Math.max(0, Math.floor((Math.min(...pts.map(p => Math.min(p.a, p.b, 50))) - 5) / 5) * 5), hi = Math.min(100, Math.ceil((Math.max(...pts.map(p => Math.max(p.a, p.b, 50))) + 5) / 5) * 5);
  const L = 30, R = 8, T = 8, B = 18, t0 = pts[0].t, t1 = Math.max(pts[pts.length - 1].t, t0 + 36e5);
  const X = t => L + (t - t0) / (t1 - t0) * (w - L - R), Y = v => T + (hi - v) / (hi - lo) * (h - T - B);
  g.strokeStyle = '#2a313c'; g.beginPath(); for (const v of [lo, hi]) { g.moveTo(L, Y(v)); g.lineTo(w - R, Y(v)); } g.stroke();
  g.fillText(hi + '%', 2, Y(hi) + 4); g.fillText(lo + '%', 2, Y(lo));
  g.strokeStyle = '#f0b42988'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(L, Y(50)); g.lineTo(w - R, Y(50)); g.stroke(); g.setLineDash([]); g.fillText('50%', 2, Y(50) + 4);
  const line = (key, col) => { g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 2; g.beginPath(); pts.forEach((p, i) => { i ? g.lineTo(X(p.t), Y(p[key])) : g.moveTo(X(p.t), Y(p[key])); }); g.stroke(); for (const p of pts) { g.beginPath(); g.arc(X(p.t), Y(p[key]), 3, 0, 7); g.fill(); } };
  line('b', '#8b949e'); line('a', GOLD);
  g.fillStyle = '#8b949e'; g.lineWidth = 1;
  pts.forEach((p, i) => { const dt = new Date(p.t), s = `${dt.getUTCDate()}/${dt.getUTCMonth() + 1}`; g.textAlign = i === 0 ? 'left' : i === pts.length - 1 ? 'right' : 'center'; g.fillText(s, Math.min(w - R, Math.max(L, X(p.t))), h - 4); });
  const last = pts[pts.length - 1]; g.textAlign = 'right'; g.fillStyle = GOLD; g.fillText(pct(last.a), w - R, Math.max(T + 8, Y(last.a) - 6)); g.textAlign = 'start';
}
function panelAllies(el) {
  el.innerHTML = windowSelect() + '<p class="note">Tüm ittifaklar (nüfus sırası). Satıra tıkla: köyleri haritada vurgulanır. "Yakın" = klan köylerine en yakın köyünün mesafesi. Δ seçilen sürede (' + D.window + ' saat).</p>';
  bindWindowSelect();
  const t = document.createElement('table'); t.className = 't';
  t.innerHTML = '<tr><th>İttifak</th><th>Köy</th><th>Nüfus</th><th>Δ</th><th>Yakın</th></tr>';
  for (const a of D.atab.slice(0, 60)) {
    const tr = document.createElement('tr'); tr.className = 'cl' + (hiAlly === a[0] ? ' on' : '');
    const col = ALLY_COL[1 + (D.rank[a[0]] % 14)];
    tr.innerHTML = `<td><span style="color:${col}">●</span> ${esc(D.alliances[a[0]])}${isFriend(a[0]) ? '<span class="badge">dost</span>' : ''}</td><td>${a[1]}</td><td>${nf(a[2])}</td><td class="${cls(a[3])}">${sgn(a[3])}</td><td>${a[4]}</td>`;
    tr.addEventListener('click', () => { hiAlly = hiAlly === a[0] ? -1 : a[0]; if (hiAlly >= 0) { const vs = others.filter(o => o.a === hiAlly); fitTo(vs, 50, true); } buildPanel(); draw(); });
    t.appendChild(tr);
  }
  el.appendChild(t);
}
function panelReach(el) {
  el.innerHTML = '<p class="note">Seçili köyden (haritada bir köye tıkla) belirli sürede ulaşılabilen alan. Hızlar tahmini (sunucu x2, Turnuva Meydanı hariç); kendi hızını da yazabilirsin.</p>';
  const c = document.createElement('div'); c.className = 'ctl';
  c.innerHTML = `<select id="rSp">${SPEEDS.map(s => `<option value="${s[1]}"${s[1] === reach.speed ? ' selected' : ''}>${s[0]}</option>`).join('')}<option value="x">Özel</option></select>
    <input type="number" id="rV" value="${reach.speed}" min="1" max="100" step="1" title="alan/saat"> alan/saat
    <input type="number" id="rH" value="${reach.hours}" min="0.5" max="48" step="0.5"> saat
    <label><input type="checkbox" id="rOn" ${reach.on ? 'checked' : ''}> çiz</label>
    <label><input type="checkbox" id="rU" ${reach.union ? 'checked' : ''}> tüm klan köyleri</label>`;
  el.appendChild(c);
  const res = document.createElement('div'); res.id = 'rRes'; el.appendChild(res);
  const upd = () => { reach.speed = +$('rV').value || 1; reach.hours = +$('rH').value || 1; reach.on = $('rOn').checked; reach.union = $('rU').checked; reachResult(); draw(); };
  $('rSp').addEventListener('change', e => { if (e.target.value !== 'x') $('rV').value = e.target.value; upd(); });
  for (const id of ['rV', 'rH', 'rOn', 'rU']) $(id).addEventListener('input', upd);
  reachResult();
}
function reachResult() {
  const el = $('rRes'); if (!el) return;
  const rad = reach.speed * reach.hours, cs = reach.union ? turk : (sel ? [sel] : []);
  if (!cs.length) { el.innerHTML = '<p class="note">Bir köy seç (haritada tıkla) ya da "tüm klan köyleri"ni işaretle.</p>'; return; }
  const by = new Map(); let n = 0, p = 0;
  for (const o of others) { if (cs.some(c => dist(c.x, c.y, o.x, o.y) <= rad)) { const k = o.a; const e = by.get(k) || [0, 0]; e[0]++; e[1] += o.pop; by.set(k, e); n++; p += o.pop; } }
  const rows = [...by.entries()].sort((a, b) => b[1][1] - a[1][1]).slice(0, 12);
  el.innerHTML = `<p class="note">Yarıçap <b>${rad.toFixed(1)}</b> alan · içinde <b>${n}</b> yabancı köy (nüfus ${nf(p)}).</p><table class="t"><tr><th>İttifak</th><th>Köy</th><th>Nüfus</th></tr>${rows.map(([a, e]) => `<tr><td>${esc(D.alliances[a] || 'ittifaksız')}</td><td>${e[0]}</td><td>${nf(e[1])}</td></tr>`).join('')}</table>`;
}

function buildLegend() {
  const m = $('colorBy').value, el = $('legend'); el.textContent = '';
  let entries = [];
  if (m === 'region') entries = D.regionNames.map(r => [r, regionCol.get(r)]);
  else if (m === 'tribe') entries = Object.keys(TRIBES).map(k => [TRIBES[k], TRIBE_COL[k]]);
  else if (m === 'growth') entries = [['artıyor', '#4ac26b'], ['durgun', '#9aa4b2'], ['düşüyor', '#ff7b72'], ['veri yok', '#566170']];
  for (const [n, c] of entries) { const s = document.createElement('span'); s.innerHTML = `<i style="background:${c}"></i>${esc(n)}`; el.appendChild(s); }
}

// ---------- view ----------
function fitTo(vs, pad, trim) {
  if (!vs.length) return;
  const q = (arr, f) => { const s = arr.slice().sort((m, n) => m - n); return s[Math.min(s.length - 1, Math.max(0, Math.round(f * (s.length - 1))))]; };
  let a, b, c, d;
  if (trim && vs.length > 20) { const xs = vs.map(v => v.x), ys = vs.map(v => v.y); a = q(xs, .04); b = q(xs, .96); c = q(ys, .04); d = q(ys, .96); }
  else { a = Math.min(...vs.map(v => v.x)); b = Math.max(...vs.map(v => v.x)); c = Math.min(...vs.map(v => v.y)); d = Math.max(...vs.map(v => v.y)); }
  const w = Math.max(b - a, 12), h = Math.max(d - c, 12);
  view.cx = (a + b) / 2; view.cy = (c + d) / 2;
  view.s = Math.max(0.8, Math.min(40, Math.min((W - pad) / w, (H - pad) / h)));
}
function fitEmpire() { const b = D.ebox; fitTo([{x: b[0], y: b[1]}, {x: b[2], y: b[3]}], 40); }
function zoomAt(px, py, k) {
  const [mx, my] = toMap(px, py); view.s = Math.max(0.8, Math.min(60, view.s * k));
  view.cx = mx - (px - W / 2) / view.s; view.cy = my + (py - H / 2) / view.s; draw();
}

const ptrs = new Map(); let dragMoved = false, pinch0 = 0;
cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); dragMoved = false; cv.classList.add('drag'); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
cv.addEventListener('pointermove', e => {
  const r = cv.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
  if (ptrs.has(e.pointerId)) {
    const p = ptrs.get(e.pointerId), dx = e.clientX - p[0], dy = e.clientY - p[1]; ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 1) { if (Math.abs(dx) + Math.abs(dy) > 0) dragMoved = true; view.cx -= dx / view.s; view.cy += dy / view.s; draw(); hideTip(); }
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch0) zoomAt((a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top, d / pinch0); pinch0 = d; dragMoved = true; }
    return;
  }
  const v = pick(px, py);
  if (v) { if (v !== hover) { hover = v; showTip(describe(v), px, py); } else moveTip(px, py); return; }
  hover = null;
  const [mx, my] = toMap(px, py);
  for (const f of ext.hovers) { const h = f(mx, my, px, py); if (h) { showTip(h, px, py); return; } }
  const rg = regionAt(mx, my);
  if (rg) showTip(regionTip(rg, mx, my), px, py); else hideTip();
});
const endPtr = e => { ptrs.delete(e.pointerId); cv.classList.remove('drag'); pinch0 = 0; };
cv.addEventListener('pointerup', e => {
  const r = cv.getBoundingClientRect();
  if (!dragMoved) { const cx = e.clientX - r.left, cy = e.clientY - r.top, [mx, my] = toMap(cx, cy); if (ext.clicks.some(f => f(mx, my, cx, cy))) { endPtr(e); return; } const v = pick(cx, cy); sel = v === sel ? null : v; setInfo(); if (tab === 'reach') reachResult(); draw(); }
  endPtr(e);
});
cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('pointerleave', () => { hover = null; hideTip(); });
cv.addEventListener('wheel', e => { e.preventDefault(); const r = cv.getBoundingClientRect(); zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0015)); }, {passive: false});

$('q').addEventListener('input', e => { filter = e.target.value.trim().toLowerCase(); pinPlayer = null; if (tab !== 'players') setTab('players'); else buildPanel(); setInfo(); draw(); const m = turk.filter(matches); if (filter && m.length && m.length < turk.length) { fitTo(m, 60); draw(); } });
for (const id of ['oOthers', 'oNatar', 'oLabels', 'oGrid', 'oFill', 'oBorders', 'oRegNames', 'oAlly']) $(id).addEventListener('change', draw);
function threats() {
  const d = +$('thrD').value || 15, mp = +$('thrP').value || 0;
  for (const o of others) o.thr = !isFriend(o.a) && o.pop >= mp && o.dClan <= d;
  draw();
}
$('oThreat').addEventListener('change', threats); $('thrD').addEventListener('input', threats); $('thrP').addEventListener('input', threats);
$('colorBy').addEventListener('change', () => { buildLegend(); draw(); });
document.querySelectorAll('#tabs button').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
$('bIn').addEventListener('click', () => zoomAt(W / 2, H / 2, 1.5)); $('bOut').addEventListener('click', () => zoomAt(W / 2, H / 2, 1 / 1.5));
$('bFit').addEventListener('click', () => { pinPlayer = null; hiAlly = -1; $('q').value = ''; filter = ''; buildPanel(); setInfo(); fitEmpire(); draw(); });
window.addEventListener('resize', () => { resize(); if (tab === 'regions') drawChart(chartRegion); });

Promise.all([fetch('data.json').then(r => r.json()), fetch('history.json').then(r => r.json()).catch(() => [])]).then(([d, h]) => {
  D = d; hist = h;
  turk = d.turk.map(a => ({x: a[0], y: a[1], p: a[2], n: a[3], pop: a[4], t: a[5], reg: a[6], cap: !!a[7], d: a[8], uid: a[9]}));
  const m = new Map();
  for (const v of turk) { if (!m.has(v.p)) m.set(v.p, {n: v.p, vs: []}); m.get(v.p).vs.push(v); }
  players = d.players.map(p => Object.assign({vs: m.get(p.n).vs}, p)).sort((a, b) => b.v - a.v || b.pop - a.pop);
  players.forEach((p, i) => playerCol.set(p.n, hue(i)));
  regs = d.regions; D.regionNames = [...new Set(turk.map(v => v.reg))];
  D.regionNames.forEach((r, i) => regionCol.set(r, hue(i * 3 + 1)));
  D.rank = {}; d.atab.forEach((a, i) => D.rank[a[0]] = i);
  others = d.others.map(a => ({x: a[0], y: a[1], a: a[2], pop: a[3], pi: a[4], foreign: true}));
  for (const o of others) { let b = 1e9; for (const v of turk) { const dd = dist(o.x, o.y, v.x, v.y); if (dd < b) b = dd; } o.dClan = b; }
  buildRegionLayer(d);
  if (hist.length > 1) applyWindow(defaultWindow());
  $('sub').textContent = `${turk.length} köy · ${players.length} oyuncu · map.sql ${d.stamp}`;
  buildPanel(); buildLegend(); setInfo(); threats(); resize(); fitEmpire(); draw();
}).catch(err => { $('sub').textContent = 'Veri yüklenemedi: ' + err; });

// Extension point: the private admin deployment adds admin.js (a tab with extra data behind a login). The public site has no such file.
window.TurkMap = {
  get D() { return D; }, get turk() { return turk; }, get others() { return others; }, get view() { return view; },
  toScreen, toMap, draw, fitTo, dist, esc, nf, sgn, cls, pct, ctx, setTab, buildPanel, setInfo,
  registerTab(id, label, build) {
    ext.tabs[id] = {build}; const b = document.createElement('button'); b.dataset.tab = id; b.textContent = label;
    b.addEventListener('click', () => setTab(id)); $('tabs').appendChild(b);
  },
  addOverlay(f) { ext.overlays.push(f); }, addHover(f) { ext.hovers.push(f); }, addClick(f) { ext.clicks.push(f); },
};
(function loadAdmin() { const s = document.createElement('script'); s.src = 'admin.js'; s.onerror = () => {}; document.body.appendChild(s); })();
