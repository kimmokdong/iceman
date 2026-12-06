// 트레일러 소리 트랙: trailer/timeline.json대로 나레이션 문장을 잘라 음악 위에 올리고 효과음을 얹는다.
//   node tools/trailer-audio.mjs [--stems]  →  trailer/out/audio.wav (+ stem-voice/music/sfx.wav)
// 크기 순서는 목소리 > 효과음 > 음악. 말하는 동안 음악을 줄인다. 효과음은 파일마다 최대값을 -3dBFS로 맞춘 뒤 gain만큼 줄인다.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "trailer"),
  tl = JSON.parse(readFileSync(join(dir, "timeline.json"), "utf8")),
  { music, narration: nar, length } = tl,
  sfx = tl.sfx ?? [],
  mix = tl.mix ?? {},
  stems = process.argv.includes("--stems"),
  n = nar.lines.length;

// 효과음 파일마다 최대 크기를 잰다(앞쪽 빈 소리를 뺀 뒤)
const TRIM = "silenceremove=start_periods=1:start_threshold=-50dB";
const files = [...new Set(sfx.map((s) => s.file))],
  peak = Object.fromEntries(files.map((f) => {
    let out = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", join(dir, f), "-af", TRIM + ",volumedetect", "-f", "null", "-"], { encoding: "utf8" }).stderr;
    return [f, +(out.match(/max_volume: (-?[\d.]+) dB/)?.[1] ?? 0)];
  }));

let f = [`[0:a]aresample=48000,asplit=${n}${nar.lines.map((_, i) => `[s${i}]`).join("")}`];
nar.lines.forEach((l, i) => {
  let tempo = l.tempo ?? 1, // 1보다 크면 빠르게(음높이는 그대로)
    d = (l.src[1] - l.src[0]) / tempo,
    ms = Math.round(l.at * 1000);
  f.push(`[s${i}]atrim=${l.src[0]}:${l.src[1]},asetpts=PTS-STARTPTS${tempo !== 1 ? `,atempo=${tempo}` : ""},afade=t=in:d=0.03,afade=t=out:st=${(d - 0.06).toFixed(3)}:d=0.06,adelay=${ms}:all=1[n${i}]`);
});
f.push(`${nar.lines.map((_, i) => `[n${i}]`).join("")}amix=inputs=${n}:normalize=0,volume=${nar.gain}dB,apad=whole_dur=${length},aformat=channel_layouts=stereo,asplit=${stems ? 3 : 2}[voice][key]${stems ? "[sv]" : ""}`);
f.push(`[1:a]aresample=48000,adelay=${Math.round(music.at * 1000)}:all=1,volume=${music.gain}dB,afade=t=out:st=${music.fade[0]}:d=${music.fade[1] - music.fade[0]},apad=whole_dur=${length}[bed]`);
f.push(`[bed][key]sidechaincompress=threshold=0.05:ratio=4:attack=200:release=1000${stems ? ",asplit[duck][sm]" : "[duck]"}`); // 말하는 동안 음악을 낮춘다
// 효과음: 입력 2번부터. dur가 있으면 그 길이만 쓰고 앞뒤를 부드럽게 한다
sfx.forEach((s, i) => {
  let gain = -3 - peak[s.file] + (s.gain ?? -12),
    cut = s.dur ? `,atrim=0:${s.dur},afade=t=in:d=${s.fadeIn ?? 0.01},afade=t=out:st=${(s.dur - (s.fadeOut ?? 0.05)).toFixed(3)}:d=${s.fadeOut ?? 0.05}` : "";
  f.push(`[${i + 2}:a]aresample=48000,aformat=channel_layouts=stereo,${TRIM}${cut},volume=${gain.toFixed(1)}dB,adelay=${Math.round(s.at * 1000)}:all=1[x${i}]`);
});
if (sfx.length) f.push(`${sfx.map((_, i) => `[x${i}]`).join("")}amix=inputs=${sfx.length}:normalize=0,apad=whole_dur=${length}${stems ? ",asplit[fx][sx]" : "[fx]"}`);
f.push(`[duck][voice]${sfx.length ? "[fx]" : ""}amix=inputs=${sfx.length ? 3 : 2}:normalize=0,volume=${mix.gain ?? 0}dB,alimiter=limit=${mix.limit ?? 0.56}:level=0,atrim=0:${length}[out]`);

const args = ["-y", "-v", "error", "-i", join(dir, nar.file), "-i", join(dir, music.file)];
for (let s of sfx) args.push("-i", join(dir, s.file));
args.push("-filter_complex", f.join(";"), "-map", "[out]", "-ar", "48000", join(dir, "out", "audio.wav"));
if (stems) {
  args.push("-map", "[sv]", join(dir, "out", "stem-voice.wav"), "-map", "[sm]", join(dir, "out", "stem-music.wav"));
  if (sfx.length) args.push("-map", "[sx]", "-t", String(length), join(dir, "out", "stem-sfx.wav"));
}
const r = spawnSync("ffmpeg", args, { stdio: "inherit" });
console.log(`나레이션 ${n}문장, 효과음 ${sfx.length}개(파일 ${files.length}개)`);
process.exit(r.status ?? 1);
