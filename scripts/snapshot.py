"""Helpers: read map.sql / csv dumps into rows, save and load compact daily snapshots."""
import re, csv, gzip, json, os, glob

PAT = re.compile(r"VALUES \((\d+),(-?\d+),(-?\d+),(\d+),(\d+),'((?:[^']|'')*)',(\d+),'((?:[^']|'')*)',(\d+),'((?:[^']|'')*)',(\d+),'((?:[^']|'')*)',(TRUE|FALSE)")

def load_rows(path):
    rows = []
    if path.endswith('.csv'):
        for r in csv.DictReader(open(path, encoding='utf-8')):
            rows.append(dict(x=int(r['x']), y=int(r['y']), t=int(r['tribe']), vn=r['village'], uid=int(r['uid']), p=r['player'],
                             aid=int(r['aid']), al=r['alliance'], pop=int(r['pop']), reg=r['region'], cap=False))
    else:
        for l in open(path, encoding='utf-8'):
            m = PAT.search(l)
            if not m: continue
            g = m.groups()
            rows.append(dict(x=int(g[1]), y=int(g[2]), t=int(g[3]), vn=g[5].replace("''", "'"), uid=int(g[6]), p=g[7].replace("''", "'"),
                             aid=int(g[8]), al=g[9], pop=int(g[10]), reg=g[11], cap=g[12] == 'TRUE'))
    if len(rows) < 1000: raise SystemExit('parse failed: %d rows from %s' % (len(rows), path))
    return rows

def save_snapshot(rows, iso, dirpath):
    """iso like 2026-12-20T14:49:00Z. One file per UTC date (a later run the same day replaces it)."""
    os.makedirs(dirpath, exist_ok=True)
    als = sorted({r['al'] for r in rows}); rgs = sorted({r['reg'] for r in rows})
    ai = {a: i for i, a in enumerate(als)}; ri = {a: i for i, a in enumerate(rgs)}
    v = [[r['x'], r['y'], r['uid'], r['pop'], ai[r['al']], ri[r['reg']], r['p']] for r in rows]
    doc = dict(t=iso, al=als, rg=rgs, v=v)
    with gzip.open(os.path.join(dirpath, iso[:10] + '.json.gz'), 'wt', encoding='utf-8', compresslevel=9) as f:
        json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))

def load_snapshots(dirpath):
    out = []
    for p in sorted(glob.glob(os.path.join(dirpath, '*.json.gz'))):
        d = json.load(gzip.open(p, 'rt', encoding='utf-8'))
        rows = [dict(x=a[0], y=a[1], uid=a[2], pop=a[3], al=d['al'][a[4]], reg=d['rg'][a[5]], p=a[6]) for a in d['v']]
        out.append((d['t'], rows))
    return out
