#!/usr/bin/env python3
"""Build public/score.json (confederation score table with history) for the SAD clan site.
Usage: python3 scripts/build_score.py [map.sql]
Inputs:
  data/points.csv   one row per profile read: t(UTC ISO),uid,name,alliance,pop,attack,defence. Append new reads at the bottom, never edit old rows
                    (the git history of this file is the public change log). Attack and defence points are not in map.sql, so they are typed in from the in-game profiles.
  map.sql (optional) daily pop per player. Appends one entry per UTC date to public/score_pop.json and lists confederation members that nobody has read yet.
Score rule (J0ker, 25 Dec 2026): (pop x factor + attack + defence) / 2, top 50 of the confederation (SAD + TÜRK players), review 31 Dec."""
import sys, os, csv, json, datetime, collections
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
POINTS = os.path.join(ROOT, 'data', 'points.csv')
POPH = os.path.join(ROOT, 'public', 'score_pop.json')
OUT = os.path.join(ROOT, 'public', 'score.json')
CONFED = ('SAD', 'TÜRK')          # alliance names (prefix match) that count as the confederation
MAP_HOUR = 'T04:51:00Z'            # the game refreshes the pop shown in map.sql about 04:51 UTC; used as the data time of a day's snapshot

reads = []
for r in csv.DictReader(open(POINTS, encoding='utf-8')):
    reads.append(dict(t=r['t'], uid=int(r['uid']), name=r['name'], al=r['alliance'], pop=int(r['pop'] or 0), a=int(r['attack'] or 0), d=int(r['defence'] or 0)))
roster = {r['uid'] for r in reads}

pophist = json.load(open(POPH, encoding='utf-8')) if os.path.exists(POPH) else []
cur = {}      # uid -> (name, alliance, pop) from today's map
unread = []
if len(sys.argv) > 1:
    from snapshot import load_rows
    rows = load_rows(sys.argv[1])
    pop = collections.Counter(); info = {}
    for r in rows:
        pop[r['uid']] += r['pop']; info[r['uid']] = (r['p'], r['al'])
    today = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%d')
    entry = dict(t=today + MAP_HOUR, pop={str(u): pop[u] for u in sorted(roster) if u in pop})
    pophist = [e for e in pophist if e['t'][:10] != today] + [entry]
    pophist.sort(key=lambda e: e['t'])
    json.dump(pophist, open(POPH, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    for u, (n, a) in info.items():
        cur[u] = (n, a, pop[u])
        if u not in roster and any(a.startswith(c) for c in CONFED) and u > 1:
            unread.append([n, a, pop[u]])
    unread.sort(key=lambda x: -x[2])

players = {}
events = collections.defaultdict(list)   # uid -> [(t, kind, pop, a, d)]
for r in reads:
    events[r['uid']].append((r['t'], 'read', r['pop'], r['a'], r['d']))
    p = players.setdefault(r['uid'], {})
    p.update(name=r['name'], al=r['al'])
for e in pophist:
    for u, v in e['pop'].items(): events[int(u)].append((e['t'], 'map', v, None, None))
for u, (n, a, pop) in cur.items():
    if u in players: players[u].update(name=n, al=a)

out = []
for u, p in players.items():
    ev = sorted(events[u], key=lambda x: x[0])
    ser = []; a = d = None; pop = 0
    for t, k, pp, aa, dd in ev:
        pop = pp
        if k == 'read': a, d = aa, dd
        ser.append([t[:16] + 'Z', pop, a, d])
    last_read = max(r['t'] for r in reads if r['uid'] == u)
    out.append(dict(uid=u, name=p['name'], al=p['al'], last_read=last_read[:16] + 'Z', s=ser))
out.sort(key=lambda x: x['name'].lower())
doc = dict(built=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), confed=list(CONFED), cutoff=50,
           factors=dict(now=1.0, next=1.5), review='2026-12-31T12:00Z', players=out, unread=unread[:400], unread_n=len(unread))
json.dump(doc, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('players', len(out), 'unread', len(unread), 'pop snapshots', len(pophist))
