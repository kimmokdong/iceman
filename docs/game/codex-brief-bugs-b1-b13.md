# Goal
Fix the 13 confirmed in-game bugs B1–B13 of "우리가 되찾은 크리스마스" so that students on tablets/Chromebooks/PCs play without the broken moments listed in the quality review. No new features, no restyling.

# Context
- Project root: `C:\Users\hyunseung\Desktop\iceman-main` (not a git repo). Three.js 0.180 + vanilla JS ES modules + Vite 6; room server on Node `ws`. Scripts: `npm run dev` (Vite 5178), `npm run server` (room server 5179), `npm run build`, `npm run paintcheck`, `npm run bots`.
- **The bug list is the table in section 1 of `docs/game/quality-review.md`** (rows B1…B13: problem, file:line pointer, suggested fix, all in Korean). Read it first. Line numbers are from earlier today and may have shifted by a few lines; find the code by meaning. The suggested fix is a hint — choose the smallest correct fix.
- A Vite dev server is already running at http://localhost:5178 — use it; do not start/stop/restart it. No room server is running: if you need one (B9 room behaviour, B11), start your own with `npm run server` only if port 5179 is free, remember its PID and stop only that PID. Never kill node processes broadly. Never touch port 5190.
- **Another worker is creating new files `cuts.html`, `cuts.js` and editing `vite.config.js` at the same time. Do not create, edit or delete those three files.** That worker does not touch any file you need.
- Test hooks: `window.lab` (`lab.paint` with `aim, look, fire, state, give, complete(frac), soloBoss, hud`, `lab.go(x,z,yaw)`, `lab.pos()`, `lab.world`, `lab.cut`, `lab.chapter(n)`, `lab.countdown()`); URLs `stage.html` (prologue→ch1), `?prologue=0`, `?ch=2|3`, `?scene=return`, `?scene=ending&cls=…`. Playwright: `import { chromium } from "playwright-core"` resolves only from scripts under `tools/`; launch `chromium.launch({ channel: "msedge", headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] })`; touch emulation via `browser.newContext({ hasTouch: true, viewport: … })`.
- Work changed today that must be preserved (do not revert or restyle): HUD/caption re-skin (`style.css`, `hud.js`, `cutplayer.js`, `cutscenes.js`, `spirits.js`, fonts `--story`/`--talk`, painted assets in `public/assets/ui/talk/`), teacher spectator camera (`freecam.js`, watch mode in `stage.js`/`online.js`/`server/*.mjs`), student fullscreen chip (`entry.js`, `.fullChip` in `style.css`), `--stay` option in `tools/bots.mjs`.
- Project rules: every user-visible string and every code comment is Korean (short, plain sentences). No commits. `server/secret.json` must not be changed, printed or copied. New UI must not use plain CSS boxes or emoji (B10's rainbow bottle: reuse `public/assets/ui/icon-bottle.png` with a CSS hue/gradient treatment or an existing asset plus the exact label 「무지개」 in the existing pill style; do not draw new shapes).
- Determinism: the paint simulation must stay identical. `npm run paintcheck` must still print digests `c6d44806` and `861dfa91` and `"lateSame":true`. `paintcore.js` rules and `public/chapters/ch*.bake.bin` must not change.
- B9 touches `mobsim.js` / `flow.js`, which the server and `tools/bots.mjs` also import: solo, room server and bots must agree after your change. Prefer the gentlest rule: when every manhole is closed, remaining ink monsters stop stealing colour and fade away after 20 s (or are purified automatically), so a chapter can always reach 100%.

# Files to touch
- `stage.js`, `input.js`, `paintgame.js`, `hud.js`, `guide.js`, `tutorial.js`, `stage2.js`, `cutscenes.js`, `mobsim.js`, `flow.js`, `style.css` — only what each bug needs. `server/*.mjs` and `tools/bots.mjs` only if B9 requires it.
- `docs/game/quality-review.md` — in rows B1…B13 only, prefix the problem cell with `**고침(2026-12-05)** · ` for each bug you fixed (leave unfixed ones untouched and explain in the report).
- New: `docs/game/bugfix-report.md` (Korean), screenshots under `docs/game/evidence/bugfix/` (JPEG, at most 12), temp scripts `tools/_bug_*.mjs`.

# Done criteria
- AC-B1: With touch emulation in `?ch=3`, after the boss intro ends (`lab.paint.soloBoss()`), dragging to aim and pressing the paint button shoots (ammo decreases / orb takes a hit).
- AC-B2: At a chapter change the book page visibly turns over ~1.8 s (the element's transform changes across intermediate frames; not a single-frame swap). Captured in 3 frames.
- AC-B3: While the book cover/page is still on screen after a chapter loads, the HUD stays in its cutscene state, movement and clicks are ignored and the camera does not jump; the 5 s goal banner starts only after the book is gone.
- AC-B4: In `?scene=ending`, between 16.2 s and 17.0 s the photo does not rotate sideways (camera pose constant or a hard cut; still image opaque until 17 s).
- AC-B5: In night scenes (`?scene=return`, lighting, festival, group photo) no black-cloud palace remains in the background; day chapters 1–3 are unchanged.
- AC-B6: During the boss fight no 「…에 아직 색이 없어요」 guide line or guide arrow appears.
- AC-B7: Opening the settings panel while the fire button is held stops firing: ammo does not decrease while it is open, and firing does not resume by itself when it closes.
- AC-B8: A missed tutorial bubble reappears after about 12 s (not 30 s).
- AC-B9: Chapter 2 can always be completed: after all manholes are closed, leftover monsters cannot keep progress below 100% (show progress reaching 100% in solo within a bounded time, and that server and bots still agree — `node tools/bots.mjs --rooms 1 --per 8 --to 2` passes its own checks).
- AC-B10: During rainbow magic (boss stage 3) the bottle shows a rainbow look and the label 「무지개」 instead of the normal count look.
- AC-B11: Frozen while playing alone shows a line that does not mention a friend (e.g. 「곧 풀려요. 조금만 기다려요」); in a room with others the original 「친구가 물감을 쏴 주면 풀려요」 stays.
- AC-B12: Shooting the ground or a covered/blocked orb gives no hit signal (only a small splash for the ground) — hit feedback fires only when the shot has an effect. State clearly in the report whether ammo is still spent on a miss (keep the existing rule unless it is part of the bug in the review table).
- AC-B13: Standing against a tree and turning does not put the camera inside the branches (camera distance shortens when something is between the shoulder and the camera); open-field camera distance is unchanged.
- AC-REG: `npm run build` passes; `npm run paintcheck` prints `c6d44806`, `861dfa91`, `"lateSame":true`; `stage.html?prologue=0` plays normally (walk, shoot, HUD) with 0 page errors at 1366×768 and 1024×768; `stage.html?watch=1&prologue=0` still shows the free camera; `play.html` entry still works if you started a room server.

# Do NOT touch
- `cuts.html`, `cuts.js`, `vite.config.js` (another worker), `paintcore.js`, `public/chapters/**`, `public/assets/**`, `server/secret.json`, `package.json`, `node_modules`, `trailer/**`, `tools/trailer-*.mjs`, `entry.js`, `freecam.js`.
- The look of HUD, captions, fonts; cutscene texts and timings other than the B4 keys; rows T1–T8 and other sections of `quality-review.md`; any other file under `docs/**` except the new report/evidence.
- Servers and processes you did not start; port 5190; the Vite server on 5178.
- Never permanently delete files. Use powershell -NoProfile -File "$HOME\.claude\trash.ps1" <path>.
- If the trash helper is missing or fails, stop deletion and report it.

# How to self-check
- For each bug write the observation before and after where feasible, using Playwright scripts `tools/_bug_*.mjs` against http://localhost:5178; then `npm run build` and `npm run paintcheck`.
- Write `docs/game/bugfix-report.md` in Korean: a table B1…B13 with what was wrong (one line), what you changed (file and function), how you checked it and the measured result, and PASS / FAIL / NOT CHECKED. List anything you could not verify. Do not claim browser checks you did not execute.
- Send every `tools/_bug_*.mjs` to the recycle bin when finished. Keep the change focused.
