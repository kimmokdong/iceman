# Goal
Keep students inside the game during a lesson. Students play "우리가 되찾은 크리스마스" as a web page on Chromebooks/tablets/PCs and sometimes close or leave the tab by accident. Add three small things to the **student join path only**: (1) go fullscreen when the student presses the entry buttons, (2) ask before the tab is closed while a game is running, (3) when fullscreen is lost during play, show a small chip that puts the game back in fullscreen with one click.

# Context
- Project root: `C:\Users\hyunseung\Desktop\iceman-main` (not a git repo). Three.js + vanilla JS ES modules + Vite 6. Build: `npx vite build`.
- Student path: `play.html` → `entry.js` (room number → name → look → game) → `start()` from `stage.js`. Read `entry.js` fully first; it is 210 lines.
  - `$(".go")` click = 「들어가기」 (room number). `$(".done")` click = 「다 꾸몄어요!」 (last user gesture before the game). `enter(w)` loads the game and sets `game`. `ended(text, forget)` is called when the lesson is over, the seat was taken by another tab, or loading failed; it clears `document.body`.
  - A returning student re-joins automatically from a saved seat (`onOpen` → `join` with token) **without any click**, so fullscreen cannot be requested there (browsers require a user gesture). The chip covers that case.
- Pointer lock / Esc today: `input.js` requests pointer lock on canvas click and exits it on Esc; `paintgame.js` line ~520–528 reacts to `pointerlockchange` and opens/closes the settings panel on Esc. This must keep working exactly as now. In Chrome one Esc press leaves both fullscreen and pointer lock; that is fine — the chip then offers fullscreen again.
- HUD look (changed today, do not restyle): painted assets in `public/assets/ui/talk/*.png`, fonts `--story` / `--talk`. Small labels use `talk/chip.png` exactly like `#progressStrip span` in `style.css` (`border-width: 0 19px; border-image: url("/assets/ui/talk/chip.png") 0 115 fill stretch`). New UI must reuse that chip art and `var(--talk)`; no plain CSS boxes, no emoji.
- Project rules: every user-visible string and every code comment is Korean (short, plain sentences). No commits.
- Other pages must not change behaviour: `stage.html` (solo), `teacher.html`, the spectator view (`stage.html?watch=…`), `index.html`.

## Required behaviour
1. **Enter fullscreen on the entry clicks.** In the click handlers of `.go` and `.done`, if the document is not already fullscreen, call `document.documentElement.requestFullscreen({ navigationUI: "hide" })` (fall back to `webkitRequestFullscreen` when only that exists). Never throw and never block the join: unsupported browsers, rejected promises and `document.fullscreenEnabled === false` are ignored silently. Do not request fullscreen when the room-number check fails (`숫자 네 자리를 넣어요.`).
2. **Ask before closing.** While a game is loading or running (from `enter()` until `ended()`), a `beforeunload` listener calls `e.preventDefault()` and sets `e.returnValue = ""` so the browser shows its own "leave site?" dialog. The listener is removed in `ended()` (so the "수업이 끝났어요" screen can be closed freely) and is not present on the room-number / name / look steps.
3. **Chip to come back to fullscreen.** While a game is running, whenever fullscreen is supported (`document.fullscreenEnabled` or the webkit equivalent) and the document is **not** fullscreen, show one button with the exact text 「화면 크게 보기」. Clicking it requests fullscreen (same helper as 1) and nothing else: it must not shoot paint, must not request pointer lock, and must not open the settings. It hides as soon as `fullscreenchange` reports fullscreen, and shows again when fullscreen is lost. It is removed in `ended()`. It never appears on browsers without the Fullscreen API.
   - Place it at the top-right area below the gear button, or wherever you confirm from `style.css` that it overlaps no existing HUD element (goal tag, fairy bubble, progress strip, people count, gear, boss display, bottle, touch controls) at 1366×768 and 1024×768. It stays above the HUD and below the pause/settings veils is not required — being clickable during pause is fine.
   - Markup: a `<button type="button" class="fullChip">` appended to `document.body` by `entry.js` (or a tiny new module). Style in `style.css`: chip art as described above, height 40px, `font: 400 17px var(--talk)`, colour `#3b3145`, `cursor: pointer`, no outline box, a visible `:focus-visible` state consistent with nearby rules.
4. Do **not** use the Keyboard Lock API (`navigator.keyboard.lock`): it would change how Esc reaches pointer lock and the settings panel.

# Files to touch
- `entry.js` — fullscreen helper calls in `.go` / `.done`, `beforeunload` add/remove, chip create/show/hide/remove. A new root module `stay.js` (≤ 60 lines) is allowed if it keeps `entry.js` tidy.
- `style.css` — only the new `.fullChip` rules (put them next to the other chip rules).
- New: `docs/game/stay-fullscreen-report.md` (short Korean report).

# Done criteria
- AC-01: On `play.html`, clicking 「들어가기」 with a valid 4-digit number, or 「다 꾸몄어요!」, calls `requestFullscreen` once when not fullscreen; with an invalid number no fullscreen request is made.
- AC-02: If `requestFullscreen` is missing or rejects, joining continues with no console error and no unhandled rejection.
- AC-03: After `enter()` starts, `beforeunload` is cancelled (`defaultPrevented` true / `returnValue === ""`); before joining and after `ended()` it is not.
- AC-04: During play with fullscreen off and the API available, exactly one `.fullChip` with text 「화면 크게 보기」 is visible; when `document.fullscreenElement` becomes set it is hidden; after leaving fullscreen it is visible again.
- AC-05: Clicking the chip requests fullscreen and does not request pointer lock, fire paint or toggle settings.
- AC-06: The chip does not overlap other HUD elements at 1366×768 and 1024×768 (state the measured rectangles you reasoned from).
- AC-07: `stage.html`, `stage.html?watch=1`, `teacher.html` have no `.fullChip`, no `beforeunload` listener from this change and no fullscreen request.
- AC-08: `npx vite build` passes. Esc/pointer-lock/settings code in `input.js` and `paintgame.js` is unchanged.

# Do NOT touch
- `input.js`, `paintgame.js`, `stage.js`, `hud.js`, `freecam.js`, `server/**`, `paintcore.js`, `public/**`, `package.json`, `node_modules`, `tools/**`.
- Existing HUD/caption/font CSS; any file under `docs/**` other than the new report.
- The two audio files in the project root (`*.wav`, `*.mp3`): leave them exactly where they are.
- **Do not start, stop or restart any server** (Vite 5178, room server 5179, anything on 5190) and do not run browser automation: another job is using the ports. Browser verification will be done by the reviewer.
- Never permanently delete files. Use powershell -NoProfile -File "$HOME\.claude\trash.ps1" <path>.
- If the trash helper is missing or fails, stop deletion and report it.

# How to self-check
- `npx vite build` must pass.
- Re-read your diff against AC-01…AC-08 and explain in `docs/game/stay-fullscreen-report.md` (Korean): what changed per file, where the chip sits and why it does not overlap, and that browser checks were **not** run by you.
- Keep implementation focused; do not claim browser checks you did not execute.
