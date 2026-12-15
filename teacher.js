// 선생님 화면(PRD 19장, UI·UX 설계 10장): 시작 메뉴(움직이는 배경) → 방 만들기(비밀번호) → 대기(QR·링크·방 번호, 들어온 닉네임, 내보내기, 입장 잠금, 시작) → 진행(진행률, 구역, 연결 끊김, 일시정지).
// 1장 끝: 남은 곳 채우기·다음 장으로·컷신 건너뛰기, 장 전환 내레이션 자막(M3).
// 축제: 시간 정하기(5분·10분·자유)와 「엔딩」. 엔딩: 건너뛰기(표지로), 단체사진 PNG 내려받기. 학급명은 언제든 바꾼다(표지에 나온다).
// 교실 화면에서 이미 촬영한 캔버스를 같은 브라우저에서 받아 저장한다. 서버에 사진을 보내지 않는다.
import { connect } from "./net.js";
import qrcode from "qrcode-generator";
import { CUTS, PHOTO_CAMERA } from "./cutscenes.js";
import { clockText, countdown } from "./ceremony.js";
import { LOOKS } from "./protocol.js";
import "./lines.js"; // 컷신 자막을 대사.md의 글로 맞춘다

const $ = (s) => document.querySelector(s),
  SAVED = "iceman.teacher",
  ZONES = []; // 구역 이름은 서버가 장 자료(zoneNames)로 보낸다
const title = $("#title"),
  create = $("#create"),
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
    if (m.t === "load") {
      // 서버 여유(server/capacity.mjs): 같은 서버의 캠프젤리·캠프 페인트 접속자까지 합쳐 센다
      const now = `이 게임 방 ${m.rooms}개, ${m.players}명 접속 중`;
      for (const el of loads) {
        el.dataset.state = m.state;
        el.textContent =
          m.state === "full" ? `가득 · 지금은 새 방을 열 수 없어요. 잠시 뒤에 다시 봐 주세요 (${now})` : `${m.state === "busy" ? "혼잡" : "여유"} · 지금 약 ${m.available}명 더 들어올 수 있어요 (${now})`;
        el.hidden = false;
      }
      return;
    }
    if (m.t === "room" || m.t === "error") make.disabled = false; // 답이 오면 다시 누를 수 있다
    if (m.t === "room") {
      localStorage.setItem(SAVED, JSON.stringify({ code: m.code, token: m.token }));
      return show(m);
    }
    if (m.t === "closed") {
      localStorage.removeItem(SAVED);
      return show(null);
    }
    if (m.t === "try") {
      localStorage.setItem("iceman.seat", JSON.stringify({ code: m.code, token: m.token })); // 학생 화면(entry.js)이 이 표로 「선생님」 자리에 들어온다
      if (trialTab && !trialTab.closed) trialTab.location.href = "./play.html?sound=solo"; // 혼자라 교실 화면이 없다: 컷신 소리·음악도 이 탭에서 낸다
      else alert("새 탭이 막혔어요. 주소창에 play.html 을 열면 선생님 자리로 들어가요.");
      return;
    }
    if (m.t === "replaced") return (document.body.innerHTML = "<p class='card'>다른 창에서 이 방을 열었어요. 이 창은 닫아도 돼요.</p>");
    if (m.t === "error") {
      if (m.why === "nocode") localStorage.removeItem(SAVED), show(null);
      error.textContent =
        { pass: "비밀번호가 맞지 않아요.", wait: `잠시 뒤에 다시 해 주세요 (${m.secs}초).`, rooms: "지금은 서버에 사람이 많아 새 방을 열 수 없어요. 잠시 뒤에 다시 만들어 주세요." }[m.why] ?? "";
      if (m.why === "pass" && m.secs) error.textContent += ` 잠시 뒤에 다시 해 주세요 (${m.secs}초).`;
    }
  },
});

// ── 시작 메뉴 → 방 만들기 ──
title.querySelector("[name=host]").addEventListener("click", () => {
  title.hidden = true;
  create.hidden = false;
  create.querySelector("[name=pass]").focus();
});
create.querySelector("[name=back]").addEventListener("click", () => show(null));
create.querySelector("[name=pass]").addEventListener("keydown", (e) => e.key === "Enter" && make.click());
const make = create.querySelector("[name=make]");
make.addEventListener("click", () => {
  if (!net.open()) return (error.textContent = "서버와 연결되지 않았어요. 잠시 뒤에 다시 눌러 주세요.");
  error.textContent = "";
  make.disabled = true; // 두 번 눌러 방이 둘 생기지 않게
  net.send({ t: "create", pass: create.querySelector("[name=pass]").value, cls: create.querySelector("[name=cls]").value });
});

// ── 서버 여유(시작 메뉴·방 만들기 화면에서만 10초마다 묻는다) ──
const loads = document.querySelectorAll(".load");
const askLoad = () => !state && net.open() && net.send({ t: "load" });
setInterval(askLoad, 10000);

// ── 방 화면 ──
function show(m) {
  state = m;
  askLoad();
  title.hidden = !!m;
  create.hidden = true;
  room.hidden = !m;
  document.body.classList.toggle("inRoom", !!m);
  if (!m) {
    endedSince = null;
    return liveView(false);
  }
  joinLink(m.code);
  let online = m.online.filter(Boolean).length;
  room.dataset.phase = m.phase;
  room.querySelector(".title").textContent = `우리가 되찾은 크리스마스 · ${m.cls} · 방 ${m.code}`;
  room.querySelector(".online").textContent = `접속 ${online}명`;
  room.querySelector(".code").textContent = m.code;
  // 명단 격자: 들어온 이름은 진하게, 골랐지만 끊긴 이름은 흐리게 표시(이름은 글자로만 넣는다)
  let ul = room.querySelector(".roster");
  ul.replaceChildren(
    ...m.names.flatMap((name, i) => {
      if (name == null) return []; // 내보낸 자리
      let li = document.createElement("li"),
        b = document.createElement("button");
      li.textContent = name;
      li.className = m.online[i] ? "on" : m.taken[i] ? "lost" : "";
      b.type = "button";
      b.textContent = "×";
      b.setAttribute("aria-label", name + " 내보내기");
      b.onclick = () => confirm(`「${name}」을(를) 내보낼까요?`) && net.send({ t: "kick", i });
      if (name !== "선생님") li.append(b);
      return [li];
    }),
  );
  room.querySelector(".progress").textContent = `진행 ${Math.round(m.progress * 100)}%`;
  room.querySelector(".zones").textContent = m.zones.map((z, i) => `${m.zoneNames?.[i] ?? ZONES[i] ?? "구역 " + (i + 1)} ${Math.round(z * 100)}`).join(" · ");
  const boss = room.querySelector(".bossProgress"), help = room.querySelector("[name=help]");
  const fighting = m.phase === "boss";
  const sceneName = m.cut?.id === "prologue" ? "프롤로그" : { return: "귀환", lighting: "점등식", festival: "축제", ending: "엔딩", ended: "엔딩 · 표지" }[m.phase];
  if (document.activeElement !== clsIn) clsIn.value = m.cls; // 고치는 중에는 덮어쓰지 않는다
  const scene = room.querySelector(".sceneName");
  scene.textContent = sceneName ?? "";
  scene.hidden = !sceneName;
  room.querySelector(".cutTitle").textContent = (m.cut?.id === "prologue" ? "프롤로그예요." : "장 전환 중이에요.") + " 자막을 읽어 주세요.";
  room.querySelector(".progress").hidden = room.querySelector(".zones").hidden = fighting || !!sceneName;
  boss.hidden = help.hidden = !fighting;
  if (fighting) {
    boss.textContent = `보스 정화량 ${Math.floor(m.boss.points)} / ${m.boss.goal}`; // 봉인석 도움은 소수로 쌓인다
    help.disabled = m.boss.help;
    help.textContent = m.boss.help ? "도와주는 중" : "도와주기";
  }
  let lost = m.names.filter((n, i) => n != null && m.taken[i] && !m.online[i]);
  room.querySelector(".lost").textContent = lost.length ? "연결 끊김: " + lost.join(", ") : "";
  room.querySelector("[name=lock]").textContent = m.locked ? "입장 잠금 풀기" : "입장 잠금";
  room.querySelector("[name=lock]").classList.toggle("on", m.locked);
  room.querySelector("[name=pause]").textContent = m.paused ? "재개" : "일시정지";
  room.querySelector(".trial").hidden = m.phase !== "wait";
  liveView(m.phase !== "wait" && !m.trial);
  updatePhotoButton();
}
// 학생 입장 링크와 QR: 같은 주소의 play.html?c=방번호
let linkFor = "";
function joinLink(code) {
  if (linkFor === code) return;
  linkFor = code;
  const url = `${location.origin}/play.html?c=${code}`;
  room.querySelector(".url").textContent = url;
  drawQr(room.querySelector(".qr"), url);
}
room.querySelector("[name=copy]").addEventListener("click", async (e) => {
  const url = room.querySelector(".url").textContent;
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    getSelection().selectAllChildren(room.querySelector(".url")); // http(학교 내부망) 등 클립보드를 못 쓰면 골라 두어 Ctrl+C
    document.execCommand("copy");
  }
  e.target.textContent = "복사했어요";
  setTimeout(() => (e.target.textContent = "링크 복사"), 1500);
});
// QR(qrcode-generator): 오류 정정 M, 크기는 주소 길이에 맞춰 저절로. SVG 글자는 라이브러리가 만든 것이고 주소는 우리 주소뿐이다.
function drawQr(box, url) {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  box.innerHTML = qr.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
}
// 교실 화면: 시작하면(시험 모드가 아니면) 같은 탭에 띄운다. 새 창은 브라우저가 막을 수 있고, 따로 열기를 잊으면 음악·컷신 소리가 아무 데서도 나지 않았다.
const stage = $("#stage"), panelBtn = room.querySelector("[name=panel]");
function liveView(on) {
  document.body.classList.toggle("live", on);
  stage.hidden = !on;
  if (on && !stage.src) {
    stage.src = "./stage.html?watch=room";
    // 교실 화면을 누른 뒤에도 단축키(스페이스: 일시정지)가 듣게 한다(같은 출처)
    stage.addEventListener("load", () => stage.contentWindow.addEventListener("keydown", hotkey));
  }
  if (!on && stage.src) stage.removeAttribute("src");
}
function hotkey(e) {
  if (e.code !== "Space" || e.repeat || !state || !["play", "boss"].includes(state.phase) || e.target.closest?.("input, textarea")) return;
  e.preventDefault();
  net.send({ t: "pause", v: !state.paused });
}
addEventListener("keydown", hotkey);
panelBtn.addEventListener("click", () => {
  const open = room.classList.toggle("folded");
  panelBtn.setAttribute("aria-expanded", String(!open));
  panelBtn.textContent = open ? "선생님 메뉴" : "선생님 메뉴 접기";
});
room.querySelector("[name=lock]").addEventListener("click", () => net.send({ t: "lock", v: !state.locked }));
// 시험 모드: 명단 밖 「선생님」 자리로 새 탭(학생 화면)을 열고 시작한다. 팝업 막힘을 피하려고 누른 순간 빈 탭부터 연다.
let trialTab = null;
room.querySelector("[name=start]").addEventListener("click", () => {
  if (room.querySelector("[name=trial]").checked) {
    trialTab = window.open("about:blank", "_blank");
    net.send({ t: "try" });
  }
  net.send({ t: "start" });
});
room.querySelector("[name=pause]").addEventListener("click", () => net.send({ t: "pause", v: !state.paused }));
room.querySelector("[name=help]").addEventListener("click", () => net.send({ t: "help" }));
room.querySelector("[name=fill]").addEventListener("click", () => {
  if (confirm("남은 곳을 모두 채우고 장을 마칠까요?")) net.send({ t: "fill" });
});
room.querySelector("[name=next]").addEventListener("click", () => {
  if (confirm("지금 장을 마치고 다음 장으로 갈까요?")) net.send({ t: "next" });
});
room.querySelector("[name=skip]").addEventListener("click", () => net.send({ t: "skip" }));
// 축제 시간(PRD 19장): 5분·10분·자유. 끝나거나 「엔딩」을 누르면 엔딩으로
for (const b of room.querySelectorAll("[name=festival]")) b.addEventListener("click", () => net.send({ t: "festivalTime", min: +b.value }));
room.querySelector("[name=ending]").addEventListener("click", () => {
  if (confirm("정말 엔딩으로 갈까요?")) net.send({ t: "ending" });
});
// 학급명(PRD 19장): 20자까지, 서버가 글자를 걸러 모두에게 알린다
const clsIn = room.querySelector("[name=clsName]"),
  saveCls = () => net.send({ t: "cls", v: clsIn.value });
room.querySelector("[name=clsSave]").addEventListener("click", saveCls);
clsIn.addEventListener("keydown", (e) => e.key === "Enter" && saveCls());
const photoButton = room.querySelector("[name=photo]");
// 표지에서 새로고침하면 교실 화면이 늦게 열린다. 사진을 기다린 뒤 대체 그림은 명시해서 제공한다.
let endedSince = null;
function updatePhotoButton() {
  if (state?.phase !== "ended") endedSince = null;
  else endedSince ??= performance.now();
  if (!state?.photo) return;
  const ready = !!classPhoto();
  const waiting = !ready && (endedSince === null || performance.now() - endedSince < 8000);
  const label = ready ? "사진 내려받기" : waiting ? "촬영 준비 중" : "그림으로 내려받기";
  if (photoButton.disabled !== waiting) photoButton.disabled = waiting;
  if (photoButton.textContent !== label) photoButton.textContent = label;
}
function classPhoto() {
  try {
    const source = state.trial ? trialTab : stage.contentWindow;
    const shot = source?.lab?.classPhoto?.();
    return Number(shot?.dataset.people) === state.photo.length ? shot : null;
  } catch {
    return null; // 시험 탭을 닫거나 다른 주소로 이동한 경우
  }
}
photoButton.addEventListener("click", () => {
  if (!state?.photo) return;
  const shot = classPhoto();
  if (shot || state.phase === "ended") downloadPhoto(state.photo, state.cls, shot);
});
// 장 전환 내레이션(PRD 13장): 학생 화면과 같은 서버 시각으로 자막을 띄워 선생님이 읽어 준다
setInterval(() => {
  if (state?.photo && photoButton.textContent !== "사진 내려받기") updatePhotoButton();
  const now = net.serverNow(), digits = room.querySelector(".lightCount");
  const text = state?.phase === "lighting" && !state.cut ? countdown(state.countAt, now) : "";
  if (digits.textContent !== text) digits.textContent = text;
  digits.hidden = !text;
  if (state?.phase === "festival") room.querySelector(".sceneName").textContent = state.festivalEnd ? "축제 " + clockText(state.festivalEnd - now) : "축제 (자유)";
  let cut = state?.cut && CUTS[state.cut.id], el = room.querySelector(".narration");
  if (!cut) return void (el.textContent = "");
  let t = (now - state.cut.at) / 1000,
    sub = cut.subs.find((s) => t >= s.at && t < s.at + s.secs);
  el.textContent = sub ? sub.text : "";
}, 50);
room.querySelector("[name=close]").addEventListener("click", () => {
  if (confirm("정말 방을 닫을까요? 학생들이 모두 나가고 명단이 지워져요.")) net.send({ t: "close" });
});

// 제목과 학급명은 사진 바깥에 놓아 별과 앞줄을 가리지 않는다.
function downloadPhoto(list, cls, shot) {
  const W = 1600, H = 900, header = 90, footer = 74;
  const c = Object.assign(document.createElement("canvas"), { width: W, height: header + H + footer }), x = c.getContext("2d");
  x.fillStyle = "#fff8ec";
  x.fillRect(0, 0, W, c.height);
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillStyle = "#244b43";
  x.font = "800 44px 'Malgun Gothic', sans-serif";
  x.fillText("우리가 되찾은 크리스마스", W / 2, header / 2);
  x.fillStyle = "#743845";
  x.font = "700 31px 'Malgun Gothic', sans-serif";
  x.fillText(`이야기를 완성한 사람들 · ${cls}`, W / 2, header + H + footer / 2, W - 60);
  x.save();
  x.translate(0, header);
  x.beginPath();
  x.rect(0, 0, W, H);
  x.clip();
  if (shot) x.drawImage(shot, 0, 0, W, H);
  else drawPhotoFallback(x, W, H, list);
  x.restore();
  c.toBlob((blob) => {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `${cls} 단체사진.png` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, "image/png");
}

// 교실 화면을 열지 못했거나 촬영 뒤 명단이 바뀐 경우에도 전원이 나오도록 그린다.
function drawPhotoFallback(x, W, H, list) {
  const C = PHOTO_CAMERA.pos, L = PHOTO_CAMERA.look, sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    unit = (a) => a.map((v) => v / Math.hypot(...a)),
    f = unit(sub(L, C)), r = unit([-f[2], 0, f[0]]), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]],
    focal = H / 2 / Math.tan((22 * Math.PI) / 180);
  // 세상 점 → [화면 x, 화면 y, 거리]
  const at = (p) => {
    const d = sub(p, C), z = dot(d, f);
    return [W / 2 + (dot(d, r) / z) * focal, H / 2 - (dot(d, u) / z) * focal, z];
  };
  const sky = x.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#1f2a57");
  sky.addColorStop(0.55, "#4a4f86");
  sky.addColorStop(1, "#8a86b5");
  x.fillStyle = sky;
  x.fillRect(0, 0, W, H);
  x.fillStyle = "#fff8dc";
  for (let i = 0; i < 90; i++) x.fillRect((i * 733) % W, (i * 389) % (H * 0.45), 2, 2);
  const ground = at([0, 0, 0])[1] - 60;
  x.fillStyle = "#e9eef6";
  x.fillRect(0, ground, W, H - ground);
  // 트리(층 넷)와 별
  const base = at([0, 1.6, 0]), top = at([0, 12.2, 0]), half = (3.6 * focal) / base[2];
  x.fillStyle = "#6b4a3a";
  x.fillRect(base[0] - half * 0.12, base[1], half * 0.24, at([0, 0, 0])[1] - base[1]);
  for (let k = 0; k < 4; k++) {
    const y0 = base[1] + (top[1] - base[1]) * (k / 4) * 0.9, y1 = top[1] + (base[1] - top[1]) * (1 - (k + 1) / 4) * 0.2, w = half * (1 - k * 0.2);
    x.fillStyle = ["#2f5a46", "#3a6a4c", "#467a52", "#548a5a"][k];
    x.beginPath();
    x.moveTo(base[0] - w, y0);
    x.quadraticCurveTo(base[0], y0 + 30, base[0] + w, y0);
    x.lineTo(base[0], y1);
    x.fill();
    for (let i = -4; i <= 4; i++) {
      x.fillStyle = ["#fff0aa", "#ffac93", "#fcdf70"][(i + 4 + k) % 3];
      x.beginPath();
      x.arc(base[0] + i * w * .2, y0 - 5 - i * i * .9, 5, 0, Math.PI * 2);
      x.fill();
    }
  }
  x.fillStyle = "#ffd27a";
  x.font = `${Math.round(half * 0.4)}px serif`;
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText("★", top[0], top[1]);
  // 눈사람: 먼 줄부터(꾸민 목도리 색과 모자)
  const people = list.map((p) => ({ ...p, s: at([p.x, 0, p.z]) })).sort((a, b) => b.s[2] - a.s[2]);
  for (const p of people) {
    const [sx, sy, d] = p.s, k = focal / d, color = LOOKS.colors[p.look?.color ?? 0];
    const body = 0.41 * k, head = 0.31 * k;
    x.fillStyle = "#f4f7fa";
    x.strokeStyle = "#5d4b55";
    x.lineWidth = 2;
    x.beginPath();
    x.arc(sx, sy - body, body, 0, Math.PI * 2);
    x.fill();
    x.stroke();
    x.beginPath();
    x.arc(sx, sy - body * 2 - head * 0.8, head, 0, Math.PI * 2);
    x.fill();
    x.stroke();
    x.fillStyle = color;
    x.fillRect(sx - head, sy - body * 2 - head * 0.05, head * 2, head * 0.35); // 목도리
    x.fillRect(sx - head * 0.7, sy - body * 2 - head * 2.3, head * 1.4, head * 0.7); // 모자
    x.fillStyle = "#463a44";
    for (const e of [-1, 1]) x.fillRect(sx + e * head * 0.35 - 2, sy - body * 2 - head, 4, 5);
    x.font = "700 15px 'Malgun Gothic', sans-serif";
    const w = Math.min(92, x.measureText(p.name).width + 12), ny = sy - body * 2 - head * 2.7;
    x.fillStyle = "rgba(251, 246, 236, 0.9)";
    x.fillRect(sx - w / 2, ny - 11, w, 22);
    x.fillStyle = "#3b3145";
    x.fillText(p.name, sx, ny + 1, w - 12); // 이름은 글자로만 그린다
  }
}

// 움직이는 배경: 마을 삽화가 천천히 흐르고(CSS) 눈이 내린다. 방에 들어가면 어둡게만 깔고 눈은 멈춘다(교실 PC 부담).
(function snow() {
  const c = document.querySelector(".snow"), x = c.getContext("2d"), flakes = [];
  const size = () => ((c.width = innerWidth), (c.height = innerHeight));
  size();
  addEventListener("resize", size);
  for (let i = 0; i < 140; i++) flakes.push({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.6, v: 0.02 + Math.random() * 0.05, w: Math.random() * 6 });
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let last = performance.now();
  (function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (reduce || document.body.classList.contains("inRoom")) return void x.clearRect(0, 0, c.width, c.height);
    x.clearRect(0, 0, c.width, c.height);
    x.fillStyle = "rgba(255,255,255,.85)";
    for (const f of flakes) {
      f.y += f.v * dt;
      f.w += dt;
      if (f.y > 1.02) (f.y = -0.02), (f.x = Math.random());
      x.beginPath();
      x.arc((f.x + Math.sin(f.w) * 0.004) * c.width, f.y * c.height, f.r, 0, 7);
      x.fill();
    }
  })(last);
})();
