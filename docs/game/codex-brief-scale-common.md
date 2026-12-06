# Stage enlargement — rules shared by the three chapter workers

Three workers run at the same time, one per chapter (1 forest, 2 village, 3 palace). Each worker reads this file first, then its own brief `docs/game/codex-brief-scale-ch<N>.md`. This file is read-only.

## Update from the maker (2026-12-05, after the workers started)
"5 minutes" is a rough target, not a precise one. Any chapter length between **about 4 and 6.5 minutes (240–390 s)** in the measuring runs is accepted — this overrides the 270–330 s window in the chapter briefs (chapter 3: `purifyAt` 240–390, `bossAt` 130–240). Once you are inside that window, stop tuning and spend the remaining effort on placement quality and the other checks.

## Why
The maker decided (2026-12-05): the game is balanced for **a class of 24**. At "human pace" each chapter must last **about 5 minutes** (3 chapters ≈ 15 min of bot play ≈ a 40-minute lesson for real primary-school children). Today 24 human-pace bots finish a chapter in well under a minute, so a child paints for a few seconds and then watches. The maker's chosen levers are **more paintable objects and a larger stage** — not slower brushes, not harder rules.

## Project facts
- Root `C:\Users\hyunseung\Desktop\iceman-main` (not a git repo; nothing can be reverted with git — work carefully). Three.js 0.180 + vanilla JS ES modules + Vite 6; room server on Node `ws`.
- A stage is built by `stage<N>.js` (`buildForest` / `buildVillage` / `buildPalace`): props are made of merged primitives via `part(...)`; each paintable object is registered with `thing(x, z, radius, height, hard, body)` → `things` `[x, z, r, h, zone]`; colliders go to `obstacles`. Placement helpers `room()` / `free()` keep paths clear and objects apart. `stage<N>map.js` holds everything the **server and bots share** (walkable `inside`, `spawn`, zones, `spot()` for paint drops, `DROP_RATE`, puddles / manholes / seals / springs). The object returned as `stage` carries `min`, `cells` (paint grid, 0.5 m cells), `view`, `things`, `backdrop`.
- The paint grid of a chapter is baked from the real scene: with the Vite dev server up, `node tools/bake.mjs <N>` writes `public/chapters/ch<N>.bake.bin`. Server, browser and bots all read this file, so **after every layout change re-bake, then restart your own room server** (it loads bake files at start).
- Paint rules live in `paintcore.js` (brush reach 1.7 m, object done at 70 %), chapter flow in `flow.js` (80 % guide, 90 % big-tree finale in ch 1, 95 % light pillars, auto-fill 30 s after 95 %), ammo rules in `protocol.js` `LIMITS` (start 15, carry 30, drop +4, 0.2 s cooldown) and `server/room.mjs` (drops = players × `DROP_RATE`, at most `MAX_DROPS` 45, respawn 6 s).
- Player walk speed 3 m/s (run 5). Position messages are cm in int16 (±327 m).

## Servers and ports (strict)
- Vite dev server is already running at http://localhost:5178. Use it. Never stop or restart it. While another worker is mid-edit the page may fail to load once — retry before concluding anything.
- Start **your own** room server on **your own port** (given in your chapter brief): PowerShell `$env:PORT=<port>; node --max-old-space-size=128 server/index.mjs` (or bash `PORT=<port> node --max-old-space-size=128 server/index.mjs`). Remember its PID and stop only that PID. Never kill node processes broadly. Never use ports 5179 or 5190.

## The measuring stick (do not change it)
`node tools/bots.mjs --url ws://127.0.0.1:<port>/ws --per 24 --human --only <N> --secs 900`
- `--human`: a bot walks 3 m/s, stands ~3 m from an object, fires one shot per 0.5–1 s within 15 m, misses 30 % onto a neighbour, looks around 1.5–3 s between objects, prefers objects within 30 m, fetches paint drops when empty.
- `--only <N>`: skips the prologue and fills the earlier chapters, so only chapter N is played. The JSON printed at the end has `rooms[0].chapters` — the last entry is chapter N: `clearAt` (seconds from chapter start to 100 %), `finaleAt`, `guide80`, `guide95`, `auto`, `same` (bot replay digest equals server digest), and for chapter 3 `bossAt`, `bossSecs`, `purifyAt`, `seals`. Top level per room: `shots`, `pickups`, `gifts` (starvation gifts), `rejects`, `crowdMax`, `crowdBotSecs`, `botSecs`. `report.ok` is false in `--only` runs by design; ignore it.
- One run takes the chapter's play time plus ~20 s. Budget 4–8 tuning runs.
- Baseline today (old stages, 24 human bots): see your chapter brief.

## Design rules for the enlargement
1. **Keep the existing inner layout where it is**: spawn point, centre, the fixed landmarks and spirits, the four zones and the cutscene framing all stay at their current coordinates. Grow **outward** (a new outer band of walkable land with its own paths) and **fill** the existing area more densely. Zone index stays 0–3 by quadrant plus 4 for the centre, so the progress strip, teacher screen and seals keep working.
2. **No copy-paste carpet.** The new land must read as places, not as a scatter: per chapter at least 4 new named sub-areas (two short Korean words each, used only in code comments) with their own prop sets, and at least 6 new prop kinds built from the existing primitives (`shape as g` in `art.js`), the existing palette families of that chapter and the same snow-capped storybook look. Existing prop kinds may be reused in larger numbers. No new GLB/texture assets; houses may reuse `loadHomes` models.
3. Mix sizes: many small (1–2 shots), some medium, a few large set pieces (20+ shots) per sub-area so that groups of children gather. Existing spacing logic stays: edge-to-edge gap ≥ 1.2 m between colliders, paths and plazas stay clear, nothing on water/paths unless it is meant to be (bridges).
4. Everything reachable: from the spawn a player can walk to within shooting distance of every object; no pockets closed by colliders; paint drops (`spot()`) never land inside a collider or outside `inside`.
5. Put the numbers that drive the amount of work (object counts per kind/sub-area) in **one clearly commented constant block at the top of `stage<N>.js`**, so the length of the chapter can be tuned later by editing numbers only.
6. Backdrop layers, far background, sky dome and the `stage.view` overview camera move outward with the map so the edge of the world still looks finished from everywhere, including from the chapter-end cutscene cameras.
7. All code comments and user-visible strings are Korean, short plain sentences. No emoji.

## Budgets (hard)
- Triangles ≤ 600,000 and draw calls ≤ (before + 6) at 1366×768 from the spawn view (`lab.renderer.info.render` after 8 s). Before: ch1 225,554 tri / 25 calls; ch2 247,568 / 27; ch3 184,990 / 38.
- Paint grid ≤ 3,300,000 cells (`cells[0]*cells[1]*cells[2]`); bake file ≤ 800 KB.
- Chapter load in the browser (`stage.html?ch=<N>&prologue=0` until `window.lab.paint` exists) ≤ 2× before on this machine.
- Do not assume limits — read `protocol.js`, `server/room.mjs`, `paintcore.js` (`packBake`/`parseBake`, snapshot packing) and confirm that the new counts of things, cells, drops, manholes etc. do not overflow any 8-/16-bit field. State what you checked.

## Never
- Do not edit: `paintcore.js`, `flow.js`, `protocol.js`, `mobsim.js`, `server/**`, `tools/bots.mjs`, `tools/bake.mjs`, `stage.js`, `paintgame.js`, `cutscenes.js`, `cutplayer.js`, `hud.js`, `style.css`, `entry.js`, `vite.config.js`, `package.json`, the other chapters' `stage*.js` / `stage*map.js` / bake files, `trailer/**`, `docs/**` other than your own report and evidence folder. If one of these needs a change for your chapter (for example a cutscene camera key that now sits inside a tree, or `MAX_DROPS`), **do not make it — describe the exact change in your report** under "공유 파일에 필요한 변경".
- `server/secret.json`: never create, change, print or copy.
- Never permanently delete files. Use `powershell -NoProfile -File "$HOME\.claude\trash.ps1" <path>`. If the helper is missing or fails, stop deleting and report it.
- No commits. No new dependencies.

## Tools you may write
Temporary scripts under `tools/` named `_s<N>_*.mjs` (Playwright resolves only from `tools/`: `import { chromium } from "playwright-core"`; launch `chromium.launch({ channel: "msedge", headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] })`; wait for `window.lab?.paint`). Useful hooks: `lab.go(x, z, yaw)`, `lab.pos()`, `lab.world` (obstacles, stage), `lab.paint.state()`, `lab.paint.complete(frac)`, `lab.renderer.info`, `lab.camera`, `lab.cut`. Send every temporary script to the recycle bin when finished.

## Report
Write `docs/game/scale-ch<N>-report.md` in Korean: what was added (sub-areas, prop kinds, counts before → after, map size before → after), the tuning log (each run: object count, thing cells, time), the final two measurement runs, the AC table with PASS / FAIL / NOT CHECKED and measured evidence, "공유 파일에 필요한 변경", and what you could not verify. Screenshots (JPEG, at most 12) under `docs/game/evidence/scale-ch<N>/`. Do not claim checks you did not execute.
