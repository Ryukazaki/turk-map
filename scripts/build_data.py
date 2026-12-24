#!/usr/bin/env python3
"""Build public/data.json (the whole world: villages, regions, borders) + public/history.json for the clan map from the game's public map.sql.
Usage: python3 scripts/build_data.py map.sql public/data.json
Alliance specific numbers (region control, empire outline, members) are computed in the browser, so any alliance can be shown.
History (public/history.json, one entry per UTC date): alliance totals, top alliances per region, and the clan's own village pops (clan growth only; no per-player data for other alliances).
   python3 scripts/build_data.py --seed FILE.sql|csv 2026-12-18T14:00:00Z   adds a historic entry only.
Needs numpy."""
import sys, json, collections, datetime, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from snapshot import load_rows

SEED = sys.argv[1] == '--seed'
SRC, OUT = (sys.argv[2], None) if SEED else (sys.argv[1], sys.argv[2])
ALLY = 'SAD'   # the clan (since 24 Dec: SAD, TÜRK is merging into it): its own village pops are kept in the history for the growth view
FRIEND_PREFIX = 'TÜRK'   # alliances merging into the clan count as friendly
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HISTOUT = os.path.join(ROOT, 'public', 'history.json') if SEED else os.path.join(os.path.dirname(OUT), 'history.json')
NOW = datetime.datetime.strptime(sys.argv[3], '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=datetime.timezone.utc) if SEED else datetime.datetime.now(datetime.timezone.utc)
# What the game's own "Bölge Hakimiyeti" table showed (typed in by hand, 20 Dec 2026 ~15:20 UTC). Not in map.sql, so it does not refresh.
GAME = {'Burgundi': [68.68, 7750], 'Vandali': [62.79, 21299], 'Marcomanni': [56.59, 22723], 'Castra Regina': [53.80, 5969], 'Venedae': [52.89, 88206]}
GAME_AT = '20 Dec 2026, ~15:20 UTC'

rows = load_rows(SRC)

# ---------- region id lookup ----------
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
    m = (out == rid[n]); ys, xs = np.nonzero(m)
    regions.append(dict(n=n, cx=round(float(xs.mean()) - 200, 1) if len(xs) else 0, cy=round(float(ys.mean()) - 200, 1) if len(ys) else 0,
                        seg=mask_contour(m)[0] if m.sum() >= 4 else []))

# ---------- history (one entry per UTC date) ----------
def t2dt(s): return datetime.datetime.strptime(s, '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=datetime.timezone.utc)
def make_entry(rs, iso):
    reg = collections.defaultdict(lambda: collections.defaultdict(int)); apop = collections.defaultdict(int)
    for r in rs:
        if r['p'] == 'Natars': continue
        reg[r['reg']][r['al']] += r['pop']
        if r['al']: apop[r['al']] += r['pop']
    rp = {}
    for rn, d in reg.items():
        top = sorted(((a, p) for a, p in d.items() if a), key=lambda kv: -kv[1])[:8]
        rp[rn] = [sum(d.values()), [[a, p] for a, p in top]]
    return dict(t=iso, a=dict(apop), rp=rp, cv=[[r['x'], r['y'], r['uid'], r['pop']] for r in rs if r['al'] == ALLY])
hist = json.load(open(HISTOUT)) if os.path.exists(HISTOUT) else []
entry = make_entry(rows, NOW.strftime('%Y-%m-%dT%H:%M:%SZ'))
hist = [e for e in hist if e['t'][:10] != entry['t'][:10]] + [entry]
hist.sort(key=lambda e: e['t']); hist = hist[-60:]
json.dump(hist, open(HISTOUT, 'w'), ensure_ascii=False, separators=(',', ':'))
if SEED: print('seeded', entry['t']); sys.exit(0)

# ---------- world villages ----------
alliances = [''] + sorted({r['al'] for r in rows if r['al']})
aidx = {a: i for i, a in enumerate(alliances)}
ridx = {n: i for i, n in enumerate(regs)}
pn = {}; pl = []; pu = []; V = []
for r in rows:
    if r['p'] == 'Natars': continue
    if r['uid'] not in pn: pn[r['uid']] = len(pl); pl.append(r['p']); pu.append(r['uid'])
    V.append([r['x'], r['y'], pn[r['uid']], aidx[r['al']], r['pop'], r['t'], ridx[r['reg']], 1 if r['cap'] else 0, r['vn']])
natar = [[r['x'], r['y']] for r in rows if r['p'] == 'Natars']
game = {n: g for n, g in GAME.items()}
friends = [a for a in alliances if a == ALLY or a.startswith(FRIEND_PREFIX)]
data = dict(stamp=NOW.strftime('%d %b %Y, %H:%M UTC'), N=N, game_at=GAME_AT, clan=ALLY, friends=friends, game_for='TÜRK', game=game,
            alliances=alliances, pl=pl, pu=pu, v=V, natar=natar, regions=regions, rle=rle)
json.dump(data, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print('wrote', OUT, len(V), 'villages;', len(regions), 'regions;', len(hist), 'history entries')
