# Goal
Add a **cutscene review page** to "우리가 되찾은 크리스마스": one page where the maker can watch only the story cutscenes — the prologue, each chapter-to-chapter transition, the return/lighting scenes and the epilogue (ending) — one by one or all in a row, without playing the chapters. It is a checking tool for the author, not something students see.

# Context
- Project root: `C:\Users\hyunseung\Desktop\iceman-main` (not a git repo). Three.js + vanilla JS ES modules + Vite 6. A Vite dev server is already running at http://localhost:5178 — use it; do not start/stop/restart it. Do not start the room server (port 5179) and never touch port 5190.
- **Another worker is fixing bugs in the game code right now (`stage.js`, `paintgame.js`, `hud.js`, `style.css`, `cutscenes.js`, `input.js`, …). You must not edit any existing game file.** Build the page only from new files, driving the real game inside an `<iframe>` through its existing same-origin test hooks. Because the game code may change under you while you test, re-run a failed check once before concluding something is broken.
- How cutscenes are reached today in solo play (`stage.html`, module `stage.js`, cutscene data in `cutscenes.js` → `CUTS` with ids `prologue`, `ch1end`, `ch2end`, `bossIntro`, `ch3end`, `return`, `lightingPrep`, `lightUp`, `ending`, each with `dur` seconds and Korean `subs`):
  - `stage.html` → the prologue plays, then chapter 1 starts.
  - `stage.html?prologue=0` (chapter 1), `?ch=2`, `?ch=3` → after `window.lab.paint` exists, `lab.paint.complete(1)` finishes the chapter, which leads to its ending cutscene (`ch1end`, `ch2end`) and then the book page-turn into the next chapter. In chapter 3, `lab.paint.soloBoss()` starts the boss (the `bossIntro` cutscene); find out by reading `stage.js` / `paintgame.js` how the boss can be finished from the hooks so that `ch3end` plays (read the code; do not guess).
  - `stage.html?scene=return` → night village return scene; `lab.countdown()` starts the tree-lighting countdown → `lightUp`.
  - `stage.html?scene=ending&cls=<학급 이름>` → the ending (epilogue) with class friends.
  - `window.lab.cut` is the cutscene player: `lab.cut.id()` (current id or undefined), `lab.cut.time()` (seconds or null), `lab.cut.active()`, `lab.cut.skip()`.
  - Read `stage.js` (the `window.lab` object around the middle and the URL parameters near `params.get`) and `cutplayer.js` to confirm these before relying on them.
- Look: the game's storybook style. Reuse the existing stylesheet variables and painted assets only: fonts `var(--story)` (titles) and `var(--talk)` (labels) from `style.css`, paper card `public/assets/ui/home/card-paper.png`, buttons `home/btn-gold.png` (see `.skipCut` in `style.css` for the exact border-image slices), small labels `talk/chip.png` (see `#progressStrip span`). No plain CSS boxes, no emoji. Text colour `#3b3145`.
- Project rules: every user-visible string and every code comment is Korean (short, plain sentences). No commits. Phone-sized screens are out of scope (design for 1366×768 and 1920×1080; must not break at 1024×768).

## Required behaviour
1. New page `cuts.html` (+ `cuts.js`, styles inside the page or a new `cuts.css`). Title 「컷신 모아 보기」. A list of entries in story order, each a button:
   1. 「프롤로그 · 동화책 속으로」
   2. 「1장 끝 · 숲이 깨어나요」 (ch1end, followed by the page turn into chapter 2)
   3. 「2장 끝 · 마을의 시간이 흘러요」 (ch2end, followed by the page turn into chapter 3)
   4. 「보스 등장 · 잉크 정령」 (bossIntro)
   5. 「3장 끝 · 별을 되찾았어요」 (ch3end)
   6. 「마을 귀환」 (return)
   7. 「트리 점등」 (lightingPrep if it plays on that path, then the countdown and lightUp)
   8. 「에필로그 · 단체 사진과 동화책」 (ending)
   Use these labels verbatim. Next to each label show its length taken from `CUTS[id].dur` (import `cutscenes.js` read-only), e.g. 「65초」.
2. Pressing an entry opens the player view: the game in a full-window `<iframe>` (16:9 area is not required — fill the window), covered by a paper-coloured veil with 「불러오는 중…」 until that cutscene has actually started (`lab.cut.id()` equals the wanted id, or for entries without a single id the first frame of that scene), so the maker never sees gameplay HUD or the setup steps. The game's own captions and its 「건너뛰기」 button stay as they are in the game.
3. Controls bar (small, bottom-right, auto-hides after 3 s without mouse movement, reappears on movement; must not cover the game's caption strip at the bottom centre): 「목록」 (back to the list), 「다시 보기」 (reload this entry), 「다음」 (next entry), and a time read-out like 「12.4 / 38초」 updated from `lab.cut.time()`. Keyboard: `Esc` = 목록, `R` = 다시 보기, `N` = 다음.
4. When an entry's cutscene (and, for entries 2 and 3, the page turn that follows — wait until the next chapter's play has begun) is over, show a paper card in the centre: 「끝났어요」 with the three buttons 「다시 보기」 「다음」 「목록」; the game underneath is paused or covered so it cannot be played.
5. 「이어서 모두 보기」 on the list plays entries 1→8 in order, moving on automatically 1.5 s after each ends (no end card between them); `Esc` stops and returns to the list.
6. The page works from `npm run dev` and from the production build: add `cuts.html` to `build.rollupOptions.input` in `vite.config.js` (this is the only existing file you may edit).
7. If a hook is missing or an entry cannot start within 60 s, show 「이 컷신을 불러오지 못했어요」 with 「목록」 instead of hanging, and log the reason to the console.
8. Do not link the page from student pages. (No link from `index.html` either; the URL is given to the maker.)

# Files to touch
- New: `cuts.html`, `cuts.js`, optionally `cuts.css`.
- `vite.config.js` — add `"cuts.html"` to the input list only.
- New: `docs/game/cutscene-viewer-report.md` (Korean), screenshots under `docs/game/evidence/cuts/` (JPEG, at most 10), temp scripts `tools/_cuts_*.mjs` (Playwright resolves only from `tools/`; launch `chromium.launch({ channel: "msedge", headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] })`).

# Done criteria
- AC-01: `http://localhost:5178/cuts.html` at 1366×768 shows the title, the eight labelled entries in order with their lengths, and 「이어서 모두 보기」; painted assets and the two game fonts are used; 0 page errors.
- AC-02: For each of the eight entries: pressing it shows the veil, then the wanted cutscene from its start (measured `lab.cut.time()` ≤ 1.5 s when the veil lifts, or state the measured value) with no gameplay HUD visible before it; record per entry the id seen and the load time.
- AC-03: Entries 2 and 3 continue through the book page turn and end only when the next chapter has begun; then the end card appears.
- AC-04: Controls: 「목록」/`Esc`, 「다시 보기」/`R`, 「다음」/`N` work; the time read-out advances; the bar hides after 3 s and returns on mouse movement; it never overlaps the caption strip at 1366×768 and 1024×768.
- AC-05: 「이어서 모두 보기」 advances automatically through at least entries 1→3 in a test run (use the game's skip for speed if needed: `lab.cut.skip()`), and `Esc` returns to the list.
- AC-06: Failure path: with a deliberately wrong hook name (temporary test) the 60 s guard message appears (you may shorten the timeout through a URL parameter such as `?wait=3` for the test).
- AC-07: `npm run build` passes and `dist/cuts.html` exists; no existing file other than `vite.config.js` changed (list file hashes or timestamps you compared).

# Do NOT touch
- Every existing source file except `vite.config.js`: `stage.js`, `stage.html`, `cutscenes.js`, `cutplayer.js`, `paintgame.js`, `hud.js`, `style.css`, `entry.js`, `index.html`, `teacher.*`, `server/**`, `tools/bots.mjs`, `tools/trailer-*.mjs`, `trailer/**`, `public/**`, `package.json`, `node_modules`.
- `docs/**` other than the new report and evidence folder. No commits.
- Servers and processes you did not start; ports 5179 and 5190; the Vite server on 5178.
- Never permanently delete files. Use powershell -NoProfile -File "$HOME\.claude\trash.ps1" <path>.
- If the trash helper is missing or fails, stop deletion and report it.

# How to self-check
- Playwright scripts `tools/_cuts_*.mjs` against http://localhost:5178/cuts.html for AC-01…AC-06, then `npm run build` for AC-07.
- Write `docs/game/cutscene-viewer-report.md` in Korean: how each entry is reached (URL + hooks), a table AC-01…AC-07 with PASS/FAIL and measured evidence, known limits (for example an entry that needs a game-code change to be clean — describe the change you would ask for instead of making it), and how the maker opens the page.
- Send every `tools/_cuts_*.mjs` to the recycle bin when finished. Do not claim browser checks you did not execute.
