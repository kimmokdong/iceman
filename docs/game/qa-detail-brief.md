# Codex brief: student-view gameplay detail QA (review only)

## Goal
Hands-on QA of the running game from the point of view of a 9-year-old Korean 3rd grader, finishing a review that an earlier tester started but could not complete. Produce a ranked findings report. **Review only: do not edit game source, HTML, CSS, assets or other docs. Do not commit.**

## Project
"우리가 되찾은 크리스마스" — Three.js + vanilla JS (Vite). ~30 third-graders, each on their own device (Chromebook-class laptops, tablets, phones), play snowmen who shoot paint to restore colour: chapter 1 forest → chapter 2 village (ink monsters) → chapter 3 palace (boss) → night village festival (snowballs). All on-screen text is Korean; judge wording for a 3rd grader.

## What already exists (use it, do not redo it)
- The earlier tester's Playwright scripts: `tools/_qa_detail_a.mjs` … `_qa_detail_i.mjs` and `tools/_qa_detail_lib.mjs`. Read them first to see what was covered and how the game is driven.
- Its ~100 screenshots: `C:\Users\hyunseung\AppData\Local\Temp\claude\2b086c5e85e55b43\22c6a468-d892-4e58-9671-d0a6536593a5\scratchpad\qa-detail\`. Look at them (they are evidence for whatever those scripts tested). No written findings were saved, so you must draw the conclusions yourself.

## How to run the game
- A Vite dev server is already running at http://localhost:5178. Do not start, stop or restart servers and never kill node processes (other servers on this machine, including ports 5179 and 5190, are off limits).
- Solo URLs: `stage.html?prologue=0` (chapter 1), `stage.html?ch=2`, `stage.html?ch=3`, `stage.html?scene=return` (night village: call `window.lab.countdown()` ~41 s after load; the festival starts ~28 s later).
- Playwright only resolves from scripts under `tools/` (`import { chromium } from "playwright-core"`). Launch `chromium.launch({ channel: "msedge", headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] })`. Laptop viewport 1366×768; also do a phone-landscape touch pass (about 812×375).
- Hooks on `window.lab` (wait for `window.lab?.paint`): `lab.paint.aim(true)`, `lab.paint.look(yaw, pitch)`, `lab.paint.fire(true|false)`, `lab.paint.state()`, `lab.paint.give(n)`, `lab.paint.complete(frac)`, `lab.paint.core.things`, `lab.go(x, z, lookYaw)`, `lab.walk(x, z)`, `lab.pos()`, `lab.world.spirits`, `lab.chapter(n)`. Real input works too (WASD + Shift, click to lock the pointer and fire). Touch mode: dispatch synthetic `PointerEvent`s with `pointerType: "touch"`; a real mouse click switches the game out of touch mode, so in the touch pass press DOM buttons with `element.click()` only.
- If the browser cannot be launched from your sandbox, say so plainly and finish the review from the existing screenshots plus the source code, marking every finding as "observed in screenshot", "observed live" or "inferred from code".
- New temp scripts go in `tools/` named `_qa_detail_*.mjs`. New screenshots (JPEG, quality ~70) go in `docs/game/evidence/qa-detail/`; keep only the ones your report cites (at most 15).

## What to judge (moment to moment, as a student)
1. First 30 seconds of each chapter: does a child know what to do, where to go, how to shoot? Is the tutorial/guide text clear, well timed, missable, in the way?
2. Feedback: does every action (shot, hit, miss, empty ammo, pickup, object completed, spirit waking, zone finished, combo/rainbow, monster hit, boss hit, snowball hit) have clear, satisfying, readable feedback? Where is it missing, too subtle, late or confusing?
3. Readability: HUD size and contrast at 1366×768 and on the phone-size touch layout; text length; overlaps and clipping; speech bubbles vs HUD; crosshair visibility on white scenery; name labels.
4. Controls and camera: aiming at high/near/far targets, camera clipping into objects, getting stuck on obstacles, movement speed, touch joystick and fire button size and reach.
5. Goal clarity: is it always clear what is left to paint and where (progress strip, arrows, hints)? What happens at 80–100% when the last bits are hard to find? Dead time or confusion.
6. Fairness: ammo running out, drops, monsters stealing colour, boss ink rain — anything a 9-year-old would find unfair or boring.
7. Visual glitches: z-fighting, popping, flicker, wrong colours, seams, unfinished-looking objects, bloom artefacts.
8. Edge inputs: rapid clicking, holding fire while walking, resizing mid-game, tabbing away and back, opening settings mid-shot.

Relevant source: `stage.js`, `paintgame.js`, `hud.js`, `input.js`, `guide.js`, `tutorial.js`, `spirits.js`, `monsters.js`, `bossfight.js`, `village-night.js`, `snowball.js`, `style.css`.

## Already known — confirm in one line each, do not spend long
(1) On touch, after the chapter-3 boss appears you cannot aim or fire (`stage.js` boss intro calls `game.aim(false)`). (2) During rainbow magic the ammo bottle does not show a rainbow state. (3) A large grey gradient band covers the bottom ~40% of the screen (`style.css` `body:before`). (4) Shots at the ground or already-painted surfaces still cost ammo. (5) ~1 s freeze on the first frame after a chapter loads. (6) No keyboard fire key. (7) The tutorial re-prompt takes 30 s instead of 12 s (`tutorial.js` vs the 30 s same-sentence rule in `hud.js`). (8) The guide keeps pointing at unpainted zones during the boss fight. (9) Chapters 2 and 3 open with no instruction beyond "화면을 눌러 붓을 들어요".

## Deliverable
Write the report to `docs/game/qa-detail-report.md` in **Korean** (short sentences; file paths and code identifiers stay as they are). Structure:
1. `## 요약` — five lines at most.
2. `## 발견 사항` — at most 20, ranked by impact on a student. For each: 제목, 어디서(장·주소·재현 순서), 학생이 보는 것, 왜 문제인지, 근거(스크린숏 경로 또는 `file:line`, and whether observed live / in screenshot / inferred from code), 심각도(높음·중간·낮음), 구체적인 고칠 방법. Mark each as 버그 or 다듬기.
3. `## 이미 알려진 문제 확인` — the nine items above, one line each (still present / not reproduced / not tested).
4. `## 이미 잘 된 점` — short and honest.
5. `## 확인하지 못한 것`.

## Finish
- Send every `tools/_qa_detail_*.mjs` (the earlier ones and yours) to the recycle bin: `powershell -NoProfile -File "$HOME\.claude\trash.ps1" <path> ...`. Never use rm / Remove-Item.
- Do not touch anything else. In your final message, state where the report is and list anything you could not do.
