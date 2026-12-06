// 소리 파일 만들기: output/audio-raw/*.wav(생성 원본) → public/assets/audio/*.mp3(게임이 받는 파일).
// 효과음: 앞쪽 무음을 걷고 길이를 자른 뒤 끝을 페이드, 모노, 피크 -3 dBFS. 배경음악: 스테레오, 통합 음량 -20 LUFS(피크 -2 dBTP 아래).
// 쓰는 법: node tools/audio-build.mjs            전부 다시 만든다
//          node tools/audio-build.mjs --probe    원본마다 소리가 나는 구간·음량만 본다(파일을 만들지 않는다)
//          node tools/audio-build.mjs --check    만든 파일의 길이·음량·크기 표를 찍는다
// ffmpeg가 PATH에 있어야 한다. 원본은 git·배포에 넣지 않는다(다시 만들 때만 쓴다).
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."),
  RAW = join(root, "output", "audio-raw"),
  OUT = join(root, "public", "assets", "audio"),
  RATE = 44100;

// 효과음 표: [이름, 최대 길이(초), 끝 페이드(초), 옵션]. from: 원본에서 이 시각부터(자동으로 찾은 시작 대신), pre: 시작 앞에 남길 여유(초)
const SFX = [
  ["shot", 0.3, 0.08, { to: 0.35 }],
  ["hit", 0.5, 0.12],
  ["pickup", 0.7, 0.15],
  ["empty", 0.4, 0.1],
  ["done", 1.6, 0.4],
  ["undone", 1.6, 0.3],
  ["clear", 3.6, 0.6],
  ["combo", 1.8, 0.5],
  ["spirit", 1.65, 0.3],
  ["gift", 1.2, 0.3],
  ["mob_pop", 0.45, 0.12, { from: 1.08, to: 1.5 }],
  ["seal", 2.4, 0.6],
  ["spring", 1.8, 0.4],
  ["boss_hit", 0.7, 0.25],
  ["boss_phase", 3.4, 0.7],
  ["boss_rain", 2.4, 0.6],
  ["boss_down", 3.65, 0.5],
  ["freeze", 1.4, 0.4],
  ["purify", 4.6, 1.0],
  ["fairy", 0.9, 0.3],
  ["ui", 0.18, 0.05],
  ["snow_throw", 0.45, 0.12],
  ["snow_hit", 0.5, 0.15],
  ["snow_shield", 0.7, 0.2],
  ["tick", 0.2, 0.06, { to: 0.3 }],
  ["light_up", 5.6, 1.2],
  ["shutter", 0.5, 0.1, { from: 0.62 }],
  ["page", 1.25, 0.3],
  ["book_open", 2.4, 0.5],
  ["book_close", 1.8, 0.4],
  ["popup", 1.2, 0.3],
  ["dive", 2.6, 0.7],
  ["shadow", 3.4, 0.8],
  ["steal", 2.4, 0.5],
  ["drain", 6.5, 1.5],
  ["bloom", 4.6, 1.2],
];
// 배경음악: 이어 붙이기는 재생 쪽(sound.js)이 겹쳐 넘긴다. 여기서는 음량만 맞춘다.
// [이름, 쓸 길이(초)]: 원본 끝의 잦아드는 부분은 잘라 낸다(겹쳐 넘길 때 소리가 꺼지지 않게)
const MUSIC = [["bgm_forest", 37.5], ["bgm_village", 39.8], ["bgm_palace", 37.8], ["bgm_boss", 38.6], ["bgm_night", 36], ["bgm_festival", 39.2], ["bgm_book", 35.2], ["bgm_bloom", 38]];

const ff = (args, opt = {}) => spawnSync("ffmpeg", ["-hide_banner", "-nostdin", ...args], { maxBuffer: 1 << 28, ...opt });
// 원본을 모노 float로 읽는다
function samples(file) {
  const r = ff(["-v", "error", "-i", file, "-f", "f32le", "-ac", "1", "-ar", String(RATE), "-"]);
  if (r.status) throw new Error(`읽지 못했어요: ${file}\n${r.stderr}`);
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.byteLength >> 2);
}
// 10ms 창 RMS(dB)와 소리가 나는 구간: 시작은 가장 큰 창보다 30dB 아래를 처음 넘는 곳, 끝은 45dB 아래로 마지막에 내려가는 곳
function shape(x) {
  const W = RATE / 100,
    db = [];
  let peak = 0;
  for (let i = 0; i + W <= x.length; i += W) {
    let s = 0;
    for (let k = 0; k < W; k++) (s += x[i + k] * x[i + k]), (peak = Math.max(peak, Math.abs(x[i + k])));
    db.push(10 * Math.log10(s / W + 1e-12));
  }
  const top = Math.max(...db),
    start = db.findIndex((v) => v > top - 30),
    end = db.findLastIndex((v) => v > top - 45) + 1,
    loud = db.indexOf(top);
  return { db, top, start: start / 100, end: end / 100, loud: loud / 100, peak: 20 * Math.log10(peak + 1e-12), secs: x.length / RATE };
}
const bars = " ▁▂▃▄▅▆▇█";
const spark = (db, top, n = 60) =>
  Array.from({ length: n }, (_, i) => {
    const seg = db.slice(Math.floor((i * db.length) / n), Math.max(Math.floor((i * db.length) / n) + 1, Math.floor(((i + 1) * db.length) / n))),
      v = Math.max(...seg);
    return bars[Math.max(0, Math.min(8, Math.round(((v - top + 48) / 48) * 8)))];
  }).join("");
function loudness(file) {
  const r = ff(["-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" }),
    tail = r.stderr.slice(r.stderr.lastIndexOf("Summary:"));
  return { lufs: +/I:\s+(-?[\d.]+) LUFS/.exec(tail)?.[1], peak: +/Peak:\s+(-?[\d.]+) dBFS/.exec(tail)?.[1] };
}

const mode = process.argv[2];
if (mode === "--probe") {
  for (const [name] of SFX) {
    const f = join(RAW, name + ".wav");
    if (!existsSync(f)) { console.log(name.padEnd(12), "원본 없음"); continue; }
    const s = shape(samples(f));
    console.log(name.padEnd(12), `${s.secs.toFixed(1)}초`, `시작 ${s.start.toFixed(2)}`, `가장 큼 ${s.loud.toFixed(2)}`, `끝 ${s.end.toFixed(2)}`, `피크 ${s.peak.toFixed(1)}dB`, spark(s.db, s.top));
  }
  for (const [name] of MUSIC) {
    const f = join(RAW, name + ".wav");
    if (!existsSync(f)) { console.log(name.padEnd(12), "원본 없음"); continue; }
    const s = shape(samples(f)), l = loudness(f);
    console.log(name.padEnd(12), `${s.secs.toFixed(1)}초`, `${l.lufs} LUFS`, `피크 ${l.peak}dB`, spark(s.db, s.top));
  }
} else if (mode === "--check") {
  let total = 0;
  for (const f of readdirSync(OUT).filter((f) => f.endsWith(".mp3")).sort()) {
    const p = join(OUT, f), s = shape(samples(p)), l = loudness(p), size = statSync(p).size;
    total += size;
    console.log(f.padEnd(20), `${s.secs.toFixed(2)}초`.padStart(8), `${(size / 1024).toFixed(0)}KB`.padStart(7), `피크 ${l.peak.toFixed(1)}dBFS`.padStart(15), `${Number.isFinite(l.lufs) ? l.lufs.toFixed(1) : "  -"} LUFS`.padStart(11), spark(s.db, s.top, 40));
  }
  console.log(`모두 ${(total / 1048576).toFixed(2)}MB`);
} else {
  mkdirSync(OUT, { recursive: true });
  for (const [name, max, fade, o = {}] of SFX) {
    const f = join(RAW, name + ".wav");
    if (!existsSync(f)) { console.warn(name, "원본이 없어 건너뜁니다"); continue; }
    const x = samples(f), s = shape(x),
      from = Math.max(0, (o.from ?? s.start) - (o.pre ?? 0.01)),
      dur = Math.min(max, Math.max(0.08, (o.to ?? s.end) - from + 0.02));
    // 자르고 거른 뒤의 피크를 재서 -3 dBFS로 맞춘다
    const shaped = `highpass=f=60,afade=t=in:d=0.004,afade=t=out:st=${(dur - fade).toFixed(3)}:d=${fade}`,
      cutRaw = ff(["-v", "error", "-ss", from.toFixed(3), "-t", dur.toFixed(3), "-i", f, "-af", shaped, "-f", "f32le", "-ac", "1", "-ar", String(RATE), "-"]).stdout,
      y = new Float32Array(cutRaw.buffer, cutRaw.byteOffset, cutRaw.byteLength >> 2);
    let peak = 0;
    for (const v of y) peak = Math.max(peak, Math.abs(v));
    const gain = -3 - 20 * Math.log10(peak + 1e-9);
    const r = ff(["-v", "error", "-y", "-ss", from.toFixed(3), "-t", dur.toFixed(3), "-i", f,
      "-af", `${shaped},volume=${gain.toFixed(2)}dB`,
      "-ac", "1", "-ar", String(RATE), "-c:a", "libmp3lame", "-b:a", dur > 2 ? "64k" : "72k", join(OUT, name + ".mp3")], { encoding: "utf8" });
    if (r.status) throw new Error(r.stderr);
    console.log(name.padEnd(12), `${from.toFixed(2)}~${(from + dur).toFixed(2)}초`, `${gain >= 0 ? "+" : ""}${gain.toFixed(1)}dB`);
  }
  for (const [name, to] of MUSIC) {
    const f = join(RAW, name + ".wav");
    if (!existsSync(f)) { console.warn(name, "원본이 없어 건너뜁니다"); continue; }
    const l = loudness(f), gain = Math.min(-20 - l.lufs, -2 - l.peak);
    const r = ff(["-v", "error", "-y", "-t", String(to), "-i", f, "-af", `volume=${gain.toFixed(2)}dB`, "-ar", String(RATE), "-c:a", "libmp3lame", "-b:a", "96k", "-joint_stereo", "1", join(OUT, name + ".mp3")], { encoding: "utf8" });
    if (r.status) throw new Error(r.stderr);
    console.log(name.padEnd(12), `${l.lufs} LUFS → ${(l.lufs + gain).toFixed(1)}`, `${gain.toFixed(1)}dB`);
  }
}
