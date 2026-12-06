// HUD 상태 기계와 기본 HUD(시스템 설계 6-1, UI·UX 설계 4·6장).
// 상태는 값 하나(root의 data-state)이고 CSS가 상태마다 보일 요소를 정한다. 겹침(일시정지, 얼어붙음)은 따로 쌓는다.
// 상태: wait 대기, cutscene 컷신, play 플레이, boss 보스전, lighting 점등식, festival 축제, ending 엔딩
// 물감병: 빈 병 그림(public/assets/ui/icon-bottle.png, 128px) 뒤에 물감 층을 둥근 몸통 안쪽 원(중심 63.5,79 반지름 38)으로 잘라 채운다.
// 병 안쪽 바닥 y=117, 꼭대기(목 아래) y=41. 병 테두리 그림이 물감 가장자리를 덮는다.
import { sound } from "./sound.js";
import { L, Lh } from "./lines.js"; // 게임 속 글은 대사.md에서 읽는다

const LEVEL_EMPTY = 117,
  LEVEL_FULL = 41,
  BOTTLE =
    '<svg viewBox="0 0 128 128" aria-hidden="true"><defs><clipPath id="bottleIn"><circle cx="63.5" cy="79" r="38"/><rect x="47" y="38" width="34" height="12"/></clipPath>' +
    '<linearGradient id="paintLayers" gradientUnits="userSpaceOnUse" x1="0" y1="117" x2="0" y2="41"><stop offset="0" stop-color="#5b8fd6"/><stop offset=".35" stop-color="#7fc17a"/><stop offset=".65" stop-color="#f2c94c"/><stop offset="1" stop-color="#ee7b8c"/></linearGradient>' +
    '<linearGradient id="rainbowLayers" gradientUnits="userSpaceOnUse" x1="45" y1="42" x2="83" y2="113"><stop offset="0" stop-color="#ee637d"/><stop offset=".2" stop-color="#fca55d"/><stop offset=".4" stop-color="#f6db70"/><stop offset=".6" stop-color="#75ce96"/><stop offset=".8" stop-color="#72adef"/><stop offset="1" stop-color="#9c69e7"/></linearGradient></defs>' +
    `<g clip-path="url(#bottleIn)"><rect class="level" x="0" y="${LEVEL_EMPTY}" width="128" height="128" fill="url(#paintLayers)" opacity=".88"/></g>` +
    '<image href="/assets/ui/icon-bottle.png" width="128" height="128"/></svg>';

// onSettings({ mouse, touch, quality }): 설정이 바뀔 때, onContinue(): 「계속하기」를 누를 때(PC는 여기서 다시 붓을 든다)
// 설정은 이 기기에 저장해 다음에 열어도 그대로다. defaults는 저장된 값이 없을 때(크롬북 터치패드는 감도 1.3).
const SAVED = "iceman.settings",
  RANK = { tutorial: 0, goal: 1, guide: 1, ammo: 2, hint: 2, praise: 3 },
  GAP = { ammo: 15, guide: 20, praise: 10 },
  BOSS_GOALS = { rain: L("H-22", "잉크 비를 피해요!"), mobs: L("H-23", "몬스터를 정화해요!"), cover: L("H-24", "팔을 내리면 다시 쏴요!") };
export function createHud({ title, goal, max = 30, defaults = {}, onSettings, onSettingsOpen, onContinue, watch = false }) {
  const root = document.createElement("div");
  root.id = "hud";
  if (watch) root.classList.add("watchHud");
  root.dataset.state = "play";
  root.innerHTML =
    (title ? `<div class="banner big"><div><b>${title}</b><span>${goal}</span></div></div>` : "") +
    '<div class="progressSlot"></div>' +
    `<div class="people" aria-label="접속 인원"><i></i><b>${watch ? 0 : 1}</b></div>` +
    '<div class="crosshair far" aria-hidden="true"><i></i></div>' +
    '<div class="fairy" hidden><i data-face="joy"></i><p><span></span><small hidden></small></p></div>' +
    `<div class="bottle" aria-label="물감">${BOTTLE}<b>0</b><em hidden></em></div>` +
    '<button class="gear" type="button" aria-label="설정"></button>' +
    '<div class="settings" role="dialog" aria-label="설정" hidden><h2>설정</h2>' +
    '<label>둘러보기 빠르기 (마우스·터치패드)<input name="mouse" type="range" min="0.5" max="2" step="0.1" value="1"></label>' +
    '<label>둘러보기 빠르기 (손가락)<input name="touch" type="range" min="0.5" max="2" step="0.1" value="1"></label>' +
    '<label>화면 품질<select name="quality"><option value="auto">자동</option><option value="low">낮게</option></select></label>' +
    '<label>소리 크기<input name="volume" type="range" min="0" max="1" step="0.05" value="0.9"></label>' +
    '<div class="pair"><label>배경음악<input name="volMusic" type="range" min="0" max="1" step="0.05" value="0.8"></label>' +
    '<label>효과음<input name="volSfx" type="range" min="0" max="1" step="0.05" value="0.9"></label></div>' +
    '<button class="resume" type="button">계속하기</button></div>' +
    (watch ? '<div class="watchChip watchPause" role="status" hidden>잠깐 멈춤</div>' : '<div class="veil pause" hidden>' + Lh("H-26", "선생님을 봐 주세요") + '</div>') +
    '<div class="veil wait">선생님이 시작하면 함께 출발해요</div>'; // 엔딩은 HUD 없이 자막만(ending.js)
  document.body.append(root);
  const boss = document.createElement("div");
  boss.className = "bossDisplay";
  boss.innerHTML = '<span class="bossPortrait" aria-hidden="true"><i class="cloud"></i><i class="crown"></i><i class="eyes"></i><i class="orb"></i><i class="arm"></i><i class="milestone">★</i></span>' +
    '<div class="bossMeter"><b>' + Lh("H-25", "색 구슬을 맞혀요!") + '</b><span class="bossGauge" aria-hidden="true"></span></div>';
  root.querySelector(".progressSlot").append(boss);
  const ice = document.createElement("div");
  ice.className = "iceStatus";
  ice.setAttribute("role", "status");
  ice.textContent = L("H-27", "❄ 얼어붙었어요!");
  root.append(ice);
  const $ = (s) => root.querySelector(s),
    banner = $(".banner"),
    cross = $(".crosshair"),
    fairy = $(".fairy"),
    bottle = $(".bottle"),
    level = $(".bottle .level"),
    count = $(".bottle b"),
    plus = $(".bottle em");
  let bannerT = 5,
    ammo = 0,
    magic = false,
    fairyT = 0,
    talk = null, // 지금 말풍선 {text, kind, rank}
    line = [], // 기다리는 말(2개까지)
    said = new Map(), // 문장 → 마지막으로 한 때
    kindAt = new Map(), // 종류 → 마지막으로 한 때
    aimState = "far",
    clock = 0;
  // 설정 창(UI 4-5): 열린 동안 내 눈사람만 멈춘다. 게임은 계속된다.
  const panel = $(".settings"),
    read = () => ({ mouse: +panel.querySelector("[name=mouse]").value, touch: +panel.querySelector("[name=touch]").value, quality: panel.querySelector("[name=quality]").value });
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(SAVED)) || {};
  } catch {}
  for (let [k, v] of Object.entries({ mouse: 1, touch: 1, quality: "auto", ...defaults, ...saved })) {
    let field = panel.querySelector(`[name=${k}]`);
    if (field) field.value = v;
  }
  panel.addEventListener("input", () => {
    try {
      localStorage.setItem(SAVED, JSON.stringify(read()));
    } catch {}
    onSettings?.(read());
  });
  const close = () => {
    panel.hidden = true;
    onContinue?.();
  };
  const open = () => {
    panel.hidden = false;
    onSettingsOpen?.();
  };
  panel.querySelector(".resume").addEventListener("click", close);
  // 소리 크기(sound.js가 이 기기에 저장한다). 0으로 내리면 음소거, 다시 올리면 풀린다. 단추·M 키로 바꾸면 여기도 따라간다.
  const vol = { volume: "master", volMusic: "music", volSfx: "sfx" },
    syncSound = () => {
      const s = sound.settings();
      for (const [name, key] of Object.entries(vol)) panel.querySelector(`[name=${name}]`).value = name === "volume" && s.muted ? 0 : s[key];
    };
  for (const [name, key] of Object.entries(vol))
    panel.querySelector(`[name=${name}]`).addEventListener("input", (e) => sound.set(name === "volume" ? (+e.target.value ? { master: +e.target.value, muted: false } : { muted: true }) : { [key]: +e.target.value }));
  document.addEventListener("soundchange", syncSound);
  syncSound();
  $(".gear").addEventListener("click", () => panel.hidden ? open() : (panel.hidden = true));
  function show(item) {
    talk = item;
    fairy.querySelector("span").textContent = item.text;
    let small = fairy.querySelector("small");
    small.textContent = item.sub;
    small.hidden = !item.sub;
    fairy.querySelector("i").dataset.face = item.face;
    fairy.hidden = false;
    fairyT = item.secs;
    sound.play("fairy");
  }
  const pulse = (el, name) => {
    el.classList.remove(name);
    void el.offsetWidth;
    el.classList.add(name);
  };

  return {
    root,
    progressSlot: $(".progressSlot"),
    boss(state, combo = false) {
      const fill = state.points / state.goal;
      boss.style.setProperty("--spread", `${Math.pow(fill, .72) * 62}px`);
      boss.classList.toggle("rainbow", state.stage === 3);
      magic = state.stage === 3 && state.points < state.goal;
      bottle.classList.toggle("rainbow", magic);
      count.textContent = magic ? "무지개" : ammo;
      boss.classList.toggle("help", state.help);
      boss.classList.toggle("covered", state.action === "cover");
      const goal = boss.querySelector("b"), text = BOSS_GOALS[state.action] ?? L("H-25", "색 구슬을 맞혀요!");
      if (goal.textContent !== text) goal.textContent = text;
      if (combo) pulse(boss, "splash");
    },
    openSettings: open,
    closeSettings: () => (panel.hidden = true),
    settingsOpen: () => !panel.hidden,
    settings: read,
    remove: () => (document.removeEventListener("soundchange", syncSound), root.remove()),
    state(s) {
      if (s === undefined) return root.dataset.state;
      root.dataset.state = s;
    },
    pause(v) {
      $(watch ? ".watchPause" : ".veil.pause").hidden = !v;
      root.classList.toggle("paused", v);
    },
    // 장 배너를 다시 크게(목표가 바뀔 때)
    goal(text) {
      if (!banner) return;
      if (text !== undefined) banner.querySelector("span").textContent = text;
      banner.classList.add("big");
      bannerT = 5;
    },
    people(n) {
      $(".people b").textContent = n;
    },
    ribbon(text) {
      const el = document.createElement("div");
      el.className = "eventRibbon";
      el.setAttribute("role", "status");
      el.textContent = text;
      el.addEventListener("animationend", () => el.remove(), { once: true });
      root.append(el);
      sound.play("done", { cat: "big", rate: 0.84 });
    },
    // 조준점 4상태(UI 4-4): restore 복원 가능, monster 몬스터, done 이미 복원됨, far 사거리 밖
    aim(state) {
      if (state === aimState) return;
      cross.classList.replace(aimState, state);
      aimState = state;
    },
    aimVisible(v) {
      cross.hidden = !v;
    },
    hit: () => pulse(cross, "hit"),
    // 물감병: 수위 = 물감 / 최대, 숫자는 지금 물감만(「18/30」으로 쓰지 않는다)
    ammo(n, gained = 0) {
      ammo = n;
      count.textContent = magic ? "무지개" : n;
      level.setAttribute("y", LEVEL_EMPTY - ((LEVEL_EMPTY - LEVEL_FULL) * n) / max);
      bottle.classList.toggle("low", n > 0 && n <= 5);
      bottle.classList.toggle("empty", n === 0);
      if (gained > 0) {
        plus.textContent = "+" + gained;
        plus.hidden = false;
        pulse(plus, "rise");
      }
    },
    shake: () => pulse(bottle, "shake"),
    slosh: () => pulse(bottle, "slosh"),
    // 요정 말풍선(UI 4-7). kind: tutorial 조작 익히기 > goal·guide 장 목표·남은 곳 > ammo 물감 부족·hint 조작 도움 > praise 칭찬.
    // 한 번에 하나, 기다리는 줄 2개. 같은 문장은 30초 동안 쉬고, 튜토리얼은 자기 반복 시간을 따른다.
    // 컷신·일시정지·점등식에는 나오지 않는다. face: joy 기쁨, surprise 놀람, worry 걱정, cheer 응원. sub: 기기별 작은 줄(UI 8장)
    // still: 줄에서 기다리다 나올 때 아직 맞는 말인지(예: 이미 붓을 들었으면 「붓을 들어요」는 버린다). 칭찬은 3초, 나머지는 8초 넘게 기다리면 버린다.
    say(text, { kind = "hint", face = "joy", sub = "", secs, still, now } = {}) {
      if (watch) return false;
      if (typeof arguments[1] === "number") secs = arguments[1]; // 옛 부름: say(글, 초)
      let rank = RANK[kind] ?? 2;
      if (kind !== "tutorial" && clock - (said.get(text) ?? -99) < 30) return false;
      if (GAP[kind] && !now && clock - (kindAt.get(kind) ?? -99) < GAP[kind]) return false;
      let item = { text, kind, rank, face, sub, secs: secs ?? (text.length > 16 ? 4 : 3), still, until: clock + (kind === "praise" ? 3 : 8) };
      if (talk?.text === text || line.some((l) => l.text === text)) return false;
      if (kind === "tutorial") line = line.filter((l) => l.kind !== "tutorial"); // 새 단계 안내가 지난 단계 안내를 밀어낸다
      said.set(text, clock);
      kindAt.set(kind, clock);
      if (!talk) show(item);
      else if (kind === "tutorial" && talk.kind === "tutorial") show(item);
      else if (now && talk.kind === "tutorial") show(item); // 단계를 마친 칭찬: 지난 단계 안내는 끝났으니 버린다
      else if (rank < talk.rank) line.unshift(talk), show(item); // 더 급한 말은 바로(끊긴 말은 줄 맨 앞)
      else line.push(item);
      line.sort((a, b) => a.rank - b.rank);
      line.length = Math.min(line.length, 2);
      return true;
    },
    quiet(kind) {
      if (kind) {
        line = line.filter((item) => item.kind !== kind && item.until > clock && (!item.still || item.still()));
        if (talk?.kind !== kind) return;
        if (line.length) return show(line.shift());
      }
      talk = null;
      line = [];
      fairy.hidden = true;
    },
    tick(dt) {
      clock += dt;
      if (banner && bannerT > 0 && (bannerT -= dt) <= 0) banner.classList.remove("big");
      let mute = root.classList.contains("paused") || ["cutscene", "lighting", "ending"].includes(root.dataset.state);
      if (mute) return void (fairy.hidden = true);
      if (talk) fairy.hidden = false;
      if (talk && (fairyT -= dt) <= 0) {
        talk = null;
        fairy.hidden = true;
        line = line.filter((l) => l.until > clock && (!l.still || l.still()));
        if (line.length) show(line.shift());
      }
    },
  };
}
