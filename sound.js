// 소리 관리자(M7): 배경음악·효과음·컷신 소리를 한곳에서 다룬다. Web Audio만 쓰고 Three.js는 모른다.
// - 첫 손짓(클릭·키·터치) 전에는 아무 소리도 내지 않는다(브라우저 자동 재생 규칙). 소리를 못 쓰는 기기에서는 모든 함수가 조용히 아무 일도 하지 않는다.
// - 효과음은 작은 모노 파일을 미리 받아 두고, 배경음악은 그 장면에서 쓸 때 받는다(public/assets/audio, tools/audio-build.mjs가 만든다).
// - 장면 음악과 컷신 소리는 게임 상태를 물어서 정한다(follow). 컷신은 재생 위치 t로만 정하므로 늦게 들어오거나 건너뛰어도 겹치거나 남지 않는다.
// - 소리 크기·음소거는 이 기기에 저장한다(iceman.sound). 단추는 화면 오른쪽 위(톱니 아래), 키보드는 M.
import { cutCues } from "./cutsound.js";

// ── 교실 기본값(이 표가 손잡이) ──────────────────────────────────────────────
// 한 교실에서 24~30대가 동시에 켜져 있으므로 누가 무슨 소리를 내는지 화면 종류마다 정한다(0이면 그 종류는 받지도 않는다).
//   music 장면 배경음악 · cut 컷신 음악과 효과음 · big 모두에게 일어나는 큰 일(구역 완성, 봉인석, 카운트다운)
//   near 내 둘레에서 일어난 일(색 되찾음, 정령, 몬스터) · self 내가 한 일(쏘기, 줍기, 단추) · crowd 다른 학생이 쏜 물감
//   hidden: 탭이 가려져도 계속 낸다(교실 화면은 선생님이 조작 탭으로 넘어가도 음악이 이어져야 한다)
// 주소에 ?sound=solo|watch|student|off 를 붙이면 그 화면만 바꿀 수 있다(예: 이어폰을 쓰는 반은 play.html?sound=solo).
export const MIX = {
  solo: { music: 1, cut: 1, big: 1, near: 1, self: 1, crowd: 0, hidden: false }, // 혼자 놀기, 컷신 모아 보기
  watch: { music: 1, cut: 1, big: 1, near: 0.7, self: 0, crowd: 0.35, hidden: true }, // 교실 화면(전자칠판·TV)
  student: { music: 0, cut: 0, big: 0, near: 0.5, self: 0.6, crowd: 0, hidden: false }, // 방에 들어간 학생 기기
  off: { music: 0, cut: 0, big: 0, near: 0, self: 0, crowd: 0, hidden: false },
};

// 효과음 표: v 기본 크기, gap 같은 소리를 다시 낼 수 있는 최소 간격(초), vary 높낮이 흔들기, cat 종류(없으면 self)
const SFX = {
  shot: { v: 0.5, gap: 0.05, vary: 0.08 },
  hit: { v: 0.55, gap: 0.05, vary: 0.1 },
  pickup: { v: 0.6, gap: 0.08, vary: 0.05 },
  empty: { v: 0.5, gap: 0.25 },
  done: { v: 0.6, gap: 0.18, vary: 0.06, cat: "near" },
  undone: { v: 0.45, gap: 0.5, cat: "near" },
  clear: { v: 0.75, gap: 3, cat: "big" },
  combo: { v: 0.6, gap: 0.4, cat: "near" },
  spirit: { v: 0.55, gap: 0.4, cat: "near" },
  gift: { v: 0.55, gap: 0.3, cat: "near" },
  mob_pop: { v: 0.6, gap: 0.1, vary: 0.08, cat: "near" },
  seal: { v: 0.7, gap: 0.3, cat: "big" },
  spring: { v: 0.55, gap: 0.5 },
  boss_hit: { v: 0.45, gap: 0.07, vary: 0.08 },
  boss_phase: { v: 0.75, gap: 3, cat: "big" },
  boss_rain: { v: 0.6, gap: 1.5, cat: "near" },
  boss_down: { v: 0.8, cat: "cut" },
  freeze: { v: 0.6, gap: 0.5 },
  purify: { v: 0.8, cat: "cut" },
  fairy: { v: 0.3, gap: 1.2 },
  ui: { v: 0.4, gap: 0.04 },
  snow_throw: { v: 0.5, gap: 0.08, vary: 0.1 },
  snow_hit: { v: 0.6, gap: 0.08, vary: 0.1, cat: "near" },
  snow_shield: { v: 0.5, gap: 0.1, cat: "near" },
  tick: { v: 0.6, gap: 0.3, cat: "big" },
  light_up: { v: 0.85, cat: "cut" },
  shutter: { v: 0.7, cat: "cut" },
  page: { v: 0.6, cat: "cut" },
  book_open: { v: 0.7, cat: "cut" },
  book_close: { v: 0.75, cat: "cut" },
  popup: { v: 0.6, cat: "cut" },
  dive: { v: 0.6, cat: "cut" },
  shadow: { v: 0.6, cat: "cut" },
  steal: { v: 0.6, cat: "cut" },
  drain: { v: 0.6, cat: "cut" },
  bloom: { v: 0.6, cat: "cut" },
};
// 장면 배경음악(UI 상태 → 곡). 값이 없으면 지금 곡을 그대로 둔다(장 사이, 컷신이 끝난 직후).
const CHAPTER_MUSIC = [null, "bgm_forest", "bgm_village", "bgm_palace"];
function sceneMusic({ chapter, state }) {
  if (state === "wait") return ["bgm_book", 0.7];
  if (chapter === 4) return { lighting: ["bgm_night", 1], festival: ["bgm_festival", 1], ending: ["bgm_book", 0.9] }[state];
  if (state === "boss") return ["bgm_boss", 1];
  if (state === "play") return [CHAPTER_MUSIC[chapter], 1];
}

const DIR = "/assets/audio/",
  SAVED = "iceman.sound",
  CROSS = 2.5, // 배경음악을 이어 붙일 때 겹치는 길이(초)
  EDGE = 0.06, // 파일 앞뒤에서 버리는 길이(압축 때 생기는 빈틈)
  MAX_VOICES = 20,
  clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

let ctx = null, // AudioContext(첫 손짓 뒤에 만든다)
  mix = MIX.off,
  role = "off",
  started = false,
  master, limiter, probe, sfxBus, musicBus, bright, duck, musicVol,
  set = { muted: false, master: 0.9, music: 0.8, sfx: 0.9 },
  button = null,
  follow = null, // () => { chapter, state, paused, cut, t, progress, at: [x, z] } 또는 null
  listener = null, // 듣는 자리 [x, z](내 눈사람). 없으면 거리로 줄이지 않는다
  voices = new Set(),
  lastAt = new Map(), // 소리 이름 → 마지막으로 낸 때(초)
  files = new Map(), // 이름 → Promise<ArrayBuffer | null>(받은 파일)
  buffers = new Map(), // 이름 → AudioBuffer
  decoding = new Map(), // 이름 → Promise<AudioBuffer | null>
  track = null, // 지금 배경음악 { name, level, out, ... }
  wanted = null, // 틀려는 곡 이름(받는 중일 수 있다)
  cut = null, // 지금 컷신 소리 상태 { id, cues, next, last }
  cutVoices = new Set(),
  fadeIn, fadeOut;

try {
  set = { ...set, ...JSON.parse(localStorage.getItem(SAVED)) };
} catch {}
const save = () => {
  try {
    localStorage.setItem(SAVED, JSON.stringify(set));
  } catch {}
};
const running = () => !!ctx && ctx.state === "running";

// ── 파일 받기와 풀기 ──
function fetchFile(name) {
  if (!files.has(name))
    files.set(name, fetch(DIR + name + ".mp3").then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
  return files.get(name);
}
function load(name) {
  if (buffers.has(name)) return Promise.resolve(buffers.get(name));
  if (!ctx) return fetchFile(name).then(() => null); // 아직 손짓 전: 받아만 둔다
  if (!decoding.has(name))
    decoding.set(name, fetchFile(name)
      .then((raw) => (raw ? ctx.decodeAudioData(raw.slice(0)) : null))
      .then((buf) => (buf && buffers.set(name, buf), buf))
      .catch(() => null));
  return decoding.get(name);
}

// ── 소리 길 만들기(첫 손짓 뒤 한 번) ──
function build() {
  if (ctx || !started) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    ctx = new AC({ latencyHint: "interactive" });
    limiter = ctx.createDynamicsCompressor(); // 여러 소리가 겹칠 때 찢어지지 않게 누른다
    limiter.threshold.value = -9;
    limiter.knee.value = 6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.2;
    master = ctx.createGain();
    master.connect(limiter).connect(ctx.destination);
    probe = ctx.createAnalyser(); // 검수용: 스피커로 나가는 소리의 크기를 잰다(meter)
    probe.fftSize = 2048;
    limiter.connect(probe);
    sfxBus = ctx.createGain();
    sfxBus.connect(master);
    musicBus = ctx.createGain(); // 곡들이 모이는 곳
    bright = ctx.createBiquadFilter(); // 색을 되찾을수록 밝아진다(낮은 소리만 통과 → 다 열림)
    bright.type = "lowpass";
    bright.frequency.value = 18000;
    bright.Q.value = 0.3;
    duck = ctx.createGain(); // 일시정지 때 줄인다
    musicVol = ctx.createGain();
    musicBus.connect(bright).connect(duck).connect(musicVol).connect(master);
    // 겹쳐 넘길 때 소리 크기가 꺼지지 않는 곡선(같은 세기)
    fadeIn = Float32Array.from({ length: 33 }, (_, i) => Math.sin((i / 32) * Math.PI * 0.5));
    fadeOut = Float32Array.from({ length: 33 }, (_, i) => Math.cos((i / 32) * Math.PI * 0.5));
    apply();
    ctx.onstatechange = syncButton;
    for (const name of files.keys()) if (SFX[name]) load(name); // 받아 둔 효과음을 푼다
  } catch {
    ctx = null;
  }
  syncButton();
}
function apply() {
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(set.muted ? 0 : set.master, t, 0.03);
  musicVol.gain.setTargetAtTime(set.music, t, 0.03);
  sfxBus.gain.setTargetAtTime(set.sfx, t, 0.03);
}
// 손짓: 소리 길을 만들고(또는 다시 깨우고) 장면 음악을 맞춘다
let wasLocked = false; // 방금 손짓 때 소리가 잠겨 있었나(그 클릭으로 음소거를 뒤집지 않는다)
function unlock(e) {
  if (!started) return;
  if (e?.type === "pointerdown" || e?.type === "keydown") wasLocked = !running();
  try {
    sessionStorage.setItem("iceman.gesture", "1");
  } catch {}
  build();
  if (ctx && ctx.state === "suspended" && (!document.hidden || mix.hidden)) ctx.resume().catch(() => {});
}
// 이미 손짓이 있었는가(이 창이나 위 창). 컷신 모아 보기는 목록에서 누른 뒤 장 화면을 안에 띄운다.
function gestured() {
  try {
    for (let w = window; ; w = w.parent) {
      if (w.navigator.userActivation?.hasBeenActive) return true;
      if (w === w.parent) break;
    }
  } catch {}
  try {
    return sessionStorage.getItem("iceman.gesture") === "1" && performance.getEntriesByType("navigation")[0]?.type === "navigate";
  } catch {}
  return false;
}

// ── 효과음 ──
// o: volume 배율, cat 종류(표 값을 바꿀 때), at [x, z] 소리가 난 자리(멀면 작게), rate 높낮이, delay 초 뒤에, offset 소리의 이 지점부터
function play(name, o = {}) {
  const def = SFX[name];
  if (!def || !running() || set.muted) return null;
  const cat = o.cat ?? def.cat ?? "self",
    level = (mix[cat] ?? 0) * def.v * (o.volume ?? 1);
  if (level <= 0) return null;
  let near = 1;
  if (o.at && listener) {
    near = clamp(1 - (Math.hypot(o.at[0] - listener[0], o.at[1] - listener[1]) - 8) / 36) ** 1.5; // 8m까지 그대로, 44m 밖은 안 들림
    if (near < 0.03) return null;
  }
  const now = ctx.currentTime,
    when = now + (o.delay ?? 0);
  if (def.gap && when - (lastAt.get(name) ?? -9) < def.gap) return null;
  if (voices.size >= MAX_VOICES && cat !== "cut" && cat !== "big") return null;
  lastAt.set(name, when);
  const buf = buffers.get(name),
    rate = (o.rate ?? 1) * (def.vary ? 1 + (Math.random() * 2 - 1) * def.vary : 1);
  if (buf) return emit(buf, cat, level * near, when, o.offset ?? 0, rate);
  // 아직 못 받았다: 컷신 소리는 받는 대로 그만큼 지난 자리부터 내고, 나머지는 이번만 건너뛴다(받아 두기만)
  const id = cut?.id;
  load(name).then((b) => b && cat === "cut" && cut?.id === id && running() && emit(b, cat, level * near, ctx.currentTime, (o.offset ?? 0) + Math.max(0, ctx.currentTime - when), rate));
  return null;
}
function emit(buf, cat, level, when, offset, rate) {
  if (offset >= buf.duration - 0.05) return null;
  try {
    const src = ctx.createBufferSource(),
      gain = ctx.createGain();
    src.buffer = buf;
    src.playbackRate.value = rate;
    gain.gain.value = level;
    src.connect(gain).connect(sfxBus);
    const voice = { src, gain, cat };
    voices.add(voice);
    if (cat === "cut") cutVoices.add(voice);
    src.onended = () => {
      voices.delete(voice);
      cutVoices.delete(voice);
      gain.disconnect();
    };
    src.start(when, offset);
    return voice;
  } catch {
    return null;
  }
}
function stopVoice(v, fade = 0.2) {
  try {
    const t = ctx.currentTime;
    v.gain.gain.cancelScheduledValues(t);
    v.gain.gain.setTargetAtTime(0, t, fade / 3);
    v.src.stop(t + fade);
  } catch {}
}

// ── 배경음악: 같은 곡을 CROSS초 겹쳐 이어 붙여 끝없이 돌린다 ──
function startTrack(name, buf, level, offset, fade) {
  const out = ctx.createGain(),
    len = buf.duration - EDGE * 2,
    period = len - CROSS, // 한 바퀴
    t0 = ctx.currentTime + 0.03,
    me = { name, level, out, next: 0, live: new Set(), stopped: false };
  out.gain.value = 0;
  out.gain.setTargetAtTime(level, t0, fade / 3);
  out.connect(musicBus);
  me.spawn = (at, from, first) => {
    const src = ctx.createBufferSource(),
      g = ctx.createGain(),
      dur = len - from;
    src.buffer = buf;
    src.connect(g).connect(out);
    g.gain.value = first ? 1 : 0;
    if (!first) g.gain.setValueCurveAtTime(fadeIn, at, CROSS);
    g.gain.setValueCurveAtTime(fadeOut, at + dur - CROSS, CROSS);
    src.start(at, EDGE + from, dur);
    me.live.add(src);
    src.onended = () => (me.live.delete(src), g.disconnect());
    me.next = at + dur - CROSS;
  };
  me.spawn(t0, clamp(((offset % period) + period) % period, 0, period - 0.1), true);
  return me;
}
function stopTrack(t, fade) {
  if (!t || t.stopped) return;
  t.stopped = true;
  const now = ctx.currentTime;
  t.out.gain.cancelScheduledValues(now);
  t.out.gain.setTargetAtTime(0, now, fade / 3);
  setTimeout(() => {
    for (const s of t.live) try { s.stop(); } catch {}
    t.out.disconnect();
  }, fade * 1500 + 200);
}
// name: 곡 이름(없으면 끈다), level: 크기(종류 배율이 이미 곱해진 값), offset: 곡의 이 지점부터(컷신 중간에 들어왔을 때)
function setMusic(name, level = 1, { fade = 1.5, offset = 0 } = {}) {
  if (!running()) return;
  if (!name || level <= 0) {
    wanted = null;
    if (track) stopTrack(track, fade), (track = null);
    return;
  }
  if (track?.name === name) {
    wanted = name;
    if (track.level !== level) (track.level = level), track.out.gain.setTargetAtTime(level, ctx.currentTime, fade / 3);
    return;
  }
  if (wanted === name) return; // 받는 중
  wanted = name;
  const asked = ctx.currentTime;
  load(name).then((buf) => {
    if (!buf || wanted !== name || !running() || track?.name === name) return;
    if (track) stopTrack(track, fade);
    track = startTrack(name, buf, level, offset + (ctx.currentTime - asked), fade);
    for (const k of buffers.keys()) if (k.startsWith("bgm_") && k !== name) buffers.delete(k), decoding.delete(k); // 지난 곡은 메모리에서 내린다(파일은 캐시에 남는다)
  });
}

// ── 컷신 소리: 재생 위치 t만 보고 정한다 ──
function cutFrame(id, t, hidden) {
  if (!id || t == null || mix.cut <= 0) {
    if (cut) {
      for (const v of cutVoices) stopVoice(v, 0.25); // 건너뛰었거나 끝났다: 남은 소리를 걷는다
      cut = null;
    }
    return false;
  }
  if (cut?.id !== id) {
    for (const v of cutVoices) stopVoice(v, 0.25);
    cut = { id, cues: cutCues(id), next: 0, last: null };
    for (const c of cut.cues) if (c.music) fetchFile(c.music); // 컷신에서 쓸 곡을 미리 받는다
  }
  if (t < 0) return true; // 시작 전(서버가 0.5초 뒤 시각으로 보낸다)
  const look = hidden ? 1.2 : 0.12, // 이만큼 앞의 소리는 미리 예약한다(가려진 탭은 타이머가 드물게 돈다)
    jumped = cut.last === null || t < cut.last - 0.05 || t - cut.last > (hidden ? 3 : 0.7);
  if (jumped) {
    // 처음·늦은 입장·소리가 방금 켜짐·되감기: 지금 위치의 음악을 맞추고, 아직 울리고 있을 긴 소리만 그 지점부터 낸다
    for (const v of cutVoices) stopVoice(v, 0.15);
    let music = null;
    cut.next = cut.cues.findIndex((c) => c.at > t);
    if (cut.next < 0) cut.next = cut.cues.length;
    for (const c of cut.cues.slice(0, cut.next)) {
      if ("music" in c) music = c;
      else if (t - c.at < 0.2 || t - c.at < (buffers.get(c.sfx)?.duration ?? 0) - 0.6) play(c.sfx, { volume: c.vol, rate: c.rate, offset: Math.max(0, t - c.at), cat: "cut" });
    }
    if (music) setMusic(music.music, mix.cut * (music.vol ?? 1), { fade: 0.8, offset: t - music.at });
  }
  while (cut.next < cut.cues.length && cut.cues[cut.next].at <= t + look) {
    const c = cut.cues[cut.next++];
    if ("music" in c) setMusic(c.music, mix.cut * (c.vol ?? 1), { fade: c.fade ?? 1.5 });
    else play(c.sfx, { volume: c.vol, rate: c.rate, delay: Math.max(0, c.at - t), cat: "cut" });
  }
  const soon = cut.cues.find((c, i) => i >= cut.next && c.music && c.at <= t + 4);
  if (soon) load(soon.music); // 곧 바뀔 곡은 미리 풀어 둔다
  cut.last = t;
  return true;
}

// ── 장면 따라가기: 화면이 그려질 때마다, 가려진 탭(교실 화면)에서는 타이머로 ──
let lastTick = 0;
function tick() {
  if (!running() || !follow) return;
  let s;
  try {
    s = follow();
  } catch {
    return;
  }
  if (!s) return;
  listener = role === "watch" ? null : s.at ?? null;
  const t = ctx.currentTime;
  duck.gain.setTargetAtTime(s.paused ? 0.35 : 1, t, 0.25);
  if (cutFrame(s.cut, s.t, document.hidden)) return void bright.frequency.setTargetAtTime(18000, t, 0.5);
  const m = sceneMusic(s);
  if (m) setMusic(m[0], mix.music * m[1]);
  // 색을 되찾을수록 음악이 밝아진다(0% 2.4kHz → 100% 다 열림)
  const p = s.state === "play" && s.progress != null ? clamp(s.progress) : 1;
  bright.frequency.setTargetAtTime(2400 * 7.5 ** p, t, 0.8);
}
function loop() {
  requestAnimationFrame(loop);
  lastTick = performance.now();
  tick();
}
function upkeep() {
  // 배경음악 다음 바퀴 예약, 가려진 탭에서 장면 따라가기
  if (running() && track && !track.stopped && ctx.currentTime > track.next - 1.6) track.spawn(Math.max(track.next, ctx.currentTime + 0.02), 0, false);
  if (performance.now() - lastTick > 500) tick();
}

// ── 소리 단추(오른쪽 위, 톱니 아래). 그림은 public/assets/ui/icon-sound-*.png ──
function syncButton() {
  if (!button) return;
  const locked = !running();
  button.classList.toggle("locked", locked && !set.muted);
  button.classList.toggle("muted", set.muted);
  const text = set.muted ? "소리 켜기" : locked ? "화면을 한 번 누르면 소리가 나요" : "소리 끄기";
  button.title = text;
  button.setAttribute("aria-label", text);
  button.setAttribute("aria-pressed", String(!set.muted));
}
function makeButton() {
  button = document.createElement("button");
  button.id = "soundBtn";
  button.type = "button";
  button.addEventListener("pointerdown", (e) => e.stopPropagation()); // 붓 들기(마우스 잠금)로 번지지 않게
  button.addEventListener("click", () => {
    if (wasLocked && !set.muted) return void (wasLocked = false); // 이 클릭이 소리를 켰다(끄지 않는다)
    sound.set({ muted: !set.muted });
    if (!set.muted) play("ui");
  });
  document.body.append(button);
  syncButton();
}

export const sound = {
  // 화면마다 한 번. role: solo 혼자 놀기 · student 방에 들어간 학생 · watch 교실 화면
  init(r = "solo") {
    const asked = new URLSearchParams(location.search).get("sound");
    role = MIX[asked] ? asked : MIX[r] ? r : "solo";
    mix = MIX[role];
    if (started) return;
    started = true;
    if (role === "off") return; // 소리 없는 화면: 단추도 두지 않는다
    try {
      for (const type of ["pointerdown", "keydown", "touchend"]) addEventListener(type, unlock, { capture: true, passive: true });
      addEventListener("keydown", (e) => e.code === "KeyM" && !wasLocked && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName) && sound.set({ muted: !set.muted }));
      // 단추 소리: 화면의 모든 단추에 한 번에
      addEventListener("click", (e) => e.target?.closest?.("button, select, [role=button]") && e.target.closest("button")?.id !== "soundBtn" && play("ui"), true);
      // 가려지면 쉰다(교실 화면은 계속 낸다). 돌아오면 다시 깨운다.
      document.addEventListener("visibilitychange", () => {
        if (!ctx) return;
        if (document.hidden && !mix.hidden) ctx.suspend().catch(() => {});
        else if (!document.hidden && navigator.userActivation?.hasBeenActive !== false) ctx.resume().catch(() => {});
      });
      makeButton();
      setInterval(upkeep, 300);
      requestAnimationFrame(loop);
      // 효과음은 화면이 뜬 뒤 천천히 받아 둔다(이 화면이 낼 종류만)
      const need = Object.keys(SFX).filter((k) => mix[SFX[k].cat ?? "self"] > 0);
      setTimeout(() => need.forEach((k, i) => setTimeout(() => load(k), i * 30)), 800);
      if (gestured()) build();
    } catch {}
  },
  follow: (f) => (follow = f),
  play,
  // 설정 창과 단추가 쓴다. { muted, master, music, sfx }
  settings: () => ({ ...set }),
  set(v) {
    set = { ...set, ...v };
    save();
    apply();
    syncButton();
    document.dispatchEvent(new CustomEvent("soundchange"));
  },
  // 시험·검수용: 지금 상태(브라우저에서 lab.sound.state()로 본다)
  state: () => ({
    role, ctx: ctx?.state ?? "none", muted: set.muted, music: track && { name: track.name, level: track.level, sources: track.live.size },
    wanted, voices: voices.size, cut: cut && { id: cut.id, next: cut.next, of: cut.cues.length, last: cut.last },
    loaded: [...buffers.keys()], bright: ctx ? Math.round(bright.frequency.value) : null, time: ctx?.currentTime ?? 0,
  }),
  unlock,
  // 검수용: 지금 스피커로 나가는 소리(최근 46ms)의 피크와 평균 크기(dBFS). 소리가 없으면 -Infinity
  meter() {
    if (!running()) return null;
    const x = new Float32Array(probe.fftSize);
    probe.getFloatTimeDomainData(x);
    let peak = 0, sum = 0;
    for (const v of x) (peak = Math.max(peak, Math.abs(v))), (sum += v * v);
    return { peak: +(20 * Math.log10(peak)).toFixed(1), rms: +(10 * Math.log10(sum / x.length)).toFixed(1) };
  },
  // 이 화면의 소리를 모두 끈다(컷신 모아 보기가 장 화면을 뗄 때)
  stop() {
    follow = null;
    try {
      ctx?.close();
    } catch {}
  },
};
