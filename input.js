import * as T from "three";
import { testRow } from "./testpanel.js";

// 입력 관리(시스템 설계 5장, UI·UX 설계 5장). 키보드·마우스와 터치를 공통 동작(이동, 달리기, 감정 표현)으로 묶는다.
// 두 장치를 동시에 쓸 수 있고 이동은 두 값을 더한다. 시점·발사는 paint(칠하기)의 turn·fire·shoot로 바로 보낸다.
// 터치: 떠다니는 조이스틱 + 붓 발사 버튼 + 빈 곳 끌어 둘러보기.
// 방식 B(기본): 발사 버튼을 누르면 연사, 누른 채 끌면 조준이 돈다.
// 방식 A: 발사 버튼은 쏘기만, 조준은 빈 곳 끌기로.
// 방식 C: 발사 버튼 없이 화면의 대상을 누르면 그쪽으로 쏜다(가만히 누르고 있으면 연사).
// 마우스(터치패드)를 누르면 터치 화면을 숨기고, 터치하면 다시 보인다(0.5초 안에 되바뀌는 것은 무시).
// 키보드는 바꾸지 않는다: 300e 노트북 모드에서 WASD로 걸으며 화면을 손가락으로 조준해도 된다.
const LOOK = Math.PI, // 화면 가로 전체를 끌면 180° 돈다
  TAP = 12, // 이만큼(px) 안 움직이면 누름으로 본다(C)
  HOLD = 0.35, // 이만큼(초) 가만히 누르면 연사(C)
  COOLDOWN = 0.2;

export function watchInput({ canvas, active, sensitivity, move, turn, wheel, hotkey }) {
  const off = new AbortController(), sig = { signal: off.signal }, keys = new Set();
  const movement = ["KeyW", "KeyA", "KeyS", "KeyD", "KeyQ", "KeyE"];
  const shift = ["ShiftLeft", "ShiftRight"];
  const locked = () => document.pointerLockElement === canvas;
  const clear = () => keys.clear();
  canvas.addEventListener("click", () => {
    if (active() && !locked()) canvas.requestPointerLock()?.catch?.(() => {});
  }, sig);
  document.addEventListener("mousemove", (e) => {
    if (!active() || !locked()) return;
    const k = .0026 * sensitivity();
    turn(-e.movementX * k, -e.movementY * k);
  }, sig);
  canvas.addEventListener("wheel", (e) => {
    if (!active()) return;
    e.preventDefault();
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
    wheel(-Math.max(-3, Math.min(3, delta / 100)) * 2);
  }, { ...sig, passive: false });
  addEventListener("keydown", (e) => {
    if (e.code === "Escape" && locked()) document.exitPointerLock();
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.target.closest?.("input, select, textarea, [contenteditable]")) return;
    if (movement.includes(e.code) || shift.includes(e.code)) {
      if (!active()) return;
      e.preventDefault();
      keys.add(e.code);
      if (!e.repeat && movement.includes(e.code)) move();
    } else if (["Tab", "KeyH", "KeyN", "F1"].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) hotkey(e.code);
    }
  }, sig);
  addEventListener("keyup", (e) => keys.delete(e.code), sig);
  addEventListener("blur", clear, sig);
  document.addEventListener("visibilitychange", () => document.hidden && clear(), sig);
  const down = (code) => Number(keys.has(code));
  return {
    axes: () => [
      down("KeyD") - down("KeyA"), 0, down("KeyW") - down("KeyS"), // 가운데 값(높이만 바꾸기)은 쓰지 않는다: 보는 쪽으로 날아간다
      shift.some((code) => keys.has(code)) ? 3 : 1,
    ],
    clear,
    unlock: () => locked() && document.exitPointerLock(),
    dispose() {
      off.abort();
      if (locked()) document.exitPointerLock();
    },
  };
}

export function inputManager({ canvas, camera, paint, onEmote, active = () => true }) {
  const opts = { mode: "B", assist: 0.35, pcAssist: 0.2, look: 1 }, // look: 설정의 손가락 둘러보기 감도
    off = new AbortController(),
    sig = { signal: off.signal };
  const ui = document.createElement("div");
  ui.id = "touchUi";
  ui.hidden = true;
  ui.innerHTML =
    '<div id="stick"><i></i></div>' +
    '<button id="fireBtn" type="button" aria-label="붓으로 쏘기">' +
    '<img src="/assets/ui/icon-fire.png" alt="">' +
    "</button>" +
    // 감정 버튼(UI 5장, 축제·대기만 CSS로 보인다): 누르면 둘레에 72px 버튼 4개(1~4와 같은 차례)
    '<button id="emoteBtn" type="button" aria-label="감정" aria-expanded="false"><img src="/assets/ui/icon-snowman.png" alt=""></button>' +
    '<div id="emoteWheel" hidden>' +
    [["점프", "jump"], ["춤", "dance"], ["손 흔들기", "wave"], ["환호", "cheer"]].map(([name, icon], i) => `<button type="button" data-emote="${i + 1}" aria-label="${name}"><img src="/assets/ui/emote-${icon}.png" alt=""></button>`).join("") +
    "</div>";
  document.body.append(ui);
  const stick = ui.querySelector("#stick"),
    knob = stick.querySelector("i"),
    fireBtn = ui.querySelector("#fireBtn"),
    emoteBtn = ui.querySelector("#emoteBtn"),
    wheel = ui.querySelector("#emoteWheel"),
    stickMove = { x: 0, y: 0 }, // 조이스틱
    move = { x: 0, y: 0 }, // 공통 동작: 키보드 + 조이스틱(길이 1까지)
    keys = new Set(),
    fingers = new Map(), // pointerId → { role, x0, y0, x, y, t, moved }
    ray = new T.Vector3();
  let touch = false,
    switched = -1e4,
    scale = 1,
    cooldown = 0,
    turned = 0; // 이번 프레임에 학생이 직접 돌린 양(라디안)

  // UI 7장: HUD 배율 = 가로/1366과 세로/768 가운데 작은 값(0.8~1.3). 터치 버튼은 56px 아래로 줄이지 않는다.
  function layout() {
    scale = Math.max(0.8, Math.min(1.3, Math.min(innerWidth / 1366, innerHeight / 768)));
    ui.style.setProperty("--hud", scale);
    if (![...fingers.values()].some((f) => f.role === "stick")) place(150 * scale, innerHeight - 150 * scale);
    fireBtn.style.left = innerWidth - 150 * scale + "px";
    fireBtn.style.top = innerHeight - 170 * scale + "px";
    // 감정 버튼 (1060, 688). 바퀴는 왼쪽 위로 반지름 100(발사 버튼과 겹치지 않게)
    let ex = innerWidth - 306 * scale,
      ey = innerHeight - 80 * scale;
    emoteBtn.style.left = ex + "px";
    emoteBtn.style.top = ey + "px";
    wheel.querySelectorAll("button").forEach((b, i) => {
      let a = Math.PI * (0.875 + i * 0.25);
      b.style.left = ex + Math.cos(a) * 100 * scale + "px";
      b.style.top = ey + Math.sin(a) * 100 * scale + "px";
    });
  }
  const openWheel = (v) => {
    wheel.hidden = !v;
    emoteBtn.setAttribute("aria-expanded", v);
  };
  function place(x, y) {
    stick.style.left = x + "px";
    stick.style.top = y + "px";
    knob.style.transform = "";
  }
  function setTouch(v) {
    if (v === touch || performance.now() - switched < 500) return;
    touch = v;
    switched = performance.now();
    ui.hidden = !v;
    document.body.classList.toggle("touchMode", v);
    if (v) paint.release?.(); // 터치로 바뀌면 마우스 잠금을 푼다(설정 창은 열지 않는다)
    paint.hold(v); // 터치에서는 늘 붓을 든 조준 카메라(놓아도 마우스 잠금 중이면 계속 든다)
    if (!v) release();
  }
  function release() {
    fingers.clear();
    stickMove.x = stickMove.y = 0;
    paint.fire(false);
    fireBtn.classList.remove("on");
    layout();
  }
  function setMode(m) {
    opts.mode = m;
    fireBtn.hidden = m === "C";
    let hint = document.querySelector(".touchHint");
    if (hint) hint.textContent = "왼쪽 동그라미로 걷기 · 빈 곳을 끌어 둘러보기 · " + (m === "C" ? "칠할 곳을 누르면 쏘기" : "붓 버튼으로 쏘기");
    release();
  }

  // C 방식: 화면 (x, y)를 지나는 방향으로 쏜다.
  function shootAt(x, y) {
    if (cooldown > 0) return;
    cooldown = COOLDOWN;
    ray.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1, 0.5).unproject(camera).sub(camera.position);
    paint.shoot(ray);
  }

  const inStickZone = (x, y) => x < innerWidth * 0.38 && y > innerHeight * 0.375; // 1366×768에서 x 0~520, y 288~768
  addEventListener(
    "pointerdown",
    (e) => {
      if (!active()) return;
      if (e.pointerType === "mouse") return setTouch(false);
      if (e.target !== canvas && e.target.closest?.("#touchUi") !== ui) return; // 시험 패널, 설정 등은 그대로
      setTouch(true);
      if (!touch) return;
      e.preventDefault();
      let pick = e.target.closest?.("[data-emote]");
      if (pick) onEmote?.(+pick.dataset.emote);
      if (pick || e.target.closest?.("#emoteBtn")) return openWheel(!pick && wheel.hidden);
      openWheel(false);
      let f = { role: "look", x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: 0, moved: false },
        has = (r) => [...fingers.values()].some((o) => o.role === r);
      if (e.target.closest?.("#fireBtn") && opts.mode !== "C" && !has("fire")) {
        f.role = "fire";
        paint.fire(true);
        fireBtn.classList.add("on");
      } else if (inStickZone(e.clientX, e.clientY) && !has("stick")) {
        f.role = "stick";
        place(e.clientX, e.clientY);
      } else if (has("look")) {
        if (opts.mode !== "C") return; // 둘러보기는 한 손가락만
        f.role = "tap"; // C: 둘러보는 중에 다른 손가락으로 누르면 쏘기만 한다
      }
      fingers.set(e.pointerId, f);
    },
    { passive: false, signal: off.signal },
  );
  addEventListener("pointermove", (e) => {
    if (!active()) return;
    let f = fingers.get(e.pointerId);
    if (!f) return;
    let dx = e.clientX - f.x,
      dy = e.clientY - f.y;
    f.x = e.clientX;
    f.y = e.clientY;
    if (Math.hypot(f.x - f.x0, f.y - f.y0) > TAP) f.moved = true;
    if (f.role === "stick") {
      let max = 56 * scale,
        sx = f.x - f.x0,
        sy = f.y - f.y0,
        len = Math.hypot(sx, sy),
        k = len > max ? max / len : 1;
      knob.style.transform = `translate(${sx * k}px, ${sy * k}px)`;
      let m = Math.min(1, len / max);
      m = m < 0.1 ? 0 : (m - 0.1) / 0.9; // 가운데 10%는 무시
      stickMove.x = len ? (sx / len) * m : 0;
      stickMove.y = len ? (-sy / len) * m : 0;
    } else if (f.role === "look" || (f.role === "fire" && opts.mode === "B")) {
      if (f.role === "look" && opts.mode === "C" && !f.moved) return; // 누름인지 끌기인지 아직 모른다
      let k = (LOOK * opts.look) / innerWidth;
      paint.turn(-dx * k, -dy * k);
      turned += Math.hypot(dx, dy) * k;
    }
  }, sig);
  const up = (e) => {
    let f = fingers.get(e.pointerId);
    if (!f) return;
    fingers.delete(e.pointerId);
    if (f.role === "stick") {
      stickMove.x = stickMove.y = 0;
      layout();
    } else if (f.role === "fire") {
      paint.fire(false);
      fireBtn.classList.remove("on");
    }
    // C: 움직이지 않고 짧게 누르면 그쪽으로 쏜다(조이스틱 자리에서 누른 것도)
    if (active() && opts.mode === "C" && f.role !== "fire" && !f.moved && f.t < HOLD && e.type === "pointerup") shootAt(f.x, f.y);
  };
  addEventListener("pointerup", up, sig);
  addEventListener("pointercancel", up, sig);
  addEventListener("mousemove", (e) => !touch && (turned += Math.hypot(e.movementX, e.movementY) * 0.0026), sig);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), sig);
  // 키보드: WASD·방향키 이동, Shift 달리기, 1~4 감정 표현. 장 안에는 점프가 없다(PRD 7-1).
  const MOVE = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight"];
  addEventListener("keydown", (e) => {
    if (!active()) return;
    if (MOVE.includes(e.code)) e.preventDefault(), keys.add(e.code);
    else if (/^Digit[1-4]$/.test(e.code) && !e.repeat) onEmote?.(+e.code.slice(5));
  }, sig);
  addEventListener("keyup", (e) => keys.delete(e.code), sig);
  // 터치 취소(설계 5-4): 창을 벗어나거나 화면 방향이 바뀌면 누르던 것을 모두 놓는다. 발사가 눌린 채 남지 않게.
  const cancel = () => (keys.clear(), touch && release());
  addEventListener("blur", cancel, sig);
  addEventListener("orientationchange", cancel, sig);
  document.addEventListener("visibilitychange", () => document.hidden && cancel(), sig);
  addEventListener("resize", layout, sig);
  layout();
  paint.claimTouch();

  testRow("터치 방식", [["A", "A"], ["B", "B"], ["C", "C"]], () => opts.mode, setMode);
  testRow("조준 보정", [0, 0.2, 0.35, 0.5].map((v) => [Math.round(v * 100) + "%", v]), () => opts.assist, (v) => (opts.assist = v));

  // 처음 값은 손가락이 주 입력인 기기(pointer: coarse)면 터치로 짐작하고, 첫 입력에서 고친다(설계 5-2).
  if (matchMedia("(pointer: coarse)").matches) setTouch(true);
  const k = (c) => Number(keys.has(c));
  return {
    move,
    opts,
    isTouch: () => touch,
    cancel,
    // 장을 지울 때: 리스너와 터치 화면을 걷는다
    dispose() {
      off.abort();
      ui.remove();
      document.body.classList.remove("touchMode");
    },
    run: () => keys.has("ShiftLeft") || keys.has("ShiftRight"),
    chromebook: /CrOS/.test(navigator.userAgent), // 터치패드 안내 문구용(UI 8장)
    update(dt) {
      let x = k("KeyD") + k("ArrowRight") - k("KeyA") - k("ArrowLeft") + stickMove.x,
        y = k("KeyW") + k("ArrowUp") - k("KeyS") - k("ArrowDown") + stickMove.y,
        len = Math.hypot(x, y);
      if (len > 1) (x /= len), (y /= len);
      move.x = x;
      move.y = y;
      cooldown -= dt;
      for (let f of fingers.values()) {
        f.t += dt;
        if (opts.mode === "C" && (f.role === "look" || f.role === "tap") && !f.moved && f.t >= HOLD) shootAt(f.x, f.y); // 가만히 누르고 있으면 연사
      }
      // 학생이 직접 크게 돌리는 중(초당 1.5라디안 넘게)에는 보정을 줄인다.
      let busy = turned / Math.max(dt, 1e-3) > 1.5 ? 0.3 : 1;
      turned = 0;
      if (touch) paint.assist(opts.assist * busy, 40 * scale, (2.5 * Math.PI) / 180, dt);
      else paint.assist(opts.pcAssist * busy, 40 * scale, (1.5 * Math.PI) / 180, dt);
    },
  };
}
