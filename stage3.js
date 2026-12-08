import * as T from "three";
import { part, merge, mergeMesh, material, shape as g, rng, uni } from "./art.js";
import { paperPine, paperRidges } from "./popup.js";
import { castleGate } from "./landmarks.js";
import { lantern, cookie, giftBox } from "./spirits.js";
import { HALF, PLAZA, ZONES, QUAD, HOLES, SEALS, SPRINGS, BOSS, FACE, DROP_RATE, spawn, inside, spot, zoneAt } from "./stage3map.js";
import { BOSS_Y } from "./bossfight.js";
import { bossArt } from "./bossart.js";
import { L } from "./lines.js"; // 게임 속 글은 대사.md에서 읽는다

const COLORS = ["#d2524a", "#f0c24e", "#4c86c8", "#5aa06a"],
  STONE = "#9183a8", TRIM = "#e2caa9", GOLD = "#d9a93a", ROOF = "#2f3d73";

const SNOW = "#e8e5ef";

// 해 질 녘 하늘. 지평선 물결이 닿기 전에는 연필빛이다.
function sunsetSky(scene) {
  const clearSky = { value: 0 };
  const sky = new T.Mesh(new T.SphereGeometry(210, 48, 24), new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { ...uni, clearSky },
    vertexShader: `varying vec3 q;void main(){q=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 q;uniform float farFill,clearSky;
void main(){
  vec3 d=normalize(q); float h=smoothstep(-.04,.62,d.y);
  vec3 c=mix(vec3(.887,.371,.147),vec3(.585,.258,.480),smoothstep(0.,.54,h));
  c=mix(c,vec3(.147,.105,.323),smoothstep(.22,1.,h));
  float sun=dot(d,normalize(vec3(-.53,.16,-.83)));
  c=mix(c,vec3(1.,.66,.36),.48*smoothstep(.95,1.,sun)+.52*smoothstep(.9985,.999,sun));
  float bands=sin(d.y*83.+sin(d.x*8.)*1.8+sin(d.z*5.));
  c=mix(c,vec3(.68,.31,.45),.14*smoothstep(.5,.95,bands)*sin(h*3.14159));
  float bank=sin(d.x*12.+d.z*6.)*.052+sin(d.x*26.)*.019 + sin(d.z*19.)*.013;
  float cloud=smoothstep(.018,.125,d.y+bank)* (1.-smoothstep(.17,.42,d.y-bank));
  c=mix(c,vec3(.071,.045,.108),cloud*.88*(1.-clearSky));
  vec2 skyUV=vec2(atan(d.x,d.z)*36.,d.y*45.);
  vec2 id=floor(skyUV);
  float seed=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5453);
  vec2 star=abs(fract(skyUV)-vec2(.25+.5*seed,.72-.44*seed));
  float light=1.-smoothstep(.016,.067,length(star));
  c=mix(c,vec3(1.,.93,.72),light*step(.82,seed)*smoothstep(.08,.22,d.y)*clearSky);
  c=mix(mix(vec3(.91,.90,.91),vec3(.74,.74,.79),h),c,farFill);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`,
  }));
  sky.renderOrder = -5;
  scene.add(sky);
  return clearSky;
}

// 봉인석·보호막·보스는 표면 격자에서 제외한다.
function palaceDevices(scene, sky, courtColor) {
  const root = new T.Group(), boss = new T.Group(), body = [],
    p = (...a) => part(body, ...a);
  scene.add(root);
  root.add(boss);
  p(g.ball, "#31243f", 0, 0, 0, 2.3, 1.65, 1.63);
  for (let [x, y, z, r] of [[-1.9,.15,0,1.1], [1.85,.2,0,1.15], [-1.15,.95,0,1.2], [.35,1.02,-.1,1.35], [1.17,.9,.1,.92], [0,-.75,.1,1.45]])
    p(g.ball, "#3c2c50", x, y, z, r, r * .89, r);
  for (let s of [-1, 1]) {
    p(g.ball, "#4a365e", s * 2.42, -.52, .91, .8, .49, .57, 0, 0, s * .38);
    p(g.ball, "#ffe6bc", s * .62, .35, 1.6, .37, .43, .19);
    p(g.ball, "#2b203e", s * .53, .29, 1.76, .15, .23, .09);
    p(g.box, "#271d33", s * .62, .78, 1.7, .85, .2, .23, 0, 0, s * .29);
  }
  p(g.ball, "#231a32", 0, -.5, 1.6, .42, .17, .16);
  p(g.pole, GOLD, .22, 2.23, 0, .61, .34, .61, 0, 0, -.12);
  for (let k = 0; k < 5; k++) {
    let a = k * Math.PI * 2 / 5;
    p(g.cone, GOLD, .22 + Math.sin(a) * .45, 2.5 + Math.sin(a) * -.08, Math.cos(a) * .44, .18, .46, .18);
  }
  const art = bossArt(root, boss, merge(body), sky);
  const shells = SEALS.map((_, i) => {
    const shell = new T.Mesh(
      new T.SphereGeometry(3.75, 12, 20, i * Math.PI / 2 + .016, Math.PI / 2 - .032),
      new T.MeshBasicMaterial({ color: i % 2 ? "#4b355f" : "#655179", transparent: true, opacity: .39, side: T.DoubleSide, depthWrite: false }),
    );
    boss.add(shell);
    return shell;
  });
  const seals = SEALS.map(([x, z], i) => {
    const mesh = (geo, color, py, sx, sy, sz) => {
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color }));
      m.scale.set(sx, sy, sz);
      m.position.set(x, py, z);
      root.add(m);
      return m;
    };
    mesh(g.disc, "#615870", .22, 1.03, .44, 1.03);
    mesh(g.pole, "#93869e", .73, .58, .7, .58);
    const gem = mesh(g.gem, "#7e7589", 1.44, .63, .86, .63),
      beam = new T.Mesh(g.pole, new T.MeshBasicMaterial({ color: COLORS[i], transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    const start = gem.position.clone(), end = new T.Vector3(BOSS[0], BOSS[2], BOSS[1]), dir = end.clone().sub(start);
    beam.position.copy(start).lerp(end, .5);
    beam.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize());
    beam.scale.set(.15, dir.length(), .15);
    beam.visible = false;
    root.add(beam);
    return { gem, beam, lit: false, age: Infinity };
  });
  // 물빛과 물방울의 개별 움직임을 유지하며 샘을 세 번만 그린다.
  const stamp = new T.Object3D();
  const springMesh = (geo, color) => {
    const mesh = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ color }), SPRINGS.length);
    mesh.frustumCulled = false;
    root.add(mesh);
    return mesh;
  };
  const bases = springMesh(g.disc, "#716184"), water = springMesh(g.disc, "#ffffff"), drops = springMesh(g.gem, "#b4eef2");
  const fullWater = new T.Color("#8fd5e2"), restingWater = new T.Color("#666684");
  const springPart = (mesh, i, x, y, z, sx, sy, yaw = 0) => {
    stamp.position.set(x, y, z);
    stamp.rotation.y = yaw;
    stamp.scale.set(sx, sy, sx);
    stamp.updateMatrix();
    mesh.setMatrixAt(i, stamp.matrix);
  };
  SPRINGS.forEach(([x, z], i) => {
    springPart(bases, i, x, .22, z, 1.13, .44);
    springPart(water, i, x, .46, z, .92, .12);
    springPart(drops, i, x, 1.07, z, .25, .44);
    water.setColorAt(i, fullWater);
  });
  const ready = SPRINGS.map(() => 0);
  let time = 0, support = null; // support: 보스전에 봉인석마다 빛줄기로 돕는지(없으면 null)
  const grey = new T.Color("#7e7589"), inked = new T.Color("#3a3046"), aimAt = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  function descend(t) {
    const u = T.MathUtils.smoothstep(t, 1.15, 4.65);
    boss.position.set(BOSS[0], T.MathUtils.lerp(BOSS[2], BOSS_Y, u) + Math.sin(u * Math.PI) * 1.9, T.MathUtils.lerp(BOSS[1], 0, u));
  }
  descend(0);
  return {
    root,
    bossState: art.state,
    rain: art.rain,
    purify(t) {
      art.purify(t);
      const u = T.MathUtils.clamp((t - 2.1) / 3, 0, 1);
      courtColor.value = (Math.hypot(HALF, HALF) + 2) * (1 - (1 - u) ** 3);
    },
    seal(i, lit, animate = false) {
      const s = seals[i];
      if (lit === s.lit) return;
      s.lit = lit;
      s.gem.material.color.set(lit ? COLORS[i] : "#7e7589");
      s.age = lit && animate ? 0 : Infinity;
      shells[i].visible = !lit || animate;
    },
    // 1단계: 아직 안 켜진 봉인석은 구역 진행(0~1)만큼 제 색으로 물든다
    charge(list) {
      seals.forEach((s, i) => !s.lit && s.gem.material.color.copy(grey).lerp(new T.Color(COLORS[i]), list[i] * .75));
    },
    support(list) {
      support = list;
      seals.forEach((s, i) => s.lit && s.gem.material.color.set(list && !list[i] ? inked : COLORS[i]));
    },
    descend,
    update(dt) {
      time += dt;
      art.update(dt);
      seals.forEach(({ gem, beam, lit }, i) => {
        let age = (seals[i].age += dt), shell = shells[i];
        const firing = lit && age < 1, helping = !firing && !!support?.[i];
        beam.visible = firing || helping;
        beam.material.opacity = firing ? .82 * Math.sin(Math.PI * age) : helping ? .38 + .22 * Math.sin(time * 5 + i * 1.7) : 0;
        if (helping) {
          // 내려온 보스를 따라 빛줄기를 다시 겨눈다
          aimAt.copy(boss.position).sub(gem.position);
          beam.position.copy(gem.position).addScaledVector(aimAt, .5);
          beam.quaternion.setFromUnitVectors(up, aimAt.clone().normalize());
          beam.scale.set(.1, aimAt.length(), .1);
        }
        shell.visible = !lit || firing;
        let crack = firing ? T.MathUtils.smoothstep(age, .25, 1) : 0;
        shell.scale.setScalar(1 + crack * .24);
        shell.material.opacity = .39 * (1 - crack);
        if (lit) gem.rotation.y += dt * 1.3;
        gem.position.y = 1.44 + (lit ? .12 * Math.sin(time * 3 + i) : 0);
      });
      SPRINGS.forEach(([x, z], i) => {
        const active = time >= ready[i];
        springPart(drops, i, x, active ? 1.07 + .14 * Math.sin(time * 3 + i) : -2, z, .25, .44, time);
        water.setColorAt(i, active ? fullWater : restingWater);
      });
      drops.instanceMatrix.needsUpdate = true;
      water.instanceColor.needsUpdate = true;
    },
    // 화면에 남은 쉬는 시간으로 표시한다(서버와 브라우저의 시계가 달라도 된다).
    rest(i, ms) {
      ready[i] = time + Math.max(0, ms) / 1000;
    },
  };
}

// 십자 큰길과 모임 터를 비워 두고, 구역마다 다른 정원을 꾸민다.
export function buildPalace(scene) {
  const parts = [], lights = [], things = [], obstacles = [], spirits = [], backdrop = [[], [], []],
    p = (...a) => part(parts, ...a), far = [], bp = (...a) => part(far, ...a), l = (...a) => part(lights, ...a), random = rng(3107);
  const thing = (x, z, r, h, reach = r) => {
    things.push([x, z, reach, h, zoneAt(x, z)]);
    obstacles.push([x, z, r, h]);
  };
  const pot = (x, z, c, tall) => {
    p(g.pole, STONE, x, .29, z, .78, .58, .78);
    p(g.pole, TRIM, x, .62, z, .86, .18, .86);
    p(g.low, "#446858", x, .92, z, .86, .51, .86);
    if (tall) {
      p(g.pole, "#77576c", x, 1.31, z, .13, 1.75, .13);
      for (let j = 0; j < 3; j++) p(g.ball, j % 2 ? "#567a55" : "#4c715e", x, 1.73 + .52 * j, z, .85 - .16 * j, .57, .85 - .16 * j);
    } else for (let j = 0; j < 6; j++)
      p(g.low, c, x + Math.sin(j) * .65, 1.2 + (j % 2) * .19, z + Math.cos(j) * .65, .17);
    thing(x, z, 1, tall ? 3.4 : 1.6);
  };
  const fountain = (x, z, c, s = 1) => {
    p(g.disc, STONE, x, .25 * s, z, 1.48 * s, .5 * s, 1.48 * s);
    p(g.ring, TRIM, x, .5 * s, z, 1.32 * s, 1.32 * s, .7 * s, Math.PI / 2);
    p(g.disc, "#71acc6", x, .51 * s, z, 1.24 * s, .13 * s, 1.24 * s);
    p(g.pole, c, x, 1.13 * s, z, .25 * s, 1.27 * s, .25 * s);
    p(g.disc, TRIM, x, 1.73 * s, z, .64 * s, .22 * s, .64 * s);
    p(g.ball, "#96d5e1", x, 2.01 * s, z, .42 * s, .38 * s, .42 * s);
    thing(x, z, 1.54 * s, 2.45 * s);
  };
  const flag = (x, z, c, h) => {
    p(g.disc, STONE, x, .25, z, .61, .5, .61);
    p(g.pole, GOLD, x, h / 2, z, .095, h, .095);
    p(g.ball, GOLD, x, h, z, .2);
    p(g.box, c, x, h - .77, z, 1.48, 1.34, .11, 0, x < 0 ? -.25 : .25);
    p(g.gem, TRIM, x, h - .77, z + .09, .27, .37, .09);
    thing(x, z, .84, h + .22);
  };
  const statue = (x, z, c, bird) => {
    p(g.box, STONE, x, .44, z, 1.61, .88, 1.6);
    p(g.box, TRIM, x, .92, z, 1.73, .19, 1.71);
    p(g.ball, c, x, 1.6, z, .67, .69, .6);
    p(g.ball, TRIM, x, 2.32, z + .22, .37);
    for (let s of [-1, 1])
      p(bird ? g.low : g.ball, c, x + s * .58, 1.88, z, .28, .6, .32, 0, 0, -s * .6);
    p(bird ? g.cone : g.gem, GOLD, x, bird ? 2.3 : 2.68, z + (bird ? .56 : .14), .22, .3, .22, bird ? Math.PI / 2 : 0);
    thing(x, z, 1.25, 2.88);
  };

  const courtMid = (HALF - 40) / 2, courtDepth = HALF + 40;
  p(g.box, "#d8c8ba", 0, -.13, 0, 292, .24, 292);
  p(g.box, "#d9c8b3", 0, .002, courtMid, 9, .02, courtDepth);
  p(g.box, "#d9c8b3", 0, .004, 0, HALF * 2, .02, 8);
  p(g.disc, TRIM, 0, .012, 0, PLAZA, .024, PLAZA);
  for (let r of [10.55, 8.6, 3.6]) p(g.ring, r === 3.6 ? GOLD : STONE, 0, .032, 0, r, r, .09, Math.PI / 2);
  for (let [sx, sz] of QUAD) {
    p(g.box, sz < 0 ? "#8e8db4" : "#8fa392", sx * 22.4, .003, sz * 17.9, 28.8, .019, 26.2);
    p(g.box, TRIM, sx * 22.4, .014, sz * 30.9, 29.4, .023, .43);
    p(g.box, TRIM, sx * 7.8, .015, sz * 17.9, .43, .023, 26.4);
  }
  for (let [x, z] of HOLES) {
    p(g.disc, "#464353", x, .025, z, .85, .05, .85);
    p(g.ring, "#2d2838", x, .061, z, .77, .77, .1, Math.PI / 2);
  }

  const spirit = (make, x, z, tx, tz) => {
    const s = make(x, z, Math.atan2(tx - x, tz - z));
    scene.add(s.root);
    spirits.push(s);
    thing(x, z, s.r, s.h, s.reach ?? s.r);
  };
  const oval = (x, z, rx, rz, a) => [x + Math.sin(a) * rx, z - Math.cos(a) * rz];
  const halo = new T.RingGeometry(.8, 1, 64);
  const paving = (c, x, z, rx, rz) => p(halo, c, x, .038, z, rx, rz, 1, -Math.PI / 2);

  // 왕실 정원. 화단을 두른 길에서 바깥쪽 산책로가 휘어 나간다.
  p(g.disc, "#668477", -22, .018, 18, 7.8, .024, 6.6);
  paving("#d7b688", -22, 18, 10.9, 9.6);
  paving("#a77f81", -22, 18, 6.3, 5.25);
  for (let k = 0; k < 12; k++) {
    const [x, z] = oval(-22, 18, 10, 8.7, (k + .3) * Math.PI / 6);
    pot(x, z, k % 2 ? COLORS[0] : "#e6a1b5", k % 3 === 0);
  }
  const walk = new T.Shape();
  // 두 타원 사이를 좁게 잘라 휘어진 산책로를 만든다.
  for (let [rx, rz, from, to] of [[15.7, 16.2, 1, -1.03], [13.9, 14.2, -1.03, 1]]) {
    for (let k = 0; k <= 32; k++) {
      const a = T.MathUtils.lerp(from, to, k / 32);
      const arc = [-Math.cos(a) * rx, -Math.sin(a) * rz];
      if (rx === 15.7 && k === 0) walk.moveTo(...arc);
      else walk.lineTo(...arc);
    }
  }
  p(new T.ShapeGeometry(walk), "#d7b688", -22, .038, 18, 1, 1, 1, -Math.PI / 2);
  for (let k = 0; k < 8; k++) {
    const a = -.96 + .264 * k;
    pot(-22 - Math.cos(a) * 15.2, 18 + Math.sin(a) * 15.5, COLORS[0], k % 2 === 0);
  }
  spirit(lantern, -26.5, 5.5, -26, 10);
  spirit(lantern, -12, 28.8, -15, 24);

  // 분수 정원. 큰 물그릇 둘레로 작은 분수와 화분이 번갈아 선다.
  p(g.disc, "#a9b0bd", -23, .018, -18, 11.9, .024, 11.5);
  paving("#d6c2a1", -23, -18, 11.9, 11.5);
  paving("#7898ad", -23, -18, 6.8, 6.8);
  fountain(-23, -18, COLORS[1], 2.25);
  for (let k = 0; k < 14; k++) {
    const [x, z] = oval(-23, -18, 10.5, 10.2, (k + .45) * Math.PI / 7);
    if (k % 2) pot(x, z, COLORS[1], false);
    else fountain(x, z, COLORS[1], .92);
  }
  for (let [x, z] of [[-37, -12], [-37, -21], [-35.8, -28], [-31.7, -6.1], [-12.5, -8]])
    pot(x, z, COLORS[1], true);
  spirit(cookie, -23, -12, -23, -8);
  spirit(cookie, -29, -18, -32, -18);

  // 깃발 계단. 판과 디딤선만 얇게 얹어 계단처럼 보이게 한다.
  const terraces = [
    [-10.4, 27, "#c4b8cc", [11.5, 15.4, 24, 30.7, 35]],
    [-17.5, 24, "#a49bbb", [12, 16.3, 20.6, 26.8, 30.8, 34.6]],
    [-24.6, 20, "#857d9e", [14.7, 18.4, 22.1, 25.8, 29.5, 33.2]],
  ];
  terraces.forEach(([z, width, c, flags], k) => {
    p(g.box, c, 23.8, .026, z, width, .022, 7.1);
    p(g.box, TRIM, 23.8, .041, z + 3.33, width, .016, .44);
    for (let x of flags) flag(x, z + 2.24, k % 2 ? "#536ca5" : COLORS[2], 3.6 + k * .28 + random() * .24);
  });
  for (let [x, z] of [[9, -11.3], [37, -18.5], [35.6, -26]])
    pot(x, z, COLORS[2], true);
  spirit(lantern, 22.1, -11.2, 22.1, -6);
  spirit(lantern, 24, -26, 24, -23);

  // 조각상 뜰. 나무가 섞인 짧은 길이 둥근 석재 뜰로 이어진다.
  p(g.box, "#d4bdad", 24, .019, 11.4, 14.9, .025, 11.9);
  p(g.disc, "#bdadbd", 24, .023, 22.5, 9.4, .025, 9.4);
  paving("#e2caa9", 24, 22.5, 9.4, 9.4);
  paving("#ab899d", 24, 22.5, 5.5, 5.5);
  for (let k = 0; k < 11; k++) {
    const a = (k + .5) * 2 * Math.PI / 11;
    const [x, z] = oval(24, 21.52, 8.55, 7.65, a);
    if ([1, 2, 4, 6, 8].includes(k)) pot(x, z, COLORS[3], false);
    else statue(x, z, k % 2 ? TRIM : COLORS[3], k % 2 === 0);
  }
  for (let x of [16.1, 31.9]) {
    statue(x, 5.9, TRIM, true);
    pot(x, 10.3, COLORS[3], true);
    statue(x < 24 ? 13.6 : 34.1, 14.2, COLORS[3], false);
  }
  for (let [x, z] of [[9.4, 16], [37, 18], [36, 26]])
    pot(x, z, COLORS[3], true);
  spirit(giftBox, 24, 8, 24, 5);
  spirit(giftBox, 24, 24, 24, 16);

  const devices = [...SEALS.map(([x, z]) => [x, z, 1.02, 2.3]), ...SPRINGS.map(([x, z]) => [x, z, 1.1, 1.5])];

  // ── 넓어진 바깥 정원: 성벽 안쪽 띠를 왕궁에 있을 법한 것들로 꾸민다 ──
  const LIE = Math.PI / 2, WHITE = "#f1ece2", LEAF = "#446858", LEAF2 = "#567a55", IRON = "#40375e", GLOW = "#ffc575",
    WOOD = "#7c555c", GLASS = "#a9d3dc", DARK = "#2b2638", ROSE = "#e6a1b5", STEEL = "#b9bfd0";
  const dot = new T.SphereGeometry(1, 8, 6), // 열매·단추처럼 작은 공
    octa = new T.CylinderGeometry(1, 1, 1, 8), // 여덟 모 받침
    dome = new T.SphereGeometry(1, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2), // 정자 지붕
    spire = new T.CylinderGeometry(0.55, 1, 1, 4), // 위가 좁은 네모 기둥
    pyr = new T.ConeGeometry(1, 1, 4), // 네모뿔 지붕
    wheel = new T.TorusGeometry(1, 0.09, 6, 16); // 마차 바퀴
  // 물체마다 제 방향(a)으로 돌려 놓는다. u는 오른쪽, v는 앞.
  const local = (x, z, a, put = p) => (geo, c, u, y, v, sx = 1, sy = sx, sz = sx, turn = 0, rz = 0) =>
    put(geo, c, x + Math.cos(a) * u + Math.sin(a) * v, y, z - Math.sin(a) * u + Math.cos(a) * v, sx, sy, sz, 0, a + turn, rz);
  const frame = (x, z, a) => (u, v) => [x + Math.cos(a) * u + Math.sin(a) * v, z - Math.sin(a) * u + Math.cos(a) * v];

  // 성벽을 따라 선 전나무
  let firs = 0;
  const fir = (x, z, h) => (paperPine(p, x, z, h, firs++), thing(x, z, 1, h, h * .25)); // 칠할 범위는 키에 맞춘다(2장 소나무와 같은 비율)
  // 돌 화분에 심은 사이프러스(가로수)
  const cypress = (x, z, h = 5.4) => {
    p(octa, STONE, x, .2, z, .9, .4, .9, 0, .39);
    p(octa, TRIM, x, .45, z, .98, .1, .98, 0, .39);
    p(g.pole, "#77576c", x, .95, z, .14, .9, .14);
    p(g.low, LEAF, x, 1.2 + h * .36, z, .92, h * .4, .92);
    p(g.low, LEAF2, x, 1.2 + h * .62, z, .7, h * .3, .7);
    p(g.cone, LEAF, x, 1.2 + h * .93, z, .34, h * .22, .34);
    for (let j = 0; j < 5; j++) {
      let b = j * 2.4 + x, r = .82 - j * .13;
      p(dot, SNOW, x + Math.sin(b) * r * .8, 1.5 + h * (.16 + j * .16), z + Math.cos(b) * r * .8, .3, .11, .3);
    }
    p(dot, SNOW, x, 1.22 + h * 1.035, z, .13, .1, .13);
    thing(x, z, 1, h + 1.5);
  };
  // 왕궁 가로등
  const post = (x, z) => {
    p(octa, STONE, x, .18, z, .42, .36, .42, 0, .39);
    p(g.pole, IRON, x, 1.7, z, .07, 2.9, .07);
    for (let y of [.5, 2.7]) p(g.pole, GOLD, x, y, z, .11, .09, .11);
    p(g.box, IRON, x, 3.14, z, .52, .06, .52);
    l(g.box, GLOW, x, 3.44, z, .34, .52, .34);
    for (let sx of [-1, 1]) for (let sz of [-1, 1]) p(g.box, IRON, x + sx * .19, 3.44, z + sz * .19, .04, .56, .04);
    p(pyr, IRON, x, 3.9, z, .44, .36, .44, 0, Math.PI / 4);
    p(dot, SNOW, x, 3.96, z, .2, .07, .2);
    p(dot, GOLD, x, 4.12, z, .07);
    thing(x, z, .45, 4.2);
  };
  // 돌 긴 의자(앞은 +v)
  const bench = (x, z, a) => {
    const q = local(x, z, a);
    for (let s of [-1, 1]) {
      q(g.box, STONE, s * .78, .3, 0, .22, .6, .62);
      q(dot, STONE, s * .78, .66, .3, .14);
      q(g.box, STONE, s * .78, .95, -.26, .2, .75, .12);
    }
    q(g.box, TRIM, 0, .62, .02, 1.9, .12, .66);
    q(g.box, TRIM, 0, 1.08, -.27, 1.8, .34, .1);
    q(g.box, GOLD, 0, 1.08, -.215, .34, .16, .02);
    q(g.low, SNOW, -.3, .72, .04, .5, .07, .26);
    q(g.low, SNOW, .1, 1.28, -.27, .8, .06, .09);
    thing(x, z, .95, 1.35);
  };
  // 돌 테를 두른 꽃밭
  const bed = (x, z, a, c) => {
    const q = local(x, z, a);
    q(g.box, TRIM, 0, .17, 0, 2.5, .34, 1.6);
    q(g.box, "#6a5560", 0, .2, 0, 2.26, .36, 1.36);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
      let u = (i - 2) * .46, v = (j - 1) * .42, k = i + j;
      q(dot, k % 3 ? LEAF2 : LEAF, u, .46, v, .2, .14, .2);
      if (k % 4 !== 3) q(dot, k % 2 ? c : ROSE, u + .04, .6, v, .1);
    }
    q(g.low, SNOW, .72, .44, .46, .34, .07, .2);
    q(g.low, SNOW, -.8, .44, -.4, .3, .07, .22);
    thing(x, z, 1.3, .8);
  };
  // 반듯하게 다듬은 생울타리. caps: 1 시작 쪽, 2 끝 쪽에 둥근 장식
  const hedge = (x0, z0, x1, z1, caps = 3, h = 1.4) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.9)), a = Math.atan2(z0 - z1, x1 - x0);
    const q = local((x0 + x1) / 2, (z0 + z1) / 2, a), f = frame((x0 + x1) / 2, (z0 + z1) / 2, a);
    q(g.box, LEAF, 0, h / 2 + .04, 0, len, h, .95);
    q(g.box, LEAF2, 0, h + .02, 0, len + .04, .14, 1);
    q(g.box, SNOW, 0, h + .13, 0, len - .1, .1, .8);
    for (let i = 0; i < n; i++) {
      let u = ((i + .5) / n - .5) * len;
      q(g.low, SNOW, u + .2, h + .2, i % 2 ? .08 : -.08, .46, .1, .3);
      q(dot, LEAF2, u - .3, h * .55, .48, .16, .2, .06);
      q(dot, LEAF2, u + .4, h * .35, -.48, .16, .2, .06);
      thing(...f(u, 0), .95, h + .3);
    }
    for (let [s, on] of [[-1, caps & 1], [1, caps & 2]]) if (on) {
      q(g.low, LEAF, s * len / 2, h + .45, 0, .62, .6, .62);
      q(dot, SNOW, s * len / 2, h + 1, 0, .36, .12, .36);
    }
  };
  // 호두까기 병정
  const nutcracker = (x, z, a, c) => {
    const q = local(x, z, a);
    q(octa, STONE, 0, .15, 0, .62, .3, .62, .39);
    for (let s of [-1, 1]) {
      q(g.box, DARK, s * .17, .44, .03, .22, .28, .36);
      q(g.pole, WHITE, s * .17, .9, 0, .1, .66, .1);
      q(g.pole, c, s * .43, 1.74, 0, .09, .78, .09);
      q(dot, WHITE, s * .43, 1.3, 0, .1);
      q(g.box, GOLD, s * .43, 2.15, 0, .28, .08, .32);
      for (let k = 0; k < 3; k++) q(dot, GOLD, s * (.34 + k * .09), 2.08, .17, .025, .06, .025);
      q(dot, DARK, s * .1, 2.52, .24, .035);
      q(dot, "#e89a8a", s * .16, 2.4, .22, .05, .04, .03);
    }
    q(g.box, c, 0, 1.7, 0, .62, .98, .42);
    q(g.box, WHITE, 0, 1.7, .215, .1, .98, .02);
    q(g.box, DARK, 0, 1.3, 0, .66, .12, .46);
    q(g.box, GOLD, 0, 1.3, .24, .16, .14, .03);
    for (let y of [1.56, 1.8, 2.04]) q(dot, GOLD, 0, y, .23, .045);
    q(g.pole, "#f2c9a8", 0, 2.44, 0, .25, .44, .25);
    q(g.box, DARK, 0, 2.36, .25, .28, .05, .04);
    q(g.box, WHITE, 0, 2.28, .25, .22, .09, .04);
    q(g.low, WHITE, 0, 2.38, -.13, .3, .26, .2);
    q(g.pole, DARK, 0, 2.96, 0, .27, .6, .27);
    q(g.pole, GOLD, 0, 2.7, 0, .285, .07, .285);
    q(g.box, GOLD, 0, 2.98, .27, .12, .16, .02);
    q(dot, SNOW, 0, 3.27, 0, .24, .06, .24);
    q(dot, c, 0, 3.36, 0, .1);
    q(g.pole, "#8a5a3c", .6, 1.78, .06, .03, 3.1, .03);
    q(g.cone, GOLD, .6, 3.48, .06, .08, .3, .08);
    q(g.box, c, .72, 3.05, .06, .26, .18, .02);
    thing(x, z, .6, 3.6, .8);
  };
  // 근위병 초소
  const sentry = (x, z, a) => {
    const q = local(x, z, a), ql = local(x, z, a, l);
    q(g.box, STONE, 0, .1, 0, 1.8, .2, 1.8);
    q(g.box, ROOF, 0, 1.5, -.1, 1.4, 2.6, 1.3);
    q(g.box, DARK, 0, 1.3, .56, .82, 2.1, .05);
    for (let s of [-1, 1]) {
      q(g.box, WHITE, s * .58, 1.5, .57, .24, 2.6, .08);
      for (let k = 0; k < 4; k++) q(g.box, COLORS[0], s * .58, .5 + k * .62, .59, .3, .2, .07, 0, s * .5);
    }
    q(g.box, GOLD, 0, 2.5, .58, .9, .26, .06);
    q(dot, COLORS[0], 0, 2.5, .62, .1);
    q(pyr, COLORS[0], 0, 3.25, -.1, 1.25, .9, 1.25, Math.PI / 4);
    q(pyr, SNOW, 0, 3.52, -.1, .7, .5, .7, Math.PI / 4);
    q(dot, GOLD, 0, 3.84, -.1, .1);
    q(g.box, IRON, .82, 2.36, .62, .2, .05, .2);
    ql(dot, GLOW, .82, 2.2, .62, .12, .15, .12);
    thing(x, z, 1.1, 4);
  };
  // 둥근 정자(앞은 +v로 트였다)
  const gazebo = (x, z, a, c) => {
    const q = local(x, z, a), ql = local(x, z, a, l);
    q(octa, STONE, 0, .2, 0, 3.3, .4, 3.3, Math.PI / 8);
    q(octa, TRIM, 0, .5, 0, 3, .2, 3, Math.PI / 8);
    q(g.box, STONE, 0, .15, 3.1, 1.7, .3, .9);
    for (let k = 0; k < 8; k++) {
      let b = k * Math.PI / 4 + Math.PI / 8, u = Math.sin(b) * 2.55, v = Math.cos(b) * 2.55, b2 = b + Math.PI / 8;
      q(g.pole, WHITE, u, 2.15, v, .14, 3.1, .14);
      q(octa, TRIM, u, .72, v, .22, .24, .22);
      q(octa, TRIM, u, 3.62, v, .22, .16, .22);
      if (k !== 7) {
        for (let y of [1.3, .78]) q(g.box, WHITE, Math.sin(b2) * 2.36, y, Math.cos(b2) * 2.36, 1.95, .08, .1, b2);
        for (let t of [-.5, 0, .5]) q(g.pole, WHITE, Math.sin(b2) * 2.36 + Math.cos(b2) * t, 1.04, Math.cos(b2) * 2.36 - Math.sin(b2) * t, .04, .5, .04);
      }
      q(dot, LEAF, Math.sin(b2) * 2.72, 3.68, Math.cos(b2) * 2.72, .5, .14, .12, b2); // 처마 솔가지 장식
      q(dot, COLORS[0], Math.sin(b) * 2.72, 3.6, Math.cos(b) * 2.72, .1);
    }
    q(g.pole, TRIM, 0, 3.82, 0, 2.95, .22, 2.95);
    q(dome, c, 0, 3.92, 0, 2.9, 1.9, 2.9);
    q(dome, SNOW, 0, 5.24, 0, 2.02, .64, 2.02);
    q(g.pole, GOLD, 0, 5.98, 0, .06, .5, .06);
    q(dot, GOLD, 0, 6.28, 0, .16);
    q(g.pole, TRIM, 0, .95, 0, .1, .7, .1);
    q(g.pole, TRIM, 0, 1.32, 0, .6, .06, .6);
    q(g.pole, IRON, 0, 3.5, 0, .02, .5, .02);
    ql(dot, GLOW, 0, 3.2, 0, .2, .24, .2);
    thing(x, z, 2.9, 6.5, 3.2);
  };
  // 장미 덩굴 아치 길: 아치 n개가 u 쪽으로 이어진다(그 밑으로 걸어 지나간다)
  const arbor = (x, z, a, n) => {
    const q = local(x, z, a), f = frame(x, z, a);
    for (let i = 0; i < n; i++) {
      let u = (i - (n - 1) / 2) * 2.2;
      for (let s of [-1, 1]) {
        q(g.box, STONE, u, .14, s * 1.15, .36, .28, .36);
        q(g.pole, WHITE, u, 1.35, s * 1.15, .07, 2.2, .07);
        for (let j = 0; j < 5; j++) {
          let b = j * 1.9 + i;
          q(dot, j % 2 ? LEAF : LEAF2, u + Math.sin(b) * .12, .6 + j * .42, s * 1.15 + Math.cos(b) * .12, .17, .2, .17);
          if (j % 2 === i % 2) q(dot, (i + j) % 3 ? COLORS[0] : ROSE, u + Math.sin(b) * .2, .72 + j * .42, s * 1.15 + Math.cos(b) * .2, .1);
        }
        thing(...f(u, s * 1.15), .32, 3.9, 1.25);
        if (i) q(g.box, WHITE, u - 1.1, 2.4, s * 1.15, 2.2, .05, .05);
      }
      for (let j = 0; j < 7; j++) {
        let b = ((j + .5) / 7) * Math.PI, v = Math.cos(b) * 1.15, y = 2.45 + Math.sin(b) * 1.15;
        q(g.box, WHITE, u, y, v, .6, .1, .1, LIE, LIE - b);
        q(dot, j % 2 ? LEAF : LEAF2, u, y + .1, v, .2, .16, .2);
        if ((i + j) % 2) q(dot, (i + j) % 3 ? COLORS[0] : ROSE, u + .09, y + .2, v, .1);
      }
      q(g.low, SNOW, u, 3.72, 0, .16, .08, .5);
    }
  };
  // 마상 시합 천막(앞은 +v)
  const tent = (x, z, a, c) => {
    const q = local(x, z, a);
    for (let k = 0; k < 12; k++) {
      let b = k * Math.PI / 6;
      if (k) q(g.box, k % 2 ? WHITE : c, Math.sin(b) * 2.1, 1.3, Math.cos(b) * 2.1, 1.16, 2.6, .08, b);
      q(g.box, k % 2 ? c : GOLD, Math.sin(b) * 2.28, 2.52, Math.cos(b) * 2.28, 1.24, .34, .06, b);
      q(dot, GOLD, Math.sin(b + .26) * 2.3, 2.3, Math.cos(b + .26) * 2.3, .07);
      if (k % 2) q(g.box, WHITE, Math.sin(b) * 1.29, 3.6, Math.cos(b) * 1.29, 3.05, .05, .5, b + LIE, .65);
    }
    q(g.box, "#3a3148", 0, 1.2, 2, 1.1, 2.4, .06);
    for (let s of [-1, 1]) q(g.box, WHITE, s * .64, 1.3, 2.13, .5, 2.6, .07, 0, s * .16);
    q(g.cone, c, 0, 3.55, 0, 2.5, 1.9, 2.5);
    q(g.cone, SNOW, 0, 4.27, 0, .9, .7, .9);
    q(g.pole, GOLD, 0, 4.95, 0, .04, .9, .04);
    q(g.box, c, .36, 5.2, 0, .7, .3, .03);
    q(dot, GOLD, 0, 5.42, 0, .09);
    thing(x, z, 2.3, 5.5, 2.6);
  };
  // 활쏘기 과녁(앞은 +v)
  const target = (x, z, a) => {
    const q = local(x, z, a);
    for (let s of [-1, 1]) q(g.pole, WOOD, s * .5, .8, -.12, .05, 1.7, .05, 0, s * .22);
    q(g.pole, WOOD, 0, .8, -.6, .05, 1.75, .05, LIE, .35);
    [[.62, "#e8dcc0"], [.5, COLORS[2]], [.36, COLORS[0]], [.2, GOLD]].forEach(([r, c], k) => q(g.pole, c, 0, 1.45, .05 + k * .012, r, .1, r, LIE, LIE));
    for (let [u, y] of [[.12, 1.52], [-.2, 1.3]]) {
      q(g.pole, WOOD, u, y, .4, .012, .6, .012, LIE, LIE);
      q(dot, COLORS[0], u, y, .7, .04, .04, .08);
    }
    q(g.low, SNOW, 0, 2.08, .05, .4, .07, .1);
    thing(x, z, .8, 2.2);
  };
  // 갑옷 세움대(앞은 +v)
  const armor = (x, z, a, c) => {
    const q = local(x, z, a);
    q(octa, STONE, 0, .12, 0, .5, .24, .5, .39);
    q(g.pole, WOOD, 0, .9, 0, .05, 1.4, .05);
    q(g.box, WOOD, 0, 1.5, 0, 1, .06, .06);
    q(g.low, STEEL, 0, 1.3, 0, .36, .46, .26);
    q(g.box, c, 0, 1.3, .25, .14, .5, .03);
    for (let s of [-1, 1]) {
      q(dot, STEEL, s * .45, 1.52, 0, .17, .12, .17);
      q(dot, SNOW, s * .45, 1.64, 0, .13, .04, .13);
    }
    q(dot, STEEL, 0, 1.98, 0, .2, .23, .21);
    q(g.box, IRON, 0, 1.98, .19, .26, .04, .04);
    q(g.cone, c, 0, 2.4, -.05, .09, .42, .09);
    q(g.box, c, -.62, 1.15, .12, .5, .62, .06);
    q(g.box, WHITE, -.62, 1.15, .155, .08, .6, .02);
    q(dot, GOLD, -.62, 1.18, .17, .09, .09, .04);
    q(g.box, STEEL, .62, 1, .1, .06, 1.1, .02);
    q(g.box, GOLD, .62, 1.55, .1, .26, .05, .05);
    q(dot, GOLD, .62, 1.7, .1, .05);
    thing(x, z, .75, 2.7);
  };
  // 왕실 마차(앞은 +v)
  const carriage = (x, z, a, c) => {
    const q = local(x, z, a), ql = local(x, z, a, l);
    for (let s of [-1, 1]) {
      for (let [v, r] of [[1.25, .5], [-1.15, .7]]) {
        q(wheel, GOLD, s, r, v, r, r, r, LIE);
        for (let k = 0; k < 4; k++) q(g.box, GOLD, s, r, v, .05, r * 1.9, .05, LIE, k * Math.PI / 4);
        q(dot, IRON, s * 1.04, r, v, .11);
      }
      ql(g.box, "#ffe2a8", s * .87, 2.05, -.2, .03, .56, .8);
      q(g.box, GOLD, s * .885, 2.05, -.2, .02, .6, .05);
      q(g.box, GOLD, s * .885, 2.05, -.2, .02, .05, .84);
      q(g.box, GOLD, s * .885, 1.7, -.2, .02, .05, .9);
      q(dot, GOLD, s * .9, 1.62, .15, .05);
      q(g.box, IRON, s * .98, 2.43, .95, .16, .04, .16);
      ql(dot, GLOW, s * .98, 2.3, .95, .1, .12, .1);
    }
    q(g.box, WOOD, 0, .78, .05, .5, .12, 3.2);
    q(g.low, c, 0, 1.35, -.2, .9, .6, 1.25);
    q(g.box, c, 0, 1.95, -.2, 1.72, 1.1, 2.2);
    q(g.box, GOLD, 0, 1.42, -.2, 1.76, .07, 2.24);
    q(g.box, GOLD, 0, 2.5, -.2, 1.78, .08, 2.26);
    q(g.low, ROOF, 0, 2.56, -.2, 1, .36, 1.3);
    q(g.low, SNOW, 0, 2.8, -.2, .78, .16, 1.05);
    q(g.pole, GOLD, 0, 2.98, -.2, .15, .12, .15);
    for (let k = 0; k < 5; k++) q(g.cone, GOLD, Math.sin(k * 1.257) * .12, 3.1, -.2 + Math.cos(k * 1.257) * .12, .04, .14, .04);
    q(g.box, WOOD, 0, 1.55, 1.25, 1.3, .12, .6);
    q(g.box, c, 0, 1.85, .98, 1.3, .5, .1);
    q(g.box, WOOD, 0, 1.05, 1.62, 1.1, .08, .4);
    q(g.pole, WOOD, 0, .74, 2.3, .05, 1.5, .05, LIE, LIE);
    q(g.box, WOOD, 0, .74, 3, 1.3, .06, .06);
    thing(x, z, 1.9, 3.3, 2.7);
  };
  // 유리 온실(길이는 u 쪽, 문은 +v)
  const orangery = (x, z, a) => {
    const q = local(x, z, a), ql = local(x, z, a, l), f = frame(x, z, a), W = 11, D = 4.6;
    q(g.box, STONE, 0, .2, 0, W + .5, .4, D + .5);
    q(g.box, TRIM, 0, .62, 0, W + .2, .5, D + .2);
    q(g.box, GLASS, 0, 2.1, 0, W - .1, 2.5, D - .1);
    q(g.pole, GLASS, 0, 3.35, 0, 1.45, W - .1, D / 2 - .05, 0, LIE);
    for (let i = 0; i <= 8; i++) {
      let u = (i / 8 - .5) * W;
      for (let s of [-1, 1]) q(g.box, WHITE, u, 2.1, s * D / 2, .14, 2.6, .12);
      q(g.pole, WHITE, u * .995, 3.35, 0, 1.5, .12, D / 2 + .02, 0, LIE);
    }
    for (let s of [-1, 1]) {
      q(g.box, WHITE, 0, 3.38, s * D / 2, W + .16, .14, .16);
      q(g.box, WHITE, 0, 2.1, s * D / 2, W, .06, .1);
      for (let y of [1.6, 2.6]) q(g.box, WHITE, s * W / 2, y, 0, .1, .06, D);
      for (let v of [-1.15, 0, 1.15]) q(g.box, WHITE, s * W / 2, 2.1, v, .12, 2.6, .12);
    }
    q(g.pole, SNOW, 0, 3.5, 0, 1.42, W - .5, 1.25, 0, LIE);
    for (let u of [-W / 2, 0, W / 2]) q(dot, GOLD, u, 5, 0, .1);
    // 유리에 비친 귤나무
    for (let i = 0; i < 8; i++) if (i !== 3 && i !== 4) {
      let u = ((i + .5) / 8 - .5) * W;
      q(dot, LEAF, u, 1.6, D / 2 - .02, .42, .5, .08);
      for (let [du, dy] of [[.15, .2], [-.2, 0], [.05, -.2]]) q(dot, i % 2 ? "#e8923c" : COLORS[0], u + du, 1.6 + dy, D / 2 + .03, .08, .08, .04);
    }
    q(g.box, WHITE, 0, 1.75, D / 2 + .04, 2.1, 2.9, .1);
    ql(g.box, "#ffe2a8", 0, 1.7, D / 2 + .1, 1.7, 2.5, .04);
    q(g.box, WHITE, 0, 1.7, D / 2 + .13, .08, 2.5, .04);
    q(g.box, WHITE, 0, 2.3, D / 2 + .13, 1.7, .06, .04);
    for (let s of [-1, 1]) q(dot, GOLD, s * .12, 1.6, D / 2 + .17, .05);
    q(g.box, STONE, 0, .12, D / 2 + .7, 2.4, .24, .9);
    for (let u of [-3.7, 0, 3.7]) thing(...f(u, 0), 2.45, 5.2, 3.1);
  };
  // 왕실 마구간(길이는 u 쪽, 문은 +v). 칸막이 문 너머로 말이 고개를 내민다
  const stable = (x, z, a) => {
    const q = local(x, z, a), ql = local(x, z, a, l), f = frame(x, z, a), W = 11, D = 4.8, HAY = "#d8b85a";
    q(g.box, STONE, 0, .2, 0, W + .5, .4, D + .5);
    q(g.box, TRIM, 0, 1.75, 0, W, 2.7, D);
    q(g.box, STONE, 0, .85, 0, W + .1, .9, D + .1);
    for (let s of [-1, 1]) {
      for (let i = 0; i <= 3; i++) q(g.box, WOOD, (i / 3 - .5) * W, 1.75, s * D / 2, .22, 2.7, .12);
      q(g.box, WOOD, 0, 3.05, s * D / 2, W + .1, .18, .14);
      // 박공지붕과 쌓인 눈
      q(g.box, ROOF, 0, 3.95, s * 1.35, 3.25, .16, W + .7, LIE, s * .56);
      q(g.box, SNOW, 0, 4.38, s * .8, 1.75, .14, W + .4, LIE, s * .56);
      for (let [w, y] of [[4.2, 3.35], [2.8, 3.85], [1.4, 4.35]]) q(g.box, TRIM, s * (W / 2 - .07), y, 0, .14, .5, w);
      q(g.box, WOOD, s * (W / 2 - .02), 3.6, 0, .06, 1.2, .16);
    }
    q(g.box, SNOW, 0, 4.86, 0, W + .5, .14, .5);
    q(g.pole, IRON, 0, 5.3, 0, .03, .8, .03);
    q(g.box, GOLD, 0, 5.55, 0, .7, .05, .05);
    q(g.cone, GOLD, .42, 5.55, 0, .09, .2, .09, 0, -LIE);
    q(dot, GOLD, 0, 5.74, 0, .07);
    // 마구간 칸 셋: 가운데는 닫힌 문, 양쪽은 반문
    [-3.67, 0, 3.67].forEach((u, i) => {
      q(g.pole, WOOD, u, 2.35, D / 2 + .02, 1.02, .08, 1.02, LIE, LIE);
      q(g.box, WOOD, u, 1.45, D / 2 + .02, 2.04, 1.9, .08);
      q(g.pole, DARK, u, 2.35, D / 2 + .05, .88, .06, .88, LIE, LIE);
      q(g.box, DARK, u, 1.45, D / 2 + .05, 1.76, 1.8, .06);
      const door = i === 1 ? 2.5 : 1.05;
      q(g.box, "#8a5a3c", u, .55 + door / 2, D / 2 + .1, 1.72, door, .08);
      for (let t of [-1, 1]) q(g.box, "#6b4630", u, .55 + door / 2, D / 2 + .15, .07, Math.hypot(1.6, door) * .98, .03, 0, t * Math.atan2(1.6, door));
      q(g.box, IRON, u, .58 + door, D / 2 + .15, 1.76, .07, .04);
      if (i === 1) {
        q(g.ring, LEAF, u, 2.25, D / 2 + .2, .34, .34, .5);
        q(g.box, COLORS[0], u, 1.93, D / 2 + .26, .2, .12, .05);
        for (let t of [-1, 1]) q(dot, GOLD, u + t * .12, 1.4, D / 2 + .17, .05);
      } else {
        // 고개를 내민 말
        const coat = i ? "#e8dcc0" : "#8a5a3c", mane = i ? "#b9a88c" : DARK;
        q(g.pole, coat, u, 1.95, D / 2 + .22, .2, .7, .2, LIE, .5);
        q(g.low, coat, u, 2.2, D / 2 + .52, .19, .21, .36);
        q(dot, i ? "#d9b9a8" : "#5e3d2a", u, 2.12, D / 2 + .84, .13, .12, .12);
        for (let t of [-1, 1]) {
          q(g.cone, coat, u + t * .1, 2.46, D / 2 + .36, .05, .16, .05);
          q(dot, DARK, u + t * .17, 2.26, D / 2 + .62, .03);
        }
        for (let j = 0; j < 4; j++) q(dot, mane, u, 2.36 - j * .13, D / 2 + .26 - j * .05, .07, .08, .1);
      }
    });
    for (let u of [-1.83, 1.83]) {
      q(g.box, IRON, u, 2.62, D / 2 + .14, .2, .05, .2);
      ql(dot, GLOW, u, 2.46, D / 2 + .14, .12, .15, .12);
    }
    // 문 앞 건초 더미와 물통
    for (let [u, y, v] of [[-1.9, .32, 1.2], [-1.2, .32, 1.35], [-1.55, .92, 1.25]]) {
      q(g.box, HAY, u, y, D / 2 + v, .9, .6, .6);
      for (let t of [-1, 1]) q(g.box, WOOD, u + t * .25, y, D / 2 + v, .05, .62, .62);
    }
    q(dot, SNOW, -1.55, 1.25, D / 2 + 1.25, .36, .06, .26);
    q(g.box, WOOD, 1.7, .3, D / 2 + 1.2, 1.5, .5, .6);
    q(g.box, "#9fd0dc", 1.7, .56, D / 2 + 1.2, 1.36, .04, .46);
    for (let u of [-3.7, 0, 3.7]) thing(...f(u, 0), 2.5, 5.6, 3.3);
  };

  // 얼음 연못의 백조(앞은 +v)
  const swan = (x, z, a, s = 1) => {
    const q = local(x, z, a);
    q(g.low, WHITE, 0, .34 * s, 0, .42 * s, .32 * s, .68 * s);
    q(dot, WHITE, 0, .5 * s, -.62 * s, .2 * s, .16 * s, .26 * s);
    for (let t of [-1, 1]) {
      q(g.low, "#dcd9e8", t * .3 * s, .5 * s, -.08 * s, .14 * s, .26 * s, .5 * s, 0, t * .25);
      q(dot, DARK, t * .07 * s, 1.45 * s, .78 * s, .025 * s);
    }
    for (let [v, y] of [[.5, .56], [.6, .78], [.62, 1], [.56, 1.2], [.6, 1.36]]) q(dot, WHITE, 0, y * s, v * s, .1 * s);
    q(dot, WHITE, 0, 1.4 * s, .7 * s, .13 * s, .11 * s, .15 * s);
    q(g.cone, "#e48a3c", 0, 1.37 * s, .9 * s, .05 * s, .2 * s, .05 * s, LIE, LIE);
    q(g.pole, GOLD, 0, 1.56 * s, .68 * s, .07 * s, .06 * s, .07 * s);
    thing(x, z, .7 * s, 1.75 * s);
  };
  // 연못가 부들
  const reeds = (x, z) => {
    for (let j = 0; j < 6; j++) {
      let b = j * 1.3 + x, r = .12 + (j % 3) * .12, h = 1 + (j % 4) * .22, rx = x + Math.sin(b) * r, rz = z + Math.cos(b) * r;
      p(g.pole, "#8f9a6b", rx, h / 2, rz, .025, h, .025);
      p(g.pole, "#7a4e36", rx, h + .1, rz, .05, .3, .05);
      if (j % 2) p(dot, SNOW, rx, h + .28, rz, .07, .04, .07);
    }
    p(dot, SNOW, x, .06, z, .5, .08, .5);
    thing(x, z, .5, 1.9);
  };
  // 해시계
  const sundial = (x, z) => {
    p(octa, STONE, x, .15, z, .8, .3, .8, 0, .39);
    p(g.pole, STONE, x, .4, z, .42, .2, .42);
    p(g.pole, TRIM, x, .8, z, .3, .7, .3);
    p(g.pole, TRIM, x, 1.2, z, .62, .12, .62);
    p(g.pole, GOLD, x, 1.275, z, .5, .03, .5);
    for (let k = 0; k < 12; k++) p(dot, IRON, x + Math.sin(k * .5236) * .42, 1.29, z + Math.cos(k * .5236) * .42, .03);
    p(g.box, IRON, x, 1.42, z + .04, .03, .08, .62, .5);
    p(dot, SNOW, x - .22, 1.3, z - .2, .2, .05, .16);
    thing(x, z, .8, 1.8);
  };
  // 혼천의(고리로 엮은 하늘 구슬)
  const armillary = (x, z) => {
    p(octa, STONE, x, .2, z, 1, .4, 1, 0, .39);
    p(octa, TRIM, x, .5, z, .8, .2, .8, 0, .39);
    p(g.pole, STONE, x, 1.1, z, .22, 1, .22);
    p(g.pole, TRIM, x, 1.66, z, .34, .12, .34);
    for (let [rx, ry, rz] of [[0, 0, 0], [0, LIE, 0], [LIE, 0, 0], [.4, 0, .4]]) p(g.ring, GOLD, x, 2.75, z, 1, 1, 1, rx, ry, rz);
    p(g.pole, GOLD, x, 2.75, z, .03, 2.5, .03, 0, 0, .4);
    p(dot, COLORS[2], x, 2.75, z, .3);
    p(dot, SNOW, x, 3.9, z, .3, .08, .3);
    thing(x, z, 1.1, 4.1);
  };
  // 기념 돌탑(오벨리스크, 앞은 +v)
  const obelisk = (x, z, a, c) => {
    const q = local(x, z, a);
    q(g.box, STONE, 0, .15, 0, 2.6, .3, 2.6);
    q(g.box, TRIM, 0, .45, 0, 2, .3, 2);
    q(g.box, STONE, 0, .8, 0, 1.5, .4, 1.5);
    q(g.box, c, 0, 1.08, 0, 1.2, .16, 1.2);
    q(spire, TRIM, 0, 3.36, 0, .8, 4.4, .8, Math.PI / 4);
    q(pyr, GOLD, 0, 5.86, 0, .45, .6, .45, Math.PI / 4);
    q(g.ring, LEAF, 0, 2, .5, .36, .36, .5);
    q(g.box, COLORS[0], 0, 1.66, .56, .22, .12, .05);
    for (let k = 0; k < 4; k++) q(dot, COLORS[0], Math.sin(k * 1.57 + .8) * .36, 2 + Math.cos(k * 1.57 + .8) * .36, .58, .05);
    for (let [u, v] of [[.9, .9], [-.9, -.8], [.6, -.6]]) q(g.low, SNOW, u, .34 + (Math.abs(u) < .8 ? .7 : 0), v, .32, .08, .26);
    thing(x, z, 1.5, 6.3, 1.7);
  };

  // 바닥: 바깥 띠와 남쪽 띠의 포장, 띠 가장자리 선
  QUAD.forEach(([sx, sz], zone) => {
    const floorColor = ["#a58c96", "#869faf", "#9a94b6", "#8caa98"][zone];
    const farZ = sz > 0 ? HALF - 4 : 35.4, middleZ = sz * (farZ + 5) / 2;
    const outerMid = (HALF + 40.6) / 2, outerWidth = HALF - 43.8;
    p(g.box, floorColor, sx * outerMid, .017, middleZ, outerWidth, .021, farZ - 5);
    p(g.box, TRIM, sx * 42.3, .032, middleZ, .38, .022, farZ - 5);
    if (sz > 0) {
      p(g.box, floorColor, sx * 23.5, .017, 46.5, 35.8, .021, 16);
      p(g.box, TRIM, sx * 23.5, .031, 38.7, 35.8, .02, .36);
    }
  });

  // 성벽 안쪽을 두른 전나무, 산책로를 따라 번갈아 선 사이프러스와 가로등
  for (let s of [-1, 1]) {
    for (let k = 0; k < 18; k++) {
      let z = -34.6 + k * 5.4;
      if (Math.abs(z) > 4.6) fir(s * 57.4, z, 8 + ((k * 5 + (s > 0 ? 2 : 0)) % 4) * .5);
    }
    for (let k = 0; k < 8; k++) fir(s * (14.6 + k * 5.4), 57.4, 8.2 + ((k * 3 + (s > 0 ? 1 : 0)) % 4) * .5);
    for (let x of [15.6, 21.2, 32.6, 38]) fir(s * x, -36.4, 8 + ((x | 0) % 3) * .6);
    for (let k = 0; k < 11; k++) (k % 2 ? post : cypress)(s * 44, 8 + k * 4.6);
    for (let k = 0; k < 7; k++) (k % 2 ? post : cypress)(s * 44, -8 - k * 4.6);
    for (let sz of [-1, 1]) for (let x of [47.6, 52.8]) cypress(s * x, sz * 5.7, 4.8);
    // 큰길을 지키는 호두까기 병정과 가로등, 남문 앞 초소와 마차
    const face = s > 0 ? -LIE : LIE, coat = (z) => COLORS[z < 0 ? (s < 0 ? 1 : 2) : s < 0 ? 0 : 3];
    for (let z of [13.5, 28, 37.5, 46.5, 55.5, -13.5]) nutcracker(s * 6.1, z, face, coat(z));
    for (let z of [18.5, 33, 42, 51, -18.5]) post(s * 6.1, z);
    nutcracker(s * 12.4, -25, 0, coat(-1));
    for (let z of [-29, -32, -35]) nutcracker(s * 13.6, z, face, coat(-1)); // 왕궁 계단 양옆에 늘어선 병정
    sentry(s * 7.4, 58.3, Math.PI);
    carriage(s * 11.6, 53.6, face, coat(1));
  }

  // 왕실 정원(남서): 장미 아치 길, 장미 화단과 작은 분수, 정자, 서쪽 띠에 유리 온실
  arbor(-25.6, 41, 0, 11);
  fountain(-27, 48.3, COLORS[0], 1.1);
  for (let x of [-35, -31, -23, -19]) for (let z of [46.2, 50.4]) bed(x, z, 0, COLORS[0]);
  bench(-27, 52.4, Math.PI);
  post(-38.2, 48.3);
  post(-16.6, 52.6);
  gazebo(-13, 47.2, LIE, ROOF);
  orangery(-51.5, 46.5, LIE);
  for (let z of [43.5, 49.5]) bed(-47.2, z, LIE, COLORS[0]);
  for (let z of [39.2, 53.8]) pot(-50.6, z, COLORS[0], true);
  fountain(-50.5, 28.5, COLORS[0], 1.6);
  for (let s of [-1, 1]) {
    bench(-50.5, 28.5 + s * 4.3, s > 0 ? Math.PI : 0);
    hedge(-53.2, 28.5 + s * 5.6, -47.8, 28.5 + s * 5.6);
    for (let t of [-1, 1]) pot(-50.5 + t * 3.5, 28.5 + s * 3.2, t * s > 0 ? ROSE : COLORS[0], false);
  }
  for (let z of [10.6, 15, 19.4]) for (let x of [-53, -48.2]) bed(x, z, 0, z === 15 ? ROSE : COLORS[0]);
  pot(-50.6, 12.8, COLORS[0], true);
  pot(-50.6, 17.2, COLORS[0], true);

  // 분수 정원(북서): 백조가 노니는 얼음 연못
  p(g.disc, STONE, -51, .02, -20.5, 5.3, .03, 9.2);
  p(g.disc, "#b9dbe6", -51, .034, -20.5, 4.8, .03, 8.7);
  paving(TRIM, -51, -20.5, 5.3, 9.2);
  for (let [x, z, a, s] of [[-51.6, -17, .6, 1], [-49.6, -21.5, 2.4, 1], [-52.6, -24.4, -1.2, .8], [-50.4, -26.4, -.7, .62], [-51.2, -13.8, 3.6, .9]]) swan(x, z, a, s);
  for (let [x, z] of [[-46.6, -15.4], [-55.4, -18.6], [-46.4, -25.6], [-55.2, -27.4], [-53.4, -11.6], [-48.8, -29.6]]) reeds(x, z);
  bench(-51, -9.4, Math.PI);
  gazebo(-51, -33.2, 0, ROOF);
  fountain(-47.4, -9.6, COLORS[1], .92);
  fountain(-54.6, -9.6, COLORS[1], .92);

  // 깃발 마당(북동): 마상 시합 천막과 활터
  tent(51, -10.6, -LIE, COLORS[2]);
  stable(52, -31.2, -LIE);
  tent(33.4, -31.4, 0, "#536ca5");
  for (let z of [-17.6, -21, -24.4]) {
    target(55, z, -LIE);
    armor(47.4, z, -LIE, z === -21 ? "#536ca5" : COLORS[2]);
  }
  for (let x of [47, 55]) flag(x, -15, x > 50 ? "#536ca5" : COLORS[2], 4.2);

  // 조각상 뜰(남동): 생울타리 뜰과 혼천의, 정자, 해시계, 동쪽 띠에 기념 돌탑과 조각상 길
  for (let s of [-1, 1]) {
    hedge(18.5, 47.5 + s * 6, 24.5, 47.5 + s * 6);
    hedge(27.5, 47.5 + s * 6, 33.5, 47.5 + s * 6);
    hedge(26 + s * 7.5, 42, 26 + s * 7.5, 45.9, 2);
    hedge(26 + s * 7.5, 49.1, 26 + s * 7.5, 53, 1);
    hedge(22.4, 47.5 + s * 3.2, 29.6, 47.5 + s * 3.2);
    for (let t of [-1, 1]) statue(26 + t * 5.4, 47.5 + s * 3.9, t * s > 0 ? TRIM : COLORS[3], t > 0);
    bench(37.6, 47.5 + s * 3, s > 0 ? Math.PI : 0);
  }
  armillary(26, 47.5);
  sundial(37.6, 47.5);
  gazebo(13, 47.2, -LIE, ROOF);
  post(16.6, 52.6);
  post(38.2, 41.6);
  fountain(50.5, 28.5, COLORS[3], 1.6);
  for (let s of [-1, 1]) {
    bench(50.5, 28.5 + s * 4.3, s > 0 ? Math.PI : 0);
    hedge(47.8, 28.5 + s * 5.6, 53.2, 28.5 + s * 5.6);
    for (let t of [-1, 1]) statue(50.5 + t * 3.6, 28.5 + s * 3.3, COLORS[3], true);
  }
  for (let [z, bird] of [[10.6, true], [15, false], [19.4, true]]) for (let x of [47.6, 53.4]) (x < 50) === bird ? statue(x, z, TRIM, bird) : pot(x, z, COLORS[3], true);
  sundial(50.5, 15);
  obelisk(50.6, 46.5, -LIE, COLORS[3]);
  for (let s of [-1, 1]) {
    statue(47.4, 46.5 + s * 5.4, s > 0 ? COLORS[3] : TRIM, s > 0);
    pot(53.8, 46.5 + s * 5.4, COLORS[3], true);
    bed(50.6, 46.5 + s * 3.2, 0, COLORS[3]);
  }
  for (const geo of [dot, octa, dome, spire, pyr, wheel]) geo.dispose();

  // 성벽과 외성 문, 북쪽 궁전. 셋으로 나눈 배경은 30·60·90%에 물든다.
  const wall = (x, z, w, d) => {
    p(g.box, STONE, x, 2.25, z, w, 4.5, d);
    p(g.box, TRIM, x, 4.52, z, w + .26, .38, d + .26);
    let long = Math.max(w, d), n = Math.floor(long / 2.2);
    for (let j = 0; j < n; j++) {
      let u = ((j + .5) / n - .5) * long;
      p(g.box, STONE, x + (w > d ? u : 0), 5.06, z + (d > w ? u : 0), w > d ? 1.16 : 1.5, .82, d > w ? 1.16 : 1.5);
    }
  };
  wall(0, -40, HALF * 2, 2.3);
  for (let s of [-1, 1]) {
    wall(s * HALF, courtMid, 2.3, courtDepth);
    wall(s * (HALF + 5) / 2, HALF, HALF - 5, 2.3);
  }
  castleGate((geo, c, x, y, z, sx, sy, sz, rx, ry = 0, rz) => p(geo, c, -x, y, -z, sx, sy, sz, rx, ry + Math.PI, rz), () => {}, 0, -HALF);
  p(g.box, "#493742", 0, 2.17, HALF + .28, 5.8, 4.34, .34);
  for (let j = -3.5; j <= 3.5; j++)
    p(g.box, j < 0 ? "#7c555c" : "#815b65", j * .66, 2.16, HALF + .08, .63, 4.3, .14);
  for (const y of [1.35, 2.52]) p(g.box, "#493742", 0, y, HALF - .04, 5.4, .19, .16);
  for (const s of [-1, 1]) p(g.gem, GOLD, .37 * s, 1.94, HALF - .2, .14, .18, .16);
  for (let s of [-1, 1]) for (let z of [-39, HALF - 1]) {
    p(g.pole, STONE, s * (HALF - 1), 3.8, z, 2.24, 7.6, 2.24);
    p(g.pole, TRIM, s * (HALF - 1), 7.48, z, 2.5, .66, 2.5);
    p(g.cone, ROOF, s * (HALF - 1), 9.29, z, 2.76, 3.35, 2.76);
  }
  for (let k = 0; k < 11; k++) {
    const h = .29 * (k + 1);
    p(g.box, k % 2 ? STONE : TRIM, 0, h / 2, -27.4 - k * .43, 22, h, .45);
  }
  // 기존 성문의 석조 아치와 첨탑을 높은 계단 뒤에 다시 쓴다.
  castleGate((geo, c, x, y, z, ...a) => p(geo, c, x, y + 3.05, z, ...a), (geo, c, x, y, z, ...a) => l(geo, c, x, y + 3.05, z, ...a), 0, -38);
  for (let [x, w, h] of [[0, 11, 14], [-11, 7, 11], [11, 7, 11], [-18, 5, 8], [18, 5, 8]]) {
    p(g.box, STONE, x, h / 2, -45, w, h, 10.4);
    p(g.box, TRIM, x, h - .55, -45, w + .5, .34, 10.8);
    p(g.cone, ROOF, x, h + 2.5, -45, w * .72, 5.2, 5.8);
    for (let s of [-1, 1]) {
      p(g.box, "#40375e", x + s * w * .22, h * .67, -39.75, .95, 2.55, .12);
      p(g.ball, GOLD, x + s * w * .22, h * .67 + 1.27, -39.74, .46, .46, .09);
    }
    backdrop[2].push([x, -45, 7, h + 5.3]);
  }
  const edge = (x, z, dx, dz) => {
    backdrop[0].push([x, z, 4, 6]);
    const h = 4.5 + random() * 5;
    paperPine(bp, x + dx, z + dz, h, x + z);
    backdrop[1].push([x + dx, z + dz, h * .37, h]);
  };
  for (let z = -36; z < HALF; z += 6) for (const s of [-1, 1]) edge(s * HALF, z, s * 6, 0);
  const lastPine = Math.floor((HALF - 2) / 6) * 6;
  for (let x = -lastPine; x <= lastPine; x += 6) {
    edge(x, -40, 0, -11);
    if (Math.abs(x) >= 9) edge(x, HALF, 0, 6);
  }
  backdrop[0].push([0, HALF, 9, 14]);
  for (const sx of [-1, 1]) for (const z of [-39, HALF - 1])
    backdrop[0].push([sx * (HALF - 1), z, 4, 12]);
  paperRidges(bp, random, 2.2);
  const sky = sunsetSky(scene);
  // 물체 격자가 비워 두는 눈바닥에도 엔딩의 색이 번진다.
  const courtColor = { value: -2 }, courtMaterial = material();
  courtMaterial.uniforms = { ...courtMaterial.uniforms, courtColor };
  courtMaterial.fragmentShader = `uniform float courtColor;\n${courtMaterial.fragmentShader.replace(
    "float wet=smoothstep",
    `if(vP.y<.35){
    float outside=max(abs(vP.x)-${HALF}.,max(vP.z-${HALF}.,-40.-vP.z));
    f=max(f,max(1.-smoothstep(courtColor-1.5,courtColor,length(vP.xz)),farFill*smoothstep(0.,4.,outside)));
  }
 float wet=smoothstep`,
  )}`;
  scene.add(mergeMesh(parts, courtMaterial), new T.Mesh(merge(far), material({ BACKDROP: 1 })), new T.Mesh(merge(lights), material({ LIGHT: 1 })));
  const palace = palaceDevices(scene, sky, courtColor);
  obstacles.push(...devices);
  return {
    obstacles, spawn, face: FACE, inside, spirits, holes: HOLES, palace,
    light: { shadow: "#8f78b8", lamp: "#ffc58f" },
    stage: {
      label: "왕궁의 색", strip: 3, title: L("C3-제목", "제3장 · 검은 잉크에 잠긴 왕궁"),
      goal: L("C3-목표", "네 구역의 봉인석을 깨워요!"),
      zones: ZONES, view: { pos: [0, 132, 82], target: [0, 0, 6] },
      min: [-74, -1, -60], cells: [296, 42, 264],
      things, backdrop, spot, drops: Math.ceil(DROP_RATE),
    },
  };
}
