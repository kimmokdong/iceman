import * as T from "three";
import { part, merge, material, shape as g, rng, uni } from "./art.js";
import { paperPine, paperRidges } from "./popup.js";
import { loadHomes } from "./assets.js";
import { pinecone, lantern, treeSpirit } from "./spirits.js";
// 걸을 수 있는 곳·출발점·구역·방울 자리는 서버도 쓰므로 stage1map.js에 있다.
import { RADIUS, CLEARING, RING, RING_W, ZONES, ZONE_ANGLE, PUDDLES, TREE, FACE, spawn, inside, spot, polar, zoneAt } from "./stage1map.js";

// 1장 「색을 잃어버린 겨울 숲」(PRD 10장): 새벽. 가운데 나무 정령 빈터 + 순환 오솔길 + 구역 넷
// (A 숲지기 오두막, B 얼음 개울, C 숲속 정원, D 등불 길). 기준 그림: docs/장별 환경 기준 그림.webp 왼쪽.
// 칠할 물체 사이는 2m 넘게 띄운다(아트 6장, 30명이 다닌다). 정령 10(솔방울 4, 랜턴 5, 나무 정령 1)도 칠할 물체다.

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
    new T.SphereGeometry(135, 48, 24),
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
    taken = []; // 자리 잡은 것 [x, z, r]: 겹치지 않게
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
      d + r < RADIUS + 0.6 && // 바깥 줄 나무는 지도 끝에 걸쳐도 된다(부딪히기만 한다)
      d - r > CLEARING + 0.8 &&
      Math.abs(d - RING) > RING_W / 2 + r + 0.6 &&
      toSegment(x, z, CREEK) > 2.4 + r &&
      toSegment(x, z, LANE) > 1.9 + r &&
      taken.every(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) > r + tr + gap)
    );
  };
  // 구역 i 안에서 빈자리를 찾는다(각도 ±40°, 빈터 밖)
  const free = (i, r, inner = false) => {
    for (let k = 0; k < 400; k++) {
      let a = ZONE_ANGLE[i] + (random() - 0.5) * 1.5,
        d = inner ? 11 + random() * 5.5 : 22 + random() * 12,
        [x, z] = polar(a, d);
      if (room(x, z, r)) return [x, z];
    }
    throw new Error(`1장 지도: 구역 ${ZONES[i]}에 빈자리가 없습니다(반지름 ${r})`);
  };
  const pyramid = new T.ConeGeometry(1, 1, 4);
  pyramid.rotateY(Math.PI / 4);

  // ── 칠할 소품 만들기 ──
  const pine = (x, z, h) => (paperPine(p, x, z, h, things.length), thing(x, z, Math.min(1.7, h * 0.25), h));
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
    for (let k = 0; k < 9; k++) p(g.ball, "#d23c3c", x + Math.sin(k * 2.4) * 0.8, 0.5 + (k % 3) * 0.2, z + Math.cos(k * 2.4) * 0.7, 0.11);
    thing(x, z, 1.1, 1.2);
  };
  const mushroom = (x, z) => {
    p(g.pole, "#8b6446", x, 0.3, z, 0.45, 0.6, 0.45);
    for (let [dx, dz, s] of [[0.25, 0, 1], [-0.25, 0.2, 0.7]]) {
      p(g.pole, "#efe0c4", x + dx, 0.6 + 0.15 * s, z + dz, 0.08 * s, 0.5 * s, 0.08 * s);
      p(g.ball, "#d24a3c", x + dx, 0.62 + 0.4 * s, z + dz, 0.36 * s, 0.2 * s, 0.36 * s);
      for (let k = 0; k < 4; k++) p(g.ball, "#fff8ee", x + dx + Math.sin(k * 1.6) * 0.2 * s, 0.62 + 0.55 * s, z + dz + Math.cos(k * 1.6) * 0.2 * s, 0.05);
    }
    thing(x, z, 0.7, 1.3);
  };
  const birdhouse = (x, z, c) => {
    p(g.pole, "#7a5a43", x, 1.2, z, 0.07, 2.4, 0.07);
    p(g.box, c, x, 2.55, z, 0.5, 0.55, 0.5);
    p(g.ball, "#3b3434", x - 0.26, 2.6, z, 0.08, 0.08, 0.02);
    p(pyramid, "#a5503d", x, 3.03, z, 0.5, 0.42, 0.5);
    thing(x, z, 0.6, 3.2);
  };
  // 겨울꽃 화단: 낮은 나무 틀 위에 꽃(바닥에 붙으면 발밑 바닥과 구별되지 않아 진행에서 빠진다)
  const flowers = (x, z) => {
    p(g.box, "#9b6b48", x, 0.3, z, 1.8, 0.6, 1.4);
    p(g.box, "#6f8f5a", x, 0.62, z, 1.6, 0.06, 1.2);
    for (let k = 0; k < 12; k++) p(g.ball, k % 3 ? "#e77fa8" : k % 2 ? "#9b7fc4" : "#f3c0d0", x + Math.sin(k * 2.1) * 0.6, 0.8, z + Math.cos(k * 2.1) * 0.45, 0.16);
    thing(x, z, 1.1, 1);
  };
  const rowan = (x, z) => {
    p(g.pole, "#6b4a36", x, 1.8, z, 0.16, 3.6, 0.16);
    for (let k = 0; k < 5; k++) p(g.low, "#5d7a4a", x + Math.sin(k * 1.3) * 0.9, 3.4 + k * 0.35, z + Math.cos(k * 1.3) * 0.9, 0.9, 0.6, 0.9);
    for (let k = 0; k < 14; k++) p(g.ball, "#e48a3c", x + Math.sin(k * 2.3) * 1.2, 3.2 + (k % 4) * 0.4, z + Math.cos(k * 2.3) * 1.1, 0.12);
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
    let [x, z] = polar(random() * Math.PI * 2, CLEARING + 2 + random() * (RADIUS - CLEARING - 3));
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
    const homes = await loadHomes(),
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
    for (let i = 0; i < 6; i++) pine(...free(0, 1.7), 6 + random() * 2);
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
    for (let i = 0; i < 6; i++) pine(...free(1, 1.7), 6.5 + random() * 2.5);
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
    for (let k = 0; k < 10; k++) p(g.ball, k % 2 ? "#9b7fc4" : "#5f8a4e", gx + Math.sin(a) * Math.cos(k * 0.33) * 1.25, 2.3 + Math.sin(k * 0.33) * 1.1, gz + Math.cos(a) * Math.cos(k * 0.33) * 1.25, 0.18);
    thing(gx, gz, 1.4, 3.4, false);
    for (let i = 0; i < 4; i++) flowers(...free(2, 1, i < 2));
    for (let i = 0; i < 5; i++) mushroom(...free(2, 0.7, i < 2));
    for (let i = 0; i < 5; i++) berry(...free(2, 1.1));
    for (let i = 0; i < 4; i++) rowan(...free(2, 1.3));
    for (let i = 0; i < 2; i++) pine(...free(2, 1.7), 6 + random() * 2);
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
    for (let i = 0; i < 6; i++) pine(...free(3, 1.7), 6 + random() * 2.5);
    for (let i = 0; i < 3; i++) birch(...free(3, 1.2));
    rock(...free(3, 0.9));
    lamp(...free(3, 0.5, true));
  }

  // ── 가까운 배경 세 겹: 지도 둘레 너머 숲(30·60·90%) ──
  let n = 0;
  for (let [layer, r0, r1, step] of [[0, 35.5, 38.5, 3.2], [1, 39.5, 43, 3.4], [2, 44, 49, 3.6]])
    for (let k = 0, count = Math.round((Math.PI * 2 * r0) / step); k < count; k++) {
      let a = ((k + random() * 0.6) / count) * Math.PI * 2,
        [x, z] = polar(a, r0 + random() * (r1 - r0)),
        h = 6 + random() * 3.5 + layer * 1.2;
      paperPine(bp, x, z, h, n++);
      backdrop[layer].push([x, z, h * 0.35, h]);
    }
  // ── 먼 배경: 산 능선(격자 밖, 장 전환 지평선 물결로 물든다) ──
  paperRidges(bp, random);
  dawnSky(scene);

  scene.add(new T.Mesh(merge(solid), material()), new T.Mesh(merge(far), material({ BACKDROP: 1 })));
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
      title: "제1장 · 색을 잃어버린 겨울 숲",
      goal: "숲의 색을 되찾아요",
      zones: ZONES, // 물체마다 구역 번호(things의 다섯째 값)
      finale: TREE, // 마무리 물체(90%까지 못 칠한다, flow.js)
      view: { pos: [0, 58, 62], target: [0, 0, 0] }, // 그림 조각에 담을 장 전체 모습
      min: [-52, -1, -52],
      cells: [208, 30, 208],
      things,
      backdrop,
      spot,
    },
  };
}
