// 정령 주민(PRD 6-3, 아트 7장): 처음엔 회색으로 잠들어 있고, 칠해서 완성되면 깨어나 반응한다.
// 공통 반응(튀어 오르기, 눈 뜨기, 기울기) + 정령마다 특별 반응 하나. 뼈대 없이 메시 몇 개를 움직인다.
// 깨어난 정령은 움직여도 색이 그대로 보이도록 재질의 awake 값으로 칠하기 격자를 덮는다(셰이더 SPIRIT).
// 잠든 모습 그대로 표면 격자에 구워지므로, 깨기 전에는 움직이지 않는다.
import * as T from "three";
import { part, merge, material, shape as g, uni } from "./art.js";
import { sound } from "./sound.js";
import { L } from "./lines.js"; // 게임 속 글은 대사.md에서 읽는다

// 한 줄 말(3학년이 읽을 쉬운 말, 20자 안팎). wake: 깨어나는 순간(멀리서 쏜 학생도 본다), near: 다가가면 차례로(인사·놀이 귀띔).
const LINES = {
  pine: {
    wake: [L("S1-깸1", "데굴데굴, 고마워요!"), L("S1-깸2", "와, 내 색이 돌아왔어요!"), L("S1-깸3", "숲이 다시 반짝여요!")],
    near: [L("S1-곁1", "같이 구를래요? 데굴데굴!"), L("S1-곁2", "반짝이는 방울을 주우면 물감이 차요!"), L("S1-곁3", "저기 하얀 나무도 깨워 줘요!")],
  },
  lantern: {
    wake: [L("S2-깸1", "불을 켜 줘서 고마워요!"), L("S2-깸2", "이제 길을 밝혀 줄게요!"), L("S2-깸3", "따뜻한 빛이 돌아왔어요!")],
    near: [L("S2-곁1", "어두운 길은 제가 비출게요!"), L("S2-곁2", "높은 곳은 위를 보고 쏘면 닿아요!"), L("S2-곁3", "셋이 한곳을 쏘면 무지개가 터져요!")],
  },
  tree: {
    wake: [L("S3-깸1", "으아함… 잘 잤다!"), L("S3-깸2", "모두 고마워요!")],
    near: [L("S3-곁1", "숲을 깨워 줘서 고마워요!"), L("S3-곁2", "마을도 색을 잃었대요. 어서 가 봐요!")],
  },
  cookie: {
    wake: [L("S4-깸1", "고마워요! 춤출래요!"), L("S4-깸2", "달콤한 색이 돌아왔어요!"), L("S4-깸3", "몸이 다시 말랑말랑해요!")],
    near: [L("S4-곁1", "같이 춤춰요! 하나 둘, 하나 둘!"), L("S4-곁2", "잉크 몬스터가 색을 훔쳐요. 쏴서 쫓아 줘요!"), L("S4-곁3", "갓 구운 색이 참 좋아요!")],
  },
  gift: {
    wake: [L("S5-깸1", "고마워요! 리본으로 인사해요!"), L("S5-깸2", "선물이 다시 반짝여요!"), L("S5-깸3", "짜잔, 색이 돌아왔어요!")],
    near: [L("S5-곁1", "안녕! 리본 흔드는 것 봤어요?"), L("S5-곁2", "왕궁의 별을 찾아야 트리에 불이 켜져요!"), L("S5-곁3", "크리스마스가 기다려져요!")],
  },
};
// 밤 마을(축제): 모두 깨어 있다. 다가가면 축하 인사를 한다.
const FEST = [L("S-축제1", "메리 크리스마스!"), L("S-축제2", "색을 되찾아 줘서 고마워요!"), L("S-축제3", "오늘은 실컷 놀아요!"), L("S-축제4", "트리가 정말 예뻐요!")];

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
    s.face = s.base; // 지금 보는 쪽(가까운 학생을 돌아본다)
    s.was = awake; // 지난 프레임에 깨어 있었나(막 깨어난 순간을 잡는다)
    s.close = false; // 학생이 가까이 있나
    s.greet = 9; // 인사 동작이 시작된 뒤 지난 초
    s.hail = false; // 막 다가왔다: 곧 인사말을 한다
    s.line = 0; // 다음에 할 말 번호
    s.every = 7 + (Math.abs(Math.round(s.x * 13 + s.z * 7)) % 5); // 기쁨 동작 주기(초): 정령마다 달라 한꺼번에 움직이지 않는다
    s.said = -99;
    s.until = -99;
    s.bubble = document.createElement("span");
    s.bubble.hidden = true;
    bubbles.append(s.bubble);
  }
  const mats = (s) => [s.mesh, ...(s.arms ?? [])].map((m) => m.material.uniforms.awake);
  let clock = 0,
    fairy, // 요정 말풍선(HUD가 만든 뒤에 찾는다)
    lastWake = -9; // 깨어나는 말이 마지막으로 뜬 때(겹쳐 뜨지 않게)
  function say(s, text, secs = 3) {
    s.said = clock;
    s.until = clock + secs;
    s.bubble.textContent = text;
    s.half = 0; // 말풍선 너비의 절반(+여백): 화면에 보일 때 다시 잰다
  }
  // 각도를 가까운 쪽으로 조금씩 돌린다
  const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  return {
    list,
    // 시험·서버 사건용: 바로 깨우기
    wakeNow(s) {
      s.wake = 1;
    },
    // me: 내 자리 { x, z, quiet }. quiet(컷신 중)이면 새로 말을 걸지 않는다. 없으면(점등식) 말도 돌아보기도 없다.
    update(dt, me, cheer = false) {
      clock += dt;
      const talk = me && !me.quiet;
      // 한꺼번에 여럿이 깨어날 때(늦은 입장 복원, 장 마무리 번짐)는 깨어나는 말을 하지 않는다: 말풍선이 화면을 덮지 않게
      let flips = 0;
      for (let s of list) if (!s.was && (awake || s.thing?.done)) flips++;
      for (let s of list) {
        let on = awake || s.thing?.done,
          far = me ? Math.hypot(me.x - s.x, me.z - s.z) : Infinity;
        // 막 깨어났다: 멀리서 쏜 학생도 보게 그 자리에서 고맙다고 한다(30m 안, 0.4초에 하나씩만)
        if (on && !s.was && talk && flips <= 2 && far < 30 && clock - lastWake > 0.4) {
          lastWake = clock;
          let lines = LINES[s.kind].wake;
          say(s, lines[Math.abs(Math.round(s.x * 3 + s.z * 5)) % lines.length], 3.5);
        }
        if (on && !s.was && flips <= 2) sound.play("spirit", { at: [s.x, s.z] }); // 소리: 정령이 깨어난다(한꺼번에 깨어날 때는 조용히)
        s.was = on;
        s.wake = Math.max(0, Math.min(1, s.wake + (on ? dt / 0.6 : -dt / 0.6)));
        for (let u of mats(s)) u.value = s.wake;
        s.open.visible = s.wake > 0.5;
        if (!on && s.wake === 0) {
          s.t = 0;
          s.face = s.base;
          s.close = s.hail = false;
          s.root.position.y = 0;
          s.root.rotation.set(0, s.base, 0);
          s.root.scale.setScalar(1);
          if (s.kind === "gift") s.arms[0].rotation.set(0, 0, 0), (s.arms[0].position.y = 0.73); // 잠든 모습(구운 자리)으로
          s.bubble.hidden = true;
          continue;
        }
        s.t += dt;
        // 다가오면 돌아보고 인사한다(큰 나무는 돌지 않고 가지만 흔든다). 멀어지면 제자리를 본다.
        let close = s.wake === 1 && far < (s.kind === "tree" ? 9 : 3.5);
        if (close && !s.close) (s.greet = 0), (s.hail = true);
        s.close = close;
        s.greet += dt;
        if (s.kind !== "tree") s.face = turn(s.face, close ? Math.atan2(me.x - s.x, me.z - s.z) : s.base, 1 - Math.exp(-dt * 6));
        let t = s.t,
          hop = t < 1.2 ? Math.abs(Math.sin(t * Math.PI * 2.5)) * (1.2 - t) * 0.5 : 0, // 깨는 순간 통통
          hello = s.greet < 0.7 ? Math.sin((s.greet / 0.7) * Math.PI) : 0, // 인사: 한 번 폴짝
          beat = t > 4 ? (((clock + s.x) % s.every) + s.every) % s.every : 9, // 가끔 하는 기쁨 동작(1초). 깨어난 직후 동작이 끝난 뒤부터
          spin = beat < 1 ? beat : 0,
          joy = beat < 1 ? Math.sin(beat * Math.PI) : 0;
        if (s.kind === "pine") {
          // 데굴데굴: 깬 뒤 2초 굴러 한 바퀴 돌고, 그 뒤로는 가끔 몸을 흔들다 한 바퀴 더 구른다
          let roll = (t > 0.8 && t < 2.8 ? (t - 0.8) / 2 : t >= 2.8 ? 1 : 0) + spin;
          s.root.rotation.set(0, s.face + roll * Math.PI * 2, Math.sin(roll * Math.PI * 2) * 0.6);
          s.root.position.y = hop * 0.6 + Math.max(0, Math.sin(clock * 3 + s.x)) * 0.05 + hello * 0.25;
        } else if (s.kind === "lantern") {
          // 속불이 일렁이고, 가끔 환하게 밝아진다
          let glow = Math.min(1, t / 0.8);
          s.core.material.opacity = Math.min(1, glow * (0.75 + 0.15 * Math.sin(clock * 4 + s.z)) + joy * 0.25);
          s.pool.material.opacity = glow * 0.28 + joy * 0.14;
          s.root.position.y = hop * 0.5 + hello * 0.22 + joy * 0.1;
          s.root.rotation.set(0, s.face, Math.sin(clock * 1.6 + s.x) * 0.06);
        } else if (s.kind === "cookie") {
          // 통통 뛰며 춤: 좌우로 흔들며 두 박자마다 뛰고, 가끔 한 바퀴 빙글 돈다
          s.root.position.y = hop * 0.6 + Math.abs(Math.sin(clock * 4 + s.x)) * 0.12 + hello * 0.25 + joy * 0.2;
          s.root.rotation.set(0, s.face + Math.sin(clock * 2 + s.z) * 0.5 + spin * Math.PI * 2, Math.sin(clock * 4 + s.x) * 0.15);
        } else if (s.kind === "gift") {
          // 리본 매듭을 흔들어 인사하고, 뚜껑째 들썩인다. 가끔 리본이 폴짝 솟는다
          s.arms[0].rotation.set(0, Math.sin(clock * 2) * 0.4, Math.sin(clock * 5 + s.x) * (0.35 + hello * 0.5));
          s.arms[0].position.y = 0.73 + Math.max(0, Math.sin(clock * 3 + s.z)) * 0.05 + joy * 0.16;
          s.root.position.y = hop * 0.5 + hello * 0.22 + joy * 0.12;
          s.root.rotation.set(0, s.face, 0);
        } else {
          // 나무 정령: 가지를 흔들고, 깬 직후 하품. 다가오면 가지를 크게 흔들어 인사한다
          for (let a of s.arms) a.rotation.z = a.userData.side * (0.25 * Math.sin(clock * 1.4) + (t < 3 ? Math.sin(t * 2) * 0.4 : 0) + hello * 0.45 + joy * 0.2);
          let yawn = t > 0.6 && t < 2.6 ? Math.sin(((t - 0.6) / 2) * Math.PI) : 0;
          s.mouth.scale.set(0.35 + yawn * 0.2, 0.05 + yawn * 0.4, 0.05);
          s.root.scale.set(1, 1 + hop * 0.04, 1);
        }
        if (cheer) s.root.position.y += Math.max(0, Math.sin(clock * 6 + s.x)) * .55;
        s.root.scale.y = s.kind === "tree" ? s.root.scale.y : 1 + (hop ? -0.08 * Math.sin(t * 15) : 0);
        // 다가가면 한 줄 말: 다가온 순간(앞말이 끝난 뒤, 들락날락해도 4초에 한 번), 그리고 곁에 머물면 12초마다 다음 말을 차례로
        if (close && talk && clock >= s.until && clock - s.said > (s.hail ? 4 : 12)) {
          s.hail = false;
          let lines = awake ? FEST : LINES[s.kind].near;
          say(s, lines[(s.line++ + (awake ? Math.abs(Math.round(s.x + s.z)) : 0)) % lines.length]);
        }
        let showing = clock < s.until;
        s.bubble.hidden = !showing;
        if (showing) {
          v.set(s.x, s.h + 0.4, s.z).project(camera);
          if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) s.bubble.hidden = true;
          else {
            // 위쪽 진행 표시·화면 가장자리에 가리지 않게 안쪽으로 당긴다(긴 말도 잘리지 않게 말풍선 너비만큼).
            // 왼쪽 위에 요정 말풍선이 떠 있으면 그 아래로 내린다
            if (!s.half) s.half = s.bubble.offsetWidth / 2 + 8;
            fairy ??= document.querySelector("#hud .fairy");
            let bx = Math.max(s.half, Math.min(innerWidth - s.half, ((v.x + 1) / 2) * innerWidth)),
              top = fairy && !fairy.hidden && bx - s.half < 410 ? fairy.getBoundingClientRect().bottom + 66 : 150,
              by = Math.max(top, ((1 - v.y) / 2) * innerHeight);
            s.bubble.style.transform = `translate(${bx}px, ${by}px) translate(-50%, -100%)`;
          }
        }
      }
    },
    dispose() {
      bubbles.remove();
    },
  };
}
