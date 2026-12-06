# Codex brief: storybook UI art for the teacher home and waiting room

## Goal
Generate 15 hand-painted UI images for the game "우리가 되찾은 크리스마스" (a watercolour storybook Christmas game for 3rd graders). They replace plain CSS shapes in the teacher home screen (closed book), the in-book menu (open book, buttons, room cards) and the waiting room (side page, labels, icons).

## Read first
- `docs/game/art-spec.md` — the style contract and the asset table. Each table row gives the id, the exact output path, the pixel size and the English prompt. Use the rows as written.
- Style references (look at them before generating, and pass them as reference images if your image tool accepts references): `public/assets/ui/style-sheet.png`, `public/assets/ui/icon-book.png`, `public/assets/ui/icon-star.png`, `public/assets/ui/icon-snowman.png`, `public/assets/ui/fairy-joy.png`.

## Style (applies to every image)
Soft hand-painted watercolour on textured paper, like a picture-book illustration. Thin, slightly broken sepia pencil outline (#5d4b55), never a black outline. Rounded, chubby shapes. Uneven washes and paper grain; no flat vector fills, no glossy gradients, no 3D-render look, no photo realism. Straight-on front (orthographic) view unless the row says otherwise. Light from the top-left, a very soft lavender (#b8b0e0) shade at the lower right, no large cast shadow. The subject is centred with a 3–5% margin on every side and must not be cropped.

## Hard requirements
1. Write each file to the exact path in the table (create `public/assets/ui/home/`). PNG, RGBA, exactly the listed width × height.
2. Real alpha transparency around the subject: the background pixels must have alpha 0. Never paint a checkerboard, white, or cream background behind the subject. Corners of every image must be fully transparent.
3. No text, letters, numbers, logos or watermarks in any image. Blank areas stay blank; the game overlays text itself.
4. All 15 images must look like one set and match the reference icons (same outline weight, same paper grain, same colour softness).
5. If the image tool returns a different size, resize/crop to the exact size while keeping the whole subject and the margin (do not stretch non-uniformly by more than 3%).
6. If the tool cannot produce alpha, remove the background yourself (e.g. generate on a flat, clearly different colour and key it out with a small script) and check that no halo or leftover background remains.

## Verify before you finish
For every file, decode it and print: path, width, height, colour type (must be RGBA), alpha of the four corner pixels (must be 0), and the percentage of fully transparent and fully opaque pixels. Re-generate anything that fails. Report the table of measurements and note any image you are unhappy with.

## Do not touch
- Do not change any source code, HTML, CSS, existing images, `server/`, `docs/` (other than nothing — do not edit docs either), `package.json`, or anything outside `public/assets/ui/home/`.
- Do not install project dependencies or modify `node_modules`. Temporary helper scripts go in your own temp directory and are removed afterwards.
- Do not commit anything.
