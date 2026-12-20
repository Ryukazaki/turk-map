#!/usr/bin/env python3
"""Build public/data.json + public/history.json for the TÜRK map from the game's public map.sql.
Usage: python3 scripts/build_data.py map.sql public/data.json [ALLIANCE]
Keeps a small history (public/history.json: region control, alliance totals, clan village pops; one entry per UTC date) for the growth and chart views.
   python3 scripts/build_data.py --seed FILE.sql|csv 2026-12-18T14:00:00Z   adds a historic entry only.
Needs numpy. Region 'control' = ALLIANCE holds >50% of the population of the five strongest alliances
in a region (the formula that best matches the in-game dominance table; see README)."""
import sys, json, collections, datetime, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from snapshot import load_rows

SEED = sys.argv[1] == '--seed'
SRC, OUT = (sys.argv[2], None) if SEED else (sys.argv[1], sys.argv[2])
ALLY = sys.argv[4] if SEED and len(sys.argv) > 4 else (sys.argv[3] if not SEED and len(sys.argv) > 3 else 'TÜRK')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HISTOUT = os.path.join(ROOT, 'public', 'history.json') if SEED else os.path.join(os.path.dirname(OUT), 'history.json')
NOW = datetime.datetime.strptime(sys.argv[3], '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=datetime.timezone.utc) if SEED else datetime.datetime.now(datetime.timezone.utc)
# What the game's own "Bölge Hakimiyeti" table showed (typed in by hand, 20 Dec 2026 ~15:20 UTC). Not in map.sql, so it does not refresh.
GAME = {'Burgundi': [68.68, 7750], 'Vandali': [62.79, 21299], 'Marcomanni': [56.59, 22723], 'Castra Regina': [53.80, 5969], 'Venedae': [52.89, 88206]}
GAME_AT = '20 Dec 2026, ~15:20 UTC'
FRIENDLY = lambda a: a.startswith('TÜRK')

rows = load_rows(SRC)

# ---------- region stats ----------
def region_stats(rs):
    """rs: rows. returns {region: dict(pop, turk, top5 share, popshare, top list)}"""
    pop = collections.defaultdict(lambda: collections.defaultdict(int)); vil = collections.defaultdict(lambda: collections.defaultdict(int))
    for r in rs:
        if r['p'] == 'Natars': continue
        pop[r['reg']][r['al']] += r['pop']; vil[r['reg']][r['al']] += 1
    out = {}
    for rn, d in pop.items():
        tot = sum(d.values()); al = sorted(((a, p) for a, p in d.items() if a), key=lambda kv: -kv[1])
        top5 = al[:5]; s5 = sum(p for _, p in top5); t = d.get(ALLY, 0)
        out[rn] = dict(pop=tot, turk=t, tv=vil[rn].get(ALLY, 0), vil=sum(vil[rn].values()),
                       s5=round(100 * t / s5, 2) if s5 else 0, ps=round(100 * t / tot, 1) if tot else 0,
                       top=top5[0][0] if top5 else '', top5=[[a, round(100 * p / s5, 1) if s5 else 0] for a, p in top5])
    return out
RS = region_stats(rows)
CTRL = {rn for rn, s in RS.items() if s['s5'] > 50}
print('controlled:', {rn: RS[rn]['s5'] for rn in CTRL})

# ---------- territory raster ----------
N = 401; R = 5
regs = sorted({r['reg'] for r in rows}); rid = {n: i + 1 for i, n in enumerate(regs)}
lab = np.zeros((N, N), dtype=np.int16)
for r in rows: lab[r['y'] + 200, r['x'] + 200] = rid[r['reg']]
best = np.full((N, N), 1e9); out = np.zeros((N, N), dtype=np.int16)
for d, dx, dy in sorted((dx * dx + dy * dy, dx, dy) for dx in range(-R, R + 1) for dy in range(-R, R + 1) if dx * dx + dy * dy <= R * R):
    sh = np.roll(lab, (dy, dx), axis=(0, 1)); m = (sh > 0) & (d < best); out[m] = sh[m]; best[m] = d
K = len(regs) + 1; cnt = np.zeros((K, N, N), dtype=np.int8)
for k in range(K):
    ind = (out == k); c = np.zeros((N, N), dtype=np.int8)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1): c += np.roll(ind, (dy, dx), axis=(0, 1))
    cnt[k] = c
out = np.where(cnt.max(axis=0) >= 5, cnt.argmax(axis=0).astype(np.int16), out)
flat = [int(v) for v in out.flatten()]; rle = []; cur = flat[0]; ln = 0
for v in flat:
    if v == cur: ln += 1
    else: rle.append([cur, ln]); cur = v; ln = 1
rle.append([cur, ln])

def blur(F, s=1.3):
    k = np.exp(-0.5 * (np.arange(-4, 5) / s) ** 2); k /= k.sum(); P = np.pad(F, 4)
    A = sum(k[i] * P[:, i:i + F.shape[1]] for i in range(9)); return sum(k[i] * A[i:i + F.shape[0], :] for i in range(9))
TBL = {1: [(3, 0)], 2: [(0, 1)], 3: [(3, 1)], 4: [(1, 2)], 5: [(3, 0), (1, 2)], 6: [(0, 2)], 7: [(3, 2)], 8: [(3, 2)], 9: [(0, 2)], 10: [(0, 1), (2, 3)], 11: [(1, 2)], 12: [(3, 1)], 13: [(0, 1)], 14: [(3, 0)]}
def contour(F, x0, y0, t=0.5):
    a = F[:-1, :-1]; b = F[:-1, 1:]; c = F[1:, 1:]; d = F[1:, :-1]
    idx = (a > t) * 1 + (b > t) * 2 + (c > t) * 4 + (d > t) * 8; segs = []
    for r, cc in zip(*np.nonzero((idx > 0) & (idx < 15))):
        A, B, C, D = a[r, cc], b[r, cc], c[r, cc], d[r, cc]
        pts = {0: (cc + (t - A) / (B - A) if B != A else cc + .5, r), 1: (cc + 1, r + (t - B) / (C - B) if C != B else r + .5),
               2: (cc + (t - D) / (C - D) if C != D else cc + .5, r + 1), 3: (cc, r + (t - A) / (D - A) if D != A else r + .5)}
        for e1, e2 in TBL[int(idx[r, cc])]:
            p, q = pts[e1], pts[e2]
            segs.append([round(float(p[0]) + x0 - 200, 2), round(float(p[1]) + y0 - 200, 2), round(float(q[0]) + x0 - 200, 2), round(float(q[1]) + y0 - 200, 2)])
    return segs
def mask_contour(m):
    ys, xs = np.nonzero(m)
    y0, y1, x0, x1 = max(ys.min() - 6, 0), min(ys.max() + 7, N), max(xs.min() - 6, 0), min(xs.max() + 7, N)
    return contour(blur(m[y0:y1, x0:x1].astype(float)), x0, y0), (int(xs.min()) - 200, int(ys.min()) - 200, int(xs.max()) - 200, int(ys.max()) - 200)

regions = []
for n in regs:
    m = (out == rid[n]); s = RS.get(n, dict(pop=0, turk=0, tv=0, vil=0, s5=0, ps=0, top='', top5=[]))
    ys, xs = np.nonzero(m)
    g = GAME.get(n)
    regions.append(dict(n=n, pop=s['pop'], turk=s['turk'], tv=s['tv'], vil=s['vil'], s5=s['s5'], ps=s['ps'], top=s['top'], top5=s['top5'],
                        game=g[0] if g else None, gamepop=g[1] if g else None, ctrl=n in CTRL,
                        cx=round(float(xs.mean()) - 200, 1) if len(xs) else 0, cy=round(float(ys.mean()) - 200, 1) if len(ys) else 0,
                        seg=mask_contour(m)[0] if m.sum() >= 4 else []))
empire, ebox = mask_contour(np.isin(out, [rid[n] for n in CTRL]))

# ---------- history (one small entry per UTC date) ----------
def t2dt(s): return datetime.datetime.strptime(s, '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=datetime.timezone.utc)
def make_entry(rs, iso):
    st = region_stats(rs); apop = collections.defaultdict(int)
    for r in rs:
        if r['al'] and r['p'] != 'Natars': apop[r['al']] += r['pop']
    return dict(t=iso, r={rn: [s['s5'], s['ps'], s['top'] if s['top'] != ALLY else '', s['turk']] for rn, s in st.items() if s['turk'] > 0 or s['s5'] > 50},
                a=dict(apop), cv=[[r['x'], r['y'], r['uid'], r['pop']] for r in rs if r['al'] == ALLY])
hist = json.load(open(HISTOUT)) if os.path.exists(HISTOUT) else []
entry = make_entry(rows, NOW.strftime('%Y-%m-%dT%H:%M:%SZ'))
hist = [e for e in hist if e['t'][:10] != entry['t'][:10]] + [entry]
hist.sort(key=lambda e: e['t']); hist = hist[-60:]
json.dump(hist, open(HISTOUT, 'w'), ensure_ascii=False, separators=(',', ':'))
if SEED: print('seeded', entry['t']); sys.exit(0)

base = None
for e in hist[:-1]:                              # oldest entry not older than 7 days (growth window)
    if (NOW - t2dt(e['t'])).total_seconds() <= 7 * 24 * 3600: base = e; break
if base is None and len(hist) > 1: base = hist[-2]
vpop_old = {}; uown_old = collections.defaultdict(int); hours = 0
if base:
    hours = round((NOW - t2dt(base['t'])).total_seconds() / 3600)
    for x, y, uid, pop in base['cv']: vpop_old[(x, y)] = (uid, pop); uown_old[uid] += pop
uown = collections.defaultdict(int)
for r in rows:
    if r['al'] == ALLY: uown[r['uid']] += r['pop']

# ---------- villages ----------
alliances = [''] + sorted({r['al'] for r in rows if r['al']})
aidx = {a: i for i, a in enumerate(alliances)}
turk = []
for r in rows:
    if r['al'] != ALLY: continue
    o = vpop_old.get((r['x'], r['y']))
    turk.append([r['x'], r['y'], r['p'], r['vn'], r['pop'], r['t'], r['reg'], 1 if r['cap'] else 0, (r['pop'] - o[1]) if o and o[0] == r['uid'] else None, r['uid']])
tpl = collections.defaultdict(lambda: dict(v=0, pop=0, old=0, known=True))
for r in rows:
    if r['al'] != ALLY: continue
    p = tpl[r['p']]; p['v'] += 1; p['pop'] += r['pop']; p['uid'] = r['uid']
players = []
for name, p in tpl.items():
    old = uown_old.get(p['uid']) if base else None
    d = (uown[p['uid']] - old) if old is not None else None
    players.append(dict(n=name, v=p['v'], pop=p['pop'], d=d, stag=(d is not None and d <= 0 and hours >= 40)))
players.sort(key=lambda p: (p['d'] is None, p['d'] if p['d'] is not None else 0))

pn = {}; pnames = []
others = []
for r in rows:
    if r['al'] == ALLY or r['p'] == 'Natars': continue
    if r['uid'] not in pn: pn[r['uid']] = len(pnames); pnames.append(r['p'])
    others.append([r['x'], r['y'], aidx[r['al']], r['pop'], pn[r['uid']]])
natar = [[r['x'], r['y']] for r in rows if r['p'] == 'Natars']
# alliance table (public numbers: villages, pop, growth); nearest approach to our villages
tx = np.array([(r['x'], r['y']) for r in rows if r['al'] == ALLY]); 
atab = []
agg = collections.defaultdict(lambda: [0, 0, 0, 999.0])
for r in rows:
    if not r['al'] or r['p'] == 'Natars': continue
    a = agg[r['al']]; a[0] += 1; a[1] += r['pop']
    dx = np.minimum(abs(tx[:, 0] - r['x']), N - abs(tx[:, 0] - r['x'])); dy = np.minimum(abs(tx[:, 1] - r['y']), N - abs(tx[:, 1] - r['y']))
    a[3] = min(a[3], float(np.hypot(dx, dy).min()))
aold = base['a'] if base else {}
for al, a in agg.items():
    atab.append([aidx[al], a[0], a[1], (a[1] - aold[al]) if base and al in aold else None, round(a[3], 1)])
atab.sort(key=lambda a: -a[2])

data = dict(stamp=NOW.strftime('%d %b %Y, %H:%M UTC'), N=N, window=hours, game_at=GAME_AT,
            turk=turk, players=players, others=others, pnames=pnames, natar=natar, alliances=alliances, atab=atab,
            regions=regions, empire=empire, ebox=ebox, rle=rle)
json.dump(data, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print('wrote', OUT, len(turk), 'clan villages;', len(others), 'others; window', hours, 'h;', len(hist), 'history entries')
