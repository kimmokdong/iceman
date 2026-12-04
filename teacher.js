// 선생님 화면 최소판(PRD 19장, UI·UX 설계 10장): 방 만들기 → 대기(큰 방 번호, 입장 현황, 입장 잠금, 시작) → 진행(진행률, 구역, 연결 끊김, 일시정지).
// 1장 끝: 남은 곳 채우기·다음 장으로·컷신 건너뛰기, 장 전환 내레이션 자막(M3).
// shortcut: 3D 보기, 카운트다운·축제·엔딩 버튼은 이후에 더한다.
import { connect } from "./net.js";
import { CUTS } from "./cutscenes.js";

const $ = (s) => document.querySelector(s),
  SAVED = "iceman.teacher",
  ZONES = []; // 구역 이름은 서버가 장 자료(zoneNames)로 보낸다
const create = $("#create"),
  room = $("#room"),
  error = create.querySelector(".error");
let state = null;

const saved = () => {
  try {
    return JSON.parse(localStorage.getItem(SAVED));
  } catch {
    return null;
  }
};
const net = connect({
  onOpen(n) {
    let s = saved();
    if (s) n.send({ t: "teacher", code: s.code, token: s.token });
    else show(null);
  },
  onState: (st) => ($("#netState").hidden = st === "open"),
  onMessage(m) {
    if (m.t === "room" || m.t === "error") make.disabled = false; // 답이 오면 다시 누를 수 있다
    if (m.t === "room") {
      localStorage.setItem(SAVED, JSON.stringify({ code: m.code, token: m.token }));
      return show(m);
    }
    if (m.t === "closed") {
      localStorage.removeItem(SAVED);
      return show(null);
    }
    if (m.t === "replaced") return (document.body.innerHTML = "<p class='card'>다른 창에서 이 방을 열었어요. 이 창은 닫아도 돼요.</p>");
    if (m.t === "error") {
      if (m.why === "nocode") localStorage.removeItem(SAVED), show(null);
      error.textContent =
        { pass: "비밀번호가 맞지 않아요.", wait: `잠시 뒤에 다시 해 주세요 (${m.secs}초).`, rooms: "지금은 방을 더 열 수 없어요.", names: "명단에 이름을 한 명 이상 넣어 주세요." }[m.why] ?? "";
      if (m.why === "pass" && m.secs) error.textContent += ` 잠시 뒤에 다시 해 주세요 (${m.secs}초).`;
    }
  },
});

// ── 방 만들기 ──
const lines = () =>
  create
    .querySelector("[name=names]")
    .value.split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
create.querySelector("[name=names]").addEventListener("input", () => {
  let n = lines().length;
  create.querySelector(".count").textContent = n ? `${Math.min(n, 30)}명${n > 30 ? " (30명까지만 들어가요)" : ""}` : "";
});
const make = create.querySelector("[name=make]");
make.addEventListener("click", () => {
  if (!net.open()) return (error.textContent = "서버와 연결되지 않았어요. 잠시 뒤에 다시 눌러 주세요.");
  error.textContent = "";
  make.disabled = true; // 두 번 눌러 방이 둘 생기지 않게
  net.send({ t: "create", pass: create.querySelector("[name=pass]").value, cls: create.querySelector("[name=cls]").value, names: lines().slice(0, 30) });
});

// ── 방 화면 ──
function show(m) {
  state = m;
  create.hidden = !!m;
  room.hidden = !m;
  if (!m) return;
  let online = m.online.filter(Boolean).length;
  room.dataset.phase = m.phase;
  room.querySelector(".title").textContent = `우리가 되찾은 크리스마스 · ${m.cls} · 방 ${m.code}`;
  room.querySelector(".online").textContent = `접속 ${online}명`;
  room.querySelector(".code").textContent = m.code;
  // 명단 격자: 들어온 이름은 진하게, 골랐지만 끊긴 이름은 흐리게 표시(이름은 글자로만 넣는다)
  let ul = room.querySelector(".roster");
  ul.replaceChildren(
    ...m.names.map((name, i) => {
      let li = document.createElement("li");
      li.textContent = name;
      li.className = m.online[i] ? "on" : m.taken[i] ? "lost" : "";
      return li;
    }),
  );
  room.querySelector(".progress").textContent = `진행 ${Math.round(m.progress * 100)}%`;
  room.querySelector(".zones").textContent = m.zones.map((z, i) => `${m.zoneNames?.[i] ?? ZONES[i] ?? "구역 " + (i + 1)} ${Math.round(z * 100)}`).join(" · ");
  const boss = room.querySelector(".bossProgress"), help = room.querySelector("[name=help]");
  const fighting = m.phase === "boss";
  room.querySelector(".progress").hidden = room.querySelector(".zones").hidden = fighting;
  boss.hidden = help.hidden = !fighting;
  if (fighting) {
    boss.textContent = `보스 정화량 ${m.boss.points} / ${m.boss.goal}`;
    help.disabled = m.boss.help;
    help.textContent = m.boss.help ? "도와주는 중" : "도와주기";
  }
  let lost = m.names.filter((_, i) => m.taken[i] && !m.online[i]);
  room.querySelector(".lost").textContent = lost.length ? "연결 끊김: " + lost.join(", ") : "";
  room.querySelector("[name=lock]").textContent = m.locked ? "입장 잠금 풀기" : "입장 잠금";
  room.querySelector("[name=lock]").classList.toggle("on", m.locked);
  room.querySelector("[name=pause]").textContent = m.paused ? "재개" : "일시정지";
}
room.querySelector("[name=lock]").addEventListener("click", () => net.send({ t: "lock", v: !state.locked }));
room.querySelector("[name=start]").addEventListener("click", () => net.send({ t: "start" }));
room.querySelector("[name=pause]").addEventListener("click", () => net.send({ t: "pause", v: !state.paused }));
room.querySelector("[name=help]").addEventListener("click", () => net.send({ t: "help" }));
room.querySelector("[name=fill]").addEventListener("click", () => {
  if (confirm("남은 곳을 모두 채우고 장을 마칠까요?")) net.send({ t: "fill" });
});
room.querySelector("[name=next]").addEventListener("click", () => {
  if (confirm("지금 장을 마치고 다음 장으로 갈까요?")) net.send({ t: "next" });
});
room.querySelector("[name=skip]").addEventListener("click", () => net.send({ t: "skip" }));
// 장 전환 내레이션(PRD 13장): 학생 화면과 같은 서버 시각으로 자막을 띄워 선생님이 읽어 준다
setInterval(() => {
  let cut = state?.phase === "cut" && state.cut && CUTS[state.cut.id],
    el = room.querySelector(".narration");
  if (!cut) return void (el.textContent = "");
  let t = (net.serverNow() - state.cut.at) / 1000,
    sub = cut.subs.find((s) => t >= s.at && t < s.at + s.secs);
  el.textContent = sub ? sub.text : "";
}, 250);
room.querySelector("[name=close]").addEventListener("click", () => {
  if (confirm("정말 방을 닫을까요? 학생들이 모두 나가고 명단이 지워져요.")) net.send({ t: "close" });
});
