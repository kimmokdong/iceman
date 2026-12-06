# Goal
Enlarge chapter 1 「색을 잃어버린 겨울 숲」 and add paintable objects so that a class of 24 playing at human pace needs **about 5 minutes** (270–330 s) to finish it, instead of 30 s today. Children should each have several minutes of painting, spread over a forest that feels like a place.

# Context
- **Read `docs/game/codex-brief-scale-common.md` first** — shared rules, measuring stick, budgets, forbidden files, report format. You are the **chapter 1 worker**. Your room-server port is **5181**. Two other workers are enlarging chapters 2 and 3 at the same time in their own files.
- Your stage: `stage1.js` (`buildForest`) and `stage1map.js` (shared with server and bots). Today: round forest, walkable radius `RADIUS` 33.5 m, centre clearing r 10 with the giant tree spirit (finale object, `TREE`), ring path at r 19, four quadrant zones (A cabin SW, B frozen creek NW, C garden NE, D lantern lane SE), 90 things, 11,246 thing surface cells, paint grid `min [-52,-1,-52]`, `cells [208,30,208]`, backdrop pine rings at r 35.5–49, 6 sleeping ink puddles on the ring path (`PUDDLES`, each bursts into 2 bonus drops; bonus drop slots allow at most 12 puddles), `DROP_RATE` 1.5 drops per player.
- Baseline with the measuring stick (old stage, 24 human bots): chapter 1 `clearAt` **30.5 s** (`guide80` 22.2, `finaleAt` 26.1). So the chapter needs roughly ten times the work. Work is roughly proportional to the summed surface cells of things, plus walking. First guess to start tuning from: walkable radius about 50–54 m, 420–520 things, 55,000–70,000 thing cells. Tune with real runs.
- Things that must keep working in chapter 1: the tutorial (first step sends the player from the spawn `[0, 7]` to the first lantern spirit on the lantern lane, visible from the clearing), the 90 % finale where everyone gathers at the big tree, the prologue's last shots which are filmed in this forest (cameras around `[-2,30,44]`, `[0.5,5.2,13.5]`, `[-1.6,2.4,4.5]` looking at about `[-5..-11, 1, 2..4]`), and the chapter-end cutscene `ch1end` (cameras `[0,26,34]`, `[34,20,12]`, `[11,8,-15]`, `[-9,9,-15]`, `[-34,20,12]`, then the overview `[0,58,62]` → `[0,0,0]`, which equals `stage.view`). You may not edit `cutscenes.js`; if the overview key should move back to show the bigger forest, change `stage.view` in `stage1.js` and write the matching cutscene change in your report.
- **Every existing thing keeps its place**: all 90 entries of the old `things` list (read them from the current `public/chapters/ch1.bake.bin` before you change anything, save a copy as JSON in your evidence folder) must still be present in the new list at the same x, z, r, h (±0.01). Easiest way: leave the existing placement code and its random-number order untouched and append the new placement after it (before the backdrop loop, whose positions may change).

# Files to touch
- `stage1.js` — outer band of land, new paths, new sub-areas and prop kinds, denser fill, backdrop/sky/`view`/`min`/`cells` moved outward, a commented constant block with the counts that drive the amount of work.
- `stage1map.js` — `RADIUS`, new path/area constants needed by `inside` / `spot` / `zoneAt`, optional extra puddles (≤ 12 in total), `DROP_RATE` if drops become too sparse on the larger map.
- `public/chapters/ch1.bake.bin` — re-baked with `node tools/bake.mjs 1`.
- New: `docs/game/scale-ch1-report.md`, `docs/game/evidence/scale-ch1/*`, temporary `tools/_s1_*.mjs`.

# Done criteria
- AC-01 (length): two consecutive runs of `node tools/bots.mjs --url ws://127.0.0.1:5181/ws --per 24 --human --only 1 --secs 900` both give chapter 1 `clearAt` between **270 and 330**; `auto` is not true (the class reaches the finale by painting, not by the 30 s auto-fill); `same` is true. Report both JSON chapter entries plus `shots`, `pickups`, `gifts`, `crowdMax`, `crowdBotSecs / botSecs`.
- AC-02 (paint supply): `gifts` (starvation gifts) ≤ 15 % of `pickups` in those runs — children must not stand around waiting for paint on the bigger map.
- AC-03 (old layout kept): all 90 old things present at the same place (script comparing old JSON with the new bake); spawn, `TREE`, `FACE`, the ring path and the lantern lane unchanged.
- AC-04 (reachable): script over a 0.5 m walk grid (`inside` minus collider circles from the bake's obstacles, player radius 0.4): the area reachable from the spawn is ≥ 97 % of all walkable cells, every thing has a reachable cell within r + 6 m, and 5,000 samples of `spot()` are all inside and outside every collider (+0.6 m).
- AC-05 (placement quality): no two colliders closer than 1.2 m edge to edge (except the pairs that were already closer before), nothing on the ring paths, lanes, clearing or creek. Top-down screenshot of the whole forest and at least 6 eye-level screenshots (spawn view, each new sub-area, the outer edge looking outward) that you looked at: no props intersecting, floating or buried, no bare edge of the world.
- AC-06 (variety): ≥ 4 new sub-areas and ≥ 6 new prop kinds as defined in the common rules; list them with counts.
- AC-07 (budgets): triangles ≤ 650,000 and draw calls ≤ 31 from the spawn view at 1366×768; grid ≤ 3,300,000 cells; bake file ≤ 800 KB; load time ≤ 2× before (before ≈ 1.7 s cold on this machine — measure before you change anything). Field-width check stated.
- AC-08 (regression): `stage.html?prologue=0` at 1366×768 and 1024×768 loads with 0 page errors and the tutorial's first step can be completed with the hooks (walk to the lantern spirit); `stage.html` (with prologue) reaches chapter 1 play with 0 page errors and the last three prologue shots do not have the camera inside a new object (3 screenshots); `lab.paint.complete(1)` then the `ch1end` cutscene plays to its end with no camera inside geometry at the six keys (screenshots at 3 of them); `npm run build` passes; `npm run paintcheck` runs and prints `"lateSame":true` (report the two new digests — they are expected to change).

# Do NOT touch
- Everything listed under "Never" in the common file; chapter 2 and 3 files (`stage2*.js`, `stage3*.js`, `ch2.bake.bin`, `ch3.bake.bin`, `bossfight.js`, `village-night.js`).
- Paint rules, ammo rules, bot behaviour, chapter flow thresholds, existing Korean strings.
- Never permanently delete files. Use powershell -NoProfile -File "$HOME\.claude\trash.ps1" <path>.
- If the trash helper is missing or fails, stop deletion and report it.

# How to self-check
- Before any edit: save the old things list and measure load time / triangles / draw calls for chapter 1.
- Loop: edit → `node tools/bake.mjs 1` → restart your server on 5181 → run the measuring stick → adjust the counts in the constant block. Keep a tuning log.
- Then the scripts for AC-03…AC-05, AC-07, AC-08 with Playwright (`tools/_s1_*.mjs`), `npm run build`, `npm run paintcheck`.
- Write the report (Korean) as described in the common file, stop your room server (only your PID), and recycle your temporary scripts. Do not claim browser checks you did not execute.
