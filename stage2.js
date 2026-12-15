import * as T from "three";
import { part, merge, mergeMesh, material, shape as g, rng, uni } from "./art.js";
import { paperPine, paperRidges } from "./popup.js";
import { paintTargets } from "./paintcore.js";
import { loadHomes } from "./assets.js";
import { lantern, cookie, giftBox } from "./spirits.js";
// 걸을 수 있는 곳·출발점·구역·방울 자리·맨홀은 서버도 쓰므로 stage2map.js에 있다.
import { HALF, PLAZA, ROAD, ALLEY, ALLEY_W, OUTER, OUTER_W, CORNER, ZONES, QUAD, HOLES, TREE, FACE, spawn, inside, spot, zoneAt } from "./stage2map.js";
import { L } from "./lines.js"; // 게임 속 글은 대사.md에서 읽는다

// 2장 「시간이 멈춘 마을」(PRD 11장): 한낮. 가운데 트리 광장 + 십자 큰길 + 네모 골목 + 구역 넷
// (A 크리스마스 시장, B 주택가, C 시계탑 광장, D 연못 골목). 기준 그림: docs/장별 환경 기준 그림.webp 가운데.
// 칠할 물체 사이는 2m 가까이 띄운다(아트 6장). 정령 14(쿠키 인형 4, 선물 상자 4, 랜턴 6)도 칠할 물체다.
// 커다란 트리는 별이 없어 칠할 물체에서 빠진다(점등식에서 별을 단다).

// 안쪽 배치의 탐색 범위를 고정해야 기존 물체의 자리와 난수 순서가 유지된다.
const INNER_HALF = 37.5, INNER_CORNER = 46;

// 수업 길이를 맞출 때 이 표를 고친다(24명이 사람 속도로 약 5분). 구역마다 바깥 순환로 길가의 여덟 터에 무엇을 지을지 적는다.
// h 집(집 모델), bread·flower·letter·book·cup·candy 가게(간판), windmill 풍차 방앗간, bellHall 종탑 회관, barn 큰 헛간
const VILLAGE = {
  lots: [
    ["h", "bread", "h", "cup", "candy", "h", "windmill", "h"], // A 장터 바깥
    ["h", "h", "bellHall", "h", "h", "book", "h", "h"], // B 주택가 바깥
    ["letter", "h", "candy", "h", "h", "flower", "h", "bread"], // C 시계탑 바깥
    ["h", "barn", "h", "cup", "h", "flower", "h", "h"], // D 연못 바깥
  ],
};

// 한낮 하늘(아트 5장): 위 맑은 하늘색 → 지평선 따뜻한 흰빛. 칠하기 전에는 회색, 장 전환 지평선 물결(farFill)로 물든다.
function noonSky(scene) {
  const sky = new T.Mesh(
    new T.SphereGeometry(195, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: uni,
      vertexShader: `varying vec3 q;void main(){q=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 q;uniform float farFill;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}
void main(){float h=smoothstep(-.02,.5,q.y);vec2 u=q.xz/(q.y+.35);
vec3 c=mix(vec3(.965,.945,.89),vec3(.56,.75,.91),pow(h,.6));
float b=vn(u*1.2)*.6+vn(u*3.8)*.4; c=mix(c,vec3(1.),.55*smoothstep(.55,.85,b)*h);
float sun=smoothstep(.985,.998,dot(q,normalize(vec3(.3,.85,-.45)))); c=mix(c,vec3(1.,.98,.9),sun);
c*=.97+.05*vn(u*14.);
c=mix(mix(vec3(.92,.91,.92),vec3(.78,.79,.82),h),c,farFill);gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`,
    }),
  );
  sky.renderOrder = -5;
  scene.add(sky);
}

// 밤 트리의 가지와 전구가 한 층의 폭과 처짐을 공유한다. 낮의 색칠 격자와 난수 순서는 건드리지 않는다.
export function bough(k, a) {
  const radius = 3.36 - k * .45;
  const dip = Math.cos(5 * a + k * 2);
  return { radius, base: 1.24 + k * 1.5, drop: .57 - .21 * dip };
}

function festivalTree(p, x, z) {
  // 눈과 가지 끝을 서로 다른 주기로 굽혀 둥근 눈더미와 삐친 잎을 만든다.
  const tier = (k, snow) => {
    const geo = new T.ConeGeometry(1, 1, 28);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(pos.getX(i), pos.getZ(i));
      const { radius, base } = bough(k, a);
      const tip = pos.getY(i) > 0;
      const tooth = Math.cos(14 * a);
      const lift = snow ? .94 + .27 * Math.cos(5 * a + k) + .15 * Math.sin(8 * a) : .15 * tooth + .08 * Math.sin(5 * a + k);
      const scale = radius * (1 - lift / 2.8) * (snow ? 1.10 : .96 - .055 * tooth);
      pos.setXYZ(i, pos.getX(i) * scale, base + (tip ? 2.8 : lift), pos.getZ(i) * scale);
    }
    geo.computeVertexNormals();
    p(geo, snow ? "#e0edff" : ["#125044", "#126555", "#208063"][k % 3], x, 0, z);
    geo.dispose();
  };
  const outline = [[0,.09],[-.49,.32],[-.64,.21],[-.60,-.22],[-.43,-.26],[-.14,-.12],[-.4,-.64],[-.19,-.54],[-.09,-.68],[0,-.17],[.13,-.64],[.22,-.48],[.42,-.56],[.14,-.1],[.49,-.23],[.63,-.16],[.62,.22],[.47,.32]];
  const bow = new T.ExtrudeGeometry(new T.Shape(outline.map(([u,v]) => new T.Vector2(u,v))), { depth: .11, bevelEnabled: false });
  for (let k = 0; k < 6; k++) {
    tier(k, false);
    tier(k, true);
    for (let j = 0; j < 3; j++) {
      const a = j * 2 * Math.PI / 3 + (k % 2 ? -.43 : k === 2 ? -.29 : .63);
      const { radius, base } = bough(k, a);
      const r = radius * .88, h = base + .49, s = 1.09 - .087 * k;
      const dx = Math.sin(a), dz = Math.cos(a);
      if (k % 2) {
        p(g.gem, "#ffac36", x + dx * r, h, z + dz * r, .26);
      } else {
        p(bow, "#f21743", x + dx * r, h, z + dz * r, s, s, s, 0, a, .12);
        p(g.gem, "#ffac36", x + dx * (r + .13), h, z + dz * (r + .13), .16 * s);
      }
    }
  }
  bow.dispose();
  // 선물과 리본을 나무와 같은 정적 메시로 합친다.
  for (let i = 0; i < 14; i++) {
    const a = i * Math.PI / 7, h = [.72, 1.04, .58, .88][i % 4];
    const px = x + Math.sin(a) * 2.28, pz = z + Math.cos(a) * 2.28;
    const wrap = ["#e52249", "#4275ba", "#ed6732", "#9f3872", "#208874"][i % 5];
    const ribbon = i % 3 ? "#ffca4a" : "#ffefbc";
    p(g.box, wrap, px, h / 2, pz, .87, h, .79, 0, a);
    p(g.box, ribbon, px, h / 2, pz, .15, h + .02, .81, 0, a);
    p(g.box, ribbon, px, h / 2, pz, .89, h + .02, .14, 0, a);
    p(g.gem, ribbon, px, h + .065, pz, .19, .11, .15);
  }
}

export async function buildVillage(scene, night = false) {
  const solid = [],
    glowing = [],
    random = rng(2207),
    p = (...a) => part(solid, ...a),
    far = [], // 칠할 수 없는 배경(옅은 밑그림으로 그린다)
    bp = (...a) => part(far, ...a),
    l = (...a) => part(glowing, ...a),
    obstacles = [], // 부딪히는 원기둥 [x, z, 반지름, 높이]
    things = [], // 진행에 들어가는 칠할 물체 [x, z, 반지름, 높이, 구역]
    backdrop = [[], [], []], // 30·60·90%에 물드는 가까운 배경 세 겹
    spirits = [],
    taken = []; // 자리 잡은 것 [x, z, r]: 겹치지 않게
  const thing = (x, z, r, h, hard = true, body = r) => {
    things.push([x, z, r, h, zoneAt(x, z)]);
    taken.push([x, z, body]);
    if (hard) obstacles.push([x, z, body, h]);
  };
  // 그 자리에 반지름 r짜리를 놓아도 되는가: 광장·큰길·골목을 비우고, 다른 것과 gap 넘게 띄운다.
  const room = (x, z, r, gap = 1.6) => {
    let ax = Math.abs(x),
      az = Math.abs(z);
    return (
      ax + r < INNER_HALF + 0.4 &&
      az + r < INNER_HALF + 0.4 &&
      Math.hypot(x, z) + r < INNER_CORNER + 0.4 &&
      Math.hypot(x, z) - r > PLAZA + 0.8 &&
      ax - r > ROAD / 2 + 0.6 &&
      az - r > ROAD / 2 + 0.6 &&
      Math.abs(Math.max(ax, az) - ALLEY) > ALLEY_W / 2 + r + 0.6 &&
      taken.every(([tx, tz, tr]) => Math.hypot(x - tx, z - tz) > r + tr + gap)
    );
  };
  // 구역 i 안 빈자리: in 골목 안쪽 블록, out 골목 바깥 블록
  const free = (i, r, where = "any") => {
    let [sx, sz] = QUAD[i];
    for (let k = 0; k < 800; k++) {
      let x = sx * (3 + random() * (INNER_HALF - 3)),
        z = sz * (3 + random() * (INNER_HALF - 3)),
        m = Math.max(Math.abs(x), Math.abs(z));
      if ((where === "in" && m > ALLEY) || (where === "out" && m < ALLEY)) continue;
      if (room(x, z, r)) return [x, z];
    }
    throw new Error(`2장 지도: 구역 ${ZONES[i]}에 빈자리가 없습니다(반지름 ${r})`);
  };
  const face = (x, z) => Math.atan2(-x, -z); // 광장 쪽을 본다
  const pyramid = new T.ConeGeometry(1, 1, 4);
  pyramid.rotateY(Math.PI / 4);
  // 박공지붕(삼각 기둥): 폭 1, 높이 1, 길이 1
  const prism = new T.CylinderGeometry(1, 1, 1, 3); // 바닥 y=0, 꼭대기 y=1, 용마루는 x 방향
  prism.rotateZ(Math.PI / 2);
  prism.rotateX(-Math.PI / 2);
  prism.scale(1, 1 / 1.5, 1 / 1.732);
  prism.translate(0, 1 / 3, 0);

  // ── 칠할 소품 만들기 ──
  const pine = (x, z, h) => (paperPine(p, x, z, h, things.length), thing(x, z, Math.min(1.7, h * 0.25), h));
  // 장식 트리(약 2.8m): 원뿔 세 겹 + 장식 공
  const xtree = (x, z) => {
    p(g.pole, "#7a5a43", x, 0.3, z, 0.15, 0.6, 0.15);
    for (let k = 0; k < 3; k++) {
      p(g.cone, ["#2f6a4a", "#3f7d4f", "#4f8a52"][k], x, 0.9 + k * 0.62, z, 1.05 - k * 0.28, 1.1, 1.05 - k * 0.28);
      p(g.cone, "#f4f6fb", x, 1.12 + k * 0.62, z, 0.75 - k * 0.22, 0.6, 0.75 - k * 0.22);
    }
    for (let k = 0; k < 9; k++) p(g.ball, ["#d94a4a", "#e8b84a", "#4f8fc9"][k % 3], x + Math.sin(k * 2.4) * (0.85 - (k % 3) * 0.22), 0.75 + (k % 3) * 0.6, z + Math.cos(k * 2.4) * (0.85 - (k % 3) * 0.22), 0.1);
    thing(x, z, 1.1, 2.8);
  };
  const lamp = (x, z) => {
    p(g.pole, "#3d4a5a", x, 1.4, z, 0.1, 2.8, 0.1);
    p(g.pole, "#3d4a5a", x, 0.15, z, 0.24, 0.3, 0.24);
    l(g.ball, "#ffd27a", x, 3, z, 0.26, 0.38, 0.26);
    p(g.cone, "#2f3a5e", x, 3.42, z, 0.42, 0.34, 0.42);
    p(g.box, "#c8463d", x, 2.4, z, 0.07, 0.5, 0.42); // 리본 깃발
    thing(x, z, 0.5, 3.6);
  };
  const bench = (x, z, a) => {
    p(g.box, "#9b6b48", x, 0.42, z, 1.7, 0.14, 0.5, 0, a);
    p(g.box, "#8a5f42", x - Math.sin(a) * 0.2, 0.78, z - Math.cos(a) * 0.2, 1.7, 0.4, 0.08, 0, a);
    for (let s of [-1, 1]) p(g.box, "#3d4a5a", x + Math.cos(a) * s * 0.7, 0.2, z - Math.sin(a) * s * 0.7, 0.1, 0.4, 0.45, 0, a);
    p(g.low, "#f4f6fb", x, 0.52, z, 0.6, 0.06, 0.2, 0, a);
    thing(x, z, 0.95, 1);
  };
  // 시장 가판대: 계산대, 기둥, 줄무늬 차양, 물건
  const stall = (x, z, a, c) => {
    const at = (dx, dz) => [x + Math.cos(a) * dx + Math.sin(a) * dz, z - Math.sin(a) * dx + Math.cos(a) * dz];
    p(g.box, "#a8774f", x, 0.55, z, 2.8, 1.1, 1.2, 0, a);
    for (let s of [-1, 1])
      for (let b of [-1, 1]) {
        let [qx, qz] = at(s * 1.3, b * 0.55);
        p(g.pole, "#7a5a43", qx, 1.6, qz, 0.07, 3.2, 0.07);
      }
    for (let k = 0; k < 6; k++) {
      let [sx, sz] = at(-1.25 + k * 0.5, 0);
      p(g.box, k % 2 ? "#fbf2df" : c, sx, 3.05, sz, 0.5, 0.12, 1.9, 0.18, a);
    }
    for (let k = 0; k < 5; k++) {
      let [gx, gz] = at(-1 + k * 0.5, 0.25);
      if (k % 2) p(g.box, ["#4f8fc9", "#e8b84a", "#d94a4a"][k % 3], gx, 1.3, gz, 0.34, 0.34, 0.34, 0, a + k);
      else p(g.ball, ["#d94a4a", "#4f9a5e", "#e77fa8"][k % 3], gx, 1.28, gz, 0.2);
    }
    thing(x, z, 1.8, 3.3);
  };
  // 작은 가게(쿠키 가게·장난감 가게): 벽, 박공지붕, 문, 창, 간판
  const shop = (x, z, a, wall, roof, sign) => {
    const at = (dx, dz) => [x + Math.cos(a) * dx + Math.sin(a) * dz, z - Math.sin(a) * dx + Math.cos(a) * dz];
    p(g.box, wall, x, 1.75, z, 4.2, 3.5, 3.4, 0, a);
    p(prism, roof, x, 3.5, z, 4.6, 1.6, 3.9, 0, a);
    p(g.box, "#f4f6fb", x, 5.08, z, 4.7, 0.16, 0.45, 0, a); // 용마루 눈
    let [dx, dz] = at(0, 1.72);
    p(g.box, "#7a4d32", dx, 1, dz, 1, 2, 0.08, 0, a);
    for (let s of [-1, 1]) {
      let [wx, wz] = at(s * 1.35, 1.72);
      l(g.box, "#ffe2a0", wx, 1.9, wz, 0.8, 0.8, 0.06, 0, a);
      p(g.box, "#7a4d32", wx, 1.45, wz, 1, 0.1, 0.2, 0, a);
    }
    let [sx, sz] = at(0, 1.85);
    sign(sx, sz);
    thing(x, z, 2.8, 5.4, true, 2.5);
  };
  const cookieSign = (x, z) => {
    p(g.pole, "#b8743f", x, 2.75, z, 0.55, 0.12, 0.55, Math.PI / 2, 0, 0);
    for (let k = 0; k < 6; k++) p(g.ball, "#5e3b22", x + Math.sin(k * 1.1) * 0.3, 2.75 + Math.cos(k * 1.1) * 0.3, z + 0.08, 0.06);
  };
  const toySign = (x, z) => {
    p(g.ball, "#a8774f", x, 2.65, z + 0.05, 0.3, 0.32, 0.18); // 곰 인형 얼굴
    for (let s of [-1, 1]) p(g.ball, "#a8774f", x + s * 0.24, 2.92, z + 0.05, 0.11, 0.11, 0.08);
    p(g.ball, "#3b2c2c", x, 2.6, z + 0.2, 0.06, 0.05, 0.04);
  };
  const house = (homes, x, z, a, i, s = 1) => {
    let h = homes[i % homes.length].scene.clone();
    h.scale.setScalar(s);
    h.rotation.y = a;
    h.position.set(x, 0, z);
    h.updateMatrixWorld(true);
    h.traverse((o) => {
      if (!o.isMesh) return;
      let geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      part(o.material.name.includes("창빛") ? glowing : solid, geo, o.material.color, 0, 0, 0);
      geo.dispose();
    });
    thing(x, z, 3.9 * s, 8.5 * s, true, 3 * s);
  };
  const fence = (x0, z0, x1, z1) => {
    let n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.5);
    for (let k = 0; k <= n; k++) p(g.pole, "#f4f0e6", x0 + ((x1 - x0) * k) / n, 0.5, z0 + ((z1 - z0) * k) / n, 0.08, 1, 0.08);
    for (let y of [0.45, 0.82]) p(g.box, "#e7ddc9", (x0 + x1) / 2, y, (z0 + z1) / 2, 0.07, 0.09, Math.hypot(x0 - x1, z0 - z1), 0, Math.atan2(x1 - x0, z1 - z0));
    thing((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2, 1, false);
  };
  const mailbox = (x, z) => {
    p(g.pole, "#5a4636", x, 0.55, z, 0.07, 1.1, 0.07);
    p(g.box, "#c8463d", x, 1.25, z, 0.45, 0.4, 0.7);
    p(g.pole, "#c8463d", x, 1.45, z, 0.2, 0.7, 0.2, Math.PI / 2, 0, 0);
    thing(x, z, 0.5, 1.6);
  };
  const snowman = (x, z) => {
    p(g.ball, "#f4f6fb", x, 0.55, z, 0.62);
    p(g.ball, "#f4f6fb", x, 1.35, z, 0.42);
    p(g.pole, "#2b2b38", x, 1.95, z, 0.3, 0.42, 0.3);
    p(g.pole, "#2b2b38", x, 1.76, z, 0.45, 0.05, 0.45);
    p(g.box, "#d94a4a", x, 1.08, z, 0.6, 0.14, 0.6, 0, 0.4); // 목도리
    p(g.cone, "#e48a3c", x, 1.38, z + 0.45, 0.06, 0.3, 0.06, Math.PI / 2, 0, 0);
    thing(x, z, 0.7, 2.2);
  };
  const barrel = (x, z) => {
    p(g.pole, "#9b6b48", x, 0.5, z, 0.45, 1, 0.45);
    for (let y of [0.2, 0.8]) p(g.ring, "#3d4a5a", x, y, z, 0.46, 0.46, 0.3, Math.PI / 2, 0, 0);
    p(g.low, "#f4f6fb", x, 1.02, z, 0.4, 0.08, 0.4);
    thing(x, z, 0.6, 1.2);
  };
  const giftPile = (x, z) => {
    for (let [dx, dz, s, c] of [[0, 0, 0.7, "#d94a4a"], [0.6, 0.3, 0.5, "#4f8fc9"], [-0.4, 0.5, 0.45, "#4f9a5e"], [0.2, -0.5, 0.4, "#e8b84a"]]) {
      p(g.box, c, x + dx, s / 2, z + dz, s, s, s, 0, dx * 2);
      p(g.box, "#f1d27a", x + dx, s / 2, z + dz, s * 0.18, s * 1.02, s * 1.02, 0, dx * 2);
    }
    thing(x, z, 1, 1);
  };
  const flowers = (x, z) => {
    p(g.box, "#9b6b48", x, 0.35, z, 1.6, 0.7, 0.8);
    for (let k = 0; k < 10; k++) p(g.ball, k % 3 ? "#d94a4a" : "#4f9a5e", x + (k % 5) * 0.3 - 0.6, 0.85, z + (k < 5 ? -0.18 : 0.18), 0.14);
    thing(x, z, 0.9, 1.1);
  };
  const rock = (x, z) => {
    p(g.gem, "#9396a9", x, 0.36, z, 0.8, 0.65, 1);
    p(g.low, "#e7eaf1", x, 0.62, z, 0.84, 0.45, 1);
    thing(x, z, 0.9, 1.3);
  };
  // 전구 줄(장식, 진행에 들지 않음): 두 기둥 사이에 처진 줄과 빛나는 전구
  const lights = (x0, z0, x1, z1) => {
    for (let [x, z] of [[x0, z0], [x1, z1]]) p(g.pole, "#5a4636", x, 2.1, z, 0.06, 4.2, 0.06);
    let len = Math.hypot(x1 - x0, z1 - z0),
      ry = Math.atan2(x1 - x0, z1 - z0);
    for (let k = 0; k < 12; k++) {
      let f = (k + 0.5) / 12,
        y = 4 - 0.6 * Math.sin(f * Math.PI);
      p(g.box, "#5a4636", x0 + (x1 - x0) * f, y + 0.05, z0 + (z1 - z0) * f, 0.03, 0.03, len / 12, 0, ry);
      l(g.ball, ["#ffd27a", "#ff9a8a", "#a8e0ff"][k % 3], x0 + (x1 - x0) * f, y - 0.08, z0 + (z1 - z0) * f, 0.09, 0.12, 0.09);
    }
  };
  const spirit = (s) => {
    spirits.push(s);
    scene.add(s.root);
    thing(s.x, s.z, s.reach ?? s.r, s.h, true, s.r);
  };

  // ── 땅: 눈 덮인 마을, 트리 광장 돌바닥, 십자 큰길, 네모 골목 ──
  p(g.box, "#eef1f8", 0, -0.1, 0, 320, 0.2, 320);
  p(g.disc, "#d7d6e8", 0, 0.008, 0, PLAZA, 0.016, PLAZA);
  for (let a of [0, Math.PI / 2]) p(g.box, "#c3bdd0", 0, 0.012, 0, a ? 2 * HALF : ROAD, 0.02, a ? ROAD : 2 * HALF);
  for (let [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
    p(g.box, "#b5b3c8", sx * ALLEY, 0.014, sz * ALLEY, sx ? ALLEY_W : 2 * ALLEY + ALLEY_W, 0.02, sz ? ALLEY_W : 2 * ALLEY + ALLEY_W);
  for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    p(g.box, "#b7acbf", sx * OUTER, 0.017, sz * OUTER,
      sx ? OUTER_W : OUTER * 2 + OUTER_W, 0.02, sz ? OUTER * 2 + OUTER_W : OUTER_W);
  }
  for (let i = 0; i < 40; i++) {
    let x = (random() * 2 - 1) * INNER_HALF,
      z = (random() * 2 - 1) * INNER_HALF;
    if (!room(x, z, 1, 0)) continue;
    p(g.low, "#f6f7fb", x, 0, z, 0.8 + random() * 1.2, 0.25 + random() * 0.25, 0.8 + random() * 1);
  }
  // 잉크 맨홀 자리: 둥근 쇠뚜껑(몬스터는 paintgame이 띄운다). 길 위라 진행에 들지 않는다.
  for (let [x, z] of HOLES) {
    p(g.disc, night ? "#ab9e82" : "#4a4458", x, 0.02, z, 0.85, 0.04, 0.85);
    p(g.ring, night ? "#81745e" : "#2d2838", x, 0.04, z, 0.78, 0.78, 0.1, Math.PI / 2, 0, 0);
  }

  // ── 가운데 트리 광장: 커다란 트리(칠할 물체 아님, 별 자리는 비었다), 선물 상자 정령 넷, 분수대, 의자 ──
  {
    let [tx, tz] = TREE;
    p(g.pole, "#73534d", tx, 1.2, tz, 0.55, 2.4, 0.55);
    if (night) festivalTree(p, tx, tz);
    else {
      for (let k = 0; k < 6; k++) {
        let f = k / 6,
          r = 3.4 * (1 - f * 0.85),
          y = 1.6 + f * 8.4;
        p(g.cone, ["#184e43", "#296b55", "#508357"][k % 3], tx, y + 1, tz, r, 2.4, r);
        p(g.cone, "#d1e8eb", tx, y + 1.45, tz, r * 0.78, 1.5, r * 0.78);
      }
      for (let k = 0; k < 18; k++) p(g.ball, ["#d94a4a", "#e8b84a", "#4f8fc9"][k % 3], tx + Math.sin(k * 2.2) * (3 - (k % 6) * 0.42), 2 + (k % 6) * 1.35, tz + Math.cos(k * 2.2) * (3 - (k % 6) * 0.42), 0.2);
    }
    p(g.pole, "#9c94a8", tx, 11.6, tz, 0.08, 0.6, 0.08); // 별이 없는 꼭대기 받침
    obstacles.push([tx, tz, 3.4, 11]);
    taken.push([tx, tz, 3.4]);
    ["#c8463d", "#4f8fc9", "#4f9a5e", "#9b7fc4"].forEach((c, k) => {
      let a = Math.PI / 4 + (k * Math.PI) / 2,
        x = 6.3 * Math.sin(a),
        z = 6.3 * Math.cos(a);
      spirit(giftBox(x, z, face(x, z) + Math.PI, c)); // 얼굴은 바깥(광장에 들어오는 학생) 쪽
    });
    // 분수대(트리 뒤, 북쪽)
    let [fx, fz] = [0, -8.4];
    p(g.pole, "#b8b2c6", fx, 0.3, fz, 1.6, 0.6, 1.6);
    p(g.pole, "#a9d4ea", fx, 0.58, fz, 1.4, 0.06, 1.4);
    p(g.pole, "#b8b2c6", fx, 1, fz, 0.22, 1.4, 0.22);
    p(g.pole, "#b8b2c6", fx, 1.7, fz, 0.7, 0.16, 0.7);
    p(g.ball, "#a9d4ea", fx, 1.95, fz, 0.35, 0.3, 0.35);
    thing(fx, fz, 1.7, 2.3);
    // 단체사진을 찍는 밤에는 트리 정면을 비워 둔다.
    for (let a of [night ? 1.45 : .55, night ? -1.45 : -.55, Math.PI - .7, Math.PI + .7]) {
      let x = 9.4 * Math.sin(a),
        z = 9.4 * Math.cos(a);
      bench(x, z, a + Math.PI);
    }
  }

  const homes = await loadHomes();

  // ── A 크리스마스 시장(남서): 가판대, 전구 줄, 쿠키 가게, 장난감 가게, 쿠키 인형 ──
  {
    stall(-6.6, 16.5, Math.PI, "#c8463d");
    stall(-12.6, 16.5, Math.PI, "#4f8a52");
    stall(-16.5, 12.4, -Math.PI / 2, "#4f8fc9");
    stall(-16.5, 6.4, -Math.PI / 2, "#e8a13a");
    lights(-4.2, 18.4, -14.8, 18.4);
    lights(-18.4, 4.1, -18.4, 14.8);
    shop(-12, 30, Math.PI, "#f1d9b5", "#b8743f", cookieSign); // 쿠키 가게: 문이 골목(북쪽)
    shop(-30.5, 12, Math.PI / 2, "#cfe0ef", "#c8463d", toySign); // 장난감 가게: 문이 골목(동쪽)
    for (let [x, z] of [[-6.5, 25.2], [-17.5, 25.4]]) spirit(cookie(x, z, Math.PI));
    for (let i = 0; i < 2; i++) {
      let [x, z] = free(0, 0.45, "in");
      spirit(cookie(x, z, face(x, z)));
    }
    for (let i = 0; i < 3; i++) xtree(...free(0, 1.1));
    for (let i = 0; i < 2; i++) barrel(...free(0, 0.6, "in"));
    for (let i = 0; i < 2; i++) giftPile(...free(0, 1));
    for (let i = 0; i < 6; i++) pine(...free(0, 1.7, "out"), 6 + random() * 2);
    lamp(-4.2, 24.2);
    lamp(...free(0, 0.5, "out"));
    bench(...free(0, 0.95, "out"), 0.4);
  }

  // ── B 주택가(북서): 집 넷, 울타리, 우체통, 눈사람, 랜턴 정령 ──
  {
    house(homes, -30.5, -11, Math.PI / 2, 0);
    house(homes, -12, -30.5, 0, 2);
    house(homes, -29, -29, Math.PI / 4, 3);
    house(homes, -14.5, -14.5, Math.PI / 4, 4);
    fence(-25.5, -16.5, -25.5, -24.5);
    fence(-17, -25, -24.5, -25);
    for (let i = 0; i < 3; i++) mailbox(...free(1, 0.5));
    snowman(...free(1, 0.7, "in"));
    for (let i = 0; i < 6; i++) pine(...free(1, 1.7, "out"), 6 + random() * 2.5);
    for (let i = 0; i < 2; i++) xtree(...free(1, 1.1, "in"));
    for (let i = 0; i < 2; i++) lamp(...free(1, 0.5));
    bench(...free(1, 0.95), -0.8);
    for (let [x, z] of [[-23.7, -6], [-6, -23.7]]) spirit(lantern(x, z, face(x, z)));
  }

  // ── C 시계탑 광장(북동): 시계탑, 작은 광장, 무대, 장식 아치 ──
  {
    let [cx, cz] = [29, -29];
    p(g.disc, "#d7d6e8", cx, 0.01, cz, 6.4, 0.016, 6.4);
    p(g.box, "#c9b79c", cx, 1, cz, 3.6, 2, 3.6);
    p(g.box, "#e7d8bd", cx, 6, cz, 2.8, 8, 2.8);
    p(g.box, "#b08a62", cx, 10.4, cz, 3.2, 0.5, 3.2);
    p(pyramid, "#3f5f8a", cx, 12.3, cz, 2.6, 3.4, 2.6);
    p(g.ball, "#e8b84a", cx, 14.1, cz, 0.22);
    // 네 면 시계(멈춘 바늘: 12시와 3시). 앞뒤(z) 면은 원판을 x축으로, 옆(x) 면은 z축으로 눕힌다.
    for (let [ox, oz] of [[0, 1.42], [1.42, 0], [0, -1.42], [-1.42, 0]]) {
      let side = ox !== 0,
        ry = side ? Math.PI / 2 : 0;
      p(g.pole, "#fbf2df", cx + ox, 8.6, cz + oz, 0.95, 0.08, 0.95, side ? 0 : Math.PI / 2, 0, side ? Math.PI / 2 : 0);
      p(g.ring, "#3f5f8a", cx + ox * 1.03, 8.6, cz + oz * 1.03, 0.95, 0.95, 0.4, 0, ry, 0);
      p(g.box, "#2b2b38", cx + ox * 1.06, 8.85, cz + oz * 1.06, 0.08, 0.55, 0.04, 0, ry, 0);
      p(g.box, "#2b2b38", cx + ox * 1.06 + (side ? 0 : 0.2), 8.6, cz + oz * 1.06 + (side ? -Math.sign(ox) * 0.2 : 0), 0.4, 0.07, 0.04, 0, ry, 0);
    }
    thing(cx, cz, 2.6, 14.5, true, 2.3);
    taken.push([cx, cz, 4.5]); // 둘레 작은 광장을 비운다
    // 무대(골목 쪽을 본다)
    let [sx, sz] = [11.5, -31];
    p(g.box, "#a8774f", sx, 0.5, sz, 8, 1, 4.6);
    p(g.box, "#c8463d", sx, 3, sz - 2.1, 8, 4, 0.3);
    for (let s of [-1, 1]) p(g.pole, "#7a5a43", sx + s * 3.9, 2.6, sz + 2.1, 0.12, 4.2, 0.12);
    for (let k = 0; k < 9; k++) p(g.ball, ["#4f9a5e", "#e8b84a", "#d94a4a"][k % 3], sx - 3.9 + k * 0.975, 4.5 - 0.5 * Math.sin((k / 8) * Math.PI), sz + 2.1, 0.17);
    thing(sx, sz, 4.2, 5, true, 3.8);
    // 장식 아치(안쪽 블록, 광장에서 시계탑 쪽으로 걸어 지나간다)
    {
      let [ax, az] = [15, -15],
        a = Math.PI / 4;
      for (let s of [-1, 1]) p(g.pole, "#e6a1b5", ax + Math.cos(a) * s * 1.3, 1.3, az - Math.sin(a) * s * 1.3, 0.12, 2.6, 0.12);
      p(g.ring, "#4f8a52", ax, 2.5, az, 1.35, 1.2, 1.4, 0, a + Math.PI / 2, 0);
      for (let k = 0; k < 9; k++) p(g.ball, k % 2 ? "#d94a4a" : "#e8b84a", ax + Math.cos(a) * Math.cos(k * 0.39) * 1.35, 2.5 + Math.sin(k * 0.39) * 1.2, az - Math.sin(a) * Math.cos(k * 0.39) * 1.35, 0.16);
      thing(ax, az, 1.5, 3.8, false);
      taken.push([ax, az, 1.8]);
    }
    xtree(...free(2, 1.1, "in"));
    for (let i = 0; i < 2; i++) flowers(...free(2, 0.9, "in"));
    for (let k = 0; k < 3; k++) {
      let a = (k / 3) * Math.PI * 2 + 0.5;
      bench(cx + Math.sin(a) * 5.4, cz + Math.cos(a) * 5.4, a + Math.PI);
    }
    for (let i = 0; i < 3; i++) lamp(...free(2, 0.5));
    for (let i = 0; i < 6; i++) pine(...free(2, 1.7, "out"), 6 + random() * 2);
    snowman(...free(2, 0.7, "in"));
    spirit(lantern(23.7, -6, face(23.7, -6)));
  }

  // ── D 연못 골목(남동): 얼어붙은 연못, 집 셋, 랜턴 정령 셋 ──
  {
    let [px, pz] = [13, 13];
    p(g.disc, "#a9d4ea", px, 0.02, pz, 4.2, 0.03, 3.4);
    p(g.disc, "#cfe8f4", px - 1, 0.04, pz - 0.6, 1.6, 0.01, 0.9);
    for (let k = 0; k < 11; k++) {
      let a = (k / 11) * Math.PI * 2;
      p(g.gem, "#9396a9", px + Math.sin(a) * 4.6, 0.32, pz + Math.cos(a) * 3.8, 0.5, 0.55, 0.6, 0, a);
      p(g.low, "#f4f6fb", px + Math.sin(a) * 4.6, 0.55, pz + Math.cos(a) * 3.8, 0.5, 0.2, 0.55);
    }
    thing(px, pz, 4.9, 1, true, 4.5);
    house(homes, 30.5, 12, -Math.PI / 2, 1);
    house(homes, 12, 30.5, Math.PI, 0);
    house(homes, 29, 29, -Math.PI * 0.75, 2);
    for (let [x, z] of [[23.7, 6], [6, 23.7], [23.7, 16.5]]) spirit(lantern(x, z, face(x, z)));
    for (let i = 0; i < 2; i++) rock(...free(3, 0.9));
    bench(px - 5.8, pz + 4.4, -Math.PI * 0.8);
    bench(...free(3, 0.95, "in"), 0.8);
    for (let i = 0; i < 6; i++) pine(...free(3, 1.7, "out"), 6 + random() * 2.5);
    xtree(...free(3, 1.1, "in"));
    for (let i = 0; i < 2; i++) lamp(...free(3, 0.5));
    mailbox(...free(3, 0.5, "out"));
  }

  // ── 넓어진 바깥 마을(수업 길이 맞추기): 바깥 순환로를 따라 집터를 내고, 구역마다 마을다운 큰 건물을 둔다 ──
  // 소품 자리에서 본 좌표로 부품을 놓는다: u 오른쪽, v 앞(a 방향, 길 쪽). turn은 소품 안에서 더 돌리는 각, rz는 기울기.
  const local = (x, z, a, put = p) => (geo, c, u, y, v, sx = 1, sy = sx, sz = sx, turn = 0, rz = 0) =>
    put(geo, c, x + Math.cos(a) * u + Math.sin(a) * v, y, z - Math.sin(a) * u + Math.cos(a) * v, sx, sy, sz, 0, a + turn, rz);
  const frame = (x, z, a) => (u, v) => [x + Math.cos(a) * u + Math.sin(a) * v, z - Math.sin(a) * u + Math.cos(a) * v];
  const SNOW = "#f4f6fb",
    RINGS = "#e2c9a0",
    GLOW = "#ffe2a0",
    LIE = Math.PI / 2;
  const dot = new T.SphereGeometry(1, 8, 6), // 열매·전구처럼 작은 공
    taper = new T.CylinderGeometry(0.62, 1, 1, 10), // 위가 좁은 풍차 몸통
    octa = new T.CylinderGeometry(1, 1, 1, 8), // 여덟 모 마루
    rim = new T.TorusGeometry(1, 0.12, 6, 20).rotateX(Math.PI / 2); // 눕힌 고리(목도리)
  // 벽에 붙이는 창: 틀, 불빛, 창살, 창턱 눈. side면 옆벽(u 쪽을 본다)
  const windowAt = (x, z, a, u, y, v, w, h, side = 0) => {
    const q = local(x, z, a),
      ql = local(x, z, a, l),
      t = side ? LIE : 0,
      du = side ? side * 0.05 : 0,
      dv = side ? 0 : 0.05;
    q(g.box, "#7a4d32", u, y, v, w + 0.22, h + 0.22, 0.1, t);
    ql(g.box, GLOW, u + du, y, v + dv, w, h, 0.06, t);
    q(g.box, "#7a4d32", u + du * 1.6, y, v + dv * 1.6, 0.06, h, 0.05, t);
    q(g.box, SNOW, u + du * 2, y - h / 2 - 0.12, v + dv * 2, w + 0.3, 0.1, 0.24, t);
  };
  // 가게 간판(문 위): 빵, 꽃, 편지, 책, 찻잔, 사탕
  const SIGNS = {
    bread(q) {
      q(g.low, "#d9a05b", 0, 2.78, 1.86, 0.5, 0.24, 0.14);
      for (let k = -1; k <= 1; k++) q(g.box, "#b8743f", k * 0.22, 2.84, 1.97, 0.05, 0.3, 0.05, 0, 0.5);
    },
    flower(q) {
      q(g.box, "#4f8a52", 0, 2.55, 1.86, 0.06, 0.5, 0.05);
      for (let k = 0; k < 5; k++) q(dot, "#e77fa8", Math.sin(k * 1.257) * 0.2, 2.9 + Math.cos(k * 1.257) * 0.2, 1.88, 0.13, 0.13, 0.07);
      q(dot, "#e8b84a", 0, 2.9, 1.92, 0.1, 0.1, 0.07);
    },
    letter(q) {
      q(g.box, "#fbf2df", 0, 2.78, 1.86, 0.8, 0.5, 0.06);
      for (let s of [-1, 1]) q(g.box, "#c8463d", s * 0.19, 2.85, 1.9, 0.05, 0.5, 0.03, 0, s * 0.95);
      q(dot, "#c8463d", 0, 2.7, 1.91, 0.08, 0.08, 0.04);
    },
    book(q) {
      for (let s of [-1, 1]) {
        q(g.box, "#4f8fc9", s * 0.24, 2.78, 1.86, 0.5, 0.56, 0.06, 0, -s * 0.12);
        q(g.box, "#fbf2df", s * 0.23, 2.79, 1.9, 0.4, 0.46, 0.04, 0, -s * 0.12);
      }
      q(g.box, "#34407a", 0, 2.74, 1.9, 0.06, 0.6, 0.08);
    },
    cup(q) {
      q(g.pole, "#fbf2df", 0, 2.7, 1.9, 0.24, 0.34, 0.16);
      q(g.ring, "#fbf2df", 0.3, 2.7, 1.88, 0.12, 0.12, 0.4);
      q(g.pole, "#c8463d", 0, 2.84, 1.9, 0.25, 0.06, 0.17);
      for (let k = 0; k < 3; k++) q(dot, "#e9edf5", (k - 1) * 0.12, 3.04 + (k % 2) * 0.08, 1.9, 0.05);
    },
    candy(q) {
      q(g.pole, "#fbf2df", 0, 2.45, 1.86, 0.03, 0.5, 0.03);
      q(g.pole, "#d94a4a", 0, 2.88, 1.88, 0.3, 0.08, 0.3, LIE, LIE);
      q(g.pole, "#fbf2df", 0, 2.88, 1.93, 0.19, 0.04, 0.19, LIE, LIE);
      q(g.pole, "#d94a4a", 0, 2.88, 1.96, 0.09, 0.04, 0.09, LIE, LIE);
    },
  };
  // 가게: 기존 작은 가게 모양에 간판, 굴뚝, 줄무늬 차양을 더한다
  const store = (x, z, a, wall, roof, kind) => {
    const q = local(x, z, a);
    shop(x, z, a, wall, roof, () => {});
    SIGNS[kind](q);
    q(g.box, "#b8b2c6", 1.3, 4.6, -0.8, 0.6, 1.6, 0.6);
    q(g.box, SNOW, 1.3, 5.44, -0.8, 0.72, 0.12, 0.72);
    for (let k = 0; k < 5; k++) q(g.box, k % 2 ? "#fbf2df" : roof, -0.8 + k * 0.4, 2.28, 2.08, 0.4, 0.08, 0.7);
  };
  // 눈사람(마을 것보다 조금 공들인 것): 세 덩이, 당근 코, 목도리, 모자, 팔
  const snowfolk = (x, z, a, s = 1, scarf = "#d94a4a") => {
    const q = local(x, z, a);
    q(g.ball, SNOW, 0, 0.5 * s, 0, 0.58 * s);
    q(g.ball, SNOW, 0, 1.22 * s, 0, 0.42 * s);
    q(g.ball, SNOW, 0, 1.78 * s, 0, 0.3 * s);
    q(g.cone, "#e48a3c", 0, 1.78 * s, 0.4 * s, 0.05 * s, 0.28 * s, 0.05 * s, LIE, LIE);
    for (let t of [-1, 1]) q(dot, "#3b3434", t * 0.1 * s, 1.86 * s, 0.27 * s, 0.035 * s);
    for (let y of [1.1, 1.3]) q(dot, "#3b3434", 0, y * s, 0.41 * s, 0.04 * s);
    q(rim, scarf, 0, 1.52 * s, 0, 0.3 * s, s, 0.3 * s);
    q(g.box, scarf, 0.2 * s, 1.32 * s, 0.3 * s, 0.12 * s, 0.4 * s, 0.05 * s, 0, 0.15);
    q(g.pole, "#2b2b38", 0, 2.04 * s, 0, 0.3 * s, 0.04 * s, 0.3 * s);
    q(g.pole, "#2b2b38", 0, 2.2 * s, 0, 0.2 * s, 0.3 * s, 0.2 * s);
    for (let t of [-1, 1]) q(g.pole, "#6b4a36", t * 0.62 * s, 1.3 * s, 0, 0.025, 0.6 * s, 0.025, 0, -t);
    thing(x, z, 0.7 * s, 2.4 * s);
  };
  // 장작더미
  const woodpile = (x, z, a) => {
    const q = local(x, z, a);
    [[-0.4, 0.2], [0, 0.2], [0.4, 0.2], [-0.2, 0.55], [0.2, 0.55], [0, 0.9]].forEach(([u, y], k) => {
      q(g.pole, k % 2 ? "#8a5a3c" : "#9b6b48", u, y, 0, 0.2, 1.6, 0.2, LIE, LIE);
      for (let s of [-1, 1]) q(g.pole, RINGS, u, y, s * 0.81, 0.15, 0.03, 0.15, LIE, LIE);
    });
    for (let s of [-1, 1]) q(g.pole, "#7a5a43", s * 0.66, 0.35, 0, 0.05, 0.7, 0.05);
    q(g.low, SNOW, 0, 1.08, 0, 0.3, 0.1, 0.7);
    thing(x, z, 1, 1.2);
  };
  // 썰매
  const sled = (x, z, a, c = "#c8463d") => {
    const q = local(x, z, a);
    q(g.box, c, 0, 0.42, 0, 0.75, 0.22, 1.6);
    for (let s of [-1, 1]) {
      q(g.box, "#e8b84a", s * 0.33, 0.16, 0, 0.07, 0.07, 1.9);
      for (let v of [-0.5, 0.5]) q(g.box, "#e8b84a", s * 0.33, 0.27, v, 0.06, 0.2, 0.06);
    }
    q(g.low, SNOW, 0, 0.55, -0.2, 0.3, 0.06, 0.5);
    thing(x, z, 1, 0.8);
  };
  // 손수레: 바퀴 둘, 손잡이, 선물을 실었다
  const cart = (x, z, a) => {
    const q = local(x, z, a);
    q(g.box, "#a8774f", 0, 0.75, 0, 1.3, 0.12, 2);
    for (let s of [-1, 1]) {
      q(g.box, "#8a5f42", s * 0.62, 1, 0, 0.08, 0.4, 2);
      q(g.pole, "#7a5a43", s * 0.76, 0.48, -0.2, 0.48, 0.1, 0.48, 0, LIE);
      q(g.pole, "#3d4a5a", s * 0.83, 0.48, -0.2, 0.12, 0.06, 0.12, 0, LIE);
      q(g.box, "#8a5f42", s * 0.5, 0.86, 1.5, 0.07, 0.07, 1.1);
    }
    for (let v of [-0.98, 0.98]) q(g.box, "#8a5f42", 0, 1, v, 1.3, 0.4, 0.07);
    q(g.box, "#7a5a43", 0, 0.36, 1.05, 0.08, 0.72, 0.08);
    [["#d94a4a", -0.3, -0.5, 0.5], ["#4f8fc9", 0.3, -0.35, 0.42], ["#4f9a5e", 0, 0.35, 0.56], ["#e8b84a", 0.34, 0.55, 0.36]].forEach(([c, u, v, s]) => {
      q(g.box, c, u, 0.81 + s / 2, v, s, s, s);
      q(g.box, "#f1d27a", u, 0.81 + s / 2, v, s * 0.18, s * 1.02, s * 1.02);
    });
    thing(x, z, 1.35, 1.6);
  };
  // 우물
  const well = (x, z, a) => {
    const q = local(x, z, a);
    q(g.pole, "#b8b2c6", 0, 0.38, 0, 0.85, 0.76, 0.85);
    for (let k = 0; k < 8; k++) q(g.box, "#9c94a8", Math.sin(k * 0.785) * 0.8, 0.78, Math.cos(k * 0.785) * 0.8, 0.5, 0.12, 0.26, k * 0.785);
    q(g.pole, "#a9d4ea", 0, 0.775, 0, 0.62, 0.02, 0.62);
    for (let s of [-1, 1]) q(g.box, "#7a5a43", s * 0.78, 1.45, 0, 0.1, 1.5, 0.1);
    q(g.pole, "#8a5a3c", 0, 1.95, 0, 0.06, 1.7, 0.06, 0, LIE);
    q(g.pole, RINGS, 0, 1.52, 0, 0.012, 0.86, 0.012);
    q(g.pole, "#9b6b48", 0, 1.05, 0, 0.16, 0.26, 0.16);
    q(prism, "#c8463d", 0, 2.2, 0, 2.1, 0.6, 1.4);
    q(prism, SNOW, 0, 2.45, 0, 2.16, 0.38, 0.8);
    thing(x, z, 1.15, 2.9);
  };
  // 그네: A자 기둥 둘, 가로대, 줄에 매단 앉을깨 둘
  const swing = (x, z, a) => {
    const q = local(x, z, a);
    for (let s of [-1, 1]) for (let t of [-1, 1]) q(g.box, "#c8463d", s * 1.3, 1.1, 0, 0.09, 2.4, 0.09, LIE, t * 0.3);
    q(g.pole, "#c8463d", 0, 2.22, 0, 0.06, 2.8, 0.06, 0, LIE);
    [["#4f8fc9", -0.5], ["#e8b84a", 0.5]].forEach(([c, u]) => {
      for (let s of [-1, 1]) q(g.pole, "#5a4636", u + s * 0.2, 1.4, 0, 0.012, 1.6, 0.012);
      q(g.box, c, u, 0.6, 0, 0.5, 0.06, 0.24);
      q(g.low, SNOW, u, 0.65, 0, 0.2, 0.04, 0.1);
    });
    thing(x, z, 1.5, 2.4, false);
  };
  // 미끄럼틀: 사다리, 난간 달린 단, 기울어진 미끄럼판
  const slide = (x, z, a) => {
    const q = local(x, z, a);
    for (let u of [-0.4, 0.4]) for (let v of [-0.4, 0.4]) q(g.pole, "#4f8fc9", u, 0.8, v - 0.9, 0.05, 1.6, 0.05);
    q(g.box, "#e8b84a", 0, 1.62, -0.9, 1, 0.08, 1);
    for (let u of [-0.45, 0.45]) q(g.box, "#4f8fc9", u, 2, -0.9, 0.05, 0.05, 1);
    for (let u of [-0.45, 0.45]) q(g.pole, "#4f8fc9", u, 1.85, -1.38, 0.035, 0.5, 0.035);
    for (let k = 1; k < 5; k++) q(g.box, "#c8463d", 0, k * 0.32, -1.48, 0.7, 0.05, 0.06);
    q(g.box, "#d94a4a", 0, 0.92, 0.55, 0.06, 2.5, 0.7, LIE, 0.98);
    for (let u of [-0.37, 0.37]) q(g.box, "#e8b84a", u, 1.02, 0.55, 0.2, 2.5, 0.05, LIE, 0.98);
    q(g.low, SNOW, 0, 0.1, 1.9, 0.5, 0.1, 0.4);
    thing(x, z, 1.6, 2.2, true, 1);
  };
  // 시소
  const seesaw = (x, z, a) => {
    const q = local(x, z, a);
    q(prism, "#4f8a52", 0, 0, 0, 0.5, 0.55, 0.7);
    q(g.box, "#e8b84a", 0, 0.62, 0, 0.07, 3, 0.3, LIE, 1.38);
    for (let s of [-1, 1]) {
      q(g.pole, "#c8463d", 0, 0.62 + s * 0.4, s * 1.25, 0.03, 0.3, 0.03);
      q(g.box, "#c8463d", 0, 0.74 + s * 0.4, s * 1.25, 0.34, 0.03, 0.03);
    }
    thing(x, z, 1.5, 1.2, false);
  };
  // 풍차 방앗간: 위가 좁은 몸통, 둘레 마루, 지붕, 날개 넷
  const windmill = (x, z, a) => {
    const q = local(x, z, a);
    q(g.pole, "#b8b2c6", 0, 0.35, 0, 2.8, 0.7, 2.8);
    q(taper, "#f1d9b5", 0, 4.2, 0, 2.6, 7, 2.6);
    q(g.pole, "#a8774f", 0, 3.6, 0, 2.5, 0.14, 2.5);
    for (let k = 0; k < 12; k++) q(g.pole, "#8a5f42", Math.sin(k * 0.524) * 2.4, 4.05, Math.cos(k * 0.524) * 2.4, 0.04, 0.8, 0.04);
    q(g.ring, "#8a5f42", 0, 4.45, 0, 2.4, 2.4, 0.3, 0, 0);
    q(g.cone, "#a5503d", 0, 8.6, 0, 1.95, 1.9, 1.95);
    q(g.cone, SNOW, 0, 9.05, 0, 1.05, 1.05, 1.05);
    q(g.box, "#7a4d32", 0, 1.7, 2.5, 1, 2, 0.12);
    q(g.pole, "#7a4d32", 0, 2.7, 2.5, 0.5, 0.12, 0.5, LIE, LIE);
    windowAt(x, z, a, 0, 5.4, 1.98, 0.6, 0.7);
    windowAt(x, z, a, 2.24, 2.6, 0, 0.6, 0.7, 1);
    windowAt(x, z, a, -2.24, 2.6, 0, 0.6, 0.7, -1);
    q(g.pole, "#7a4d32", 0, 7.3, 1.9, 0.22, 1.1, 0.22, LIE, LIE);
    for (let k = 0; k < 4; k++) {
      let t = k * LIE + 0.5,
        su = -Math.sin(t),
        cy = Math.cos(t);
      q(g.box, "#7a5a43", su * 1.9, 7.3 + cy * 1.9, 2.5, 0.12, 3.5, 0.07, 0, t);
      q(g.box, "#fbf2df", su * 2.1 + cy * 0.45, 7.3 + cy * 2.1 - su * 0.45, 2.47, 0.8, 2.6, 0.04, 0, t);
      for (let j = 0; j < 4; j++) q(g.box, "#7a5a43", su * (1 + j * 0.72) + cy * 0.45, 7.3 + cy * (1 + j * 0.72) - su * 0.45, 2.52, 0.86, 0.05, 0.05, 0, t);
    }
    thing(x, z, 3.3, 10, true, 2.9);
  };
  // 종탑 회관: 본채와 앞쪽 종탑, 둥근 창, 종, 옆 창 셋씩
  const bellHall = (x, z, a) => {
    const q = local(x, z, a),
      ql = local(x, z, a, l);
    q(g.box, "#f1e6d2", 0, 2, -1.2, 5.2, 4, 6.6);
    q(g.box, "#b8b2c6", 0, 0.25, -1.2, 5.5, 0.5, 6.9);
    q(prism, "#3f5f8a", 0, 4, -1.2, 7.2, 2.4, 5.8, LIE);
    q(g.box, SNOW, 0, 6.36, -1.2, 0.5, 0.16, 7.3);
    q(g.box, "#e7d8bd", 0, 4.5, 2.9, 2.8, 9, 2.8);
    q(g.box, "#b08a62", 0, 9.1, 2.9, 3.1, 0.3, 3.1);
    for (let s of [-1, 1]) for (let t of [-1, 1]) q(g.box, "#e7d8bd", s * 1.1, 10, 2.9 + t * 1.1, 0.5, 1.6, 0.5);
    q(g.box, "#b08a62", 0, 10.9, 2.9, 3.1, 0.25, 3.1);
    q(pyramid, "#3f5f8a", 0, 12.4, 2.9, 2.3, 2.8, 2.3);
    q(pyramid, SNOW, 0, 13.25, 2.9, 0.95, 1.15, 0.95);
    q(dot, "#e8b84a", 0, 13.95, 2.9, 0.2);
    q(g.pole, "#d9a93a", 0, 10.15, 2.9, 0.45, 0.55, 0.45);
    q(g.cone, "#d9a93a", 0, 10.55, 2.9, 0.32, 0.4, 0.32);
    q(dot, "#7a4d32", 0, 9.82, 2.9, 0.12);
    q(g.box, "#7a4d32", 0, 1.2, 4.32, 1.3, 2.4, 0.1);
    q(g.pole, "#7a4d32", 0, 2.4, 4.32, 0.65, 0.1, 0.65, LIE, LIE);
    q(g.ring, "#4f8a52", 0, 1.9, 4.42, 0.32, 0.32, 0.5);
    q(dot, "#d94a4a", 0, 1.6, 4.46, 0.08);
    ql(g.pole, GLOW, 0, 6.3, 4.31, 0.55, 0.06, 0.55, LIE, LIE);
    q(g.ring, "#b08a62", 0, 6.3, 4.33, 0.6, 0.6, 0.4);
    q(g.box, "#c9b79c", 0, 0.15, 4.9, 2, 0.3, 1);
    for (let s of [-1, 1]) for (let v of [-3.2, -1.2, 0.8]) windowAt(x, z, a, s * 2.6, 2.4, v, 0.7, 1.5, s);
    thing(x, z, 5, 14, true, 4.6);
  };
  // 큰 헛간: 붉은 널벽, 흰 테두리, X자 큰 문, 건초 다락
  const barn = (x, z, a) => {
    const q = local(x, z, a);
    q(g.box, "#b8493b", 0, 2, 0, 6, 4, 5);
    for (let s of [-1, 1]) for (let t of [-1, 1]) q(g.box, "#fbf2df", s * 3, 2, t * 2.5, 0.16, 4, 0.16);
    q(prism, "#6b4a36", 0, 4, 0, 6.5, 2.2, 5.6);
    q(g.box, SNOW, 0, 6.16, 0, 6.6, 0.16, 0.5);
    for (let s of [-1, 1]) q(prism, "#b8493b", s * 3, 4, 0, 0.1, 1.95, 4.96);
    for (let s of [-1, 1]) {
      q(g.box, "#8a3a30", s * 0.76, 1.4, 2.53, 1.44, 2.8, 0.08);
      for (let t of [-1, 1]) q(g.box, "#fbf2df", s * 0.76, 1.4, 2.58, 0.1, 3.1, 0.04, 0, t * 0.48);
      q(g.box, "#fbf2df", s * 0.76, 2.82, 2.58, 1.5, 0.1, 0.04);
      q(g.box, "#fbf2df", s * 1.5, 1.4, 2.58, 0.1, 2.9, 0.04);
    }
    q(g.box, "#fbf2df", 0, 1.4, 2.58, 0.08, 2.9, 0.04);
    q(g.box, "#5a4636", 0, 4.4, 2.53, 1.1, 0.9, 0.08);
    q(g.box, "#e8c46a", 0, 4.25, 2.62, 0.9, 0.55, 0.2);
    q(g.box, "#7a5a43", 0, 5.2, 3, 0.1, 0.1, 1);
    for (let s of [-1, 1]) windowAt(x, z, a, s * 3.02, 2.2, 0, 0.8, 0.8, s);
    q(g.pole, "#3d4a5a", 0, 6.7, 0, 0.03, 1, 0.03);
    q(g.box, "#3d4a5a", 0, 7.1, 0, 0.6, 0.05, 0.03);
    q(g.cone, "#d9a93a", 0.2, 7.3, 0, 0.14, 0.3, 0.05);
    thing(x, z, 4.6, 7.4, true, 4.1);
  };
  // 음악당: 여덟 모 마루, 기둥 여덟, 난간, 고깔 지붕, 전구 줄
  const bandstand = (x, z, a) => {
    const q = local(x, z, a),
      ql = local(x, z, a, l);
    q(octa, "#c9b79c", 0, 0.3, 0, 2.9, 0.6, 2.9, Math.PI / 8);
    q(g.box, "#b8a888", 0, 0.15, 3, 1.6, 0.3, 0.9);
    for (let k = 0; k < 8; k++) {
      let b = k * 0.785 + 0.393,
        u = Math.sin(b) * 2.5,
        v = Math.cos(b) * 2.5;
      q(g.pole, "#f4f0e6", u, 2, v, 0.09, 2.8, 0.09);
      if (k !== 0 && k !== 7) {
        let b2 = b + 0.393;
        q(g.box, "#f4f0e6", Math.sin(b2) * 2.31, 1.15, Math.cos(b2) * 2.31, 1.9, 0.07, 0.07, b2);
        q(g.box, "#f4f0e6", Math.sin(b2) * 2.31, 0.85, Math.cos(b2) * 2.31, 1.9, 0.05, 0.05, b2);
      }
      ql(dot, ["#ffd27a", "#ff9a8a", "#a8e0ff"][k % 3], Math.sin(b + 0.393) * 2.45, 3.2, Math.cos(b + 0.393) * 2.45, 0.1, 0.13, 0.1);
    }
    q(g.pole, "#b08a62", 0, 3.45, 0, 2.85, 0.14, 2.85);
    q(g.cone, "#c8463d", 0, 4.35, 0, 3.15, 1.7, 3.15);
    q(g.cone, SNOW, 0, 4.82, 0, 1.6, 0.9, 1.6);
    q(dot, "#e8b84a", 0, 5.4, 0, 0.18);
    q(g.pole, "#e8b84a", 0, 5.25, 0, 0.03, 0.3, 0.03);
    thing(x, z, 3.2, 5.6, true, 2.9);
  };

  // 집터(길가 10m, 길에서 뒤 담까지 18m). 앞뜰에 우체통과 장식, 뒤뜰에 소나무. k로 집집마다 조금씩 다르게.
  // 뒤뜰에 한 그루씩만 남겨 짧아진 골목에도 통로를 둔다.
  const yardPine = (f, k) => pine(...f(k % 2 ? 2.5 : -2.5, -5.6), 6.2 + (k % 5) * .45);
  let homeNo = 0;
  const houseLot = (x, z, a, k) => {
    const f = frame(x, z, a);
    house(homes, ...f(0, -0.6), a, homeNo++, 0.85);
    mailbox(...f(-2.9, 4.5));
    if (k % 3 === 0) xtree(...f(2.6, 4));
    else if (k % 3 === 1) snowfolk(...f(2.8, 4.2), a + 0.3, 0.9, ["#d94a4a", "#4f8fc9", "#4f9a5e"][k % 3]);
    else flowers(...f(2.8, 4.3));
    if (k % 2) lamp(...f(-5, 5.4));
    fence(...f(5, -1.5), ...f(5, 3.6));
    if (k % 4 === 2) {
      woodpile(...f(2.7, -5.4), a + LIE);
      pine(...f(-2.5, -5.6), 6.8);
    } else yardPine(f, k);
  };
  const shopLot = (x, z, a, k, wall, roof, kind) => {
    const f = frame(x, z, a);
    store(...f(0, -0.4), a, wall, roof, kind);
    barrel(...f(-3.3, 3));
    if (k % 2) giftPile(...f(3.5, 3.5));
    else bench(...f(3.4, 3.6), a + Math.PI);
    if (k % 2 === 0) lamp(...f(-5, 5.4));
    yardPine(f, k);
  };
  // 구역마다 길가 여덟 터(옆길 넷, 앞길 넷)와 모퉁이 하나. LOTS의 글자: h 집, s 가게, 그 밖은 큰 건물
  const WALLS = ["#f1d9b5", "#cfe0ef", "#e7d8bd", "#f3d6d0", "#dfe8cf"],
    ROOFS = ["#c8463d", "#3f5f8a", "#4f8a52", "#b8743f", "#9b7fc4"];
  VILLAGE.lots.forEach((row, i) => {
    const [sx, sz] = QUAD[i];
    row.forEach((kind, k) => {
      const t = 9 + (k % 4) * 10,
        sideX = k < 4,
        x = sideX ? sx * 49.2 : sx * t,
        z = sideX ? sz * t : sz * 49.2,
        a = sideX ? (-sx * Math.PI) / 2 : sz > 0 ? Math.PI : 0,
        n = i * 8 + k;
      if (kind === "h") houseLot(x, z, a, n);
      else if (kind in SIGNS) shopLot(x, z, a, n, WALLS[n % 5], ROOFS[(n + 2) % 5], kind);
      else {
        const f = frame(x, z, a);
        if (kind === "windmill") windmill(...f(0, -0.6), a);
        else if (kind === "bellHall") bellHall(...f(0, -1.2), a);
        else barn(...f(0, -0.6), a);
        lamp(...f(-5, 5.4));
      }
    });
    // 모퉁이 쉼터
    const a = Math.atan2(-sx, -sz),
      f = frame(sx * 45.9, sz * 45.9, a);
    if (i === 0) {
      // 장터 모퉁이: 우물, 손수레, 가판대 둘
      well(...f(0, 0), a);
      cart(...f(-3.6, 1.6), a + 0.6);
      stall(...f(4.4, 3.4), a - 0.5, "#e8a13a");
      stall(...f(-4.6, -3.4), a + 0.9, "#4f8a52");
      barrel(...f(2.4, -2.6));
      giftPile(...f(0.4, 3.6));
    } else if (i === 1) {
      // 놀이터
      swing(...f(0, -1.6), a);
      slide(...f(-3.8, 1.6), a + 0.5);
      seesaw(...f(3.6, 1.8), a - 0.6);
      snowfolk(...f(0.4, 3.2), a, 1, "#4f8fc9");
      snowfolk(...f(1.5, 3.6), a - 0.3, 0.7, "#e8b84a");
      bench(...f(-0.6, -4.6), a);
    } else if (i === 2) {
      // 음악당 뜰
      bandstand(...f(0, 0), a);
      bench(...f(-4.6, 2.6), a + Math.PI - 0.5);
      bench(...f(4.6, 2.6), a + Math.PI + 0.5);
      lamp(...f(-3.4, 5.2));
      lamp(...f(3.4, 5.2));
      xtree(...f(0, -4.6));
    } else {
      // 눈사람 가족과 썰매
      snowfolk(...f(0, 0), a, 1.25, "#d94a4a");
      snowfolk(...f(-1.7, 0.6), a + 0.2, 1, "#4f9a5e");
      snowfolk(...f(1.5, 0.7), a - 0.2, 0.8, "#4f8fc9");
      snowfolk(...f(0.5, 1.8), a, 0.55, "#e8b84a");
      sled(...f(-3.8, 2.6), a + 0.7);
      sled(...f(3.8, 2.4), a - 0.8, "#4f8fc9");
      xtree(...f(-3.4, -2.8));
      xtree(...f(3.4, -2.8));
      bench(...f(0, 4.6), a + Math.PI);
    }
  });
  dot.dispose();
  taper.dispose();
  octa.dispose();
  rim.dispose();

  // ── 가까운 배경 세 겹: 마을 둘레 너머 지붕과 숲(30·60·90%) ──
  let n = 0;
  for (let [layer, r0, r1, step] of [[0, 73, 74, 5.2], [1, 75, 76, 4.8], [2, 76.5, 77.1, 4.4]])
    for (let k = 0, count = Math.round((Math.PI * 2 * r0) / step); k < count; k++) {
      let a = ((k + random() * 0.5) / count) * Math.PI * 2,
        r = r0 + random() * (r1 - r0),
        x = r * Math.sin(a),
        z = r * Math.cos(a);
      // 모퉁이 뜰(장터·놀이터·음악당) 바로 뒤는 지붕 대신 숲으로 둘러 가까운 소품이 돋보이게 한다
      if (layer < 2 && k % 3 !== 2 && Math.abs(Math.sin(2 * a)) < 0.86) {
        // 담 너머 지붕: 벽과 박공지붕
        let w = 3 + random() * 1.4,
          h = 3 + random() * 1.5 + layer;
        bp(g.box, ["#e7d8bd", "#cfe0ef", "#f1d9b5"][n % 3], x, h / 2, z, w, h, w * 0.8, 0, a);
        bp(prism, ["#c8463d", "#3f5f8a", "#4f8a52", "#b8743f"][n % 4], x, h, z, w * 1.1, 1.4, w * 0.9, 0, a + Math.PI / 2);
        backdrop[layer].push([x, z, w * 0.62, h + 1.6]);
      } else {
        let h = 5.1 + random() * 1.2;
        paperPine(bp, x, z, h, n);
        backdrop[layer].push([x, z, h * 0.35, h]);
      }
      n++;
    }
  // ── 먼 배경: 산 능선(격자 밖), 북쪽 멀리 검은 구름에 덮인 왕궁(3장 예고) ──
  paperRidges(bp, random, 1.46);
  if (!night) {
    let [wx, wz] = [0, -100];
    for (let [dx, w, h] of [[0, 10, 40], [-10, 6, 31], [10, 6, 31], [-18, 5, 23], [18, 5, 23]]) {
      p(g.box, "#4a4458", wx + dx, h / 2, wz, w, h, w);
      p(g.cone, "#3b3550", wx + dx, h + w * 0.7, wz, w * 0.75, w * 1.4, w * 0.75);
    }
    for (let k = 0; k < 14; k++) p(g.low, k % 2 ? "#2d2838" : "#3f3a4e", wx + (k - 6.5) * 4.6, 44 + Math.sin(k * 1.7) * 5, wz + Math.cos(k * 2.3) * 4, 7 + (k % 3) * 2, 3.8, 5);
  }
  if (!night) noonSky(scene);

  scene.add(mergeMesh(solid, material({ VILLAGE_SQUARE: 1 })), new T.Mesh(merge(far), material({ BACKDROP: 1 })));
  if (glowing.length) scene.add(new T.Mesh(merge(glowing), material({ LIGHT: 1 })));
  return {
    obstacles,
    spawn,
    face: FACE,
    inside,
    spirits,
    holes: HOLES, // 잉크 맨홀(몬스터가 나오는 곳, paintgame이 몬스터를 띄운다)
    // 한낮 빛(아트 5장): 따뜻한 흰빛, 하늘색 그림자
    light: { shadow: "#a9c4e6", lamp: "#fff6e4" },
    stage: {
      label: "마을의 색",
      strip: 2,
      title: L("C2-제목", "제2장 · 시간이 멈춘 마을"),
      goal: L("C2-목표", "마을의 색을 되찾아요"),
      zones: ZONES,
      view: { pos: [0, 96, 99], target: [0, 0, 0] },
      min: [-80, -1, -80],
      cells: [320, 32, 320],
      ...(night ? { things, backdrop } : paintTargets(things, backdrop, spirits)),
      spot,
    },
  };
}

