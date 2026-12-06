// 트레일러 엮기: trailer/timeline.json의 컷(촬영한 영상 조각) + 글자 층 + 소리 트랙 → trailer/out/<이름>.mp4
//   node tools/trailer-build.mjs [이름=trailer-v1] [--no-text]
// 먼저 tools/trailer-shoot.mjs로 trailer/clips/*.mp4를 찍고, tools/trailer-audio.mjs로 소리 트랙을 만든다.
// 글자 층은 개발 서버(5178)의 trailer/overlay.html을 투명 PNG로 찍어 얹는다.
import { chromium } from "playwright-core";
import { mkdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "trailer"),
  tl = JSON.parse(readFileSync(join(dir, "timeline.json"), "utf8")),
  name = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "trailer-v1",
  text = !process.argv.includes("--no-text"),
  [W, H] = tl.size,
  FADE = 0.3;

// ── 글자 층: 자막(나레이션 문장마다) · 선생님용 안내 · 제목 ──
const layers = []; // { file, from, to }
if (text) {
  mkdirSync(join(dir, "out", "ov"), { recursive: true });
  const browser = await chromium.launch({ channel: "msedge", headless: true }),
    page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const shot = async (query, file) => {
    await page.goto("http://localhost:5178/trailer/overlay.html?" + query);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(dir, "out", "ov", file), omitBackground: true });
  };
  for (let [i, l] of tl.narration.lines.entries()) {
    await shot("cap=" + encodeURIComponent(l.text), `cap${i}.png`);
    layers.push({ file: `cap${i}.png`, from: l.at - 0.15, to: l.at + (l.src[1] - l.src[0]) / (l.tempo ?? 1) + 0.35 });
  }
  for (let t of tl.text ?? []) {
    await shot("show=" + t.show, t.show + ".png");
    layers.push({ file: t.show + ".png", from: t.from, to: t.to });
  }
  await browser.close();
}

// ── 영상: 컷을 차례로 잇고, 글자 층을 시간에 맞춰 얹는다 ──
const clips = [...new Set(tl.cuts.map((c) => c.clip))],
  args = ["-y", "-v", "error"];
for (let c of clips) args.push("-i", join(dir, "clips", c + ".mp4"));
for (let l of layers) args.push("-loop", "1", "-framerate", String(tl.fps), "-t", String(tl.length), "-i", join(dir, "out", "ov", l.file));
args.push("-i", join(dir, "out", "audio.wav"));
let f = [],
  total = 0;
tl.cuts.forEach((c, i) => {
  let secs = c.to - c.from,
    speed = c.speed ?? 1, // speed 0.5 = 느리게
    first = Math.round(total * tl.fps),
    frames = Math.round((total + secs / speed) * tl.fps) - first; // 컷 길이를 프레임 수로 못 박아 뒤로 갈수록 밀리지 않게 한다
  f.push(`[${clips.indexOf(c.clip)}:v]trim=${c.from}:${c.to + 0.3},setpts=(PTS-STARTPTS)/${speed},fps=${tl.fps},trim=end_frame=${frames},setpts=PTS-STARTPTS,scale=${W}:${H},setsar=1${c.fadeIn ? `,fade=t=in:d=${c.fadeIn}:c=white` : ""}${c.fadeOut ? `,fade=t=out:st=${(frames / tl.fps - c.fadeOut).toFixed(3)}:d=${c.fadeOut}:c=white` : ""}[c${i}]`);
  total += secs / speed;
});
f.push(`${tl.cuts.map((_, i) => `[c${i}]`).join("")}concat=n=${tl.cuts.length}:v=1:a=0,fade=t=out:st=${tl.length - 1.2}:d=1.2[v0]`);
layers.forEach((l, i) => {
  f.push(`[${clips.length + i}:v]format=rgba,fade=t=in:st=${l.from.toFixed(2)}:d=${FADE}:alpha=1,fade=t=out:st=${(l.to - FADE).toFixed(2)}:d=${FADE}:alpha=1[o${i}]`);
  f.push(`[v${i}][o${i}]overlay=enable='between(t,${l.from.toFixed(2)},${l.to.toFixed(2)})'[v${i + 1}]`);
});
console.log(`컷 ${tl.cuts.length}개, 영상 길이 ${total.toFixed(2)}초(소리 ${tl.length}초), 글자 층 ${layers.length}장`);
const r = spawnSync("ffmpeg", [...args, "-filter_complex", f.join(";"), "-map", `[v${layers.length}]`, "-map", `${clips.length + layers.length}:a`, "-t", String(tl.length), "-c:v", "libx264", "-crf", "21", "-maxrate", "10M", "-bufsize", "20M", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", join(dir, "out", name + ".mp4")], { stdio: "inherit" });
process.exit(r.status ?? 1);
