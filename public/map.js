'use strict';
// data.turk rows: [x, y, player, village, pop, tribe, region, isCapital, popChange|null]
// data.others rows: [x, y, allianceIdx, pop, playerIdx]; data.atab rows: [allianceIdx, villages, pop, popChange|null, nearestFieldsToClan]
const TRIBES = {1: 'Roman', 2: 'Teuton', 3: 'Gaul', 6: 'Egyptian', 7: 'Hun', 8: 'Spartan'};
const TRIBE_COL = {1: '#e5534b', 2: '#4ac26b', 3: '#58a6ff', 6: '#f0b429', 7: '#bc8cff', 8: '#ff7b72'};
const ALLY_COL = ['#4a5666', '#5b8def', '#e07a5f', '#81b29a', '#d4a5e8', '#e9c46a', '#2ec4b6', '#ff8fab', '#a3b18a', '#c77dff', '#4cc9f0', '#f4a261', '#90be6d', '#b56576', '#6d9dc5'];
const SPEEDS = [['Siege (catapult/ram) ~6', 6], ['Infantry ~14', 14], ['Cavalry ~28', 28], ['Scout / fast cavalry ~40', 40]];
const WORLD = 401, GOLD = '#f0b429';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const nf = n => n.toLocaleString('en-US');
const pct = n => String(n) + '%';
const sgn = n => n == null ? '–' : (n > 0 ? '+' : '') + nf(n);
const cls = n => n == null ? 'fl' : n > 0 ? 'up' : n < 0 ? 'dn' : 'fl';
const cv = $('cv'), ctx = cv.getContext('2d');

let D, hist = [], turk = [], players = [], others = [], regs = [], grid = null, fillCv = null;
let ALLY = '', aIdx = 1, empire = [], ebox = [-100, -100, 100, 100], rgPop = [], rgTot = [], h2hOutline = null;
const h2h = {b: null, x: 10, bm: [], pairs: [], st: null, on: true};
let view = {cx: 100, cy: 100, s: 4}, W = 0, H = 0, dpr = 1;
let winEntry = null, winHours = 0;
let sel = null, hover = null, filter = '', pinPlayer = null, hiAlly = -1, tab = 'players', chartRegion = null;
let reach = {on: true, speed: 28, hours: 3, union: false};
const playerCol = new Map(), regionCol = new Map();

const hue = i => `hsl(${Math.round((i * 137.508) % 360)} 70% 60%)`;
const wrapD = (a, b) => { const d = Math.abs(a - b); return Math.min(d, WORLD - d); };
const dist = (x1, y1, x2, y2) => Math.hypot(wrapD(x1, x2), wrapD(y1, y2));
const isFriend = i => i > 0 && (D.alliances[i] === ALLY || (ALLY === D.clan && D.friends.includes(D.alliances[i])));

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
function buildRegionLayer(d, gridOnly) {
  const N = d.N;
  if (gridOnly) { grid = new Uint16Array(N * N); let p = 0; for (const [v, n] of d.rle) { grid.fill(v, p, p + n); p += n; } return; }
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
    const path = () => { ctx.beginPath(); seg(empire); };
    ctx.save(); ctx.shadowColor = 'rgba(240,180,41,.9)'; ctx.shadowBlur = 12; ctx.strokeStyle = GOLD; ctx.lineWidth = 3.5; path(); ctx.stroke(); ctx.restore();
    ctx.strokeStyle = '#ffe08a'; ctx.lineWidth = 1.2; path(); ctx.stroke();
    if (h2hOutline && tab === 'h2h') { ctx.save(); ctx.strokeStyle = '#4cc9f0'; ctx.lineWidth = 2.5; ctx.setLineDash([7, 5]); ctx.beginPath(); seg(h2hOutline); ctx.stroke(); ctx.restore(); }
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
  if (tab === 'h2h') drawH2H();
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
    const al = D.alliances[v.a] || 'no alliance';
    return `<b>${esc(D.pnames[v.pi])}</b> · (${v.x}|${v.y})<br>${esc(al)} · pop ${nf(v.pop)}<br>Nearest ${esc(ALLY)} village: ${v.dClan.toFixed(1)} fields`;
  }
  const pl = players.find(p => p.n === v.p);
  return `<b>${esc(v.p)}</b> · ${esc(v.n)} (${v.x}|${v.y})<br>${TRIBES[v.t] || '?'} · pop ${nf(v.pop)}${v.d != null ? ` (<span class="${cls(v.d)}">${sgn(v.d)}</span>)` : ''} · ${esc(v.reg)}${v.cap ? ' · capital' : ''}` +
    (pl ? `<br>${pl.v} villages · total ${nf(pl.pop)}${pl.d != null ? ` · <span class="${cls(pl.d)}">${sgn(pl.d)}</span>` : ''}` : '');
}
function regionTip(rg, mx, my) {
  const g = rg.game != null ? `<br>Game table: <b>${pct(rg.game)}</b> (${nf(rg.gamepop)} pop)` : '';
  return `<b>${esc(rg.n)}</b>${rg.ctrl ? ' · ' + esc(ALLY) + ' region' : ''}${g}<br>Top-5 alliance share: <b>${pct(rg.s5)}</b> · pop share ${pct(rg.ps)}<br>` +
    rg.top5.map(a => `${esc(a[0])} ${pct(a[1])}`).join(' · ') + `<br><span style="color:#8b949e">${Math.round(mx)}|${Math.round(my)}</span>`;
}
function showTip(html, px, py) { const t = $('tip'); t.innerHTML = html; t.hidden = false; moveTip(px, py); }
function moveTip(px, py) { const t = $('tip'); t.style.left = Math.max(4, Math.min(W - t.offsetWidth - 6, px + 14)) + 'px'; t.style.top = Math.max(4, Math.min(H - t.offsetHeight - 6, py + 14)) + 'px'; }
const hideTip = () => { $('tip').hidden = true; };

// ---------- info bar ----------
function setInfo() {
  const shown = turk.filter(matches), pop = shown.reduce((a, v) => a + v.pop, 0);
  let t = `<b>${shown.length}</b> villages · pop <b>${nf(pop)}</b>`;
  if (sel) t += ` · selected: <b>${esc(sel.p || D.pnames[sel.pi])}</b> (${sel.x}|${sel.y})`;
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
  const vold = new Map(), uold = new Map(), clan = ALLY === D.clan;
  if (base && clan) for (const [x, y, uid, pop] of base.cv) { vold.set(x + '|' + y, [uid, pop]); uold.set(uid, (uold.get(uid) || 0) + pop); }
  const unew = new Map();
  for (const v of turk) { const o = vold.get(v.x + '|' + v.y); v.d = clan && o && o[0] === v.uid ? v.pop - o[1] : null; unew.set(v.uid, (unew.get(v.uid) || 0) + v.pop); }
  for (const p of players) { const uid = p.vs[0].uid, o = uold.get(uid); p.d = base && clan && o != null ? unew.get(uid) - o : null; p.stag = p.d != null && p.d <= 0 && winHours >= 40; }
  D.atab.forEach(a => { const name = D.alliances[a[0]]; a[3] = base && base.a[name] != null ? a[2] - base.a[name] : null; });
  D.window = winHours;
}
function windowSelect() {
  const opts = windowOptions(); if (!opts.length) return '';
  return `<div class="ctl">Compare with: <select id="winSel">${opts.map(o => `<option value="${o.t}"${o.t === winEntry ? ' selected' : ''}>last ${o.days.toFixed(1)} days (${new Date(o.t).getUTCDate()}/${new Date(o.t).getUTCMonth() + 1})</option>`).join('')}</select></div>`;
}
function bindWindowSelect() { const s = $('winSel'); if (s) s.addEventListener('change', () => { applyWindow(s.value); buildPanel(); draw(); }); }
function buildPanel() {
  const el = $('panel'); el.textContent = ''; $('legend').textContent = '';
  if (ext.tabs[tab]) ext.tabs[tab].build(el); else if (tab === 'players') panelPlayers(el); else if (tab === 'growth') panelGrowth(el); else if (tab === 'regions') panelRegions(el);
  else if (tab === 'allies') panelAllies(el); else if (tab === 'h2h') panelH2H(el); else panelReach(el);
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
  el.innerHTML = windowSelect();
  bindWindowSelect();
  if (ALLY !== D.clan) {
    const a = D.atab.find(x => x[0] === aIdx);
    el.innerHTML += `<p class="note"><b>${esc(ALLY)}</b> total pop change (selected window ${D.window} h): <b class="${cls(a && a[3])}">${sgn(a && a[3])}</b>. Per-player growth data is published for our clan only.</p>`;
    return;
  }
  el.innerHTML += `<p class="note">Total pop change of clan players over the selected window (now ${D.window} h). "Stagnant" = no growth for at least 40 hours, possibly AFK. No per-player data is published for other alliances.</p>`;
  if (!D.window) { el.innerHTML += '<p class="note">No archive to compare with yet.</p>'; return; }
  const stag = players.filter(p => p.stag).length;
  el.innerHTML += `<p class="note"><b>${stag}</b> stagnant players · total change <b class="${cls(players.reduce((a, p) => a + (p.d || 0), 0))}">${sgn(players.reduce((a, p) => a + (p.d || 0), 0))}</b></p>`;
  const t = document.createElement('table'); t.className = 't';
  t.innerHTML = '<tr><th>Player</th><th>Vil.</th><th>Pop</th><th>Δ</th></tr>';
  for (const p of players.slice().sort((a, b) => (a.d == null) - (b.d == null) || (a.d || 0) - (b.d || 0))) {
    const tr = document.createElement('tr'); tr.className = 'cl' + (pinPlayer === p.n ? ' on' : '');
    tr.innerHTML = `<td>${esc(p.n)}${p.stag ? '<span class="badge">stagnant</span>' : ''}</td><td>${p.v}</td><td>${nf(p.pop)}</td><td class="${cls(p.d)}">${sgn(p.d)}</td>`;
    tr.addEventListener('click', () => { pinPlayer = pinPlayer === p.n ? null : p.n; if (pinPlayer) fitTo(p.vs, 60); buildPanel(); setInfo(); draw(); });
    t.appendChild(tr);
  }
  el.appendChild(t);
}
let showAllRegs = false;
function panelRegions(el) {
  el.innerHTML = `<p class="note">Region dominance. <b>Top-5 share</b> = ${esc(ALLY)} pop / combined pop of the five strongest alliances in the region (our closest estimate of the game's formula, >50% = dominant). <b>Margin</b> = +N: pop we can lose before losing dominance, −N: pop missing to dominate (approximate). ${ALLY === D.game_for ? `<b>Game</b> = values typed in by hand from the game's table (${esc(D.game_at)}), not refreshed automatically.` : ''}</p>
    <div class="ctl"><label><input type="checkbox" id="rgAll"${showAllRegs ? ' checked' : ''}> all regions</label></div>`;
  $('rgAll').addEventListener('change', e => { showAllRegs = e.target.checked; buildPanel(); });
  const t = document.createElement('table'); t.className = 't';
  t.innerHTML = '<tr><th>Region</th>' + (ALLY === D.game_for ? '<th>Game</th>' : '') + '<th>Top-5</th><th>Pop</th><th>Margin</th></tr>';
  const list = regs.filter(r => showAllRegs || r.ctrl || r.turk > 0).sort((a, b) => b.s5 - a.s5 || b.pop - a.pop);
  for (const r of list) {
    const tr = document.createElement('tr'); tr.className = 'cl' + (chartRegion === r.n ? ' on' : '');
    tr.innerHTML = `<td>${r.ctrl ? '<span style="color:' + GOLD + '">●</span> ' : ''}${esc(r.n)}</td>${ALLY === D.game_for ? `<td>${r.game != null ? pct(r.game) : '–'}</td>` : ''}<td>${pct(r.s5)}</td><td>${pct(r.ps)}</td><td class="${cls(r.margin)}">${r.turk > 0 || r.ctrl ? sgn(Math.round(r.margin)) : '–'}</td>`;
    tr.addEventListener('click', () => { chartRegion = r.n; view.cx = r.cx; view.cy = r.cy; view.s = Math.max(view.s, 6); draw(); buildPanel(); });
    t.appendChild(tr);
  }
  el.appendChild(t);
  const rg = regs.find(r => r.n === chartRegion) || regs[0];
  chartRegion = rg.n;
  el.insertAdjacentHTML('beforeend', `<p class="note"><b>${esc(rg.n)}</b>: ${esc(ALLY)} share over time (gold = top-5 share, grey = pop share, dashed = 50%). One point per day.</p><canvas id="chart"></canvas>` + regionDetail(rg));
  requestAnimationFrame(() => drawChart(rg.n));
}
function regionDetail(rg) {
  const i = regs.indexOf(rg), base = hist.find(e => e.t === winEntry), bp = base && base.rp && base.rp[rg.n] ? Object.fromEntries(base.rp[rg.n][1]) : null;
  const al = [...rgPop[i].entries()].filter(([a]) => a > 0).sort((x, y) => y[1][0] - x[1][0]).slice(0, 8);
  let h = `<table class="t"><tr><th>Alliance (region)</th><th>Vil.</th><th>Pop</th><th>Δ</th></tr>` + al.map(([a, e]) => {
    const nm = D.alliances[a], d = bp && bp[nm] != null ? e[0] - bp[nm] : null;
    return `<tr><td>${a === aIdx ? '<b>' + esc(nm) + '</b>' : esc(nm)}</td><td>${e[1]}</td><td>${nf(e[0])}</td><td class="${cls(d)}">${sgn(d)}</td></tr>`;
  }).join('') + '</table>';
  const un = new Map();
  for (const r of D.v) if (r[6] === i && (r[3] === 0 || (ALLY === D.clan && D.friends.includes(D.alliances[r[3]]) && r[3] !== aIdx))) { const e = un.get(r[2]) || [0, 0]; e[0] += r[4]; e[1]++; un.set(r[2], e); }
  const ul = [...un.entries()].sort((x, y) => y[1][0] - x[1][0]).slice(0, 6);
  if (ul.length) h += `<p class="note">Players in the region without an alliance or in friendly alliances (their pop would raise our share if they joined):</p><table class="t">` + ul.map(([p, e]) => `<tr><td>${esc(D.pl[p])}</td><td>${e[1]} vil.</td><td>${nf(e[0])}</td></tr>`).join('') + '</table>';
  return h;
}
function drawChart(name) {
  const c = $('chart'); if (!c) return;
  const w = c.clientWidth, h = c.clientHeight, d = window.devicePixelRatio || 1; c.width = w * d; c.height = h * d;
  const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
  const pts = hist.map(e => { const x = e.rp && e.rp[name]; if (!x) return null; const t = (x[1].find(a => a[0] === ALLY) || [0, 0])[1], S = x[1].slice(0, 5).reduce((q, a) => q + a[1], 0); return {t: Date.parse(e.t), a: S ? Math.round(1e4 * t / S) / 100 : 0, b: x[0] ? Math.round(1e3 * t / x[0]) / 10 : 0}; }).filter(Boolean);
  g.fillStyle = '#8b949e'; g.font = '10px system-ui';
  if (!pts.length) { g.fillText('no data', 10, 20); return; }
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
  el.innerHTML = windowSelect() + '<p class="note">All alliances (by pop). Click a row to highlight its villages on the map, double-click to switch to that alliance\'s map. "Near" = distance of its closest village to ' + esc(ALLY) + ' villages. Δ over the selected window (' + D.window + ' h).</p>';
  bindWindowSelect();
  const t = document.createElement('table'); t.className = 't';
  t.innerHTML = '<tr><th>Alliance</th><th>Vil.</th><th>Pop</th><th>Δ</th><th>Near</th></tr>';
  for (const a of D.atab.slice(0, 60)) {
    const tr = document.createElement('tr'); tr.className = 'cl' + (hiAlly === a[0] ? ' on' : '');
    const col = ALLY_COL[1 + (D.rank[a[0]] % 14)];
    tr.innerHTML = `<td><span style="color:${col}">●</span> ${esc(D.alliances[a[0]])}${isFriend(a[0]) ? '<span class="badge">friend</span>' : ''}</td><td>${a[1]}</td><td>${nf(a[2])}</td><td class="${cls(a[3])}">${sgn(a[3])}</td><td>${a[4]}</td>`;
    tr.addEventListener('click', () => { hiAlly = hiAlly === a[0] ? -1 : a[0]; if (hiAlly >= 0) { const vs = others.filter(o => o.a === hiAlly); fitTo(vs, 50, true); } buildPanel(); draw(); });
    tr.addEventListener('dblclick', () => { $('allySel').value = D.alliances[a[0]]; setAlliance(D.alliances[a[0]]); });
    t.appendChild(tr);
  }
  el.appendChild(t);
}
function h2hCompute() {
  const bi = D.alliances.indexOf(h2h.b);
  if (bi < 1) { h2h.bm = []; h2h.pairs = []; h2hOutline = null; h2h.st = null; return; }
  h2h.bm = D.v.filter(r => r[3] === bi).map(r => ({x: r[0], y: r[1], p: D.pl[r[2]], pop: r[4], n: r[8], reg: regs[r[6]].n}));
  h2h.st = regStatsFor(bi);
  const ids = []; h2h.st.forEach((q, i) => { if (q.t > 0 && q.s5 > 50) ids.push(i + 1); });
  h2hOutline = ids.length ? outlineFor(ids).segs : null;
  const pairs = [];
  for (const a of turk) for (const b of h2h.bm) { const d = dist(a.x, a.y, b.x, b.y); if (d <= h2h.x) pairs.push({a, b, d}); }
  h2h.pairs = pairs.sort((p, q) => p.d - q.d);
}
function panelH2H(el) {
  if (!h2h.b) {
    const near = D.atab.filter(a => a[0] !== aIdx && !isFriend(a[0]) && a[2] > 3000).sort((a, b) => a[4] - b[4])[0];
    h2h.b = near ? D.alliances[near[0]] : null; h2hCompute();
  }
  const opts = D.atab.filter(a => a[0] !== aIdx).map(a => `<option value="${esc(D.alliances[a[0]])}"${D.alliances[a[0]] === h2h.b ? ' selected' : ''}>${esc(D.alliances[a[0]])} · ${a[1]} vil.</option>`).join('');
  el.innerHTML = `<p class="note">Compare two alliances: shared regions and villages closer than ${h2h.x} fields to each other (front line). The blue dashed line is the rival's empire border.</p>
    <div class="ctl"><b>${esc(ALLY)}</b> ↔ <select id="hB">${opts}</select></div>
    <div class="ctl">Front distance ≤ <input type="number" id="hX" value="${h2h.x}" min="2" max="60"> fields <label><input type="checkbox" id="hOn"${h2h.on ? ' checked' : ''}> on map</label></div><div id="hRes"></div>`;
  $('hB').addEventListener('change', e => { h2h.b = e.target.value; h2hCompute(); buildPanel(); draw(); });
  $('hX').addEventListener('change', e => { h2h.x = Math.max(2, +e.target.value || 10); h2hCompute(); buildPanel(); draw(); });
  $('hOn').addEventListener('change', e => { h2h.on = e.target.checked; draw(); });
  const bi = D.alliances.indexOf(h2h.b), R = $('hRes'); if (bi < 1) return;
  const bp = D.apop[bi], ap = D.apop[aIdx], bc = h2h.st.filter(q => q.t > 0 && q.s5 > 50).length, ac = regs.filter(r => r.ctrl).length;
  const fa = new Set(h2h.pairs.map(p => p.a)), fb = new Set(h2h.pairs.map(p => p.b));
  let h = `<table class="t"><tr><th></th><th>${esc(ALLY)}</th><th>${esc(h2h.b)}</th></tr>
    <tr><td>Villages</td><td>${D.avil[aIdx]}</td><td>${D.avil[bi]}</td></tr><tr><td>Pop</td><td>${nf(ap)}</td><td>${nf(bp)}</td></tr>
    <tr><td>Dominated regions</td><td>${ac}</td><td>${bc}</td></tr><tr><td>Front villages (≤${h2h.x})</td><td>${fa.size}</td><td>${fb.size}</td></tr></table>`;
  const sh = regs.map((r, i) => ({r, a: regs[i], b: h2h.st[i]})).filter(x => x.a.turk > 0 && x.b.t > 0).sort((p, q) => (q.a.turk + q.b.t) - (p.a.turk + p.b.t));
  h += `<p class="note">Shared regions (both own villages):</p>` + (sh.length ? `<table class="t"><tr><th>Region</th><th>${esc(ALLY)}</th><th>${esc(h2h.b)}</th><th>Dominant</th></tr>` + sh.map(x => {
    const w = x.a.ctrl ? ALLY : x.b.s5 > 50 ? h2h.b : '–';
    return `<tr class="cl" data-r="${esc(x.r.n)}"><td>${esc(x.r.n)}</td><td>${nf(x.a.turk)} <span class="mut">${pct(x.a.s5)}</span></td><td>${nf(x.b.t)} <span class="mut">${pct(x.b.s5)}</span></td><td>${esc(w)}</td></tr>`;
  }).join('') + '</table>' : '<p class="note">No shared region.</p>');
  h += `<p class="note">Front line: closest ${Math.min(40, h2h.pairs.length)} village pairs (total ${h2h.pairs.length}). Click to show on the map.</p>` + (h2h.pairs.length ? `<table class="t"><tr><th>${esc(ALLY)}</th><th>${esc(h2h.b)}</th><th>Fields</th></tr>` + h2h.pairs.slice(0, 40).map((p, i) =>
    `<tr class="cl" data-p="${i}"><td>${esc(p.a.p)}<br><span class="mut">${p.a.x}|${p.a.y} · ${nf(p.a.pop)}</span></td><td>${esc(p.b.p)}<br><span class="mut">${p.b.x}|${p.b.y} · ${nf(p.b.pop)}</span></td><td>${p.d.toFixed(1)}</td></tr>`).join('') + '</table>' : '<p class="note">No front villages at this distance.</p>');
  R.innerHTML = h;
  R.querySelectorAll('tr[data-r]').forEach(tr => tr.addEventListener('click', () => { const r = regs.find(q => q.n === tr.dataset.r); chartRegion = r.n; view.cx = r.cx; view.cy = r.cy; view.s = Math.max(view.s, 6); draw(); }));
  R.querySelectorAll('tr[data-p]').forEach(tr => tr.addEventListener('click', () => { const p = h2h.pairs[+tr.dataset.p]; fitTo([p.a, p.b], 260); sel = p.a; setInfo(); draw(); }));
}
function drawH2H() {
  if (!h2h.on || !h2h.bm.length) return;
  const r = Math.max(1.5, Math.min(7, view.s * 0.42));
  ctx.lineWidth = 1.4; ctx.strokeStyle = '#4cc9f0'; ctx.fillStyle = 'rgba(76,201,240,.35)';
  for (const b of h2h.bm) { const [sx, sy] = toScreen(b.x, b.y); if (sx < -8 || sy < -8 || sx > W + 8 || sy > H + 8) continue; ctx.beginPath(); ctx.arc(sx, sy, r + 1.5, 0, 7); ctx.fill(); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(255,106,77,.75)'; ctx.lineWidth = 1.2; ctx.beginPath();
  for (const p of h2h.pairs.slice(0, 300)) { const [ax, ay] = toScreen(p.a.x, p.a.y), [bx, by] = toScreen(p.b.x, p.b.y); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); }
  ctx.stroke();
}
function panelReach(el) {
  el.innerHTML = '<p class="note">Area reachable from the selected village (click a village on the map) in a given time. Speeds are estimates (server x2, no Tournament Square); you can enter your own speed.</p>';
  const c = document.createElement('div'); c.className = 'ctl';
  c.innerHTML = `<select id="rSp">${SPEEDS.map(s => `<option value="${s[1]}"${s[1] === reach.speed ? ' selected' : ''}>${s[0]}</option>`).join('')}<option value="x">Custom</option></select>
    <input type="number" id="rV" value="${reach.speed}" min="1" max="100" step="1" title="fields/hour"> fields/hour
    <input type="number" id="rH" value="${reach.hours}" min="0.5" max="48" step="0.5"> hours
    <label><input type="checkbox" id="rOn" ${reach.on ? 'checked' : ''}> draw</label>
    <label><input type="checkbox" id="rU" ${reach.union ? 'checked' : ''}> all alliance villages</label>`;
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
  if (!cs.length) { el.innerHTML = '<p class="note">Select a village (click it on the map) or tick "all alliance villages".</p>'; return; }
  const by = new Map(); let n = 0, p = 0;
  for (const o of others) { if (cs.some(c => dist(c.x, c.y, o.x, o.y) <= rad)) { const k = o.a; const e = by.get(k) || [0, 0]; e[0]++; e[1] += o.pop; by.set(k, e); n++; p += o.pop; } }
  const rows = [...by.entries()].sort((a, b) => b[1][1] - a[1][1]).slice(0, 12);
  el.innerHTML = `<p class="note">Radius <b>${rad.toFixed(1)}</b> fields · <b>${n}</b> foreign villages inside (pop ${nf(p)}).</p><table class="t"><tr><th>Alliance</th><th>Vil.</th><th>Pop</th></tr>${rows.map(([a, e]) => `<tr><td>${esc(D.alliances[a] || 'no alliance')}</td><td>${e[0]}</td><td>${nf(e[1])}</td></tr>`).join('')}</table>`;
}

function buildLegend() {
  const m = $('colorBy').value, el = $('legend'); el.textContent = '';
  let entries = [];
  if (m === 'region') entries = D.regionNames.map(r => [r, regionCol.get(r)]);
  else if (m === 'tribe') entries = Object.keys(TRIBES).map(k => [TRIBES[k], TRIBE_COL[k]]);
  else if (m === 'growth') entries = [['growing', '#4ac26b'], ['flat', '#9aa4b2'], ['falling', '#ff7b72'], ['no data', '#566170']];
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
function fitEmpire() { if (!empire.length) { fitTo(turk.length ? turk : [{x: -100, y: -100}, {x: 100, y: 100}], 60, true); return; } const b = ebox; fitTo([{x: b[0], y: b[1]}, {x: b[2], y: b[3]}], 40); }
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

// ---------- world -> alliance view ----------
// data.json holds the whole world; everything alliance specific (members, region control, outline, neighbours) is computed here.
function blurGrid(F, w, h, s = 1.3) {
  const k = []; let sum = 0; for (let i = -4; i <= 4; i++) { const v = Math.exp(-0.5 * (i / s) ** 2); k.push(v); sum += v; } for (let i = 0; i < 9; i++) k[i] /= sum;
  const A = new Float32Array(w * h), O = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t = 0; for (let i = 0; i < 9; i++) { const xx = x + i - 4; if (xx >= 0 && xx < w) t += k[i] * F[y * w + xx]; } A[y * w + x] = t; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let t = 0; for (let i = 0; i < 9; i++) { const yy = y + i - 4; if (yy >= 0 && yy < h) t += k[i] * A[yy * w + x]; } O[y * w + x] = t; }
  return O;
}
const TBL = {1: [[3, 0]], 2: [[0, 1]], 3: [[3, 1]], 4: [[1, 2]], 5: [[3, 0], [1, 2]], 6: [[0, 2]], 7: [[3, 2]], 8: [[3, 2]], 9: [[0, 2]], 10: [[0, 1], [2, 3]], 11: [[1, 2]], 12: [[3, 1]], 13: [[0, 1]], 14: [[3, 0]]};
function outlineFor(ids) {
  const N = D.N, set = new Set(ids); let x0 = N, x1 = -1, y0 = N, y1 = -1;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (set.has(grid[j * N + i])) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  if (x1 < 0) return {segs: [], box: [-100, -100, 100, 100]};
  const cx0 = Math.max(x0 - 6, 0), cx1 = Math.min(x1 + 7, N), cy0 = Math.max(y0 - 6, 0), cy1 = Math.min(y1 + 7, N), w = cx1 - cx0, h = cy1 - cy0;
  const m = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (set.has(grid[(cy0 + j) * N + cx0 + i])) m[j * w + i] = 1;
  const F = blurGrid(m, w, h), t = 0.5, segs = [], f2 = v => Math.round(v * 100) / 100;
  for (let r = 0; r < h - 1; r++) for (let c = 0; c < w - 1; c++) {
    const a = F[r * w + c], b = F[r * w + c + 1], cc = F[(r + 1) * w + c + 1], d = F[(r + 1) * w + c];
    const idx = (a > t ? 1 : 0) | (b > t ? 2 : 0) | (cc > t ? 4 : 0) | (d > t ? 8 : 0); if (idx === 0 || idx === 15) continue;
    const P = [[c + (b !== a ? (t - a) / (b - a) : .5), r], [c + 1, r + (cc !== b ? (t - b) / (cc - b) : .5)], [c + (cc !== d ? (t - d) / (cc - d) : .5), r + 1], [c, r + (d !== a ? (t - a) / (d - a) : .5)]];
    for (const [e1, e2] of TBL[idx]) { const p = P[e1], q = P[e2]; segs.push([f2(p[0] + cx0 - 200), f2(p[1] + cy0 - 200), f2(q[0] + cx0 - 200), f2(q[1] + cy0 - 200)]); }
  }
  return {segs, box: [x0 - 200, y0 - 200, x1 - 200, y1 - 200]};
}
function regStatsFor(ai) {
  return regs.map((r, i) => {
    const m = rgPop[i], tot = rgTot[i];
    const al = [...m.entries()].filter(([a]) => a > 0).sort((x, y) => y[1][0] - x[1][0]), top5 = al.slice(0, 5), S = top5.reduce((q, a) => q + a[1][0], 0);
    const e = m.get(ai) || [0, 0], t = e[0], inTop = top5.some(a => a[0] === ai);
    const S4 = top5.filter(a => a[0] !== ai).slice(0, 4).reduce((q, a) => q + a[1][0], 0);
    return {t, tv: e[1], pop: tot, s5: S ? Math.round(1e4 * t / S) / 100 : 0, ps: tot ? Math.round(1e3 * t / tot) / 10 : 0,
      top: top5.length ? D.alliances[top5[0][0]] : '', top5: top5.map(a => [D.alliances[a[0]], S ? Math.round(1e3 * a[1][0] / S) / 10 : 0]),
      margin: inTop ? 2 * t - S : t - S4, vil: [...m.values()].reduce((q, a) => q + a[1], 0)};
  });
}
function initWorld(d) {
  regs = d.regions.map(r => Object.assign({}, r));
  buildRegionLayer(d, true);                       // fills `grid` (colors come later)
  rgPop = regs.map(() => new Map()); rgTot = new Array(regs.length).fill(0);
  const pop = new Array(d.alliances.length).fill(0), vc = new Array(d.alliances.length).fill(0);
  for (const r of d.v) { const m = rgPop[r[6]], e = m.get(r[3]) || [0, 0]; e[0] += r[4]; e[1]++; m.set(r[3], e); rgTot[r[6]] += r[4]; pop[r[3]] += r[4]; vc[r[3]]++; }
  d.apop = pop; d.avil = vc;
  D.rank = {}; d.alliances.map((n, i) => i).filter(i => i > 0).sort((a, b) => pop[b] - pop[a]).forEach((i, k) => D.rank[i] = k);
  D.natar = d.natar; D.pnames = d.pl;
}
function setAlliance(name) {
  const ai = D.alliances.indexOf(name); if (ai < 1) return;
  ALLY = name; aIdx = ai; sel = null; pinPlayer = null; hiAlly = -1; filter = ''; $('q').value = '';
  const st = regStatsFor(ai);
  regs.forEach((r, i) => {
    const s = st[i], g = name === D.game_for ? D.game[r.n] : null;
    Object.assign(r, {turk: s.t, tv: s.tv, pop: s.pop, vil: s.vil, s5: s.s5, ps: s.ps, top: s.top, top5: s.top5, margin: s.margin, ctrl: s.t > 0 && s.s5 > 50, game: g ? g[0] : null, gamepop: g ? g[1] : null});
  });
  const o = outlineFor(regs.map((r, i) => r.ctrl ? i + 1 : 0).filter(Boolean)); empire = o.segs; ebox = o.box;
  turk = []; others = [];
  for (const r of D.v) {
    if (r[3] === ai) turk.push({x: r[0], y: r[1], p: D.pl[r[2]], n: r[8], pop: r[4], t: r[5], reg: regs[r[6]].n, cap: !!r[7], d: null, uid: D.pu[r[2]]});
    else others.push({x: r[0], y: r[1], a: r[3], pop: r[4], pi: r[2], n: r[8], foreign: true});
  }
  const m = new Map();
  for (const v of turk) { if (!m.has(v.p)) m.set(v.p, {n: v.p, v: 0, pop: 0, vs: []}); const e = m.get(v.p); e.v++; e.pop += v.pop; e.vs.push(v); }
  players = [...m.values()].sort((a, b) => b.v - a.v || b.pop - a.pop);
  playerCol.clear(); players.forEach((p, i) => playerCol.set(p.n, hue(i)));
  D.regionNames = [...new Set(turk.map(v => v.reg))]; regionCol.clear(); D.regionNames.forEach((r, i) => regionCol.set(r, hue(i * 3 + 1)));
  const nearest = new Float32Array(D.alliances.length).fill(999);
  for (const o2 of others) { let b = 1e9; for (const v of turk) { const dd = dist(o2.x, o2.y, v.x, v.y); if (dd < b) b = dd; } o2.dClan = b; if (b < nearest[o2.a]) nearest[o2.a] = b; }
  nearest[ai] = 0;
  D.atab = D.alliances.map((n, i) => i).filter(i => i > 0 && D.avil[i]).map(i => [i, D.avil[i], D.apop[i], null, Math.round(nearest[i] * 10) / 10]).sort((a, b) => b[2] - a[2]);
  buildRegionLayer(D);
  applyWindow(hist.length > 1 ? defaultWindow() : null);
  chartRegion = (regs.filter(r => r.ctrl).sort((a, b) => b.pop - a.pop)[0] || regs.filter(r => r.turk > 0).sort((a, b) => b.turk - a.turk)[0] || regs[0]).n;
  h2h.b = null; h2hOutline = null; h2h.bm = []; h2h.pairs = [];
  document.title = ALLY + ' map'; document.querySelector('#side h1').textContent = ALLY + ' map';
  $('sub').textContent = `${turk.length} villages · ${players.length} players · pop ${nf(turk.reduce((q, v) => q + v.pop, 0))} · map.sql ${D.stamp}`;
  history.replaceState(null, '', name === D.clan ? location.pathname : '#a=' + encodeURIComponent(name));
  buildPanel(); buildLegend(); setInfo(); threats(); fitEmpire(); draw();
}
function buildAllySelect() {
  const sel = $('allySel'), ids = D.alliances.map((n, i) => i).filter(i => i > 0 && D.avil[i]).sort((a, b) => D.apop[b] - D.apop[a]);
  sel.innerHTML = ids.map(i => `<option value="${esc(D.alliances[i])}">${esc(D.alliances[i])} · ${D.avil[i]} vil. · ${nf(D.apop[i])}</option>`).join('');
  sel.value = ALLY; sel.addEventListener('change', () => setAlliance(sel.value));
}

Promise.all([fetch('data.json').then(r => r.json()), fetch('history.json').then(r => r.json()).catch(() => [])]).then(([d, h]) => {
  D = d; hist = h; initWorld(d);
  const want = decodeURIComponent((location.hash.match(/a=([^&]+)/) || [])[1] || ''); ALLY = want && d.alliances.includes(want) ? want : d.clan;
  buildAllySelect(); resize(); setAlliance(ALLY); $('allySel').value = ALLY;
}).catch(err => { $('sub').textContent = 'Failed to load data: ' + err; });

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
