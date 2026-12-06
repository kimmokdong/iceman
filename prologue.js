// 프롤로그 「동화책 속으로」(PRD 9장): 책상 위 동화책 → 별빛 왕국(2장 마을을 낮·모두 칠한 상태로 다시 씀) → 잉크 그림자가 별을 빼앗음 →
// 색이 트리에서 바깥으로 빠짐 → 물감 요정의 부탁 → 1장 숲에서 대표 눈사람 시범 → 각자 어깨 너머(카메라는 cutscenes.js).
// 연출은 모두 재생 위치 t의 함수다: 늦게 들어와도, 건너뛰어도 같은 순간이면 같은 그림이다.
// 시범 나무는 칠하기 격자 밖의 그림일 뿐이다(자기 farFill로 번진다). 1장 진행률·판정·격자는 건드리지 않는다.
// 왕국과 책상은 따로 지은 장면이라 그 동안 칠하기 균일값(paint 등)을 바꿔 그리고, 숲으로 돌아오면 되돌린다.
import * as T from "three";
import { material, merge, part, shape as g, star, rng, uni } from "./art.js";
import { BEAT, DEMO } from "./cutscenes.js";
import { buildVillage } from "./stage2.js";
import { lineUpSpirits } from "./village-night.js";
import { spiritLife } from "./spirits.js";
import { paintFairy } from "./fairy.js";
import { paperPine } from "./popup.js";
import { figure } from "./crowd.js";
import { pose } from "./motion.js";

const clamp = (u) => Math.max(0, Math.min(1, u)),
  ramp = (t, a, b) => {
    const u = clamp((t - a) / (b - a));
    return u * u * (3 - 2 * u);
  },
  FAR = new T.Vector3(1e4, 1e4, 1e4), // 격자를 멀리 두면 모든 표면이 farFill 하나를 따른다
  DRAIN_SPEED = 20, // 색이 빠지는 물결 빠르기(m/s, 트리에서 바깥으로)
  N = 48, // 색 빠짐 격자(5m 칸, 240m 네모)
  INK = [2, 9.4], // 잉크 그림자가 나오는 곳(트리 앞 선물 상자 정령 뒤)
  SHOTS = 3,
  SHOT_GAP = 0.7,
  FLY = 0.35; // 물감 한 발이 날아가는 시간

export function prologue({ renderer, camera, scene, player, room, solo, onSkip, dispose }) {
  // 숲 장면의 칠하기 균일값(끝나면 되돌린다)
  const keep = { paint: uni.paint.value, min: uni.paintMin.value.clone(), size: uni.paintSize.value.clone(), farFill: uni.farFill.value, shadow: uni.shadow.value.clone(), lamp: uni.lamp.value.clone() };
  // 왕국의 색 빠짐: 트리에서 거리 d인 칸은 물결 R이 지나가면 밑그림이 된다(배경 세 겹을 거꾸로 돌리는 대신 한 물결로)
  const cells = new Uint8Array(N * N).fill(255),
    drainTex = Object.assign(new T.Data3DTexture(cells, N, 1, N), { format: T.RedFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1, needsUpdate: true });
  let drawn = -99;
  function drain(R) {
    if (Math.abs(R - drawn) < 0.25) return;
    drawn = R;
    for (let k = 0; k < N; k++)
      for (let i = 0; i < N; i++) cells[i + N * k] = 255 * clamp((Math.hypot(-120 + (i + 0.5) * 5, -120 + (k + 0.5) * 5) - R) / 8 + 0.5);
    drainTex.needsUpdate = true;
  }
  function look(v) {
    uni.paint.value = v.paint;
    uni.paintMin.value.copy(v.min);
    uni.paintSize.value.copy(v.size);
    uni.farFill.value = v.farFill;
    uni.shadow.value.set(v.shadow);
    uni.lamp.value.set(v.lamp);
    uni.pools.value = v.pools ?? 1;
  }
  const book = { paint: drainTex, min: new T.Vector3(-120, -50, -120), size: new T.Vector3(240, 400, 240), farFill: 1 };

  const desk = buildDesk(),
    demo = buildDemo(scene);
  let kingdom = null,
    over = false,
    view = null, // 지금 그릴 장면(null이면 숲)
    last = 0;
  buildKingdom(camera, dispose)
    .then(async (k) => {
      if (over) return k.dispose();
      await renderer.compileAsync(k.scene, camera).catch(() => {}); // 처음 그릴 때 멈추지 않게
      if (over) k.dispose();
      else kingdom = k;
    })
    .catch((e) => console.error("프롤로그 왕국을 짓지 못했어요", e));

  const fade = document.createElement("div");
  fade.id = "prologueFade";
  document.body.append(fade);
  const skip = !solo ? null : Object.assign(document.createElement("button"), { type: "button", className: "skipCut", textContent: "건너뛰기 ▸" });
  if (skip) {
    skip.onclick = onSkip;
    document.body.append(skip);
  }

  // t: 프롤로그 재생 위치(초). 장면을 고르고 그 순간의 모습으로 둔다.
  function frame(t) {
    const dt = Math.max(0, Math.min(0.1, t - last));
    last = t;
    const ready = !!kingdom;
    let white = Math.max(ramp(t, BEAT.dive, BEAT.kingdom) * (1 - ramp(t, BEAT.kingdom, BEAT.kingdom + 1.2)), ramp(t, BEAT.forest - 0.8, BEAT.forest) * (1 - ramp(t, BEAT.forest, BEAT.forest + 1.2)));
    if (t < BEAT.kingdom || (t < BEAT.forest && !ready)) {
      if (t >= BEAT.kingdom) white = 1; // 왕국이 아직 지어지지 않았다(늦게 들어온 느린 기기): 종이로 덮고 자막만
      view = desk.scene;
      look({ ...book, shadow: "#b9a7c9", lamp: "#fff0d8", pools: 0 });
      desk.update(t);
    } else if (t < BEAT.forest) {
      view = kingdom.scene;
      const R = t < BEAT.drain ? -20 : (t - BEAT.drain) * DRAIN_SPEED;
      drain(R);
      look({ ...book, farFill: 1 - ramp(t, BEAT.drain + 4, BEAT.drain + 6.5), ...kingdom.light });
      kingdom.update(t, dt, R);
    } else {
      if (view) look(keep);
      view = null;
    }
    if (+fade.style.opacity !== white) fade.style.opacity = white;
    demo.update(t, camera);
    // 대표 눈사람이 시범하는 동안 나와 반 친구 눈사람은 숨긴다(각자 어깨 너머로 옮길 때 나타난다)
    const shown = t >= BEAT.glide;
    player.visible = shown;
    if (room) room.hide = !shown;
  }
  return {
    frame,
    view: () => view,
    // 끝(건너뛰기 포함): 지은 것을 지우고 숲 균일값을 되돌린다. 카메라는 재생기가 이미 어깨 너머에 두었다.
    end() {
      over = true;
      view = null;
      kingdom?.dispose();
      kingdom = null;
      dispose(desk.scene);
      demo.group.removeFromParent();
      dispose(demo.group);
      drainTex.dispose();
      look(keep);
      fade.remove();
      skip?.remove();
      player.visible = true;
      if (room) room.hide = false;
    },
  };
}

// 책상 위 크리스마스 동화책: 앞표지가 책등을 축으로 열리고, 펼친 쪽에서 작은 트리와 집이 솟는다. 엔딩(ending.js)도 이 책상·책을 쓴다.
export function buildDesk() {
  const scene = new T.Scene(),
    list = [],
    p = (...a) => part(list, ...a);
  scene.background = new T.Color("#cdb9a3");
  p(g.box, "#9b6b48", 0, 0.78, 0, 5.2, 0.1, 3.2); // 책상
  p(g.box, "#e8d9c3", 0, 2.5, -2.4, 14, 7, 0.1); // 벽
  p(g.box, "#f6efe1", -1.5, 2.55, -2.33, 1.9, 1.45, 0.04); // 창문: 눈 오는 밤
  p(g.box, "#34407a", -1.5, 2.55, -2.3, 1.7, 1.25, 0.04);
  for (let k = 0; k < 9; k++) p(g.ball, "#ffffff", -2.2 + (k % 3) * 0.6 + (k > 5 ? 0.2 : 0), 2.1 + Math.floor(k / 3) * 0.38, -2.27, 0.035);
  p(g.pole, "#c8463d", 1.55, 0.99, -0.45, 0.2, 0.32, 0.2); // 머그잔
  p(g.box, "#e8b84a", -1.25, 0.86, 0.7, 0.05, 0.05, 0.9, 0, 0.6); // 연필
  p(g.pole, "#41555a", 1.9, 0.86, -1.1, 0.3, 0.05, 0.3); // 스탠드
  p(g.pole, "#41555a", 1.9, 1.35, -1.1, 0.04, 1.1, 0.04);
  p(g.cone, "#4f8a5a", 1.72, 1.92, -1.0, 0.34, 0.34, 0.34, 0, 0, 0.6);
  scene.add(new T.Mesh(merge(list), material()));

  const bookRoot = new T.Group(),
    bl = [],
    b = (...a) => part(bl, ...a);
  bookRoot.position.set(0, 0.83, 0);
  bookRoot.rotation.y = -0.1;
  b(g.box, "#a93048", 0, 0.025, 0, 1.3, 0.05, 1.7); // 뒤표지
  b(g.box, "#f6efe1", 0.01, 0.11, 0, 1.24, 0.13, 1.62); // 종이 묶음
  b(g.box, "#7a2338", -0.64, 0.11, 0, 0.06, 0.2, 1.72); // 책등
  bookRoot.add(new T.Mesh(merge(bl), material()));
  // 앞표지: 책등(왼쪽 끝)을 축으로 열린다. 안쪽 면이 펼친 왼쪽 쪽이 된다.
  const hinge = new T.Group(),
    cl = [],
    c = (...a) => part(cl, ...a),
    s = star();
  hinge.position.set(-0.65, 0.2, 0);
  c(g.box, "#a93048", 0.65, 0, 0, 1.32, 0.05, 1.72);
  c(g.box, "#f3eee6", 0.65, -0.03, 0, 1.2, 0.01, 1.58);
  // 펼치면 왼쪽 쪽이 되는 면: 제목 줄과 이야기 글줄(인쇄된 책처럼)
  // (엔딩 동화책은 이 면 위로 쪽을 넘기므로 따로 묶어 두고 엔딩에서는 끈다)
  const pr = [], w = (...a) => part(pr, ...a);
  w(g.box, "#d9a93a", 0.65, -0.036, -0.52, 0.5, 0.003, 0.05);
  for (let k = 0; k < 9; k++) w(g.box, "#cfc4b2", 0.65 + (k % 3 === 2 ? 0.12 : 0), -0.036, -0.34 + k * 0.105, k % 3 === 2 ? 0.62 : 0.86, 0.003, 0.028);
  c(s, "#e8b84a", 0.65, 0.03, -0.12, 0.3, 0.3, 0.3, -Math.PI / 2);
  c(g.box, "#e8b84a", 0.65, 0.03, 0.5, 0.8, 0.01, 0.07); // 제목 띠
  c(g.box, "#e8b84a", 0.65, 0.03, 0.62, 0.55, 0.01, 0.04);
  s.dispose();
  const print = new T.Mesh(merge(pr), material());
  hinge.add(new T.Mesh(merge(cl), material()), print);
  // 펼친 쪽의 작은 팝업: 별 단 트리를 둘러싼 작은 마을
  const pop = new T.Group(),
    pl = [],
    q = (...a) => part(pl, ...a),
    s2 = star(),
    roof = new T.ConeGeometry(1, 1, 4);
  roof.rotateY(Math.PI / 4);
  pop.position.set(0.33, 0.175, 0);
  // 펼친 쪽 종이는 pop 기준 x -0.94~0.30, z ±0.81. 가장자리에서 조금 들여 작은 마을 한 장면을 세운다.
  // 가운데 앞쪽(x -0.2~0.2, z 0.35 너머)은 카메라가 트리로 들어가는 길이라 낮은 것만 둔다.
  const SNOWY = "#f4f6fb", GLOWY = "#ffd98a", TRUNK = "#7a5a43";
  // 별 단 큰 트리(카메라가 이 트리 속으로 들어간다)와 방울 장식
  for (let k = 0; k < 3; k++) q(g.cone, ["#275348", "#3d6542", "#547747"][k], 0, 0.16 + k * 0.13, -0.2, 0.22 - k * 0.05, 0.2, 0.22 - k * 0.05);
  q(s2, "#ffd27a", 0, 0.5, -0.2, 0.06);
  for (let k = 0; k < 12; k++) {
    let turn = (k / 3) | 0, tier = k % 3, a = turn * 1.571 + tier * 0.52, r = (0.22 - tier * 0.05) * 0.8 + 0.008; // 원뿔 겉면 바로 바깥
    q(g.low, ["#d9534a", "#f0c24e", "#6fb1e0"][(turn + tier) % 3], Math.sin(a) * r, 0.1 + tier * 0.13, -0.2 + Math.cos(a) * r, 0.016);
  }
  for (let [x, z, c] of [[-0.13, 0.03, "#d9534a"], [0.12, 0.05, "#4f8fc9"], [0.02, 0.08, "#f0c24e"]]) {
    q(g.box, c, x, 0.02, z, 0.045, 0.04, 0.045, 0, x * 3);
    q(g.box, "#fff3d8", x, 0.022, z, 0.048, 0.042, 0.012, 0, x * 3);
  }
  // 뒤쪽: 종이를 오려 세운 눈 산과 먼 왕궁
  for (let [x, z, r, h, c] of [[-0.66, -0.7, 0.2, 0.3, "#8a96cc"], [-0.36, -0.72, 0.17, 0.24, "#6f7bb5"], [-0.04, -0.7, 0.2, 0.32, "#8a96cc"], [0.17, -0.72, 0.12, 0.2, "#6f7bb5"]]) {
    q(g.cone, c, x, h / 2, z, r, h, 0.025);
    q(g.cone, SNOWY, x, h * 0.86, z + 0.004, r * 0.3, h * 0.29, 0.027);
  }
  for (let [dx, w, h] of [[0, 0.09, 0.2], [-0.1, 0.06, 0.14], [0.1, 0.06, 0.14]]) {
    q(g.box, "#9183a8", -0.7 + dx, h / 2, -0.52, w, h, 0.07);
    q(g.cone, "#2f3d73", -0.7 + dx, h + 0.045, -0.52, w * 0.72, 0.09, w * 0.72);
    q(g.box, GLOWY, -0.7 + dx, h * 0.62, -0.483, 0.02, 0.035, 0.004);
  }
  q(g.low, "#d9a93a", -0.7, 0.3, -0.52, 0.012);
  // 집: 벽, 네모뿔 지붕과 눈, 굴뚝, 문과 불 켜진 창
  const home = (x, z, wall, top, s = 1) => {
    q(g.box, wall, x, 0.07 * s, z, 0.16 * s, 0.14 * s, 0.14 * s);
    q(roof, top, x, 0.19 * s, z, 0.14 * s, 0.11 * s, 0.12 * s);
    q(roof, SNOWY, x, 0.222 * s, z, 0.07 * s, 0.05 * s, 0.06 * s);
    q(g.box, "#8a5a3c", x + 0.045 * s, 0.215 * s, z - 0.02 * s, 0.022 * s, 0.07 * s, 0.022 * s);
    q(g.box, "#8a5a3c", x - 0.035 * s, 0.035 * s, z + 0.071 * s, 0.035 * s, 0.07 * s, 0.004);
    q(g.box, GLOWY, x + 0.035 * s, 0.08 * s, z + 0.071 * s, 0.04 * s, 0.04 * s, 0.004);
  };
  home(-0.3, 0.25, "#f3e3c3", "#c4473f");
  home(0.13, 0.3, "#f0c45a", "#4f8fc9", 0.92);
  home(-0.62, 0.02, "#cfe0ef", "#4f8a52", 0.95);
  home(-0.56, 0.52, "#f3d6d0", "#9b7fc4", 0.9);
  home(-0.36, -0.14, "#e7d8bd", "#b8743f", 0.8);
  // 시계탑
  q(g.box, "#e7d8bd", -0.42, 0.16, -0.42, 0.08, 0.32, 0.08);
  q(roof, "#3f5f8a", -0.42, 0.37, -0.42, 0.085, 0.1, 0.085);
  q(g.pole, "#fff6e0", -0.42, 0.25, -0.378, 0.028, 0.006, 0.028, Math.PI / 2);
  q(g.box, "#3b3434", -0.42, 0.258, -0.374, 0.004, 0.022, 0.003);
  // 작은 전나무
  for (let [x, z, h] of [[-0.84, -0.26, 0.2], [-0.2, -0.52, 0.17], [-0.84, 0.3, 0.18], [-0.78, 0.68, 0.16], [0.17, 0.64, 0.15], [-0.5, 0.14, 0.13], [0.2, -0.5, 0.16]]) {
    q(g.pole, TRUNK, x, 0.02, z, 0.012, 0.04, 0.012);
    q(g.cone, "#2f6a4a", x, 0.03 + h * 0.3, z, h * 0.36, h * 0.6, h * 0.36);
    q(g.cone, "#3f7d4f", x, 0.03 + h * 0.68, z, h * 0.26, h * 0.5, h * 0.26);
    q(g.cone, SNOWY, x, 0.03 + h * 0.86, z, h * 0.1, h * 0.16, h * 0.1);
  }
  // 광장에서 트리로 이어지는 길, 얼어붙은 연못, 가로등, 눈사람 둘
  for (let [x, z, ry] of [[-0.08, 0.7, 0.2], [-0.05, 0.56, -0.25], [-0.09, 0.42, 0.3], [-0.04, 0.28, -0.3], [-0.01, 0.15, 0]]) q(g.box, "#e9dcc2", x, 0.003, z, 0.09, 0.006, 0.16, 0, ry);
  q(g.pole, "#bfe0ee", -0.72, 0.003, 0.33, 0.1, 0.006, 0.075);
  for (let [x, z] of [[-0.19, 0.12], [0.17, 0.08], [-0.2, 0.5]]) {
    q(g.pole, "#3b4763", x, 0.07, z, 0.006, 0.14, 0.006);
    q(g.low, GLOWY, x, 0.15, z, 0.018);
    q(g.cone, "#3b4763", x, 0.17, z, 0.012, 0.014, 0.012);
  }
  for (let [x, z, s, scarf] of [[0.04, 0.46, 1, "#d9534a"], [-0.16, 0.36, 0.8, "#4f8fc9"]]) {
    q(g.low, SNOWY, x, 0.032 * s, z, 0.034 * s);
    q(g.low, SNOWY, x, 0.078 * s, z, 0.025 * s);
    q(g.pole, scarf, x, 0.06 * s, z, 0.024 * s, 0.01 * s, 0.024 * s);
    q(g.pole, "#2b2b38", x, 0.108 * s, z, 0.016 * s, 0.022 * s, 0.016 * s);
  }
  s2.dispose();
  roof.dispose();
  pop.add(new T.Mesh(merge(pl), material()));
  bookRoot.add(hinge, pop);
  scene.add(bookRoot);
  return {
    scene,
    bookRoot,
    hinge,
    pop,
    print,
    update(t) {
      hinge.rotation.z = ramp(t, BEAT.open, BEAT.open + 2.5) * Math.PI * 0.97;
      pop.scale.set(1, Math.max(0.001, ramp(t, BEAT.pop, BEAT.pop + 1.2)), 1);
    },
  };
}

// 별빛 왕국: 2장 마을을 낮·모두 칠한 상태로 다시 쓴다. 정령 주민은 광장 남쪽 길에 줄 서서 축제를 준비한다.
async function buildKingdom(camera, dispose) {
  const scene = new T.Scene(),
    world = await buildVillage(scene, false);
  lineUpSpirits(world);
  const life = spiritLife(world.spirits, { camera, things: [] }),
    spirits = life.list;
  for (let s of spirits) s.thing = { done: true }; // 처음엔 깨어 있다(물결이 지나가면 잠든다)
  const ink = new T.MeshBasicMaterial({ color: "#3b2f52" }),
    white = new T.MeshBasicMaterial({ color: "#fbf6ec" }),
    ball = new T.SphereGeometry(1, 20, 14);
  // 트리 꼭대기 별
  const sl = [],
    sg = star();
  sg.translate(0, 0, -0.13);
  part(sl, sg, "#ffd27a", 0, 0, 0, 0.78);
  sg.dispose();
  const topper = new T.Mesh(merge(sl), new T.MeshBasicMaterial({ vertexColors: true }));
  // 잉크 그림자: 작고 둥근 몸에 동그란 눈(무섭지 않게), 땅의 잉크 웅덩이에서 솟는다
  const shadow = new T.Group(),
    body = new T.Mesh(ball, ink),
    puddle = new T.Mesh(ball, ink);
  shadow.add(body);
  for (let side of [-1, 1]) {
    const eye = new T.Mesh(ball, white);
    eye.position.set(side * 0.24, 0.14, 0.93);
    eye.scale.set(0.17, 0.2, 0.1);
    const dot = new T.Mesh(ball, ink);
    dot.position.set(side * 0.23, 0.12, 1.02);
    dot.scale.set(0.08, 0.1, 0.04);
    shadow.add(eye, dot);
  }
  puddle.position.set(INK[0], 0.02, INK[1]);
  const fairy = paintFairy(scene);
  scene.add(topper, shadow, puddle);
  const rise = new T.CatmullRomCurve3([[INK[0], 1, INK[1]], [2.6, 4.5, 6], [1.2, 9, 2.4], [0, 12.6, 0.6]].map((v) => new T.Vector3(...v))),
    away = new T.CatmullRomCurve3([[0, 12.6, 0.6], [-2, 15, -6], [-6, 21, -30], [-10, 28, -60]].map((v) => new T.Vector3(...v))),
    fly = new T.CatmullRomCurve3([[7, 8, 27], [3, 6, 21], [0, 4.6, 17.5]].map((v) => new T.Vector3(...v))),
    v = new T.Vector3();
  const fairyAt = (t, out) => {
    fly.getPoint(ramp(t, BEAT.fairy, BEAT.fairy + 2.2), out);
    out.y += Math.sin(t * 2.2) * 0.12;
    return out;
  };
  return {
    scene,
    light: world.light,
    update(t, dt, R) {
      for (let s of spirits) s.thing.done = R < Math.hypot(s.x, s.z) - 2;
      life.update(dt, null, t < BEAT.ink);
      for (let s of spirits) if (s.kind === "lantern" && !s.thing.done) (s.core.material.opacity = 0.75 * s.wake), (s.pool.material.opacity = 0.28 * s.wake); // 잠들면 등불도 꺼진다
      // 잉크 웅덩이가 번지고 → 둥근 그림자가 솟아 → 트리 꼭대기 별을 안고 → 북쪽 하늘로 사라진다
      const a = t - BEAT.ink,
        grab = t - BEAT.grab;
      puddle.visible = a >= 0 && a < 3.2;
      puddle.scale.set(0.95, 0.03, 0.95).multiplyScalar(Math.max(0.001, ramp(a, 0, 1.2) * (1 - ramp(a, 2.2, 3.2))));
      shadow.visible = a >= 1 && grab < 3.5;
      if (shadow.visible) {
        if (grab < 0) rise.getPoint(ramp(a, 1.6, BEAT.grab - BEAT.ink), shadow.position);
        else away.getPoint(ramp(grab, 0.3, 3.5), shadow.position);
        const size = 0.55 * ramp(a, 1, 2) * (1 - ramp(grab, 2.4, 3.5)),
          wob = Math.sin(t * 7) * 0.06;
        shadow.scale.set(size * (1 + wob), size * (1 - wob), size);
        shadow.lookAt(v.copy(camera.position).setY(shadow.position.y));
      }
      topper.visible = grab < 3.5;
      if (grab < 0) {
        topper.position.set(0, 12, 0);
        topper.rotation.y = 0.5;
      } else {
        topper.position.copy(shadow.position).y -= 0.55;
        topper.rotation.y = 0.5 + grab * 3;
        topper.scale.setScalar(Math.max(0.001, 1 - ramp(grab, 2.4, 3.5)));
      }
      fairy.update(t, fairyAt, t >= BEAT.fairy);
      fairy.root.rotation.set(0, 0, 0); // 책 바깥(화면)을 본다
    },
    dispose() {
      life.dispose();
      dispose(scene);
    },
  };
}

// 1장 숲 시범(PRD 9장 9~12): 대표 눈사람이 나타나 물감 방울을 줍고 하얀 나무에 세 발, 나무에 색이 번진다. 요정이 곁을 난다.
function buildDemo(scene) {
  const group = new T.Group(),
    [hx, hz] = DEMO.hero,
    [dx, dz] = DEMO.drop,
    [tx, tz] = DEMO.tree;
  scene.add(group);
  // 시범 나무: 1장 소나무와 같은 모양. 격자 밖으로 두고 자기 farFill(0 → 1)로 번진다.
  const tl = [];
  paperPine((...a) => part(tl, ...a), tx, tz, 5.2, 4);
  const tree = new T.Mesh(merge(tl), material()),
    bloom = { value: 0 };
  tree.material.uniforms = { ...uni, paintMin: { value: FAR }, farFill: bloom };
  // 대표 눈사람과 붓(paintgame과 같은 모양)
  const hero = new T.Mesh(figure(1, 0, { color: "#2f6fb0", hat: 1, accessory: 2 }), material({ FIGURE: 1 }));
  hero.material.uniforms = { ...uni, gesture: { value: 0 } };
  const brush = new T.Group(),
    tip = new T.Mesh(new T.ConeGeometry(0.09, 0.26, 10), new T.MeshBasicMaterial({ color: "#ffd77a" }));
  brush.add(new T.Mesh(new T.CylinderGeometry(0.035, 0.045, 0.75, 8), new T.MeshBasicMaterial({ color: "#8a5a3c" })));
  tip.position.y = 0.5;
  brush.add(tip);
  brush.position.set(0.52, 0.78, 0.12);
  brush.rotation.set(0.5, 0, -0.35);
  hero.add(brush);
  const dropGeo = new T.SphereGeometry(0.2, 14, 10).translate(0, 0.2, 0).scale(1, 1.35, 1),
    drop = new T.Mesh(dropGeo, new T.MeshBasicMaterial({ color: "#ff9ec5" })),
    shotGeo = new T.SphereGeometry(0.13, 10, 8),
    shots = ["#ff7a9c", "#ffd35c", "#7fd4ff"].map((color) => new T.Mesh(shotGeo, new T.MeshBasicMaterial({ color })));
  group.add(tree, hero, drop, ...shots);
  // 반짝이(나타남, 줍기, 세 발이 닿음, 사라짐): 터진 뒤 지난 시간으로 그린다
  const random = rng(907),
    sparkles = Array.from({ length: 6 }, () => {
      const n = 14,
        pos = new Float32Array(n * 3),
        col = new Float32Array(n * 3),
        vel = Array.from({ length: n }, (_, i) => {
          new T.Color().setHSL(random(), 0.8, 0.68).toArray(col, i * 3);
          return [(random() - 0.5) * 4, 1 + random() * 3, (random() - 0.5) * 4];
        }),
        geo = new T.BufferGeometry();
      geo.setAttribute("position", new T.BufferAttribute(pos, 3));
      geo.setAttribute("color", new T.BufferAttribute(col, 3));
      const pts = new T.Points(geo, new T.PointsMaterial({ size: 0.16, vertexColors: true, transparent: true, depthWrite: false }));
      pts.frustumCulled = false;
      group.add(pts);
      return (at, age) => {
        pts.visible = age >= 0 && age < 0.7;
        if (!pts.visible) return;
        vel.forEach(([x, y, z], i) => pos.set([at.x + x * age, at.y + y * age - 4.9 * age * age, at.z + z * age], i * 3));
        geo.attributes.position.needsUpdate = true;
        pts.material.opacity = 1 - age / 0.7;
      };
    });
  const fairy = paintFairy(group);
  fairy.root.scale.setScalar(0.75);
  const from = new T.Vector3(),
    to = new T.Vector3(),
    at = new T.Vector3(),
    stand = new T.Vector3(dx, 0, dz),
    aims = shots.map((_, k) => new T.Vector3(tx + 0.45, 1.4 + k * 1.15, tz + 0.35));
  const walkYaw = Math.atan2(dx - hx, dz - hz),
    treeYaw = Math.atan2(tx - dx, tz - dz),
    turn = Math.atan2(Math.sin(treeYaw - walkYaw), Math.cos(treeYaw - walkYaw));
  const fairyAt = (t, out) => {
    const p = out.set(hx, 0, hz).lerp(stand, ramp(t, BEAT.pick - 1, BEAT.pick)).add(at.set(-1, 2.4, -0.9)); // 대표 눈사람 너머(나무 쪽) 위
    p.lerp(at.set(-1, 7, 13), 1 - ramp(t, BEAT.hero - 1.5, BEAT.hero)); // 숲 위에서 날아 내려온다
    p.y += Math.sin(t * 2.4) * 0.12 + Math.max(0, t - BEAT.glide) * 3; // 각자 어깨 너머로 옮길 때 위로 날아간다
    return p;
  };
  return {
    group,
    update(t, camera) {
      const on = t >= BEAT.forest;
      group.visible = on;
      if (!on) return;
      // 대표 눈사람: 톡 나타나 → 방울로 걸어가 줍고 → 나무를 보고 세 발 → 어깨 너머로 옮길 때 사라진다
      const born = t - BEAT.hero,
        gone = t - BEAT.glide;
      hero.visible = born >= 0 && gone < 0.3;
      const walk = ramp(t, BEAT.pick - 1, BEAT.pick);
      hero.position.set(hx, 0, hz).lerp(stand, walk);
      const walking = t > BEAT.pick - 1 && t < BEAT.pick,
        p = pose({ x: hero.position.x, z: hero.position.z, phase: 0, angle: 0 }, t, walking ? "이동" : "대기"),
        pop = born < 0.45 ? Math.sin(Math.max(0, born / 0.45) * Math.PI * 0.65) / Math.sin(Math.PI * 0.65) : 1; // 톡 튀어나온다
      hero.position.y = p.y;
      hero.rotation.set(0, walkYaw + turn * ramp(t, BEAT.pick, BEAT.pick + 0.5), p.tilt);
      hero.scale.set(1 / p.stretch, p.stretch, 1).multiplyScalar(0.82 * Math.max(0.001, pop * (1 - clamp(gone / 0.3))));
      hero.updateMatrixWorld(true);
      sparkles[0](at.set(hx, 1, hz), born);
      sparkles[5](at.copy(stand).setY(1), gone);
      // 물감 방울: 둥실거리다 주우면 사라진다
      drop.visible = t < BEAT.pick;
      drop.position.set(dx - 0.35, 0.35 + 0.15 * Math.sin(t * 2), dz + 0.1);
      drop.rotation.y = t;
      sparkles[1](at.set(dx - 0.35, 0.7, dz), t - BEAT.pick);
      // 세 발: 붓 끝에서 나무로 둥글게 날아가 닿으면 반짝인다
      tip.getWorldPosition(from);
      shots.forEach((m, k) => {
        const u = (t - BEAT.shoot - k * SHOT_GAP) / FLY;
        m.visible = u >= 0 && u < 1;
        if (m.visible) m.position.lerpVectors(from, aims[k], u).y += Math.sin(u * Math.PI) * 0.4;
        sparkles[2 + k](aims[k], (u - 1) * FLY);
      });
      // 첫 발이 닿은 뒤 3초 동안 나무에 색이 번진다
      bloom.value = ramp(t, BEAT.shoot + FLY, BEAT.shoot + FLY + 3.2);
      fairy.update(t, fairyAt, t < BEAT.glide + 1.2);
      fairy.root.lookAt(to.copy(camera.position).setY(fairy.root.position.y));
    },
  };
}
