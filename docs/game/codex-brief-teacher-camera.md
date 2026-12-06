# Goal
Add a **teacher spectator view with a free-flying camera** to "우리가 되찾은 크리스마스". The teacher opens it on the PC connected to the classroom TV, flies around the current chapter while the ~30 students play, and the class watches that picture. The same view is used to film trailer shots of many snowmen painting together. The spectator is not a player: no snowman, no paint, not counted.

# Context
- Project root: `C:\Users\hyunseung\Desktop\iceman-main` (not a git repo). Three.js 0.180 + vanilla JS ES modules + Vite 6; room server on Node `ws`. Package manager npm. Scripts: `npm run dev` (Vite, port 5178), `npm run server` (room server, `PORT` default 5179), `npm run build`, `npm run paintcheck`, `npm run bots`.
- A Vite dev server is **already running at http://localhost:5178** — use it, do not start/stop/restart it. In dev the client connects to `ws://<host>:5179/ws` (`net.js` `serverUrl()`). No room server is running now: start your own with `npm run server` only if port 5179 is free, remember its PID, and stop **only that PID** when you finish. Never kill node processes broadly. Port 5190 belongs to someone else: never touch it.
- Pages: `stage.html` → `stage.js` (solo play; `?prologue=0`, `?ch=2|3`, `?scene=return`, `?scene=ending&cls=…`), `play.html` → `entry.js` → `stage.js` `start()` (students join a room), `teacher.html` → `teacher.js` (teacher dashboard: create room, start, pause, next chapter …; it re-attaches with `{ t: "teacher", code, token }` from a saved session).
- Server: `server/index.mjs` (message switch: `create`, `teacher`, `join`, `pick`, `shot`, `snow`, `resync`, …), `server/room.mjs` (`attachTeacher`, `sendTeacher` only sends a dashboard summary — the teacher socket does not receive world state today). Client room code: `online.js` (`onlineRoom`), `protocol.js`, `net.js`. Camera and input: `stage.js` (camera follow around line 490, `window.lab` hooks around line 507), `input.js`, `paintgame.js`, `hud.js`, `cutplayer.js`.
- Test helpers: `tools/bots.mjs` (see its header: `--rooms`, `--per`, `--secs`, `--spare N`, `--join`, `--to`, `--pass`), Playwright via `import { chromium } from "playwright-core"` — resolves **only** from scripts under `tools/`. Launch `chromium.launch({ channel: "msedge", headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] })`; wait for `window.lab?.paint`.
- Existing work to preserve (changed today, do not revert or restyle): the HUD/caption re-skin in `style.css`, `hud.js`, `cutplayer.js`, `cutscenes.js`, `spirits.js` (paper tag, speech bubbles from `public/assets/ui/talk/*.png`, fonts `--story` / `--talk`). New UI must reuse those: small labels use `talk/chip.png` exactly like `#progressStrip span` does, text in `var(--talk)`; no plain CSS boxes, no emoji.
- Project rules: every user-visible string and every code comment is **Korean** (short, plain sentences). No commits. `server/secret.json` (teacher password hash) must not be changed, printed or copied. Phone-sized screens are out of scope; the teacher uses a keyboard and mouse.
- Determinism: the paint simulation must be unchanged. `npm run paintcheck` must still print hashes `c6d44806` and `861dfa91` and `lateSame true`.

## Required behaviour
1. **How it opens**
   - Room: the teacher dashboard gets one new control, text 「교실 화면 열기」, that opens the spectator view in a new tab for the room it manages. The teacher token must not be put in the URL; reuse the dashboard's saved session (or pass it another same-origin way). If there is no valid session the view shows 「선생님 화면에서 방을 먼저 열어 주세요」 and does nothing else.
   - Solo (no server): `stage.html?watch=1` (combinable with `prologue=0`, `ch=2|3`, `scene=return`) starts the same spectator camera over the solo world, for testing and filming.
2. **Server** — a new `watch` message `{ t: "watch", code, token }`, valid only with the room's teacher token (wrong token → the existing `{ t: "error", why: "nocode" }`). It attaches a watcher socket that is separate from `room.teacher` (opening it must NOT kick the dashboard) and receives everything a seated student receives to render the world: the join snapshot, state/binary updates, paint, monsters, boss, cutscene, chapter, pause and festival events, late-join resync. A watcher has no seat: not in the people count, no snowman, cannot shoot/throw/emote, is never a target of monsters, ink rain or freezing, is ignored by "everyone ready" style conditions, and does not keep an otherwise empty room alive. One watcher per room is enough (a second replaces the first with the existing `replaced` message). Reconnect works like the students' (re-send `watch`).
3. **Client spectator mode** (`stage.js` + `online.js` + `input.js`, shared by room and solo)
   - No own snowman is created, drawn or sent. No shooting, no ammo, no pickups, no tutorial, no fairy lines.
   - Free camera: `W A S D` move along the view heading on the horizontal plane, `E` up, `Q` down, `Shift` = 3× speed, mouse wheel = move forward/back. Click the canvas for pointer lock and mouse look (use the existing look-sensitivity setting); `Esc` releases. Motion is smoothed (ease in/out over roughly 0.15–0.25 s) so the TV picture stays calm.
   - Limits: stay inside the chapter's playable bounds plus a small margin, height from 1.5 m above the ground to about 45 m, pitch clamped so it cannot flip.
   - Start pose in every chapter and after every cutscene: a high overview looking at the middle of the stage.
   - `Tab`: follow the next student (camera trails ~8 m behind and above, turning with them); any movement key returns to free flight. In solo there is nobody to follow, so `Tab` does nothing.
   - `H` hides/shows every HUD element and name label (clean picture for the TV or a recording). `N` hides/shows only name labels.
   - HUD in spectator mode: keep the goal tag, progress strip, people count, boss display, ribbons and cutscene captions. Hide the paint bottle, crosshair, fairy bubble and all touch controls. Student name labels are visible within about 45 m instead of only nearby.
   - A help label (chip art) at the bottom-left for the first 8 s and again whenever `F1` is pressed: 「W A S D 이동 · 마우스로 둘러보기 · Q E 아래 위 · Shift 빠르게 · Tab 친구 따라가기 · H 글자 숨기기」.
   - Cutscenes, chapter transitions, the lighting ceremony and the ending play for the watcher exactly as for students (the cutscene player owns the camera), then control returns to the free camera.
   - When the teacher pauses the room, the watcher keeps flying and sees a small chip 「잠깐 멈춤」 instead of the full-screen veil 「선생님을 봐 주세요」.
4. **Test and filming hooks** on `window.lab` in spectator mode: `lab.cam.pose()` → `{ x, y, z, yaw, pitch, mode: "free" | "follow" }`, `lab.cam.set(x, y, z, yaw, pitch)` (instant), `lab.cam.fly(keys)` where `keys = [{ at, pos: [x, y, z], look: [x, y, z] }, …]` plays a smooth scripted move (reuse the curve maths in `cutplayer.js`) and resolves a promise when done, `lab.cam.follow(i)` / `lab.cam.free()`, `lab.cam.ui(show)`.

# Files to touch
- `server/index.mjs`, `server/room.mjs` — the `watch` message and watcher handling.
- `protocol.js`, `net.js`, `online.js` — only what the watcher needs.
- `stage.js`, `input.js`, `paintgame.js`, `hud.js` — spectator mode, free camera, HUD visibility. A new module `freecam.js` at the project root is allowed (preferred for the camera itself).
- `teacher.html`, `teacher.js` — the 「교실 화면 열기」 control.
- `style.css` — only new rules for the help/pause chips and spectator visibility.
- `tools/bots.mjs` — only if a watcher bot check is useful; existing options must keep working.
- New: `docs/game/teacher-camera-report.md` (Korean report, see below), screenshots in `docs/game/evidence/teacher-cam/` (JPEG, at most 8), temp scripts `tools/_cam_*.mjs`.

# Done criteria
- AC-01: Solo `stage.html?watch=1&prologue=0` at 1366×768: no player snowman in the scene, no bottle/crosshair/fairy in the HUD, goal tag and progress strip visible, the help chip shows the exact Korean text above for ~8 s, 0 page errors.
- AC-02: In that view, holding `W` for 1 s moves `lab.cam.pose()` forward along the heading; `E`/`Q` change height; `Shift` is about 3× faster; the camera cannot leave the bounds, go below 1.5 m above the ground or above ~45 m; after key release it eases to a stop.
- AC-03: `H` hides all HUD and labels and shows them again; `N` toggles name labels only; `F1` shows the help chip again.
- AC-04: Room: with a room server and `node tools/bots.mjs` running 8 bots in one room, the dashboard's 「교실 화면 열기」 opens the spectator view; it renders 8 moving snowmen with name labels, their paint appears, the people count shows `8` (not 9), and the dashboard stays connected (no `replaced`).
- AC-05: `Tab` follows a bot (`lab.cam.pose().mode === "follow"`, the camera stays within ~12 m of that bot for 5 s); `W` returns to `"free"`.
- AC-06: When the chapter ends (teacher `next` or bots finishing), the watcher sees the chapter cutscene with captions and afterwards has free-camera control in the next chapter at the overview pose.
- AC-07: Teacher pause shows 「잠깐 멈춤」 to the watcher (no full-screen veil) and the camera still moves; students still see 「선생님을 봐 주세요」.
- AC-08: `watch` with a wrong token is rejected with `error` / `nocode` and receives no world data; closing and reopening the watcher tab resumes the view; a watcher never appears in seats, people count, monster/boss targets or freeze logic.
- AC-09: Regression: `npm run build` passes; `npm run paintcheck` prints `c6d44806`, `861dfa91`, `lateSame true`; `node tools/bots.mjs --rooms 1 --per 30 --secs 60` finishes with its own checks passing; a student joining through `play.html` plays exactly as before (no new HUD elements, snowman and shooting work).
- AC-10: `lab.cam.fly([...])` with three keys moves smoothly through them and resolves; `lab.cam.set` / `pose` round-trip within 0.01.

# Do NOT touch
- `paintcore.js` rules, `public/chapters/ch*.bake.bin`, `server/secret.json`, `public/assets/**` (no new images needed), `package.json` dependencies, `node_modules`.
- The look of the existing HUD, captions, fonts and their CSS; cutscene content; chapter layouts; student controls.
- `docs/**` other than the two new paths listed above. No commits.
- Servers and processes you did not start; port 5190; the running Vite server on 5178.
- Never permanently delete files. Use powershell -NoProfile -File "$HOME\.claude\trash.ps1" <path>.
- If the trash helper is missing or fails, stop deletion and report it.

# How to self-check
- `npm run build`, `npm run paintcheck`, then the browser flows in AC-01…AC-10 with Playwright scripts under `tools/_cam_*.mjs` against http://localhost:5178 (start your own room server for the room criteria; stop only that PID afterwards).
- Write `docs/game/teacher-camera-report.md` in Korean: what changed per file, the message/flow design in a few lines, a table AC-01…AC-10 with pass/fail and the measured evidence (numbers, screenshot paths), anything not done or not verified, and how the teacher uses it (keys).
- Send every `tools/_cam_*.mjs` to the recycle bin when finished. Keep implementation focused; do not claim browser checks you did not execute.
