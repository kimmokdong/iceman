# Codex brief: cross-check of the in-game talk/caption restyle (review only)

## Goal
An independent check of a UI restyle that was just applied to the running game. Find layout breakage, clipped or overflowing Korean text, overlaps between HUD elements, and CSS mistakes. **Review only: do not edit game source, HTML, CSS, assets or other docs. Do not commit.** Write one report file.

## What changed (the thing under review)
The in-game dialogue and caption elements were re-skinned with painted watercolour images and moved so they cover less of the scene. Files touched: `style.css`, `hud.js`, `cutplayer.js`, `cutscenes.js`. The versions from before the change are in
`C:\Users\hyunseung\AppData\Local\Temp\claude\2b086c5e85e55b43\22c6a468-d892-4e58-9671-d0a6536593a5\scratchpad\backup-before-talk\` — diff against them to see exactly what changed.

Summary of the intended result:
- Bottom grey gradient band removed on game screens (`body:has(#hud)::before`).
- Chapter goal banner (`#hud .banner`) is a paper tag (`public/assets/ui/talk/tag-goal.png`, horizontal 3-slice `border-image`), top-left. Big state (80 px tall, title + goal) for 5 s, then small (56 px, goal only).
- Fairy speech bubble (`#hud .fairy`) moved from bottom-centre to top-left, directly under the goal tag; bubble art `talk/bubble.png` (9-slice) plus a tail (`talk/bubble-tail.png`, rotated). Text wraps (max width 310 px) instead of `nowrap`.
- Spirit bubbles (`#spiritBubbles span`), player count (`#hud .people`), ammo bottle (`#hud .bottle`): pill art `talk/bubble-small.png`.
- Progress strip (`#progressStrip`) reduced from 532×72 to 444×60; its label and the festival clock use `talk/chip.png`. At widths ≤ 1100 px the strip shifts right so the goal tag is not truncated.
- Announcement ribbon (`#hud .eventRibbon`): `talk/ribbon.png`.
- Cutscene subtitle (`#cutSub`): paper strip `talk/caption.png` (9-slice), dark text, bottom edge, width fits the text, `word-break: keep-all`, font size `clamp(22px, 1.75vw, 34px)`. A subtitle with `top: true` (only "하나, 둘, 셋!" in the ending) is shown at the top instead.
- Skip / save buttons (`.skipCut`): gold button art `home/btn-gold.png`.
- Fonts via CSS variables `--story` (Gowun Batang → system fallbacks) and `--talk` (Gowun Dodum → Malgun Gothic). The web-font files are NOT installed yet, so fallbacks render; do not report that as a bug, but do report anything that would break when a font with different metrics loads (tight fixed widths/heights).

Phone-sized screens are out of scope. Target sizes: 1366×768 (Chromebook), 1024×768 and 1280×800 (tablets, touch), 1920×1080 (classroom TV).

## How to run
- A Vite dev server is already running at http://localhost:5178. Do not start, stop or restart servers and never kill node processes (ports 5179 and 5190 belong to other servers and are off limits).
- URLs: `stage.html?prologue=0` (chapter 1), `stage.html` (prologue first), `stage.html?ch=2`, `stage.html?ch=3`, `stage.html?scene=return` (night village: call `window.lab.countdown()` about 41 s after load; the festival starts about 28 s later), `stage.html?scene=ending&cls=3학년 2반` (ending).
- Playwright only resolves from scripts under `tools/` (`import { chromium } from "playwright-core"`). Launch `chromium.launch({ channel: "msedge", headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] })`. Wait for `window.lab?.paint` before driving the game.
- Useful hooks: `lab.paint.hud.say(text, { kind, face, sub, secs, now })`, `lab.paint.hud.quiet()`, `lab.paint.hud.ribbon(text)`, `lab.paint.hud.goal(text)`, `lab.paint.hud.ammo(n, gained)`, `lab.paint.hud.people(n)`, `lab.paint.hud.state(name)`, `lab.paint.hud.openSettings()`, `lab.paint.complete(frac)` (1 ends the chapter and plays its cutscene), `lab.paint.soloBoss()`, `lab.go(x, z, yaw)`, `lab.world.spirits` (array; `wake > 0.5` means awake).
- Touch mode: dispatch synthetic `PointerEvent`s with `pointerType: "touch"` on the canvas; a real mouse click switches the game back out of touch mode, so in the touch pass press DOM buttons with `element.click()` only. The joystick (`#stick`) and fire button (`#fireBtn`) live in `#touchUi`.
- If the browser cannot be launched from your sandbox, say so plainly and do the review from the source and the diff, marking each finding "inferred from code".
- Temp scripts: `tools/_talkqa_*.mjs`. Screenshots (JPEG, quality ~70): `docs/game/evidence/talk-ui/`, keep at most 12, only ones the report cites.

## What to check
1. Every fairy line in the source (`hud.say(` / `flash(` calls in `paintgame.js`, `tutorial.js`, `guide.js`, `monsters.js`, `bossfight.js`, `village-night.js`, `stage*.js`, including template strings with zone names) at 1024 and 1366 wide: how many lines does the bubble take, does text stay inside the bubble art, does the bubble ever reach the progress strip, the boss display, or (touch mode) the joystick? List the three longest results with measured boxes.
2. Goal tag in big and small state for all three chapters and `hud.goal()` boss texts at 1024/1366: truncation, overlap with the progress strip or boss display.
3. Touch mode at 1024×768 and 1280×800: fairy bubble, goal tag, bottle and people vs joystick, fire button, jump/emote buttons.
4. States: `boss` (boss display + ribbon + fairy), `lighting`, `festival` (festival clock chip, emote button), `wait`, paused veil, settings panel open, frozen status, bottle `low` / `empty` / `+N` popup position.
5. Subtitles: every subtitle of every cutscene in `cutscenes.js` and the prologue at 1024, 1366, 1920: line count (must be ≤ 2 lines plus an optional small tip line), no word broken mid-word, the paper strip not wider than the screen, not overlapping the skip button (`.skipCut`, bottom-right) or the ending save button (bottom-left). Confirm the "하나, 둘, 셋!" subtitle shows at the top.
6. CSS review of the diff: specificity mistakes, rules that no longer match, leftover dead rules from the old look, animation keyframes that assume the old geometry (`sip`, `drop`, `shake`, `eventRibbon`), `border-image` slices that could show seams at other heights, anything that would regress `index.html`, `play.html` or `teacher.html` (they share `style.css`).
7. Console errors or failed image requests on any of the pages above.

## Deliverable
`docs/game/talk-ui-qa-report.md` in **Korean** (short sentences; paths and identifiers as they are):
1. `## 요약` — five lines at most.
2. `## 발견 사항` — at most 15, ranked by impact. Each: 제목, 어디서(주소·화면 크기·재현 순서), 보이는 것, 근거(스크린숏 경로 또는 `file:line`; observed live / inferred from code), 심각도(높음·중간·낮음), 구체적인 고칠 방법.
3. `## 문제없이 확인된 것` — short list with the measured numbers that prove it.
4. `## 확인하지 못한 것`.

## Finish
- Send every `tools/_talkqa_*.mjs` you created to the recycle bin: `powershell -NoProfile -File "$HOME\.claude\trash.ps1" <path> ...`. Never use rm / Remove-Item. Do not touch other files in `tools/` (other `_*.mjs` files there belong to someone else).
- In your final message, say where the report is and list anything you could not do.
