import { CUTS } from "./cutscenes.js";
import { COUNT_MS } from "./ceremony.js";

const params = new URLSearchParams(location.search);
const entries = [
  { id: "prologue", title: "프롤로그 · 동화책 속으로", query: "" },
  { id: "ch1end", title: "1장 끝 · 숲이 깨어나요", query: "prologue=0", setup: "complete", nextChapter: 2 },
  { id: "ch2end", title: "2장 끝 · 마을의 시간이 흘러요", query: "ch=2", setup: "complete", nextChapter: 3 },
  { id: "ch3intro", title: "3장 시작 · 봉인석 안내", query: "ch=3" },
  { id: "bossIntro", title: "보스 등장 · 잉크 정령", query: "ch=3", setup: "wakeSealsForLab" },
  { id: "ch3end", title: "3장 끝 · 별을 되찾았어요", query: "ch=3", setup: "wakeSealsForLab" },
  { id: "return", title: "마을 귀환", query: "scene=return" },
  { id: "lightUp", title: "트리 점등", query: "scene=return" },
  { id: "ending", title: "에필로그 · 단체 사진과 동화책", query: new URLSearchParams({ scene: "ending", cls: params.get("cls") || "우리 반" }).toString() },
];

const get = (id) => document.getElementById(id);
const list = get("cut-list");
const player = get("cut-player");
const stage = get("cut-stage");
const veil = get("cut-veil");
const message = get("cut-message");
const result = get("cut-result");
const controls = get("cut-controls");
const clock = get("cut-time");
const all = get("cut-marathon");
const waitSeconds = Math.min(60, Number(params.get("wait")) || 60);
let current = null;
let focusOnList = all;
let autoNext;
let idle;

const entryButtons = entries.map((entry, index) => {
  const item = document.createElement("li");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cuts-gold";
  const duration = document.createElement("span");
  duration.className = "cuts-chip";
  const seconds = CUTS[entry.id].dur + (entry.id === "lightUp" ? CUTS.lightingPrep.dur : 0);
  duration.textContent = `${seconds}초`;
  button.append(entry.title, duration);
  button.addEventListener("click", () => {
    focusOnList = button;
    play(index);
  });
  item.append(button);
  get("cut-entries").append(item);
  return button;
});

all.addEventListener("click", () => {
  focusOnList = all;
  play(0, true);
});

// 소리(M7): 장 화면을 떼기 전에 그 화면의 소리를 끈다(다시 보기·다음에서 앞 컷신 소리가 남지 않게)
function hush(frame) {
  try {
    frame?.contentWindow?.lab?.sound?.stop();
  } catch {}
}

function clearPlayback() {
  clearTimeout(autoNext);
  clearTimeout(idle);
  if (current) {
    cancelAnimationFrame(current.poll);
    hush(current.frame);
    current.frame?.remove();
    current = null;
  }
  controls.hidden = true;
}

function showList() {
  clearPlayback();
  player.hidden = true;
  list.hidden = false;
  focusOnList.focus();
}

function showStatus(text, actions = "") {
  veil.hidden = false;
  message.textContent = text;
  result.hidden = !actions;
  for (const button of result.children) {
    button.hidden = actions === "list" && button.dataset.action !== "list";
  }
  message.focus({ preventScroll: true });
}

function play(index, continuous = false) {
  clearPlayback();
  const entry = entries[index];
  const frame = document.createElement("iframe");
  const url = new URL("./stage.html", location.href);
  url.search = entry.query;
  frame.src = url.href;
  frame.title = entry.title;
  frame.inert = true;
  list.hidden = true;
  player.hidden = false;
  showStatus("불러오는 중…");
  for (const button of player.querySelectorAll('[data-action="next"]')) {
    button.disabled = index === entries.length - 1;
  }
  const run = current = { entry, index, continuous, frame, deadline: performance.now() + 1000 * Math.max(0.1, waitSeconds) };
  stage.replaceChildren(frame);
  run.poll = requestAnimationFrame(() => follow(run));
}

function doAction(action) {
  if (action === "list") return showList();
  if (!current) return;
  if (action === "replay") play(current.index, current.continuous);
  if (action === "next" && current.index < entryButtons.length - 1) play(current.index + 1, current.continuous);
}

player.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (button) doAction(button.dataset.action);
});

function onKey(event) {
  if (player.hidden || event.altKey || event.ctrlKey || event.metaKey) return;
  const action = { Escape: "list", r: "replay", n: "next" }[event.key === "Escape" ? event.key : event.key.toLowerCase()];
  if (!action) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (!event.repeat) doAction(action);
}

window.addEventListener("keydown", onKey, true);
window.addEventListener("pointermove", showControls);
controls.addEventListener("focusin", showControls);
controls.addEventListener("focusout", showControls);

function showControls() {
  if (!current?.frame.isConnected || !veil.hidden) return;
  controls.hidden = false;
  positionControls(current.frame.contentDocument);
  clearTimeout(idle);
  idle = setTimeout(() => {
    if (!controls.contains(document.activeElement) || !controls.matches(":focus-visible, :has(:focus-visible)")) {
      controls.hidden = true;
    }
  }, 3000);
}

function positionControls(doc) {
  if (controls.hidden) return;
  const right = innerWidth - 16;
  const left = right - controls.offsetWidth;
  let bottom = innerHeight - 14;
  // 게임의 단추와 그때 보이는 자막의 실제 위치만큼 띠를 올린다.
  const boxes = [...doc.querySelectorAll(".skipCut:not([hidden]), #cutSub:not([hidden])")]
    .map((el) => el.getBoundingClientRect()).sort((a, b) => b.top - a.top);
  for (const box of boxes) {
    if (!box.height || box.left >= right || box.right + 8 <= left ||
        box.top >= bottom || box.bottom + 8 <= bottom - controls.offsetHeight) continue;
    bottom = box.top - 8;
  }
  controls.style.bottom = `${innerHeight - bottom}px`;
}

function bindFrame(run, doc) {
  run.doc = doc;
  const child = doc.defaultView;
  child.addEventListener("pointermove", showControls);
  child.addEventListener("keydown", onKey, true);
  const style = doc.createElement("style");
  // 검수 화면에는 원래 자막과 단추, 점등 숫자만 남긴다.
  style.textContent = `
    #hud > :not(.lightCount), #touchUi { display: none !important; }
    #world { pointer-events: none; }
  `;
  doc.head.append(style);
}

function startHooks(run, lab) {
  const { entry } = run;
  if (!run.setupDone && entry.setup) {
    lab.paint[entry.setup](1);
    run.setupDone = true;
  }
  if (entry.id === "ch3end" && !run.bossCleared && lab.cut.id() === "bossIntro") {
    lab.cut.skip();
    lab.paint.bossPointsForLab(1);
    run.bossCleared = true;
  }
  if (entry.id !== "lightUp") return;
  const night = lab.ceremony();
  if (lab.cut.id() === "return") lab.cut.skip();
  if (night.phase === "lighting" && !night.cut && night.countAt == null) lab.countdown();
}

function follow(run) {
  if (current !== run) return;
  const { entry, frame } = run;
  try {
    const doc = frame.contentDocument;
    const lab = frame.contentWindow.lab;
    if (lab?.paint && typeof lab.cut?.id === "function" && typeof lab.cut.time === "function") {
      if (run.doc !== doc) bindFrame(run, doc);
      startHooks(run, lab);
      const id = lab.cut.id();
      const time = lab.cut.time();
      const night = entry.id === "lightUp" ? lab.ceremony() : null;
      const counting = night?.phase === "lighting" && night.countAt != null && !id && night.now >= night.countAt;
      const playing = (id === entry.id || (night && id === "lightingPrep")) && time >= 0;
      if (playing || counting) {
        clock.textContent = playing
          ? `${Math.min(time, CUTS[id].dur).toFixed(1)} / ${CUTS[id].dur}초`
          : `점등까지 ${Math.max(1, Math.ceil((night.countAt + COUNT_MS - night.now) / 1000))}초`;
        if (!run.revealed && run.readyFrame) {
          run.revealed = true;
          frame.inert = false;
          veil.hidden = true;
          showControls();
        }
        // 게임이 시작 시각을 지난 프레임을 그린 뒤 가림막을 걷는다.
        run.readyFrame = true;
        if (id === entry.id && playing) run.sawMain = true;
        run.deadline = performance.now() + 60000;
      }
      if (run.sawMain && id !== entry.id && !lab.cut.active()) {
        const chapter = lab.world?.stage?.strip;
        if (!entry.nextChapter || (chapter === entry.nextChapter && lab.paint.hud.state() === "play" && !doc.querySelector("#storyBook"))) {
          return finish(run);
        }
      } else if (entry.id === "return" && run.sawMain && id === "lightingPrep") {
        return finish(run);
      }
      positionControls(doc);
    }
    if (performance.now() >= run.deadline) {
      const reason = lab?.paint && typeof lab.cut?.id === "function"
        ? "기다리던 컷신이나 다음 장이 시작되지 않았어요."
        : "게임의 검수 기능을 찾지 못했어요.";
      return fail(run, reason);
    }
    run.poll = requestAnimationFrame(() => follow(run));
  } catch (error) {
    fail(run, error);
  }
}

function finish(run) {
  hush(run.frame);
  run.frame.remove();
  controls.hidden = true;
  if (run.continuous && run.index < entries.length - 1) {
    showStatus("다음 컷신을 준비하고 있어요…");
    autoNext = setTimeout(() => play(run.index + 1, true), 1500);
  } else {
    showStatus("끝났어요", "all");
  }
}

function fail(run, reason) {
  console.error(`컷신을 불러오지 못했어요. (${run.entry.title})`, reason);
  hush(run.frame);
  run.frame.remove();
  current = null;
  controls.hidden = true;
  showStatus("이 컷신을 불러오지 못했어요", "list");
}
