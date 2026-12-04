// 정령 주민(PRD 6-3, 아트 7장): 처음엔 회색으로 잠들어 있고, 칠해서 완성되면 깨어나 반응한다.
// 공통 반응(튀어 오르기, 눈 뜨기, 기울기) + 정령마다 특별 반응 하나. 뼈대 없이 메시 몇 개를 움직인다.
// 깨어난 정령은 움직여도 색이 그대로 보이도록 재질의 awake 값으로 칠하기 격자를 덮는다(셰이더 SPIRIT).
// 잠든 모습 그대로 표면 격자에 구워지므로, 깨기 전에는 움직이지 않는다.
import * as T from "three";
import { part, merge, material, shape as g, uni } from "./art.js";

const LINES = {
  pine: ["데굴데굴, 고마워요!", "숲이 다시 반짝여요!"],
  lantern: ["불을 켜 줘서 고마워요!", "길을 밝혀 줄게요!"],
  tree: ["으아함… 잘 잤다!", "모두 고마워요!"],
  cookie: ["고마워요! 춤출래요!", "달콤한 색이 돌아왔어요!"],
  gift: ["고마워요! 리본으로 인사해요!", "선물이 다시 반짝여요!"],
};

// 몸(칠하기 재질) + 뜬 눈(늘 색이 있는 단색, 깨면 보임)
function body(parts) {
  let mesh = new T.Mesh(merge(parts), material({ SPIRIT: 1 }));
  mesh.material.uniforms = { ...uni, awake: { value: 0 } };
  return mesh;
}
function eyes(pairs, r) {
  let group = new T.Group(),
    white = new T.MeshBasicMaterial({ color: "#fffdf6" }),
    dark = new T.MeshBasicMaterial({ color: "#2b2230" });
  for (let [x, y, z] of pairs) {
    let w = new T.Mesh(g.ball, white);
    w.position.set(x, y, z);
    w.scale.set(r, r * 1.15, r * 0.5);
    let p = new T.Mesh(g.ball, dark);
    p.position.set(x, y - r * 0.1, z + r * 0.4);
    p.scale.set(r * 0.55, r * 0.65, r * 0.3);
    group.add(w, p);
  }
  group.visible = false;
  return group;
}
// 감은 눈: 짧은 곡선(상자 두 개)
function lids(p, pairs, w) {
  for (let [x, y, z] of pairs) {
    p(g.box, "#3b2c2c", x - w * 0.3, y, z, w * 0.6, w * 0.12, w * 0.12, 0, 0, 0.35);
    p(g.box, "#3b2c2c", x + w * 0.3, y, z, w * 0.6, w * 0.12, w * 0.12, 0, 0, -0.35);
  }
}

// 솔방울 정령(약 0.7m): 데굴데굴 구르며 기뻐함
export function pinecone(x, z, face = 0) {
  const parts = [],
    p = (...a) => part(parts, ...a);
  p(g.low, "#8a5a3b", 0, 0.38, 0, 0.32, 0.4, 0.32);
  for (let row = 0; row < 4; row++)
    for (let k = 0; k < 7; k++) {
      let a = (k / 7) * Math.PI * 2 + row * 0.45,
        y = 0.12 + row * 0.17,
        r = 0.3 - Math.abs(row - 1.4) * 0.05;
      p(g.cone, row % 2 ? "#9b6a45" : "#7a4d32", Math.sin(a) * r, y, Math.cos(a) * r, 0.09, 0.16, 0.09, Math.PI / 2 + 0.4, a, 0);
    }
  p(g.cone, "#5f8a4e", 0, 0.82, 0, 0.1, 0.16, 0.1);
  for (let s of [-1, 1]) p(g.ball, "#e9a0a8", s * 0.17, 0.36, 0.27, 0.06, 0.04, 0.02);
  const E = [[-0.1, 0.47, 0.3], [0.1, 0.47, 0.3]];
  lids(p, E, 0.1);
  const root = new T.Group(),
    mesh = body(parts),
    open = eyes(E, 0.065);
  root.add(mesh, open);
  root.position.set(x, 0, z);
  root.rotation.y = face;
  return { kind: "pine", root, mesh, open, x, z, r: 0.5, h: 0.9 };
}

// 랜턴 정령(약 1.1m): 몸에 불이 들어와 주변을 밝힘
export function lantern(x, z, face = 0) {
  const parts = [],
    p = (...a) => part(parts, ...a);
  p(g.pole, "#4a4458", 0, 0.08, 0, 0.32, 0.16, 0.32);
  p(g.box, "#d9c79a", 0, 0.52, 0, 0.5, 0.7, 0.5);
  for (let sx of [-1, 1]) for (let sz of [-1, 1]) p(g.box, "#4a4458", sx * 0.25, 0.52, sz * 0.25, 0.06, 0.74, 0.06);
  p(g.cone, "#34407a", 0, 1.02, 0, 0.42, 0.3, 0.42, 0, Math.PI / 4, 0);
  p(g.ring, "#d9a93a", 0, 1.26, 0, 0.13, 0.13, 0.4);
  for (let s of [-1, 1]) p(g.ball, "#e9a0a8", s * 0.15, 0.44, 0.255, 0.05, 0.035, 0.02);
  const E = [[-0.1, 0.58, 0.26], [0.1, 0.58, 0.26]];
  lids(p, E, 0.09);
  const root = new T.Group(),
    mesh = body(parts),
    open = eyes(E, 0.055),
    // 깨면 켜지는 속불과 바닥 빛 원(실시간 광원 없이, 아트 8장)
    core = new T.Mesh(new T.BoxGeometry(0.53, 0.66, 0.53), new T.MeshBasicMaterial({ color: "#ffd27a", transparent: true, opacity: 0, depthWrite: false })), // 유리보다 조금 커서 켜지면 몸이 빛나 보인다
    pool = new T.Mesh(new T.CircleGeometry(2.2, 32), new T.MeshBasicMaterial({ color: "#ffd98a", transparent: true, opacity: 0, depthWrite: false }));
  core.position.y = 0.52;
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.03;
  root.add(mesh, open, core, pool);
  root.position.set(x, 0, z);
  root.rotation.y = face;
  return { kind: "lantern", root, mesh, open, core, pool, x, z, r: 0.5, h: 1.3 };
}

// 거대한 나무 정령(약 12m): 눈을 뜨고 가지를 움직이며 하품. 얼굴은 +z(출발점 쪽)
export function treeSpirit(x, z) {
  const parts = [],
    p = (...a) => part(parts, ...a);
  p(g.pole, "#7a5a43", 0, 3.4, 0, 1.7, 6.8, 1.7);
  for (let k = 0; k < 6; k++) {
    let a = k * 1.05;
    p(g.cone, "#6e5040", Math.sin(a) * 1.7, 0.45, Math.cos(a) * 1.7, 0.8, 1.3, 0.8, Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55);
  }
  for (let [dx, y, dz, r, h] of [[0, 8, 0, 5.6, 3.2], [-0.7, 10.2, -0.3, 4.4, 2.8], [0.4, 12.1, 0.3, 2.9, 2]]) {
    p(g.low, "#2f5d44", dx, y, dz, r, h, r);
    p(g.low, "#f4f6fb", dx, y + h * 0.55, dz, r * 0.82, h * 0.38, r * 0.82);
  }
  // 얼굴: 감은 눈, 볼, 코(옹이), 입
  const E = [[-0.62, 4.5, 1.62], [0.62, 4.5, 1.62]];
  lids(p, E, 0.42);
  for (let s of [-1, 1]) p(g.ball, "#c98a7a", s * 0.95, 3.9, 1.55, 0.26, 0.17, 0.08);
  p(g.ball, "#5e4434", 0, 3.95, 1.72, 0.18, 0.22, 0.14);
  const root = new T.Group(),
    mesh = body(parts),
    open = eyes(E, 0.28),
    mouth = new T.Mesh(g.ball, new T.MeshBasicMaterial({ color: "#3a2626" })),
    arms = [-1, 1].map((s) => {
      let ap = [];
      part(ap, g.pole, "#6e5040", s * 1.4, 0, 0, 0.32, 2.8, 0.32, 0, 0, s * 1.05);
      part(ap, g.low, "#2f5d44", s * 2.7, 0.9, 0, 1.1, 0.75, 1.1);
      part(ap, g.low, "#f4f6fb", s * 2.7, 1.3, 0, 0.9, 0.3, 0.9);
      let arm = body(ap);
      arm.position.set(s * 1.2, 5.6, 0);
      arm.userData.side = s;
      return arm;
    });
  mouth.position.set(0, 3.2, 1.66);
  mouth.scale.set(0.35, 0.05, 0.05);
  root.add(mesh, open, mouth, ...arms);
  root.position.set(x, 0, z);
  return { kind: "tree", root, mesh, open, mouth, arms, x, z, r: 2.2, reach: 6, h: 13.5 }; // 칠하기는 잎까지(6m), 부딪히기는 줄기만
}

// 쿠키 인형(약 1m): 통통 뛰며 춤. 생강 쿠키 몸 + 흰 아이싱 + 단추
export function cookie(x, z, face = 0) {
  const parts = [],
    p = (...a) => part(parts, ...a),
    C = "#b8743f";
  p(g.ball, C, 0, 0.42, 0, 0.3, 0.34, 0.14); // 몸
  p(g.ball, C, 0, 0.86, 0, 0.21, 0.21, 0.13); // 머리
  for (let s of [-1, 1]) {
    p(g.pole, C, s * 0.3, 0.55, 0, 0.08, 0.32, 0.08, 0, 0, s * 1.1); // 팔
    p(g.pole, C, s * 0.13, 0.13, 0, 0.09, 0.3, 0.09, 0, 0, s * 0.25); // 다리
    p(g.box, "#fff7ee", s * 0.4, 0.6, 0.06, 0.1, 0.03, 0.03, 0, 0, s * 1.1); // 팔 아이싱
    p(g.ball, "#e9a0a8", s * 0.11, 0.8, 0.12, 0.04, 0.03, 0.02);
  }
  for (let k = 0; k < 3; k++) p(g.ball, ["#d94a4a", "#4f9a5e", "#e8b84a"][k], 0, 0.52 - k * 0.11, 0.13, 0.04, 0.04, 0.03);
  p(g.box, "#fff7ee", 0, 0.73, 0.11, 0.1, 0.02, 0.02); // 입
  p(g.ring, "#fff7ee", 0, 0.42, 0.07, 0.27, 0.3, 0.3); // 몸 둘레 아이싱
  const E = [[-0.07, 0.9, 0.12], [0.07, 0.9, 0.12]];
  lids(p, E, 0.06);
  const root = new T.Group(),
    mesh = body(parts),
    open = eyes(E, 0.04);
  root.add(mesh, open);
  root.position.set(x, 0, z);
  root.rotation.y = face;
  return { kind: "cookie", root, mesh, open, x, z, r: 0.45, h: 1.1 };
}

// 선물 상자 정령(약 0.9m): 리본을 흔들며 인사. 리본 매듭은 따로 움직인다(arms)
export function giftBox(x, z, face = 0, color = "#c8463d") {
  const parts = [],
    p = (...a) => part(parts, ...a);
  p(g.box, color, 0, 0.32, 0, 0.66, 0.62, 0.66);
  p(g.box, color, 0, 0.67, 0, 0.72, 0.12, 0.72); // 뚜껑
  p(g.box, "#f1d27a", 0, 0.36, 0, 0.14, 0.73, 0.68);
  p(g.box, "#f1d27a", 0, 0.36, 0, 0.68, 0.73, 0.14);
  for (let s of [-1, 1]) p(g.ball, "#e9a0a8", s * 0.17, 0.36, 0.335, 0.05, 0.035, 0.02);
  const E = [[-0.12, 0.47, 0.335], [0.12, 0.47, 0.335]];
  lids(p, E, 0.08);
  const bp = [];
  for (let s of [-1, 1]) part(bp, g.ring, "#f1d27a", s * 0.13, 0.08, 0, 0.14, 0.1, 0.12, 0, 0, s * 0.5);
  part(bp, g.ball, "#e8b84a", 0, 0.06, 0, 0.06);
  const root = new T.Group(),
    mesh = body(parts),
    open = eyes(E, 0.05),
    bow = body(bp);
  bow.position.y = 0.73;
  root.add(mesh, open, bow);
  root.position.set(x, 0, z);
  root.rotation.y = face;
  return { kind: "gift", root, mesh, open, arms: [bow], x, z, r: 0.5, h: 1 };
}

// 깨어나기·반응 돌리기. things는 칠하기 공유 모듈의 물체 목록(자리로 짝을 짓는다).
export function spiritLife(list, { camera, things, awake = false }) {
  const bubbles = document.createElement("div"),
    v = new T.Vector3();
  bubbles.id = "spiritBubbles";
  document.body.append(bubbles);
  for (let s of list) {
    s.thing = things.find((t) => Math.abs(t.x - s.x) < 0.01 && Math.abs(t.z - s.z) < 0.01) ?? null;
    s.wake = awake ? 1 : 0; // 0 잠듦 → 1 깨어남
    s.t = awake ? 2 : 0;
    s.base = s.root.rotation.y;
    s.said = -99;
    s.bubble = document.createElement("span");
    s.bubble.hidden = true;
    bubbles.append(s.bubble);
  }
  const mats = (s) => [s.mesh, ...(s.arms ?? [])].map((m) => m.material.uniforms.awake);
  let clock = 0;
  return {
    list,
    // 시험·서버 사건용: 바로 깨우기
    wakeNow(s) {
      s.wake = 1;
    },
    update(dt, me, cheer = false) {
      clock += dt;
      for (let s of list) {
        let on = awake || s.thing?.done;
        s.wake = Math.max(0, Math.min(1, s.wake + (on ? dt / 0.6 : -dt / 0.6)));
        for (let u of mats(s)) u.value = s.wake;
        s.open.visible = s.wake > 0.5;
        if (!on && s.wake === 0) {
          s.t = 0;
          s.root.position.y = 0;
          s.root.rotation.set(0, s.base, 0);
          s.root.scale.setScalar(1);
          if (s.kind === "gift") s.arms[0].rotation.set(0, 0, 0), (s.arms[0].position.y = 0.73); // 잠든 모습(구운 자리)으로
          continue;
        }
        s.t += dt;
        let t = s.t,
          hop = t < 1.2 ? Math.abs(Math.sin(t * Math.PI * 2.5)) * (1.2 - t) * 0.5 : 0; // 깨는 순간 통통
        if (s.kind === "pine") {
          // 데굴데굴: 깬 뒤 2초 굴러 한 바퀴 돌고, 그 뒤로는 가끔 몸을 흔든다
          let roll = t > 0.8 && t < 2.8 ? (t - 0.8) / 2 : t >= 2.8 ? 1 : 0;
          s.root.rotation.set(0, s.base + roll * Math.PI * 2, Math.sin(roll * Math.PI * 2) * 0.6);
          s.root.position.y = hop * 0.6 + Math.max(0, Math.sin(clock * 3 + s.x)) * 0.05;
        } else if (s.kind === "lantern") {
          let glow = Math.min(1, t / 0.8);
          s.core.material.opacity = glow * (0.75 + 0.15 * Math.sin(clock * 4 + s.z));
          s.pool.material.opacity = glow * 0.28;
          s.root.position.y = hop * 0.5;
          s.root.rotation.set(0, s.base, Math.sin(clock * 1.6 + s.x) * 0.06);
        } else if (s.kind === "cookie") {
          // 통통 뛰며 춤: 좌우로 흔들며 두 박자마다 뛴다
          s.root.position.y = hop * 0.6 + Math.abs(Math.sin(clock * 4 + s.x)) * 0.12;
          s.root.rotation.set(0, s.base + Math.sin(clock * 2 + s.z) * 0.5, Math.sin(clock * 4 + s.x) * 0.15);
        } else if (s.kind === "gift") {
          // 리본 매듭을 흔들어 인사하고, 뚜껑째 들썩인다
          s.arms[0].rotation.set(0, Math.sin(clock * 2) * 0.4, Math.sin(clock * 5 + s.x) * 0.35);
          s.arms[0].position.y = 0.73 + Math.max(0, Math.sin(clock * 3 + s.z)) * 0.05;
          s.root.position.y = hop * 0.5;
        } else {
          // 나무 정령: 가지를 흔들고, 깬 직후 하품
          for (let a of s.arms) a.rotation.z = a.userData.side * (0.25 * Math.sin(clock * 1.4) + (t < 3 ? Math.sin(t * 2) * 0.4 : 0));
          let yawn = t > 0.6 && t < 2.6 ? Math.sin(((t - 0.6) / 2) * Math.PI) : 0;
          s.mouth.scale.set(0.35 + yawn * 0.2, 0.05 + yawn * 0.4, 0.05);
          s.root.scale.set(1, 1 + hop * 0.04, 1);
        }
        if (cheer) s.root.position.y += Math.max(0, Math.sin(clock * 6 + s.x)) * .55;
        s.root.scale.y = s.kind === "tree" ? s.root.scale.y : 1 + (hop ? -0.08 * Math.sin(t * 15) : 0);
        // 다가가면 한 줄 말(2~3m 안, 20초에 한 번)
        let near = me && Math.hypot(me.x - s.x, me.z - s.z) < (s.kind === "tree" ? 9 : 3);
        if (near && s.wake === 1 && clock - s.said > 20) {
          s.said = clock;
          s.bubble.textContent = LINES[s.kind][Math.floor(clock) % 2];
        }
        let showing = clock - s.said < 3;
        s.bubble.hidden = !showing;
        if (showing) {
          v.set(s.x, s.h + 0.4, s.z).project(camera);
          if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) s.bubble.hidden = true;
          else s.bubble.style.transform = `translate(${((v.x + 1) / 2) * innerWidth}px, ${((1 - v.y) / 2) * innerHeight}px) translate(-50%, -100%)`;
        }
      }
    },
    dispose() {
      bubbles.remove();
    },
  };
}
