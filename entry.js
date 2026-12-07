// 학생 입장(PRD 6-1, 설계 9-2): 방 번호 → 명단에서 이름 고르기 → 꾸미기 → 장 화면.
// 선생님이 나눠 준 링크(play.html?c=방번호)로 열면 방 번호 칸을 건너뛴다. 닉네임은 서버가 한글·영문·숫자 8자로 거른다.
// 재접속 표(방 번호 + 토큰)는 이 기기 localStorage에 둔다.
import * as T from "three";
import { connect } from "./net.js";
import { LOOKS, cleanLook, figureLook } from "./protocol.js";
import { figure } from "./crowd.js";
import { start } from "./stage.js";

const BENCH = new URLSearchParams(location.search).has("bench"), // 성능 시험: 서버가 봇 29명 방을 열어 주고 빈 자리에 저절로 앉는다
  SEAT = BENCH ? "iceman.benchSeat" : "iceman.seat",
  $ = (s, root = document) => root.querySelector(s),
  entry = $("#entry"),
  steps = [...entry.querySelectorAll("section")];
const ERRORS = {
  nocode: "그런 방이 없어요. 교실 화면의 번호를 다시 봐 주세요.",
  locked: "지금은 들어갈 수 없어요. 선생님께 말해 주세요.",
  full: "방이 꽉 찼어요.",
  name: "한글·영어·숫자로 이름을 써 주세요.",
  stale: "그 수업은 끝났어요. 교실 화면의 번호를 넣어 주세요.",
  wait: "잠시 뒤에 다시 해 주세요.",
};
const LINK = new URLSearchParams(location.search).get("c"); // 선생님 링크·QR의 방 번호
let game = null, // 장 화면이 시작되면 서버 메시지를 거기로 넘긴다
  queue = [], // 장 화면을 불러오는 동안 온 메시지
  loading = false,
  chosen = "", // 고른 닉네임
  fullChip = null;

const isFullscreen = () => Boolean(document.fullscreenElement || document.webkitFullscreenElement);
function fullscreenMethod() {
  if (document.fullscreenEnabled === false) return;
  const root = document.documentElement;
  if (typeof root.requestFullscreen === "function") return root.requestFullscreen;
  if (document.webkitFullscreenEnabled !== false && typeof root.webkitRequestFullscreen === "function") return root.webkitRequestFullscreen;
}
async function requestFullscreen() {
  try {
    if (isFullscreen()) return;
    const root = document.documentElement, request = fullscreenMethod();
    if (!request) return;
    if (request === root.requestFullscreen) await request.call(root, { navigationUI: "hide" });
    else await request.call(root);
  } catch {
    // 전체 화면이 거절되어도 입장은 계속한다.
  }
}
function askBeforeLeaving(e) {
  e.preventDefault();
  e.returnValue = "";
}
function syncFullChip() {
  fullChip.hidden = isFullscreen();
}
function addFullChip() {
  if (!(document.fullscreenEnabled || document.webkitFullscreenEnabled) || !fullscreenMethod()) return;
  fullChip = document.createElement("button");
  fullChip.type = "button";
  fullChip.className = "fullChip";
  fullChip.textContent = "화면 크게 보기";
  fullChip.addEventListener("pointerdown", (e) => e.stopPropagation());
  fullChip.addEventListener("click", requestFullscreen);
  syncFullChip();
  document.body.append(fullChip);
  document.addEventListener("fullscreenchange", syncFullChip);
  document.addEventListener("webkitfullscreenchange", syncFullChip);
}

const seat = () => {
  try {
    return JSON.parse(localStorage.getItem(SEAT));
  } catch {
    return null;
  }
};
function show(step, error = "") {
  for (let s of steps) s.hidden = s.dataset.step !== step;
  let cur = steps.find((s) => s.dataset.step === step),
    e = cur && $(".error", cur);
  if (e) e.textContent = error;
  entry.hidden = false;
  if (step === "code") $(".codeIn").focus();
}
// forget: 수업이 끝났을 때만 재접속 표를 지운다(다른 탭에 자리를 넘긴 창은 지우지 않는다. 그 탭이 쓰고 있다)
function ended(text, forget = true) {
  loading = false;
  game = null;
  window.removeEventListener("beforeunload", askBeforeLeaving);
  document.removeEventListener("fullscreenchange", syncFullChip);
  document.removeEventListener("webkitfullscreenchange", syncFullChip);
  fullChip?.remove();
  fullChip = null;
  net.close();
  if (forget) localStorage.removeItem(SEAT);
  document.body.innerHTML = "";
  let p = document.createElement("p");
  p.className = "card";
  p.style.cssText = "color:#3b3145;font-size:22px;text-align:center";
  p.textContent = text;
  document.body.append(p);
}

const net = connect({
  onOpen(n) {
    let s = seat();
    if (s) n.send({ t: "join", code: s.code, token: s.token }); // 재접속: 같은 이름·꾸미기·칠한 상태로
    else if (BENCH) !game && !loading && (show("wait"), n.send({ t: "bench" }));
    else if (!game && !loading && /^\d{4}$/.test(LINK ?? "")) n.send({ t: "join", code: LINK });
    else if (!game && !loading) show("code");
  },
  onState: (st) => ($("#netState") ?? {}).hidden = st === "open", // 수업이 끝나 화면을 비운 뒤에도 끊김 알림이 올 수 있다
  onMessage(m) {
    if (m.t === "closed" && BENCH) return localStorage.removeItem(SEAT), net.close(), window.benchEnd?.(); // 시험 끝: 화면을 두고 결과 표를 띄운다
    if (m.t === "closed") return ended("수업이 끝났어요. 함께해 줘서 고마워요!");
    if (m.t === "kicked") return ended("선생님이 이 이름을 내보냈어요. 다시 들어오려면 선생님께 말해 주세요.");
    if (m.t === "replaced") return ended("다른 창에서 같은 이름으로 들어왔어요. 이 창은 닫아도 돼요.", false);
    if (game && m.t === "error") return ["nocode", "stale"].includes(m.why) && ended("수업이 끝났어요. 함께해 줘서 고마워요!"); // 다시 붙을 때 방이 없어졌다
    if (game) return game.message(m);
    if (loading) return queue.push(m);
    entryMessage(m);
  },
  onBinary(b) {
    if (game) game.binary(b);
    else if (loading) queue.push(b);
  },
});

function entryMessage(m) {
  if (BENCH && m.t === "benchRoom") return net.send({ t: "join", code: m.code });
  if (BENCH && m.t === "ask") return net.send({ t: "pick", name: "시험", look });
  if (BENCH && m.t === "error" && ["nocode", "stale", "locked", "full"].includes(m.why)) return localStorage.removeItem(SEAT), net.send({ t: "bench" }); // 지난 시험의 표가 낡았다
  if (BENCH && m.t === "error" && ["busy", "nobench"].includes(m.why))
    return ended(m.why === "busy" ? "수업 중이거나 다른 기기가 성능 시험 중이에요. 15분쯤 뒤에 다시 열어 주세요." : "이 서버에서는 30명 성능 시험을 할 수 없어요.", false);
  if (m.t === "error") {
    if (seat() && ["nocode", "stale", "locked", "full"].includes(m.why)) localStorage.removeItem(SEAT); // 방이 끝났거나 표가 낡았다
    return show(m.why === "name" ? "names" : "code", ERRORS[m.why] ?? "");
  }
  if (m.t === "ask") {
    $(".cls").textContent = m.cls;
    show("names", $("[data-step=names] .error").textContent);
    return $(".nameIn").focus();
  }
  if (m.t === "welcome") return enter(m);
}

// ── 방 번호 ──
const codeIn = $(".codeIn");
codeIn.addEventListener("input", () => (codeIn.value = codeIn.value.replace(/\D/g, "").slice(0, 4)));
const go = (tryFullscreen = false) => {
  if (!/^\d{4}$/.test(codeIn.value)) return show("code", "숫자 네 자리를 넣어요.");
  if (tryFullscreen) requestFullscreen();
  $("[data-step=names] .error").textContent = "";
  net.send({ t: "join", code: codeIn.value });
  history.replaceState(null, "", "?c=" + codeIn.value); // 새로고침해도 같은 방

};
$(".go").addEventListener("click", () => go(true));
codeIn.addEventListener("keydown", (e) => e.key === "Enter" && go());

// ── 닉네임 ──
const nameIn = $(".nameIn");
const nameOk = () => nameIn.value.replace(/[^가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9 ]/g, "").trim();
const nameNext = () => {
  if (!nameOk()) return show("names", ERRORS.name);
  chosen = nameOk();
  showLook();
};
$(".nameGo").addEventListener("click", nameNext);
nameIn.addEventListener("keydown", (e) => e.key === "Enter" && !e.isComposing && nameNext());

// ── 꾸미기(목도리 색, 모자, 표정, 소품). 처음 값은 무작위 ──
let look = cleanLook({}),
  preview = null;
const ROWS = [
  ["목도리 색", "color", LOOKS.colors.map((c) => ["", c])],
  ["모자", "hat", ["높은 모자", "방울 모자", "고깔모자"].map((t) => [t])],
  ["표정", "face", ["또랑또랑", "졸린 눈", "보통"].map((t) => [t])],
  ["소품", "prop", ["없음", "안경", "귀마개", "가방"].map((t) => [t])],
];
function showLook() {
  let rows = $(".rows");
  rows.replaceChildren(
    ...ROWS.map(([label, key, list]) => {
      let row = document.createElement("div"),
        b = document.createElement("b"),
        box = document.createElement("div");
      row.className = "row";
      b.textContent = label;
      list.forEach(([text, swatch], i) => {
        let btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = text;
        btn.setAttribute("aria-label", text || `${label} ${i + 1}`);
        if (swatch) (btn.className = "swatch"), (btn.style.background = swatch);
        btn.setAttribute("aria-pressed", look[key] === i);
        btn.onclick = () => {
          look[key] = i;
          box.querySelectorAll("button").forEach((x, j) => x.setAttribute("aria-pressed", j === i));
          preview?.set(look);
        };
        box.append(btn);
      });
      row.append(b, box);
      return row;
    }),
  );
  show("look");
  preview ??= lookPreview($(".look canvas"));
  preview.set(look);
}
$(".done").addEventListener("click", () => {
  requestFullscreen();
  show("wait");
  net.send({ t: "pick", name: chosen, look });
});

// 꾸미기 미리보기: 내 눈사람이 천천히 돈다(장 화면과 같은 모양 함수, 간단한 조명)
function lookPreview(canvas) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }),
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(30, canvas.width / canvas.height, 0.1, 20),
    mesh = new T.Mesh(new T.BufferGeometry(), new T.MeshLambertMaterial({ vertexColors: true }));
  renderer.setSize(canvas.width / 2, canvas.height / 2, false);
  renderer.setPixelRatio(2);
  scene.add(mesh, new T.AmbientLight("#fff", 1.6), new T.DirectionalLight("#fff", 1.6).translateX(2).translateY(3).translateZ(4));
  camera.position.set(0, 1.2, 4.6);
  camera.lookAt(0, 0.85, 0);
  let alive = true;
  (function spin(t) {
    if (!alive) return;
    mesh.rotation.y = Math.sin(t / 1500) * 0.7;
    renderer.render(scene, camera);
    requestAnimationFrame(spin);
  })(0);
  return {
    set(l) {
      mesh.geometry.dispose();
      mesh.geometry = figure(0, 0, figureLook(l));
    },
    dispose() {
      alive = false;
      mesh.geometry.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

// ── 장 화면으로 ── 불러오는 동안 온 메시지(스냅숏 등)는 모아 두었다가 넘긴다.
async function enter(w) {
  loading = true;
  window.addEventListener("beforeunload", askBeforeLeaving);
  try {
    localStorage.setItem(SEAT, JSON.stringify({ code: w.code, token: w.token }));
    show("wait");
    preview?.dispose();
    preview = null;
    const started = await start({ online: { net, welcome: w } });
    if (!loading) return started.dispose();
    game = started;
  } catch (e) {
    if (!loading) return;
    console.error(e);
    return ended("화면을 불러오지 못했어요. 새로고침해 주세요.", false);
  }
  loading = false;
  entry.hidden = true;
  addFullChip();
  for (let m of queue) m instanceof ArrayBuffer ? game.binary(m) : game.message(m);
  queue = [];
}
