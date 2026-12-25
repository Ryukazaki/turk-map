# TÜRK clan map (Travian BFB)
Static site in `public/`. `data.json` holds the whole world; the alliance picker (default SAD, the clan since 24 Dec) computes region control, the empire outline, members and the head-to-head view in the browser. A GitHub Action (06:30 UTC daily) downloads the game's public `map.sql`, appends a small entry to `public/history.json` (alliance totals, top alliances per region, clan village sizes; used for growth and charts) and rebuilds `public/data.json` with `scripts/build_data.py`. The commit triggers a Vercel redeploy.
Vercel settings: Framework "Other", no build command, Output Directory `public`.

## Region control
In the game, an alliance dominates a region with more than 50%. The game's own formula is unknown; the closest match found is TÜRK population divided by the combined population of the five strongest alliances in that region ("Top-5"). It tracks the in-game table within 0.5-5 points. The in-game table values (typed in by hand in `scripts/build_data.py`, `GAME`) are shown next to it and do not refresh automatically.

## Not included
- Free 15c / 9c spots and oases: `map.sql` has no tile types, so they cannot be derived from public data.
- Per-player growth/AFK data for other alliances (only clan players and alliance totals are shown).

## Confederation score tab (Score / Skor)
Tab "Score" (direct link `/#score`) shows J0ker's SAD confederation rule: score = (pop × factor + attack + defence) / 2, top 50. Factor 1 this week, 1.5 next week (selectable).
- `data/points.csv`: one row per in-game profile read (t, uid, name, alliance, pop, attack, defence). Attack and defence points are not in `map.sql`, so they are typed in every 1-2 days. Only append rows; the git history of this file is the public change log.
- `scripts/build_score.py map.sql` (run by the daily Action) adds the day's pop to `public/score_pop.json`, lists SAD/TÜRK players nobody has read yet, and writes `public/score.json`.
- The page shows rank change, gap to the cutoff (as score and as +pop or +attack/defence), pop trend projection to the review date, and the last read date per player.

## Treasury tab (Treasury / Hazine)
Tab "Treasury" (direct link `/#treasury`): what each helper sends so a player at Treasury level 10-19 reaches level 20. Static data in `public/treasury.js` (standard Treasury costs L11-L20); helper count, trip capacity and trips per helper are editable. No build step.
