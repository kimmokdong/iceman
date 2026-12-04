import * as T from "three";
import { part, merge, material, shape as g, rng, uni } from "./art.js";
import { paperPine, paperRidges } from "./popup.js";
import { castleGate } from "./landmarks.js";
import { lantern, cookie, giftBox } from "./spirits.js";
import { HALF, PLAZA, ZONES, QUAD, HOLES, SEALS, SPRINGS, BOSS, FACE, DROP_RATE, spawn, inside, spot, zoneAt } from "./stage3map.js";
import { BOSS_Y } from "./bossfight.js";
import { bossArt } from "./bossart.js";

const COLORS = ["#d2524a", "#f0c24e", "#4c86c8", "#5aa06a"],
  STONE = "#9183a8", TRIM = "#e2caa9", GOLD = "#d9a93a", ROOF = "#2f3d73";

// 해 질 녘 하늘. 지평선 물결이 닿기 전에는 연필빛이다.
function sunsetSky(scene) {
  const clearSky = { value: 0 };
  const sky = new T.Mesh(new T.SphereGeometry(150, 48, 24), new T.ShaderMaterial({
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
function palaceDevices(scene, sky) {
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
  const springs = SPRINGS.map(([x, z], i) => {
    const base = new T.Mesh(g.disc, new T.MeshBasicMaterial({ color: "#716184" })),
      water = new T.Mesh(g.disc, new T.MeshBasicMaterial({ color: "#8fd5e2" })),
      drop = new T.Mesh(g.gem, new T.MeshBasicMaterial({ color: "#b4eef2" }));
    base.position.set(x, .22, z);
    base.scale.set(1.13, .44, 1.13);
    water.position.set(x, .46, z);
    water.scale.set(.92, .12, .92);
    drop.position.set(x, 1.07, z);
    drop.scale.set(.25, .44, .25);
    root.add(base, water, drop);
    return { water, drop, i };
  });
  const ready = SPRINGS.map(() => 0);
  let time = 0;
  function descend(t) {
    const u = T.MathUtils.smoothstep(t, 1.15, 4.65);
    boss.position.set(BOSS[0], T.MathUtils.lerp(BOSS[2], BOSS_Y, u) + Math.sin(u * Math.PI) * 1.9, T.MathUtils.lerp(BOSS[1], 0, u));
  }
  descend(0);
  return {
    root,
    bossState: art.state,
    rain: art.rain,
    purify: art.purify,
    seal(i, lit, animate = false) {
      const s = seals[i];
      if (lit === s.lit) return;
      s.lit = lit;
      s.gem.material.color.set(lit ? COLORS[i] : "#7e7589");
      s.age = lit && animate ? 0 : Infinity;
      shells[i].visible = !lit || animate;
    },
    descend,
    update(dt) {
      time += dt;
      art.update(dt);
      seals.forEach(({ gem, beam, lit }, i) => {
        let age = (seals[i].age += dt), shell = shells[i];
        const firing = lit && age < 1;
        beam.visible = firing;
        beam.material.opacity = firing ? .82 * Math.sin(Math.PI * age) : 0;
        shell.visible = !lit || firing;
        let crack = firing ? T.MathUtils.smoothstep(age, .25, 1) : 0;
        shell.scale.setScalar(1 + crack * .24);
        shell.material.opacity = .39 * (1 - crack);
        if (lit) gem.rotation.y += dt * 1.3;
        gem.position.y = 1.44 + (lit ? .12 * Math.sin(time * 3 + i) : 0);
      });
      springs.forEach(({ water, drop, i }) => {
        drop.visible = time >= ready[i];
        drop.rotation.y = time;
        drop.position.y = 1.07 + .14 * Math.sin(time * 3 + i);
        water.material.color.set(drop.visible ? "#8fd5e2" : "#666684");
      });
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

  p(g.box, "#d8c8ba", 0, -.13, 0, 176, .24, 176);
  p(g.box, "#d9c8b3", 0, .002, 0, 9, .02, HALF * 2);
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
  wall(0, -40, 80, 2.3);
  for (let s of [-1, 1]) {
    wall(s * 40, 0, 2.3, 80);
    wall(s * 23.6, 40, 32.8, 2.3);
  }
  castleGate((geo, c, x, y, z, sx, sy, sz, rx, ry = 0, rz) => p(geo, c, -x, y, -z, sx, sy, sz, rx, ry + Math.PI, rz), () => {}, 0, -40);
  for (let s of [-1, 1]) for (let z of [-39, 39]) {
    p(g.pole, STONE, s * 39, 3.8, z, 2.24, 7.6, 2.24);
    p(g.pole, TRIM, s * 39, 7.48, z, 2.5, .66, 2.5);
    p(g.cone, ROOF, s * 39, 9.29, z, 2.76, 3.35, 2.76);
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
  for (let s of [-1, 1]) for (let k = -36; k <= 36; k += 6) {
    backdrop[0].push([s * 40, k, 4, 6], [k, s * 40, 4, 6]);
    for (let j = 0; j < 2; j++) {
      let x = j ? k : s * 46, z = j ? s * 46 : k,
        h = 4.5 + random() * 5;
      paperPine(bp, x, z, h, k + j);
      backdrop[1].push([x, z, h * .37, h]);
    }
  }
  paperRidges(bp, random, 1.6);
  const sky = sunsetSky(scene);
  scene.add(new T.Mesh(merge(parts), material()), new T.Mesh(merge(far), material({ BACKDROP: 1 })), new T.Mesh(merge(lights), material({ LIGHT: 1 })));
  const palace = palaceDevices(scene, sky);
  obstacles.push(...SEALS.map(([x, z]) => [x, z, 1.02, 2.3]), ...SPRINGS.map(([x, z]) => [x, z, 1.1, 1.5]));
  return {
    obstacles, spawn, face: FACE, inside, spirits, holes: HOLES, palace,
    light: { shadow: "#8f78b8", lamp: "#ffc58f" },
    stage: {
      label: "왕궁의 색", strip: 3, title: "제3장 · 검은 잉크에 잠긴 왕궁",
      goal: "네 구역의 봉인석을 깨워요!",
      zones: ZONES, view: { pos: [0, 68, 60], target: [0, 0, -3] },
      min: [-53, -1, -54], cells: [212, 42, 214],
      things, backdrop, spot, drops: Math.ceil(DROP_RATE),
    },
  };
}
