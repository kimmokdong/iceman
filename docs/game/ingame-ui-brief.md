# Codex brief: in-game dialogue and caption art (storybook watercolour)

## Goal
Generate 7 hand-painted UI images for the in-game talk/caption elements of "우리가 되찾은 크리스마스". They replace plain CSS boxes (fairy speech bubble, spirit speech bubbles, cutscene subtitle band, announcement ribbon, chapter-goal tag). The game's identity is its watercolour storybook look, so these must look painted, not like web UI.

## Read first
- `docs/game/art-spec.md` — the style contract (palette, pencil outline, light, margins). Follow it.
- Style references to look at and, if your image tool accepts references, pass in: `public/assets/ui/style-sheet.png`, `public/assets/ui/home/plaque.png`, `public/assets/ui/home/card-paper.png`, `public/assets/ui/home/btn-gold.png`, `public/assets/ui/icon-book.png`. The new images must look like the same set as `public/assets/ui/home/*`.

## Style (every image)
Soft hand-painted watercolour on textured paper. Thin, slightly broken sepia pencil outline (#5d4b55), never black. Uneven washes and paper grain; no flat vector fills, no glossy gradients, no 3D look. Straight-on view. Light from top-left, very soft lavender (#b8b0e0) shade at the lower right, no large cast shadow. Paper cream #fbf2df, red #c8463d (dark #9c2f3c), gold #e8b84a. Completely blank: no text, letters, numbers or symbols — the game overlays text.

These images are stretched in the game with CSS 9-slice (`border-image`), so: corners and decorated ends must stay inside the stated end zones, and the middle section between them must be plain and even (same outline weight, no blotches, no ornaments) so it can stretch without looking smeared.

## Assets (write to `public/assets/ui/talk/`, PNG, RGBA, real alpha, exact size)
| id | filename | px | prompt |
|---|---|---|---|
| bubble | bubble.png | 720 × 300 | A blank speech-bubble body WITHOUT a tail: cream paper rounded rectangle with generous corner radius (corners inside the outer 80 px), sepia pencil outline of even weight, faint paper grain, slightly darker lower edge. Plain even interior. |
| bubble-tail | bubble-tail.png | 120 × 120 | A small speech-bubble tail pointing straight down: a rounded cream paper triangle with the same sepia pencil outline on its two lower sides only; its top edge is open (no outline) so it can sit on the bubble's bottom edge and merge with it. |
| caption | caption.png | 1600 × 240 | A wide strip of cream storybook paper used as a picture-book caption band: soft deckled (torn, slightly wavy) top and bottom edges, both short ends torn irregularly (torn ends inside the outer 140 px), no hard outline, only a very faint sepia edge and a soft lavender shade below. Plain even middle. |
| ribbon | ribbon.png | 1400 × 240 | A festive red watercolour ribbon banner (#c8463d) seen from the front: straight flat middle section with a thin gold line near its top and bottom edges, and folded swallow-tail ends at left and right (each end inside the outer 230 px, darker red #9c2f3c on the folds). Sepia pencil outline. Blank middle. |
| tag-goal | tag-goal.png | 900 × 260 | A blank cream paper bookmark/tag lying horizontally: rounded right end, the left end has a punched hole with a short red string tied through it (decoration inside the outer 170 px on the left, rounded end inside the outer 90 px on the right), sepia pencil outline, soft shade. Plain even middle. |
| bubble-small | bubble-small.png | 480 × 200 | A smaller, lighter speech-bubble body WITHOUT a tail for little forest spirits: off-white paper (#fffdf6), very rounded (pill-like, ends inside the outer 100 px), thinner sepia pencil outline. Plain even interior. |
| chip | chip.png | 600 × 160 | A small blank hint label: pale warm-yellow watercolour wash (#f3e0a8) pill shape with soft uneven painted edge and a faint sepia outline (ends inside the outer 80 px). Plain even middle. |

## Hard requirements
1. Exact path, PNG, RGBA, exact width × height. Create the folder.
2. Real alpha: background alpha 0, all four corner pixels fully transparent; never a painted checkerboard, white or cream backdrop. Subject centred with a 3–5% margin (the tail may use up to 10%).
3. No text of any kind.
4. One consistent set matching `public/assets/ui/home/*`.
5. If the tool returns another size, resize/crop to the exact size without stretching non-uniformly by more than 3%. If it cannot produce alpha, key the background out yourself and check for halos.

## Verify before finishing
Decode every file and print: path, width, height, colour type (must be RGBA), the four corner alphas (must be 0), % fully transparent, % fully opaque, and the bounding box of pixels with alpha > 128. Re-generate anything that fails. Report that table and anything you are unhappy with.

## Do not touch
Nothing outside `public/assets/ui/talk/`. No source, HTML, CSS, docs, existing images, `package.json`, `node_modules`. No commits. Temp scripts live in your own temp directory.
