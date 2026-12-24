# TÜRK clan map (Travian BFB)
Static site in `public/`. `data.json` holds the whole world; the alliance picker (default SAD, the clan since 24 Dec) computes region control, the empire outline, members and the head-to-head view in the browser. A GitHub Action (06:30 UTC daily) downloads the game's public `map.sql`, appends a small entry to `public/history.json` (alliance totals, top alliances per region, clan village sizes; used for growth and charts) and rebuilds `public/data.json` with `scripts/build_data.py`. The commit triggers a Vercel redeploy.
Vercel settings: Framework "Other", no build command, Output Directory `public`.

## Region control
In the game, an alliance dominates a region with more than 50%. The game's own formula is unknown; the closest match found is TÜRK population divided by the combined population of the five strongest alliances in that region ("Top-5"). It tracks the in-game table within 0.5-5 points. The in-game table values (typed in by hand in `scripts/build_data.py`, `GAME`) are shown next to it and do not refresh automatically.

## Not included
- Free 15c / 9c spots and oases: `map.sql` has no tile types, so they cannot be derived from public data.
- Per-player growth/AFK data for other alliances (only clan players and alliance totals are shown).
