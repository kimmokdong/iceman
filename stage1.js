import * as T from "three";
import { part, merge, mergeMesh, material, shape as g, rng, uni } from "./art.js";
import { paperPine, paperRidges } from "./popup.js";
import { loadHomes } from "./assets.js";
import { pinecone, lantern, treeSpirit } from "./spirits.js";
// 걸을 수 있는 곳·출발점·구역·방울 자리는 서버도 쓰므로 stage1map.js에 있다.
import { INNER_RADIUS, RADIUS, CLEARING, RING, RING_W, OUTER_RING, OUTER_W, TRAIL_START, TRAIL_END, TRAIL_W, TRAIL_ANGLES, ZONES, ZONE_ANGLE, PUDDLES, TREE, FACE, spawn, inside, spot, polar, zoneAt } from "./stage1map.js";
import { L } from "./lines.js"; // 게임 속 글은 대사.md에서 읽는다

// 1장 「색을 잃어버린 겨울 숲」(PRD 10장): 새벽. 가운데 나무 정령 빈터 + 순환 오솔길 + 구역 넷
// (A 숲지기 오두막, B 얼음 개울, C 숲속 정원, D 등불 길). 기준 그림: docs/장별 환경 기준 그림.webp 왼쪽.
// 칠할 물체 사이는 2m 넘게 띄운다(아트 6장, 30명이 다닌다). 정령 10(솔방울 4, 랜턴 5, 나무 정령 1)도 칠할 물체다.

// 수업 길이를 맞출 때 이 수를 고친다(24명이 사람 속도로 약 5분). 모두 구역 하나에 놓는 수다.
const FOREST = {
  pines: 60, // 소나무: 칠할 분량의 대부분
  birches: 8,
  rowans: 4,
  berries: 5,
  rocks: 6,
  mushrooms: 6,
  benches: 2,
  signs: 1,
  // 구역 색깔을 내는 소품: [그루터기, 통나무 더미, 눈사람, 벌통, 돌탑, 등불, 새집·모이대, 꽃밭]
  themed: [
    [6, 4, 1, 0, 1, 2, 2, 1], // A 나무꾼 마당, 사슴 먹이터
    [2, 1, 5, 0, 1, 2, 5, 0], // B 얼음 낚시터, 낚시꾼 오두막
    [1, 0, 1, 4, 1, 2, 4, 6], // C 겨울 온실 정원, 정원사 오두막
    [2, 1, 1, 0, 5, 8, 2, 1], // D 별빛 야영지, 전망대
  ],
};

// B 얼음 개울: 북서 구역을 가로지르는 띠(두 끝점)
const CREEK = [[-9.7, -32.6], [-20.9, -9.6]], // 숲 끝에서 흘러나와 오솔길 가까이까지(구역을 둘로 가른다)
  // D 등불 길: 오솔길에서 숲 끝 언덕까지
  LANE = [[12.5, 12.5], [22.5, 22.5]];
// 점 (x, z)에서 선분까지 거리
function toSegment(x, z, [[ax, az], [bx, bz]]) {
  let dx = bx - ax,
    dz = bz - az,
    t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
}

// 새벽 하늘(아트 5장): 위 #c9d6ee → 지평선 #f3dfe6. 칠하기 전에는 회색, 장 전환 지평선 물결(farFill)로 물든다.
function dawnSky(scene) {
  const sky = new T.Mesh(
    new T.SphereGeometry(168, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: uni,
      vertexShader: `varying vec3 q;void main(){q=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 q;uniform float farFill;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}
void main(){float h=smoothstep(-.02,.45,q.y);vec2 u=q.xz/(q.y+.35);
vec3 c=mix(vec3(.953,.875,.902),vec3(.788,.839,.933),pow(h,.7));
float b=vn(u*1.4)*.6+vn(u*4.5)*.4; c=mix(c,vec3(.98,.9,.86),.35*smoothstep(.5,.85,b)*(1.-h)); c=mix(c,vec3(.83,.8,.92),.25*smoothstep(.55,.8,b)*h);
float sun=smoothstep(.97,.995,dot(q,normalize(vec3(.55,.08,-.83)))); c=mix(c,vec3(1.,.95,.86),sun*.8);
c*=.96+.06*vn(u*14.);
c=mix(mix(vec3(.9,.88,.91),vec3(.74,.74,.8),h),c,farFill);gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`,
    }),
  );
  sky.renderOrder = -5;
  scene.add(sky);
}

export async function buildForest(scene) {
  const solid = [],
    random = rng(1201),
    p = (...a) => part(solid, ...a),
    far = [], // 칠할 수 없는 배경(옅은 밑그림으로 그린다)
    bp = (...a) => part(far, ...a),
    obstacles = [], // 부딪히는 원기둥 [x, z, 반지름, 높이]
    things = [], // 진행에 들어가는 칠할 물체 [x, z, 반지름, 높이, 구역]
    backdrop = [[], [], []], // 30·60·90%에 물드는 가까운 배경 세 겹
    spirits = [],
    taken = [], // 자리 잡은 것 [x, z, r]: 겹치지 않게
    trails = TRAIL_ANGLES.map((a) => [polar(a, TRAIL_START), polar(a, TRAIL_END)]); // 안쪽 오솔길과 바깥 순환길을 잇는 연결길(물체를 비워 둔다)
  // r: 칠하기 원기둥 반지름(진행 판정에 드는 표면), body: 부딪히는 반지름(나무 정령은 줄기만)
  const thing = (x, z, r, h, hard = true, body = r) => {
    things.push([x, z, r, h, zoneAt(x, z)]);
    taken.push([x, z, body]);
    if (hard) obstacles.push([x, z, body, h]);
  };
  // 그 자리에 반지름 r짜리를 놓아도 되는가: 빈터·오솔길·개울·등불 길을 비우고, 다른 것과 2m 넘게 띄운다.
  const room = (x, z, r, gap = 1.6) => {
    let d = Math.hypot(x, z);
    return (
      d + r < INNER_RADIUS + 0.6 && // 원래 숲 배치의 경계를 유지한다.
      d - r > CLEARING + 0.8 &&
      Math.abs(d - RING) > RING_W / 2 + r + 0.6 &&
      toSegment(x, z, CREEK) > 2.4 + r &&
      toSegment(x, z, LANE) > 1.9 + r &&
      trails.every((t) => toSegment(x, z, t) > TRAIL_W / 2 + r + 0.2) &&
      taken.every(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) > r + tr + gap)
    );
  };
  // 구역 i 안에서 빈자리를 찾는다(각도 ±40°, 빈터 밖)
  // soft: 자리가 없으면 멈추지 않고 null(빠져도 되는 안쪽 소나무)
  const free = (i, r, inner = false, soft = false) => {
    for (let k = 0; k < 400; k++) {
      let a = ZONE_ANGLE[i] + (random() - 0.5) * 1.5,
        d = inner ? 11 + random() * 5.5 : 22 + random() * 12,
        [x, z] = polar(a, d);
      if (room(x, z, r)) return [x, z];
    }
    if (soft) return null;
    throw new Error(`1장 지도: 구역 ${ZONES[i]}에 빈자리가 없습니다(반지름 ${r})`);
  };
  const pyramid = new T.ConeGeometry(1, 1, 4);
  pyramid.rotateY(Math.PI / 4);
  const dot = new T.SphereGeometry(1, 8, 6); // 열매·꽃·눈처럼 작은 공(멀리서 같은 모양, 삼각형은 4분의 1)

  // ── 칠할 소품 만들기 ──
  const pine = (x, z, h) => (paperPine(p, x, z, h, things.length), thing(x, z, Math.min(1.7, h * 0.25), h));
  const innerPine = (i, h) => {
    const at = free(i, 1.7, false, true);
    if (at) pine(...at, h);
  };
  const birch = (x, z, h = 6.5) => {
    p(g.pole, "#eeeae2", x, h / 2 - 0.5, z, 0.18, h - 1, 0.18);
    for (let k = 0; k < 6; k++) p(g.box, "#3b3434", x, 0.6 + k * (h / 7.5), z, 0.37, 0.07, 0.12, 0, k * 1.3);
    for (let k = 0; k < 4; k++) p(g.low, "#e7cf6a", x + Math.sin(k * 1.7) * 0.8, h - 2 + k * 0.45, z + Math.cos(k * 1.7) * 0.8, 1.1 - k * 0.18, 0.7, 1.1 - k * 0.18);
    thing(x, z, 1.2, h);
  };
  const rock = (x, z) => {
    p(g.gem, "#9396a9", x, 0.36, z, 0.8, 0.65, 1);
    p(g.low, "#e7eaf1", x, 0.62, z, 0.84, 0.45, 1);
    thing(x, z, 0.9, 1.3);
  };
  const berry = (x, z) => {
    p(g.low, "#3f6e4c", x, 0.45, z, 1.1, 0.75, 1);
    p(g.low, "#f4f6fb", x, 0.95, z, 0.8, 0.25, 0.75);
    for (let k = 0; k < 9; k++) p(dot, "#d23c3c", x + Math.sin(k * 2.4) * 0.8, 0.5 + (k % 3) * 0.2, z + Math.cos(k * 2.4) * 0.7, 0.11);
    thing(x, z, 1.1, 1.2);
  };
  const mushroom = (x, z) => {
    p(g.pole, "#8b6446", x, 0.3, z, 0.45, 0.6, 0.45);
    for (let [dx, dz, s] of [[0.25, 0, 1], [-0.25, 0.2, 0.7]]) {
      p(g.pole, "#efe0c4", x + dx, 0.6 + 0.15 * s, z + dz, 0.08 * s, 0.5 * s, 0.08 * s);
      p(g.ball, "#d24a3c", x + dx, 0.62 + 0.4 * s, z + dz, 0.36 * s, 0.2 * s, 0.36 * s);
      for (let k = 0; k < 4; k++) p(dot, "#fff8ee", x + dx + Math.sin(k * 1.6) * 0.2 * s, 0.62 + 0.55 * s, z + dz + Math.cos(k * 1.6) * 0.2 * s, 0.05);
    }
    thing(x, z, 0.7, 1.3);
  };
  const birdhouse = (x, z, c) => {
    p(g.pole, "#7a5a43", x, 1.2, z, 0.07, 2.4, 0.07);
    p(g.box, c, x, 2.55, z, 0.5, 0.55, 0.5);
    p(dot, "#3b3434", x - 0.26, 2.6, z, 0.08, 0.08, 0.02);
    p(pyramid, "#a5503d", x, 3.03, z, 0.5, 0.42, 0.5);
    thing(x, z, 0.6, 3.2);
  };
  // 겨울꽃 화단: 낮은 나무 틀 위에 꽃(바닥에 붙으면 발밑 바닥과 구별되지 않아 진행에서 빠진다)
  const flowers = (x, z) => {
    p(g.box, "#9b6b48", x, 0.3, z, 1.8, 0.6, 1.4);
    p(g.box, "#6f8f5a", x, 0.62, z, 1.6, 0.06, 1.2);
    for (let k = 0; k < 12; k++) p(dot, k % 3 ? "#e77fa8" : k % 2 ? "#9b7fc4" : "#f3c0d0", x + Math.sin(k * 2.1) * 0.6, 0.8, z + Math.cos(k * 2.1) * 0.45, 0.16);
    thing(x, z, 1.1, 1);
  };
  const rowan = (x, z) => {
    p(g.pole, "#6b4a36", x, 1.8, z, 0.16, 3.6, 0.16);
    for (let k = 0; k < 5; k++) p(g.low, "#5d7a4a", x + Math.sin(k * 1.3) * 0.9, 3.4 + k * 0.35, z + Math.cos(k * 1.3) * 0.9, 0.9, 0.6, 0.9);
    for (let k = 0; k < 14; k++) p(dot, "#e48a3c", x + Math.sin(k * 2.3) * 1.2, 3.2 + (k % 4) * 0.4, z + Math.cos(k * 2.3) * 1.1, 0.12);
    thing(x, z, 1.3, 5);
  };
  const lamp = (x, z) => {
    p(g.pole, "#41555a", x, 1.3, z, 0.1, 2.6, 0.1);
    p(g.ball, "#d9a93a", x, 2.8, z, 0.28, 0.4, 0.28);
    p(g.cone, "#34407a", x, 3.25, z, 0.43, 0.38, 0.43);
    thing(x, z, 0.5, 3.5);
  };
  const sign = (x, z, a, c = "#b08a62") => {
    p(g.pole, "#7a5a43", x, 0.8, z, 0.08, 1.6, 0.08);
    p(g.box, c, x, 1.4, z, 1.2, 0.36, 0.08, 0, a);
    p(g.box, "#34407a", x, 1.4, z + 0.05, 0.9, 0.06, 0.02, 0, a);
    thing(x, z, 0.7, 1.7);
  };
  const bench = (x, z, a, stone = false) => {
    let c = stone ? "#a6a2b4" : "#9b6b48";
    p(g.box, c, x, 0.42, z, 1.6, 0.14, 0.5, 0, a);
    for (let s of [-1, 1]) p(g.box, stone ? "#8f8ba0" : "#7a5a43", x + Math.cos(a) * s * 0.6, 0.2, z - Math.sin(a) * s * 0.6, 0.18, 0.4, 0.42, 0, a);
    p(g.low, "#f4f6fb", x, 0.52, z, 0.7, 0.07, 0.24, 0, a);
    thing(x, z, 0.9, 0.7);
  };
  const fence = (x0, z0, x1, z1) => {
    let n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.5);
    for (let k = 0; k <= n; k++) p(g.pole, "#8a5f42", x0 + ((x1 - x0) * k) / n, 0.5, z0 + ((z1 - z0) * k) / n, 0.08, 1, 0.08);
    for (let y of [0.45, 0.82]) p(g.box, "#9b6b48", (x0 + x1) / 2, y, (z0 + z1) / 2, 0.07, 0.09, Math.hypot(x0 - x1, z0 - z1), 0, Math.atan2(x1 - x0, z1 - z0));
    thing((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2, 1, false);
  };
  const spirit = (s) => {
    spirits.push(s);
    scene.add(s.root);
    thing(s.x, s.z, s.reach ?? s.r, s.h, true, s.r);
  };

  // ── 땅: 눈밭, 순환 오솔길, 빈터, 등불 길 ──
  p(g.box, "#eef1f8", 0, -0.1, 0, 240, 0.2, 240);
  p(g.disc, "#e6e1d6", 0, 0.008, 0, CLEARING, 0.016, CLEARING);
  for (let k = 0; k < 64; k++) {
    let a = (k / 64) * Math.PI * 2,
      [x, z] = polar(a, RING);
    p(g.box, "#cdb79c", x, 0.014, z, RING_W, 0.02, ((Math.PI * 2 * RING) / 64) * 1.12, 0, a + Math.PI / 2);
  }
  // 빈터에서 오솔길로 나가는 짧은 길 넷(구역 사이)
  for (let a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    let [x, z] = polar(a, (CLEARING + RING) / 2 - 1);
    p(g.box, "#d6c3a8", x, 0.012, z, 2.6, 0.02, RING - CLEARING - 1, 0, a);
  }
  {
    let [[ax, az], [bx, bz]] = LANE;
    p(g.box, "#c9b293", (ax + bx) / 2, 0.016, (az + bz) / 2, 2.8, 0.02, Math.hypot(bx - ax, bz - az), 0, Math.atan2(bx - ax, bz - az));
  }
  for (let i = 0; i < 34; i++) {
    let [x, z] = polar(random() * Math.PI * 2, CLEARING + 2 + random() * (INNER_RADIUS - CLEARING - 3));
    if (Math.abs(Math.hypot(x, z) - RING) < 3) continue;
    p(g.low, "#f6f7fb", x, 0, z, 0.8 + random() * 1.4, 0.3 + random() * 0.3, 0.8 + random() * 1.2);
  }

  // ── 가운데 빈터: 거대한 나무 정령, 둘레 돌의자 ──
  spirit(treeSpirit(...TREE));
  for (let k = 0; k < 6; k++) {
    let a = Math.PI + (k - 2.5) * 0.62,
      [x, z] = polar(a, 7.6);
    bench(x, z - 2, a + Math.PI / 2, true);
  }

  // ── A 숲지기 오두막(남서): 빨강·노랑·따뜻한 초록 ──
  {
    const homes = await loadHomes([1]),
      cabin = homes[1].scene,
      [cx, cz] = polar(ZONE_ANGLE[0], 26);
    cabin.scale.setScalar(0.75);
    cabin.rotation.y = Math.PI / 4; // 앞면이 오솔길 쪽
    cabin.position.set(cx, 0, cz);
    cabin.updateMatrixWorld(true);
    const glow = [];
    cabin.traverse((o) => {
      if (!o.isMesh) return;
      let geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      part(o.material.name.includes("창빛") ? glow : solid, geo, o.material.color, 0, 0, 0);
      geo.dispose();
    });
    scene.add(new T.Mesh(merge(glow), material({ LIGHT: 1 })));
    thing(cx, cz, 3.2, 6.5);
    // 장작더미
    let [wx, wz] = polar(ZONE_ANGLE[0] + 0.32, 24);
    for (let i = 0; i < 7; i++) p(g.pole, i % 2 ? "#8a5a3c" : "#9b6b48", wx, 0.22 + Math.floor(i / 3) * 0.36, wz + (i % 3) * 0.38 + (i > 2 ? 0.19 : 0), 0.18, 1.5, 0.18, 0, 0, Math.PI / 2);
    thing(wx, wz + 0.4, 1, 1.2);
    // 빨랫줄: 색 목도리·양말
    let [l0x, l0z] = polar(ZONE_ANGLE[0] - 0.42, 23),
      [l1x, l1z] = polar(ZONE_ANGLE[0] - 0.24, 23.5);
    for (let [x, z] of [[l0x, l0z], [l1x, l1z]]) p(g.pole, "#8a5a3c", x, 1.1, z, 0.07, 2.2, 0.07);
    let ry = Math.atan2(l1x - l0x, l1z - l0z) + Math.PI / 2;
    p(g.box, "#6b5446", (l0x + l1x) / 2, 2.1, (l0z + l1z) / 2, Math.hypot(l1x - l0x, l1z - l0z), 0.03, 0.03, 0, ry);
    ["#c8463d", "#4f8fc9", "#e8b84a", "#4f9a5e", "#9b7fc4"].forEach((c, i) => {
      let k = (i + 0.7) / 5.4;
      p(g.box, c, l0x + (l1x - l0x) * k, 1.75, l0z + (l1z - l0z) * k, 0.42, 0.7, 0.06, 0, ry);
    });
    thing((l0x + l1x) / 2, (l0z + l1z) / 2, Math.hypot(l1x - l0x, l1z - l0z) / 2, 2.4, false);
    // 빨간 우체통, 썰매
    let [mx, mz] = free(0, 0.5, true);
    p(g.pole, "#5a4636", mx, 0.55, mz, 0.07, 1.1, 0.07);
    p(g.box, "#c8463d", mx, 1.25, mz, 0.45, 0.4, 0.7);
    thing(mx, mz, 0.5, 1.5);
    let [sx, sz] = free(0, 1);
    p(g.box, "#c8463d", sx, 0.42, sz, 0.75, 0.22, 1.6);
    for (let s of [-1, 1]) p(g.box, "#e8b84a", sx + s * 0.33, 0.16, sz, 0.07, 0.07, 1.9);
    thing(sx, sz, 1, 0.8);
    for (let i = 0; i < 3; i++) birch(...free(0, 1.2));
    for (let i = 0; i < 2; i++) rock(...free(0, 0.9));
    for (let i = 0; i < 6; i++) innerPine(0, 6 + random() * 2);
    rock(...free(0, 0.9, true));
    sign(...free(0, 0.7, true), 0.4, "#e8b84a");
    bench(...free(0, 0.9, true), 0.3);
  }

  // ── B 얼음 개울(북서): 파랑·하늘색·나무 갈색. 다리 둘, 울타리, 새집, 솔방울 정령 ──
  {
    let [[ax, az], [bx, bz]] = CREEK,
      len = Math.hypot(bx - ax, bz - az),
      ry = Math.atan2(bx - ax, bz - az);
    p(g.box, "#9fd0ea", (ax + bx) / 2, 0.025, (az + bz) / 2, 3, 0.03, len, 0, ry);
    for (let s of [-1, 1]) p(g.box, "#f6f7fb", (ax + bx) / 2 + Math.cos(ry) * s * 1.75, 0.05, (az + bz) / 2 - Math.sin(ry) * s * 1.75, 0.5, 0.08, len, 0, ry);
    for (let k of [0.3, 0.7]) {
      let x = ax + (bx - ax) * k,
        z = az + (bz - az) * k;
      p(g.box, "#a8774f", x, 0.12, z, 4.6, 0.16, 3.2, 0, ry);
      for (let s of [-1, 1]) {
        for (let d of [-2, 0, 2]) p(g.pole, "#7a5a43", x + Math.sin(ry) * s * 1.5 + Math.cos(ry) * d, 0.6, z + Math.cos(ry) * s * 1.5 - Math.sin(ry) * d, 0.07, 0.9, 0.07);
        p(g.box, "#9b6b48", x + Math.sin(ry) * s * 1.5, 1, z + Math.cos(ry) * s * 1.5, 4.4, 0.08, 0.08, 0, ry);
      }
      thing(x, z, 2.4, 1.1, false);
      taken.push([x, z, 2.6]);
    }
    // 울타리 둘: 개울을 따라
    for (let [k0, k1, s] of [[0.42, 0.58, 1], [0.08, 0.2, -1]]) {
      let off = s * 3.2,
        p0 = [ax + (bx - ax) * k0 + Math.cos(ry) * off, az + (bz - az) * k0 - Math.sin(ry) * off],
        p1 = [ax + (bx - ax) * k1 + Math.cos(ry) * off, az + (bz - az) * k1 - Math.sin(ry) * off];
      fence(...p0, ...p1);
    }
    ["#4f8fc9", "#9fd0ea", "#e8b84a"].forEach((c) => birdhouse(...free(1, 0.6), c));
    for (let i = 0; i < 6; i++) innerPine(1, 6.5 + random() * 2.5);
    for (let i = 0; i < 2; i++) rock(...free(1, 0.9, i === 0));
    for (let i = 0; i < 2; i++) birch(...free(1, 1.2));
    // 솔방울 정령 넷: 나무 밑동 둘레
    for (let i = 0; i < 4; i++) {
      let [x, z] = free(1, 0.5, i < 2);
      spirit(pinecone(x, z, Math.atan2(-x, -z)));
    }
    bench(...free(1, 0.9, true), -0.6);
  }

  // ── C 숲속 정원(북동): 분홍·보라·빨간 점·주황 ──
  {
    // 작은 아치(정원 입구, 오솔길 쪽)
    let [gx, gz] = polar(ZONE_ANGLE[2], 23.2),
      a = ZONE_ANGLE[2] + Math.PI / 2;
    for (let s of [-1, 1]) p(g.pole, "#e6a1b5", gx + Math.sin(a) * s * 1.2, 1.2, gz + Math.cos(a) * s * 1.2, 0.12, 2.4, 0.12);
    p(g.ring, "#e6a1b5", gx, 2.3, gz, 1.25, 1.1, 1.2, 0, a + Math.PI / 2, 0);
    for (let k = 0; k < 10; k++) p(dot, k % 2 ? "#9b7fc4" : "#5f8a4e", gx + Math.sin(a) * Math.cos(k * 0.33) * 1.25, 2.3 + Math.sin(k * 0.33) * 1.1, gz + Math.cos(a) * Math.cos(k * 0.33) * 1.25, 0.18);
    thing(gx, gz, 1.4, 3.4, false);
    for (let i = 0; i < 4; i++) flowers(...free(2, 1, i < 2));
    for (let i = 0; i < 5; i++) mushroom(...free(2, 0.7, i < 2));
    for (let i = 0; i < 5; i++) berry(...free(2, 1.1));
    for (let i = 0; i < 4; i++) rowan(...free(2, 1.3));
    for (let i = 0; i < 2; i++) innerPine(2, 6 + random() * 2);
    bench(...free(2, 0.9, true), 1.1);
  }

  // ── D 등불 길(남동): 금색·남색. 랜턴 정령 다섯, 가로등, 표지판, 숲 끝 언덕 ──
  {
    let [[ax, az], [bx, bz]] = LANE,
      ry = Math.atan2(bx - ax, bz - az);
    // 첫 랜턴 정령은 빈터에서 잘 보이는 곳(조작 익히기 1단계 「랜턴 정령에게 가 볼까요?」)
    for (let k = 0; k < 5; k++) {
      let t = k / 4,
        s = k % 2 ? 1 : -1,
        x = ax + (bx - ax) * t + Math.cos(ry) * s * 2.3,
        z = az + (bz - az) * t - Math.sin(ry) * s * 2.3;
      spirit(lantern(x, z, ry + Math.PI + s * 0.6));
    }
    for (let k of [0.18, 0.62]) {
      let s = k < 0.5 ? 1 : -1;
      lamp(ax + (bx - ax) * k + Math.cos(ry) * s * 2.4, az + (bz - az) * k - Math.sin(ry) * s * 2.4);
    }
    sign(ax + (bx - ax) * 0.92 + Math.cos(ry) * 2.2, az + (bz - az) * 0.92 - Math.sin(ry) * 2.2, ry + 0.6, "#d9a93a");
    // 숲 끝 언덕: 낮은 눈 둔덕과 의자(마을 쪽을 내려다본다)
    p(g.low, "#f1f3f9", bx + 3, 0, bz + 3, 5, 1.2, 4);
    bench(bx + 0.8, bz + 0.8, ry + Math.PI / 2);
    for (let i = 0; i < 6; i++) innerPine(3, 6 + random() * 2.5);
    for (let i = 0; i < 3; i++) birch(...free(3, 1.2));
    rock(...free(3, 0.9));
    lamp(...free(3, 0.5, true));
  }

  // ── 바깥 순환길과 연결길 ──
  for (let k = 0; k < 112; k++) {
    const a = (k / 112) * Math.PI * 2;
    const [x, z] = polar(a, OUTER_RING);
    p(g.box, "#cdb79c", x, 0.014, z, OUTER_W, 0.02, ((Math.PI * 2 * OUTER_RING) / 112) * 1.12, 0, a + Math.PI / 2);
  }
  for (let a of TRAIL_ANGLES) {
    const [x, z] = polar(a, (TRAIL_START + TRAIL_END) / 2);
    p(g.box, "#d6c3a8", x, 0.012, z, TRAIL_W, 0.02, TRAIL_END - TRAIL_START, 0, a);
  }

  // 안쪽 소나무는 충돌 범위보다 가지가 넓다.
  const artBounds = things.filter(([, , r, h]) => r === 1.7 && h >= 6).map(([x, z, , h]) => [x, z, h * 0.46]);
  const spread = rng(5101);
  const keep = []; // 살림터·못처럼 비워 둘 자리 [x, z, 반지름]
  // tall: 키 큰 것은 소나무 가지 너비만큼도 띄운다(낮은 소품은 가지 아래에 놓여도 된다)
  const place = (zone, r, min, tall = true) => {
    let best, bestGap = -Infinity;
    for (let k = 0; k < 2200 && (k < 55 || !best); k++) {
      const a = ZONE_ANGLE[zone] + (spread() - 0.5) * (Math.PI / 2 - 0.035);
      const d = Math.sqrt(min ** 2 + spread() * ((RADIUS - r - 0.6) ** 2 - min ** 2));
      const [x, z] = polar(a, d);
      if (Math.abs(d - RING) <= RING_W / 2 + r + 0.7 ||
          Math.abs(d - OUTER_RING) <= OUTER_W / 2 + r + 0.55 ||
          trails.some((t) => toSegment(x, z, t) <= TRAIL_W / 2 + r + 0.25) ||
          toSegment(x, z, CREEK) <= 2.4 + r ||
          toSegment(x, z, LANE) <= 2 + r ||
          Math.hypot(x - 25.5, z - 25.5) <= 5.3 + r ||
          keep.some(([ox, oz, reach]) => Math.hypot(x - ox, z - oz) <= r + reach) ||
          (tall && artBounds.some(([ox, oz, reach]) => Math.hypot(x - ox, z - oz) <= r + reach))) continue;
      let gap = Infinity;
      for (const [tx, tz, tr] of taken) {
        gap = Math.min(gap, Math.hypot(x - tx, z - tz) - r - tr);
        if (gap <= 1.22 || gap <= bestGap) break;
      }
      if (gap <= 1.22 || gap <= bestGap) continue;
      best = [x, z, a];
      bestGap = gap;
    }
    return best;
  };

  // ── 넓어진 바깥 숲(수업 길이 맞추기): 숲은 나무로 채우고, 구역마다 그곳에 있을 법한 살림을 둔다 ──
  // 소품 자리에서 본 좌표로 부품을 놓는다: u 오른쪽, v 앞(a 방향). turn은 소품 안에서 더 돌리는 각, rz는 기울기.
  const local = (x, z, a) => (geo, c, u, y, v, sx = 1, sy = sx, sz = sx, turn = 0, rz = 0) =>
    p(geo, c, x + Math.cos(a) * u + Math.sin(a) * v, y, z - Math.sin(a) * u + Math.cos(a) * v, sx, sy, sz, 0, a + turn, rz);
  const SNOW = "#f4f6fb",
    RINGS = "#e2c9a0", // 통나무 나이테
    LIE = Math.PI / 2;
  // 박공지붕(삼각 기둥): 길이 1(x), 높이 1(바닥 y=0), 폭 1(z)
  const prism = new T.CylinderGeometry(1, 1, 1, 3);
  prism.rotateZ(Math.PI / 2);
  prism.rotateX(-Math.PI / 2);
  prism.scale(1, 1 / 1.5, 1 / 1.732);
  prism.translate(0, 1 / 3, 0);
  const band = new T.TorusGeometry(1, 0.022, 5, 28).rotateX(Math.PI / 2), // 눕힌 가는 고리(눈 벽돌 줄)
    rim = new T.TorusGeometry(1, 0.12, 6, 20).rotateX(Math.PI / 2); // 눕힌 굵은 고리(목도리, 구멍 둘레)

  // 장작 헛간: 기둥 넷, 박공지붕, 안에 차곡차곡 쌓은 장작
  const woodshed = (x, z, a) => {
    const q = local(x, z, a);
    for (let u of [-1.5, 1.5]) for (let v of [-0.95, 0.95]) q(g.pole, "#7a5a43", u, 1.05, v, 0.09, 2.1, 0.09);
    q(g.box, "#9b6b48", 0, 1.1, -0.98, 3.1, 1.9, 0.08);
    for (let u of [-1.52, 1.52]) q(g.box, "#8a5f42", u, 0.7, 0, 0.08, 1.1, 1.9);
    q(prism, "#a5503d", 0, 2.1, 0, 3.6, 0.8, 2.6);
    q(prism, SNOW, 0, 2.45, 0, 3.7, 0.5, 1.6);
    for (let row = 0; row < 4; row++)
      for (let k = 0; k < 7 - (row % 2); k++) {
        let u = -1.2 + k * 0.4 + (row % 2) * 0.2,
          y = 0.2 + row * 0.36;
        q(g.pole, (k + row) % 3 ? "#9b6b48" : "#8a5a3c", u, y, -0.25, 0.19, 1.3, 0.19, LIE, LIE);
        q(g.pole, RINGS, u, y, 0.41, 0.15, 0.03, 0.15, LIE, LIE);
      }
    thing(x, z, 2.1, 3);
  };
  // 통나무 더미: 셋·둘·하나로 쌓고 말뚝으로 받친다
  const logpile = (x, z, a) => {
    const q = local(x, z, a);
    [[-0.4, 0.2], [0, 0.2], [0.4, 0.2], [-0.2, 0.55], [0.2, 0.55], [0, 0.9]].forEach(([u, y], k) => {
      q(g.pole, k % 2 ? "#8a5a3c" : "#9b6b48", u, y, 0, 0.2, 1.6, 0.2, LIE, LIE);
      for (let s of [-1, 1]) q(g.pole, RINGS, u, y, s * 0.81, 0.15, 0.03, 0.15, LIE, LIE);
    });
    for (let s of [-1, 1]) q(g.pole, "#7a5a43", s * 0.66, 0.35, 0, 0.05, 0.7, 0.05);
    q(g.low, SNOW, 0, 1.08, 0, 0.3, 0.1, 0.7);
    thing(x, z, 1, 1.2);
  };
  // 그루터기와 도끼
  const stump = (x, z, a) => {
    const q = local(x, z, a);
    q(g.pole, "#8a5a3c", 0, 0.28, 0, 0.46, 0.56, 0.46);
    q(g.pole, RINGS, 0, 0.57, 0, 0.4, 0.03, 0.4);
    q(g.pole, "#c9a877", 0, 0.585, 0, 0.22, 0.02, 0.22);
    for (let k = 0; k < 3; k++) q(g.box, "#8a5a3c", Math.sin(k * 2.1) * 0.5, 0.1, Math.cos(k * 2.1) * 0.5, 0.2, 0.2, 0.3, k * 2.1);
    q(g.pole, "#7a5a43", 0.19, 0.95, 0, 0.035, 0.8, 0.035, 0, -0.5);
    q(g.box, "#9396a9", 0, 0.66, 0, 0.07, 0.2, 0.24, 0, -0.5);
    q(g.low, SNOW, -0.2, 0.6, 0.12, 0.2, 0.06, 0.16);
    thing(x, z, 0.7, 1.4);
  };
  // 톱질대: X자 다리에 올린 통나무와 톱
  const sawhorse = (x, z, a) => {
    const q = local(x, z, a);
    for (let v of [-0.55, 0.55]) for (let s of [-1, 1]) q(g.box, "#8a5f42", 0, 0.45, v, 0.09, 1.15, 0.09, 0, s * 0.5);
    q(g.box, "#7a5a43", 0, 0.3, 0, 0.07, 0.07, 1.2);
    q(g.pole, "#9b6b48", 0, 1, 0, 0.2, 1.9, 0.2, LIE, LIE);
    for (let s of [-1, 1]) q(g.pole, RINGS, 0, 1, s * 0.96, 0.16, 0.03, 0.16, LIE, LIE);
    q(g.box, "#c9ccd6", 0.02, 1.3, 0.35, 0.03, 0.34, 0.7);
    q(g.box, "#a5503d", 0.02, 1.42, 0.78, 0.06, 0.2, 0.16);
    q(g.low, SNOW, 0, 1.2, -0.4, 0.2, 0.06, 0.4);
    thing(x, z, 1.05, 1.6);
  };
  // 썰매(오두막 옆 것과 같은 모양, 방향만 돌린다)
  const sled = (x, z, a) => {
    const q = local(x, z, a);
    q(g.box, "#c8463d", 0, 0.42, 0, 0.75, 0.22, 1.6);
    for (let s of [-1, 1]) q(g.box, "#e8b84a", s * 0.33, 0.16, 0, 0.07, 0.07, 1.9);
    for (let s of [-1, 1]) for (let v of [-0.5, 0.5]) q(g.box, "#e8b84a", s * 0.33, 0.27, v, 0.06, 0.2, 0.06);
    q(g.low, SNOW, 0, 0.55, -0.2, 0.3, 0.06, 0.5);
    thing(x, z, 1, 0.8);
  };
  // 이글루: 눈 벽돌 줄과 낮은 입구
  const igloo = (x, z, a) => {
    const q = local(x, z, a);
    q(g.low, "#eef2f9", 0, 0, 0, 1.75, 1.55, 1.75);
    for (let [y, r] of [[0.42, 1.7], [0.82, 1.5], [1.17, 1.17]]) q(band, "#b9c6de", 0, y, 0, r, 1, r);
    for (let k = 0; k < 10; k++) {
      let b = k * 0.63;
      q(g.box, "#b9c6de", Math.sin(b) * 1.74, 0.2, Math.cos(b) * 1.74, 0.04, 0.42, 0.04, b);
      q(g.box, "#b9c6de", Math.sin(b + 0.31) * 1.62, 0.62, Math.cos(b + 0.31) * 1.62, 0.04, 0.4, 0.04, b);
    }
    q(g.pole, "#eef2f9", 0, 0, 1.75, 0.75, 1, 0.75, LIE, LIE);
    q(g.pole, "#3b3f5c", 0, 0, 2.26, 0.56, 0.03, 0.56, LIE, LIE);
    q(g.pole, "#5a4636", 0.95, 0.4, 2.1, 0.03, 0.8, 0.03);
    q(dot, "#e8b84a", 0.95, 0.86, 2.1, 0.12, 0.16, 0.12);
    thing(x, z, 2.1, 1.7, true, 1.9);
  };
  // 얼음 낚시 자리: 구멍, 걸상, 낚싯대, 물고기 양동이
  const fishhole = (x, z, a) => {
    const q = local(x, z, a);
    q(g.pole, "#34407a", 0, 0.05, 0.55, 0.3, 0.02, 0.3);
    q(rim, SNOW, 0, 0.06, 0.55, 0.36, 0.5, 0.36);
    for (let k = 0; k < 3; k++) q(g.pole, "#7a5a43", Math.sin(k * 2.09) * 0.16, 0.2, -0.25 + Math.cos(k * 2.09) * 0.16, 0.03, 0.4, 0.03);
    q(g.pole, "#9b6b48", 0, 0.42, -0.25, 0.24, 0.06, 0.24);
    q(g.pole, "#5a4636", 0, 0.95, 0.15, 0.02, 1.5, 0.02, LIE, 0.9);
    q(g.pole, "#e9edf5", 0, 0.74, 0.72, 0.008, 1.36, 0.008);
    q(dot, "#c8463d", 0, 0.5, 0.72, 0.05);
    q(g.pole, "#4f8fc9", 0.5, 0.17, -0.1, 0.17, 0.34, 0.17);
    q(g.low, "#e8b84a", 0.5, 0.36, -0.1, 0.12, 0.05, 0.07, 0.6);
    q(g.low, "#e48a3c", 0.45, 0.39, -0.04, 0.1, 0.04, 0.06, -0.5);
    thing(x, z, 1, 1.5, true, 0.45);
  };
  // 눈사람: 세 덩이, 당근 코, 목도리, 모자, 나뭇가지 팔
  const snowman = (x, z, a) => {
    const q = local(x, z, a);
    q(g.ball, SNOW, 0, 0.5, 0, 0.58);
    q(g.ball, SNOW, 0, 1.22, 0, 0.42);
    q(g.ball, SNOW, 0, 1.78, 0, 0.3);
    q(g.cone, "#e48a3c", 0, 1.78, 0.4, 0.05, 0.28, 0.05, LIE, LIE);
    for (let s of [-1, 1]) q(dot, "#3b3434", s * 0.1, 1.86, 0.27, 0.035);
    for (let y of [1.1, 1.3]) q(dot, "#3b3434", 0, y, 0.41, 0.04);
    q(rim, "#c8463d", 0, 1.52, 0, 0.3, 1, 0.3);
    q(g.box, "#c8463d", 0.2, 1.32, 0.3, 0.12, 0.4, 0.05, 0, 0.15);
    q(g.pole, "#34407a", 0, 2.04, 0, 0.3, 0.04, 0.3);
    q(g.pole, "#34407a", 0, 2.2, 0, 0.2, 0.3, 0.2);
    q(g.pole, "#c8463d", 0, 2.09, 0, 0.205, 0.06, 0.205);
    for (let s of [-1, 1]) q(g.pole, "#6b4a36", s * 0.62, 1.3, 0, 0.025, 0.6, 0.025, 0, -s);
    thing(x, z, 0.7, 2.4);
  };
  // 생선 말리는 덕장
  const fishrack = (x, z, a) => {
    const q = local(x, z, a);
    for (let s of [-1, 1]) {
      q(g.pole, "#7a5a43", s * 1.2, 1, 0, 0.06, 2, 0.06);
      q(g.box, "#7a5a43", s * 1.2, 0.05, 0, 0.1, 0.1, 0.7);
    }
    q(g.pole, "#8a5a3c", 0, 1.9, 0, 0.04, 2.7, 0.04, 0, LIE);
    for (let k = 0; k < 6; k++) {
      let u = -0.95 + k * 0.38,
        c = k % 2 ? "#9fd0ea" : "#c9ccd6";
      q(g.pole, RINGS, u, 1.79, 0, 0.008, 0.2, 0.008);
      q(g.low, c, u, 1.52, 0, 0.07, 0.22, 0.12);
      q(g.cone, c, u, 1.24, 0, 0.1, 0.14, 0.035);
    }
    q(g.low, SNOW, 0, 1.96, 0, 0.9, 0.05, 0.08);
    thing(x, z, 1.35, 2.1, false);
  };
  // 나무통(마을 것과 같은 모양)
  const barrel = (x, z) => {
    p(g.pole, "#9b6b48", x, 0.5, z, 0.45, 1, 0.45);
    for (let y of [0.2, 0.8]) p(g.ring, "#3d4a5a", x, y, z, 0.46, 0.46, 0.3, Math.PI / 2, 0, 0);
    p(g.low, SNOW, x, 1.02, z, 0.4, 0.08, 0.4);
    thing(x, z, 0.6, 1.2);
  };
  // 유리 온실: 낮은 나무 벽, 흰 창살, 유리 지붕, 문 앞 화분
  const greenhouse = (x, z, a) => {
    const q = local(x, z, a);
    q(g.box, "#9b6b48", 0, 0.25, 0, 3.4, 0.5, 2.4);
    q(g.box, "#bfe3f2", 0, 1.15, 0, 3.3, 1.3, 2.3);
    for (let v of [-1.18, 1.18]) {
      for (let u of [-1.68, -0.56, 0.56, 1.68]) q(g.box, "#f4f0e6", u, 1.15, v, 0.08, 1.34, 0.08);
      q(g.box, "#f4f0e6", 0, 1.8, v, 3.44, 0.08, 0.08);
      q(g.box, "#f4f0e6", 0, 1.15, v, 3.4, 0.05, 0.06);
    }
    for (let u of [-1.68, 1.68]) {
      q(g.box, "#f4f0e6", u, 1.8, 0, 0.08, 0.08, 2.44);
      q(g.box, "#f4f0e6", u, 1.15, 0, 0.06, 1.3, 0.06);
    }
    q(prism, "#bfe3f2", 0, 1.84, 0, 3.4, 0.95, 2.4);
    q(g.box, "#f4f0e6", 0, 2.8, 0, 3.5, 0.07, 0.09);
    for (let u of [-1.7, -0.56, 0.56, 1.7]) for (let s of [-1, 1]) q(g.box, "#f4f0e6", u, 2.32, s * 0.6, 0.06, 1.53, 0.06, LIE, -s * 0.9);
    q(prism, SNOW, 0, 2.52, 0, 3.5, 0.33, 0.8);
    q(g.box, "#5f8a4e", 0, 0.85, 1.19, 0.7, 1.6, 0.06);
    q(dot, "#e8b84a", 0.24, 0.85, 1.24, 0.045);
    for (let s of [-1, 1]) {
      q(g.pole, "#b0603c", s * 0.9, 0.17, 1.55, 0.2, 0.34, 0.2);
      q(g.low, "#5f8a4e", s * 0.9, 0.52, 1.55, 0.27, 0.24, 0.27);
      for (let k = 0; k < 5; k++) q(dot, s > 0 ? "#e77fa8" : "#9b7fc4", s * 0.9 + Math.sin(k * 1.3) * 0.2, 0.62 + (k % 2) * 0.1, 1.55 + Math.cos(k * 1.3) * 0.2, 0.06);
    }
    thing(x, z, 2.2, 3);
  };
  // 벌통: 다리, 칸 셋, 드나드는 틈, 지붕
  const beehive = (x, z, a, c = "#e8b84a") => {
    const q = local(x, z, a);
    for (let u of [-0.22, 0.22]) for (let v of [-0.18, 0.18]) q(g.box, "#7a5a43", u, 0.15, v, 0.07, 0.3, 0.07);
    [c, "#f3dc9a", c].forEach((col, k) => q(g.box, col, 0, 0.46 + k * 0.3, 0, 0.62, 0.28, 0.52));
    q(g.box, "#3b3434", 0, 0.38, 0.265, 0.26, 0.05, 0.02);
    q(g.box, "#9b6b48", 0, 0.34, 0.33, 0.4, 0.03, 0.16);
    q(prism, "#a5503d", 0, 1.2, 0, 0.8, 0.26, 0.7);
    q(prism, SNOW, 0, 1.3, 0, 0.84, 0.19, 0.4);
    thing(x, z, 0.6, 1.5);
  };
  // 새 모이대: 기둥 위 쟁반과 지붕, 찾아온 새 둘
  const feeder = (x, z, a) => {
    const q = local(x, z, a);
    q(g.pole, "#7a5a43", 0, 0.8, 0, 0.06, 1.6, 0.06);
    q(g.box, "#9b6b48", 0, 1.62, 0, 0.9, 0.06, 0.7);
    for (let s of [-1, 1]) {
      q(g.box, "#8a5f42", 0, 1.68, s * 0.33, 0.9, 0.07, 0.04);
      q(g.box, "#8a5f42", s * 0.43, 1.68, 0, 0.04, 0.07, 0.7);
      for (let t of [-1, 1]) q(g.pole, "#7a5a43", s * 0.38, 1.86, t * 0.28, 0.025, 0.42, 0.025);
    }
    q(prism, "#a5503d", 0, 2.06, 0, 1.05, 0.3, 0.85);
    q(prism, SNOW, 0, 2.17, 0, 1.1, 0.22, 0.5);
    for (let k = 0; k < 6; k++) q(dot, "#e8b84a", Math.sin(k * 1.9) * 0.2, 1.67, Math.cos(k * 1.9) * 0.15, 0.03);
    [["#c8463d", 0.24, 0.12], ["#4f8fc9", -0.2, -0.1]].forEach(([c, u, v]) => {
      q(g.low, c, u, 1.73, v, 0.07, 0.07, 0.11);
      q(dot, c, u, 1.81, v + 0.08, 0.05);
      q(g.cone, "#e8b84a", u, 1.81, v + 0.14, 0.02, 0.05, 0.02, LIE, LIE);
    });
    thing(x, z, 0.65, 2.4);
  };
  // 모닥불과 둘러앉는 통나무 의자 셋
  const campfire = (x, z) => {
    for (let k = 0; k < 9; k++) p(g.gem, k % 2 ? "#9396a9" : "#a6a2b4", x + Math.sin(k * 0.7) * 0.75, 0.1, z + Math.cos(k * 0.7) * 0.75, 0.2, 0.15, 0.2, 0, k);
    for (let k = 0; k < 4; k++) local(x, z, k * 1.57 + 0.4)(g.pole, "#6b4a36", 0.22, 0.32, 0, 0.07, 0.85, 0.07, 0, 0.75);
    p(g.cone, "#e48a3c", x, 0.55, z, 0.26, 0.7, 0.26);
    p(g.cone, "#e8b84a", x + 0.05, 0.5, z + 0.04, 0.15, 0.5, 0.15);
    p(g.cone, "#c8463d", x - 0.12, 0.42, z + 0.1, 0.12, 0.4, 0.12);
    for (let k = 0; k < 3; k++) {
      let b = k * 2.09 + 0.5,
        q = local(x + Math.sin(b) * 1.75, z + Math.cos(b) * 1.75, b);
      q(g.pole, "#9b6b48", 0, 0.24, 0, 0.24, 1.2, 0.24, 0, LIE);
      for (let s of [-1, 1]) q(g.pole, RINGS, s * 0.61, 0.24, 0, 0.19, 0.03, 0.19, 0, LIE);
      q(g.low, SNOW, 0, 0.47, 0, 0.4, 0.05, 0.16);
    }
    thing(x, z, 2.3, 1.2, true, 2);
  };
  // 천막: 줄무늬 천, 어두운 입구, 버팀 기둥, 깃발
  const tent = (x, z, a, c) => {
    const q = local(x, z, a);
    q(prism, c, 0, 0, 0, 2.6, 1.7, 2.3, LIE);
    for (let v of [-0.55, 0.55]) q(prism, "#fbf2df", 0, 0, v, 0.34, 1.72, 2.33, LIE);
    q(prism, "#4a3b33", 0, 0, 1.3, 0.04, 1.25, 1.25, LIE);
    for (let s of [-1, 1]) q(g.pole, "#7a5a43", 0, 0.95, s * 1.33, 0.035, 1.9, 0.035);
    q(g.box, "#e8b84a", 0.15, 1.82, 1.33, 0.26, 0.14, 0.02);
    q(prism, SNOW, 0, 1.36, 0, 2.66, 0.38, 0.56, LIE);
    for (let s of [-1, 1]) for (let t of [-1, 1]) q(g.pole, "#7a5a43", s * 1.45, 0.1, t * 1, 0.03, 0.2, 0.03);
    thing(x, z, 1.75, 2);
  };
  // 돌탑: 아래가 넓게 다섯 덩이
  const cairn = (x, z) => {
    let y = 0;
    [[0.5, 0.3], [0.4, 0.26], [0.31, 0.22], [0.22, 0.18], [0.14, 0.14]].forEach(([r, h], k) => {
      p(g.gem, k % 2 ? "#a6a2b4" : "#9396a9", x + Math.sin(k * 2.2) * 0.04, y + h * 0.5, z + Math.cos(k * 2.2) * 0.04, r, h * 0.62, r * 0.9, 0, k * 1.3);
      y += h * 0.92;
    });
    p(g.low, SNOW, x, y + 0.02, z, 0.13, 0.06, 0.13);
    thing(x, z, 0.6, 1.3);
  };
  // 우물: 돌 테, 도르래, 두레박, 지붕
  const well = (x, z, a) => {
    const q = local(x, z, a);
    q(g.pole, "#a6a2b4", 0, 0.38, 0, 0.85, 0.76, 0.85);
    for (let k = 0; k < 8; k++) q(g.box, "#9396a9", Math.sin(k * 0.785) * 0.8, 0.78, Math.cos(k * 0.785) * 0.8, 0.5, 0.12, 0.26, k * 0.785);
    q(g.pole, "#34407a", 0, 0.775, 0, 0.62, 0.02, 0.62);
    for (let s of [-1, 1]) q(g.box, "#7a5a43", s * 0.78, 1.45, 0, 0.1, 1.5, 0.1);
    q(g.pole, "#8a5a3c", 0, 1.95, 0, 0.06, 1.7, 0.06, 0, LIE);
    q(g.pole, RINGS, 0, 1.52, 0, 0.012, 0.86, 0.012);
    q(g.pole, "#9b6b48", 0, 1.05, 0, 0.16, 0.26, 0.16);
    q(prism, "#a5503d", 0, 2.2, 0, 2.1, 0.6, 1.4);
    q(prism, SNOW, 0, 2.45, 0, 2.16, 0.38, 0.8);
    thing(x, z, 1.15, 2.9);
  };
  // 사슴 먹이대: 건초를 받친 V자 살과 지붕
  const hayrack = (x, z, a) => {
    const q = local(x, z, a);
    for (let u of [-0.9, 0.9]) for (let v of [-0.5, 0.5]) q(g.pole, "#7a5a43", u, 1, v, 0.06, 2, 0.06);
    for (let k = 0; k < 7; k++) for (let s of [-1, 1]) q(g.box, "#8a5f42", -0.78 + k * 0.26, 0.95, s * 0.2, 0.04, 0.8, 0.04, LIE, s * 0.45);
    q(g.box, "#9b6b48", 0, 0.58, 0, 1.9, 0.07, 0.36);
    q(g.box, "#e8c46a", 0, 1.08, 0, 1.6, 0.5, 0.5);
    q(g.low, "#e8c46a", 0, 1.36, 0, 0.8, 0.16, 0.3);
    q(prism, "#a5503d", 0, 2, 0, 2.3, 0.5, 1.5);
    q(prism, SNOW, 0, 2.2, 0, 2.36, 0.33, 0.8);
    thing(x, z, 1.25, 2.6);
  };
  // 망루: 네 다리와 가새, 난간 두른 마루, 지붕, 사다리, 등불
  const lookout = (x, z, a) => {
    const q = local(x, z, a);
    for (let u of [-1, 1]) for (let v of [-1, 1]) {
      q(g.pole, "#7a5a43", u * 1.05, 1.9, v * 1.05, 0.09, 3.8, 0.09);
      q(g.pole, "#7a5a43", u * 1.25, 4.5, v * 1.25, 0.05, 1.3, 0.05);
    }
    for (let s of [-1, 1]) for (let t of [-1, 1]) {
      q(g.box, "#8a5f42", 0, 1.6, s * 1.05, 0.07, 2.9, 0.07, 0, t * 0.72);
      q(g.box, "#8a5f42", s * 1.05, 1.6, 0, 0.07, 2.9, 0.07, LIE, t * 0.72);
    }
    q(g.box, "#9b6b48", 0, 3.82, 0, 2.8, 0.12, 2.8);
    for (let s of [-1, 1]) for (let y of [4.3, 4.72]) {
      q(g.box, "#8a5f42", 0, y, s * 1.3, 2.6, 0.06, 0.06);
      q(g.box, "#8a5f42", s * 1.3, y, 0, 0.06, 0.06, 2.6);
    }
    q(pyramid, "#a5503d", 0, 5.55, 0, 2.2, 0.9, 2.2);
    q(pyramid, SNOW, 0, 5.82, 0, 1.05, 0.44, 1.05);
    q(g.pole, "#5a4636", 0, 4.95, 0, 0.012, 0.36, 0.012);
    q(dot, "#e8b84a", 0, 4.7, 0, 0.17, 0.22, 0.17);
    for (let s of [-1, 1]) q(g.box, "#8a5f42", s * 0.25, 1.9, 1.75, 0.06, 3.87, 0.06, LIE, -0.195);
    for (let k = 1; k < 10; k++) q(g.box, "#9b6b48", 0, k * 0.38, 2.12 - (0.75 * k * 0.38) / 3.8, 0.5, 0.05, 0.05);
    thing(x, z, 1.9, 6.2, true, 1.7);
  };
  // 작은 오두막(숲지기 오두막과 같은 집 모델을 작게)
  const lodge = (await loadHomes([1]))[1].scene,
    lodgeGlow = [];
  const hut = (x, z, yaw, s = 0.6) => {
    const c = lodge.clone();
    c.scale.setScalar(s);
    c.rotation.y = yaw;
    c.position.set(x, 0, z);
    c.updateMatrixWorld(true);
    c.traverse((o) => {
      if (!o.isMesh) return;
      let geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      part(o.material.name.includes("창빛") ? lodgeGlow : solid, geo, o.material.color, 0, 0, 0);
      geo.dispose();
    });
    thing(x, z, (3.2 * s) / 0.75, (6.5 * s) / 0.75);
  };

  // 살림터: 구역 가운데 방향에서 da만큼 비낀 곳, 가운데에서 d만큼. 그 안의 자리는 [옆, 앞(바깥쪽)]으로 적는다.
  const yard = (zone, da, d, reach) => {
    const a = ZONE_ANGLE[zone] + da,
      [x, z] = polar(a, d);
    keep.push([x, z, reach]); // 흩어 놓는 나무·소품이 들어오지 않게
    return { a, at: (u, v) => [x + Math.cos(a) * u + Math.sin(a) * v, z - Math.sin(a) * u + Math.cos(a) * v] };
  };
  {
    // A 나무꾼 마당(오두막 바깥쪽)
    let y = yard(0, 0, 39.8, 5.6);
    woodshed(...y.at(0, 1.6), y.a + Math.PI);
    logpile(...y.at(-3.7, 0.6), y.a + 0.5);
    logpile(...y.at(3.5, 2.3), y.a - 0.4);
    sawhorse(...y.at(-1.6, -2.7), y.a + 0.3);
    stump(...y.at(1.7, -2.5), y.a);
    stump(...y.at(3.9, -1.3), y.a + 1.2);
    sled(...y.at(-4.1, -2.7), y.a - 0.6);
    // A 사슴 먹이터와 망루(나무꾼 마당 옆)
    y = yard(0, -0.46, 40, 6.4);
    lookout(...y.at(0, 2.2), y.a + Math.PI);
    hayrack(...y.at(-4, -1.6), y.a + 0.2);
    hayrack(...y.at(4.1, -1.2), y.a - 0.3);
    cairn(...y.at(1, -3.6));
    logpile(...y.at(-4.2, 3), y.a + 1.1);
    stump(...y.at(3.6, 3.4), y.a + 2);
  }
  {
    // B 얼음 낚시터: 개울이 숲 끝까지 흘러 작은 얼음 못이 된다
    const pond = [-6.5, -40.3],
      [ax, az] = CREEK[0],
      len = Math.hypot(pond[0] - ax, pond[1] - az),
      ry = Math.atan2(pond[0] - ax, pond[1] - az),
      mx = (ax + pond[0]) / 2,
      mz = (az + pond[1]) / 2;
    p(g.box, "#9fd0ea", mx, 0.025, mz, 3, 0.03, len, 0, ry);
    for (let s of [-1, 1]) p(g.box, "#f6f7fb", mx + Math.cos(ry) * s * 1.75, 0.05, mz - Math.sin(ry) * s * 1.75, 0.5, 0.08, len, 0, ry);
    p(g.disc, "#f6f7fb", ...[pond[0], 0.02, pond[1]], 3.6, 0.04, 3.6);
    p(g.disc, "#9fd0ea", pond[0], 0.03, pond[1], 3.2, 0.05, 3.2);
    for (let k = 0; k <= 3; k++) keep.push([ax + ((pond[0] - ax) * k) / 3, az + ((pond[1] - az) * k) / 3, 2.6]);
    keep.push([...pond, 4.2]);
    fishhole(-7.7, -41, 2.2);
    fishhole(-5.2, -39.3, -0.9);
    igloo(-12.2, -39, 1.9);
    keep.push([-12.2, -39, 3.2]);
    snowman(-3.9, -36.4, 2.6);
    sled(-12.6, -34.6, 0.8);
    // B 낚시꾼 오두막(얼음 못 옆)
    let y = yard(1, 0.42, 40, 6.6);
    hut(...y.at(0, 2), y.a + Math.PI, 0.6);
    fishrack(...y.at(-4.6, -1), y.a + 0.3);
    barrel(...y.at(3.4, -1.6));
    barrel(...y.at(4.3, -0.6));
    logpile(...y.at(4.4, 2.6), y.a + 1.3);
    snowman(...y.at(-2.2, -3.6), y.a + Math.PI);
    sled(...y.at(1.8, -3.8), y.a + 0.9);
  }
  {
    // C 겨울 온실 정원
    let y = yard(2, 0, 39.8, 5.6);
    greenhouse(...y.at(0, 1.5), y.a + Math.PI);
    beehive(...y.at(-3.6, 2.4), y.a + Math.PI);
    beehive(...y.at(-4.4, 1.2), y.a + Math.PI, "#e6a1b5");
    feeder(...y.at(3.6, 2.2), y.a + Math.PI);
    flowers(...y.at(-2.6, -2.6));
    flowers(...y.at(2.7, -2.5));
    bench(...y.at(0, -3.3), y.a);
    // C 정원사 오두막(온실 옆)
    y = yard(2, -0.46, 40, 6.6);
    hut(...y.at(0, 2), y.a + Math.PI, 0.6);
    well(...y.at(-4.4, -1.2), y.a);
    beehive(...y.at(4, 0.4), y.a + Math.PI, "#9fd0ea");
    beehive(...y.at(4.8, -0.8), y.a + Math.PI);
    flowers(...y.at(2.4, -3.4));
    feeder(...y.at(-2.2, -3.8), y.a + Math.PI);
  }
  {
    // D 별빛 야영지(등불 길 언덕 옆)
    let y = yard(3, 0.4, 40, 5.6);
    campfire(...y.at(0, 0));
    tent(...y.at(-3.9, 0.7), y.a + Math.PI / 2, "#c8463d");
    tent(...y.at(3.9, 0.7), y.a - Math.PI / 2, "#4f8fc9");
    tent(...y.at(0, -3.5), y.a, "#e8b84a");
    lamp(...y.at(-2.4, 3.4));
    lamp(...y.at(2.4, 3.4));
    cairn(...y.at(0, 3.6));
    // D 별빛 전망대(야영지 맞은편)
    y = yard(3, -0.38, 39.5, 6.4);
    lookout(...y.at(0, 2.2), y.a + Math.PI);
    bench(...y.at(-3.4, -2.6), y.a + 0.4);
    bench(...y.at(3.4, -2.6), y.a - 0.4);
    lamp(...y.at(-4.4, 1));
    lamp(...y.at(4.4, 1));
    sign(...y.at(0, -3.8), y.a, "#d9a93a");
    cairn(...y.at(-4.2, 3.6));
    well(...y.at(4.2, 3.8), y.a);
  }
  // 흩어 놓기: 큰 것부터. 소나무는 가지가 넓어 그만큼 자리를 잡아 둔다.
  const turn = () => spread() * Math.PI * 2;
  // 자리가 모자라면: 소나무(fill)는 들어가는 만큼만 심고, 다른 소품은 알린다.
  const scatter = (zone, n, r, make, { tall = false, fill = false, min = 22.8 } = {}) => {
    for (let k = 0; k < n; k++) {
      const spot = place(zone, r, min, tall);
      if (!spot && fill) return;
      if (!spot) throw new Error(`1장 바깥 숲: 구역 ${ZONES[zone]}에 빈자리가 없습니다(반지름 ${r}, 물체 ${things.length + 1})`);
      make(spot[0], spot[1]);
    }
  };
  for (let zone = 0; zone < 4; zone++) {
    scatter(zone, FOREST.birches, 1.2, (x, z) => birch(x, z, 5.8 + spread() * 1.6), { tall: true });
    scatter(zone, FOREST.rowans + (zone === 2 ? 4 : 0), 1.3, rowan, { tall: true });
  }
  for (let zone = 0; zone < 4; zone++) {
    const [stumps, piles, men, hives, cairns, lamps, houses, beds] = FOREST.themed[zone];
    scatter(zone, piles, 1, (x, z) => logpile(x, z, turn()));
    scatter(zone, FOREST.berries, 1.1, berry);
    scatter(zone, beds, 1.1, flowers);
    scatter(zone, FOREST.rocks, 0.9, rock);
    scatter(zone, FOREST.benches, 0.9, (x, z) => bench(x, z, turn(), zone === 1));
    scatter(zone, stumps, 0.7, (x, z) => stump(x, z, turn()));
    scatter(zone, men, 0.7, (x, z) => snowman(x, z, Math.atan2(-x, -z) + (spread() - 0.5)));
    scatter(zone, FOREST.mushrooms, 0.7, mushroom);
    scatter(zone, FOREST.signs, 0.7, (x, z) => sign(x, z, turn(), ["#e8b84a", "#9fd0ea", "#e6a1b5", "#d9a93a"][zone]));
    scatter(zone, hives, 0.6, (x, z) => beehive(x, z, Math.atan2(-x, -z), ["#e8b84a", "#e6a1b5", "#9fd0ea"][Math.floor(spread() * 3)]));
    scatter(zone, cairns, 0.6, cairn);
    scatter(zone, houses, 0.6, (x, z) => (spread() < 0.5 ? birdhouse(x, z, ["#4f8fc9", "#c8463d", "#e8b84a", "#9b7fc4"][Math.floor(spread() * 4)]) : feeder(x, z, turn())));
    scatter(zone, lamps, 0.5, lamp);
  }
  // 바깥 숲 소나무: 줄기 둘레만 부딪히고(1m), 칠하는 범위는 안쪽 소나무와 같다(1.7m). 가지 너비만큼 서로 띄운다.
  // 소품을 먼저 놓고 남은 자리를 소나무로 채운다(땅을 줄여 자리가 빠듯하다).
  for (let zone = 0; zone < 4; zone++)
    scatter(zone, FOREST.pines, 1, (x, z) => {
      const h = 6.9 + spread() * 2.4;
      paperPine(p, x, z, h, things.length);
      thing(x, z, 1.7, h, true, 1);
      artBounds.push([x, z, h * 0.4]);
    }, { tall: true, fill: true });
  scene.add(new T.Mesh(merge(lodgeGlow), material({ LIGHT: 1 })));
  prism.dispose();
  band.dispose();
  rim.dispose();

  // ── 가까운 배경 세 겹: 지도 둘레 너머 숲(30·60·90%) ──
  let n = 0;
  for (let [layer, r0, r1, step] of [[0, RADIUS + 3.5, RADIUS + 4.5, 6.8], [1, RADIUS + 8.5, RADIUS + 10, 6.4], [2, RADIUS + 13, RADIUS + 14.5, 6]])
    for (let k = 0, count = Math.round((Math.PI * 2 * r0) / step); k < count; k++) {
      let a = ((k + random() * 0.6) / count) * Math.PI * 2,
        [x, z] = polar(a, r0 + random() * (r1 - r0)),
        h = 5.7 + random() * 1.9 + layer * 0.65;
      paperPine(bp, x, z, h, n++);
      backdrop[layer].push([x, z, h * 0.35, h]);
    }
  // ── 먼 배경: 산 능선(격자 밖, 장 전환 지평선 물결로 물든다) ──
  paperRidges(bp, random, 1.6);
  dawnSky(scene);

  scene.add(mergeMesh(solid, material()), new T.Mesh(merge(far), material({ BACKDROP: 1 })));
  return {
    obstacles,
    spawn,
    face: FACE,
    inside,
    spirits,
    puddles: PUDDLES, // 잠든 잉크 웅덩이(표면 격자에 넣지 않는다: paintgame이 굽기 뒤에 만든다)
    // 새벽 빛(아트 5장): 그늘 연보라, 빛 푸른 흰빛
    light: { shadow: "#b8b0e0", lamp: "#e6eeff" },
    stage: {
      label: "숲의 색",
      strip: 1, // 진행 띠 원화 public/assets/ui/strip-1-*.png
      title: L("C1-제목", "제1장 · 색을 잃어버린 겨울 숲"),
      goal: L("C1-목표", "숲의 색을 되찾아요"),
      zones: ZONES, // 물체마다 구역 번호(things의 다섯째 값)
      finale: TREE, // 마무리 물체(90%까지 못 칠한다, flow.js)
      view: { pos: [0, 111, 119], target: [0, 0, 13] }, // 그림 조각에 담을 장 전체 모습
      min: [-82, -1, -82],
      cells: [328, 30, 328],
      things,
      backdrop,
      spot,
    },
  };
}
