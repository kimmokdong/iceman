import * as T from "three";
import { material, merge, part, rng, shape as g, star, uni } from "./art.js";
import { BOSS_RULE, BOSS_Y } from "./bossfight.js";
import { PLAZA } from "./stage3map.js";
const ORB = [0, 1.36, 1.84]; // 물감이 번지기 시작하는 배 가운데(예전 구슬 자리)

const INK = "#665b70", GOLD = "#ffd779", PALETTE = ["#f5a0b7", "#f7cc83", "#8edbd4", "#b6a1ed", "#87b9f0"];
const mesh = (geo, color) => new T.Mesh(geo, new T.MeshBasicMaterial({ color }));

export function iceFigure(figure) {
  const mat = figure.material, ice = { value: 0 };
  mat.uniforms = { ...mat.uniforms, ice };
  mat.fragmentShader = "uniform float ice;\n" + mat.fragmentShader.replace("#include <colorspace_fragment>", `
    float gray = dot(gl_FragColor.rgb, vec3(.23,.66,.11));
    float frost = pow(.5 + .5 * sin(gl_FragCoord.x * .41 + gl_FragCoord.y * .57), 22.);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(gray * .55 + .27) + vec3(.02,.07,.12) + frost * .12, ice);
    #include <colorspace_fragment>`);
  return (frozen) => (ice.value = frozen ? 1 : 0);
}

// 구슬에서 시작한 물감이 몸의 표면을 타고 번진다.
export function bossArt(root, boss, geometry, sky) {
  const wet = { value: 0 }, crack = { value: 0 }, mad = { value: 0 }, mat = material({ FIGURE: 1 });
  mat.uniforms = { ...uni, wet, crack, mad };
  mat.vertexShader = "varying vec3 bossLocal;\n" + mat.vertexShader.replace("vBake=bake;", "bossLocal=position; vBake=bake;");
  mat.fragmentShader = "varying vec3 bossLocal; uniform float wet,crack,mad;\n" + mat.fragmentShader.replace(
    "#include <colorspace_fragment>",
    `
    vec3 q = bossLocal - vec3(${ORB[0].toFixed(2)},${(ORB[1] - BOSS_Y).toFixed(2)},${ORB[2].toFixed(2)});
    float grain = vn(bossLocal.xy * 2.7 + bossLocal.z) * .31 + vn(bossLocal.zy * 9.) * .09;
    float front = pow(wet,1.15) * 4.75 - length(q) + grain - .25;
    float dye = wet > .999 ? 1. : smoothstep(-.07,.15,front) * step(.001,wet);
    vec3 hue = .53 + .32 * cos(vec3(.15,2.24,4.34) + q.x * 1.22 + q.y * .9 + q.z * .86);
    float face = smoothstep(.30,.62,dot(vColor,vec3(.3,.5,.2)));
    float detail = smoothstep(1.52,1.65,bossLocal.z) * step(.01,bossLocal.y) * (1. - step(.95,bossLocal.y));
    gl_FragColor.rgb = mix(gl_FragColor.rgb,hue * (.55 + ramp * .45),dye * (1. - face) * (1. - detail * .74) * (1. - smoothstep(1.8,2.16,bossLocal.y)));
    float split = abs(sin(3.4 * atan(q.y,q.x) + q.z + grain * 5.));
    float seam = (1. - smoothstep(.025,.13,split)) * smoothstep(.2,.8,crack);
    gl_FragColor.rgb = mix(gl_FragColor.rgb,vec3(1.,.87,.58),seam);
    // 2페이즈: 아직 안 물든 곳이 붉은 보랏빛으로 맥박친다
    gl_FragColor.rgb = mix(gl_FragColor.rgb,vec3(.55,.12,.3),mad * (1. - dye) * (.35 + .15 * sin(clock * 6.)));
    #include <colorspace_fragment>`
  );
  boss.add(new T.Mesh(geometry, mat));

  // 패턴 바닥 예고: 반지름 1짜리 원·테두리를 늘려 쓴다(낙하 원 셋, 파도 고리, 안전지대의 빛나는 원 셋 + 광장 전체)
  const ringGeo = new T.CircleGeometry(1, 64), lineGeo = new T.RingGeometry(.96, 1, 64);
  const shadows = Array.from({ length: 3 }, () => {
    const disc = mesh(ringGeo, "#2b153a"), rim = mesh(lineGeo, "#ac79ba");
    for (const m of [disc, rim]) {
      m.material.transparent = true;
      m.material.depthWrite = false;
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      root.add(m);
    }
    return [disc, rim];
  });
  const inkRand = rng(1261), ink = new T.Group();
  const drops = Array.from({ length: 36 }, (_, i) => {
    const m = mesh(g.low, i % 3 ? "#392242" : "#72547b"), a = inkRand() * Math.PI * 2, r = Math.sqrt(inkRand()) * BOSS_RULE.rainRadius;
    m.scale.set(.09, .8, .09);
    ink.add(m);
    return { m, x: Math.cos(a) * r, z: Math.sin(a) * r, lag: inkRand() * .19 };
  });
  ink.visible = false;
  root.add(ink);
  // 안전지대: 광장 전체를 덮는 어두운 원과 그 위 빛나는 원 셋
  const flood = mesh(ringGeo, "#2b153a");
  const glows = [0, 1, 2].map(() => mesh(ringGeo, "#fff1a8"));
  for (const m of [flood, ...glows]) {
    m.material.transparent = true;
    m.material.depthWrite = false;
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    root.add(m);
  }
  flood.scale.setScalar(PLAZA + .5);

  const guardian = new T.Group(), crown = [], bird = new T.Group();
  const bigStar = mesh(star(), "#ffe19a");
  bigStar.scale.setScalar(1.56);
  guardian.add(bigStar, bird);
  part(crown, g.pole, GOLD, 0, 1.42, .12, .47, .28, .42);
  for (const x of [-.33, 0, .33]) part(crown, g.cone, GOLD, x, 1.66 + (x === 0 ? .14 : 0), .27, .18, .42, .18);
  for (const x of [-.33, .33]) part(crown, g.ball, "#62445d", x, .12, .48, .085, .15, .08);
  part(crown, g.ball, "#c66c74", 0, -.14, .5, .14, .055, .06);
  guardian.add(new T.Mesh(merge(crown), material({ FIGURE: 1 })));
  const plumage = [];
  part(plumage, g.ball, "#d0efff", 0, 0, 0, .28, .22, .43);
  part(plumage, g.ball, "#fff4df", 0, .15, .27, .2, .22, .22);
  for (const s of [-1, 1]) part(plumage, g.ball, "#93bde9", s * .31, .05, -.03, .36, .09, .17, 0, s * .38, s * .36);
  part(plumage, g.cone, GOLD, 0, .13, .48, .1, .19, .1, Math.PI / 2);
  bird.add(new T.Mesh(merge(plumage), material({ FIGURE: 1 })));
  const shadow = new T.Group(), shade = [];
  part(shade, g.ball, INK, 0, 0, 0, .52, .42, .39);
  for (const s of [-1, 1]) {
    part(shade, g.ball, "#b0a5b1", s * .27, -.12, 0, .31, .2, .25);
    part(shade, g.ball, "#fff2dc", s * .124, .072, .37, .058, .081, .035);
  }
  shadow.add(new T.Mesh(merge(shade), material({ FIGURE: 1 })));
  root.add(guardian, shadow);
  guardian.visible = shadow.visible = false;

  const random = rng(5118), spray = new T.Group();
  const petals = Array.from({ length: 66 }, (_, i) => {
    const m = mesh(g.low, PALETTE[i % PALETTE.length]), angle = random() * Math.PI * 2;
    m.material.transparent = true;
    m.material.depthWrite = false;
    spray.add(m);
    return { m, x: Math.cos(angle), z: Math.sin(angle), r: 3 + random() * 38, y: 1 + random() * 7, s: .14 + random() * .47 };
  });
  spray.visible = false;
  root.add(spray);

  let target = 0, rage = false;
  return {
    state(b) {
      target = b.points / b.goal;
      rage = b.stage === 3 && target < 1;
    },
    // zone = {kind, spots: [[x, z, r]]} 또는 없음. progress 0→1이 되면 떨어진다.
    rain(zone, progress) {
      const safe = zone?.kind === "safe", wave = zone?.kind === "wave";
      flood.visible = safe;
      glows.forEach((m, i) => {
        m.visible = safe;
        if (!safe) return;
        const [x, z, r] = zone.spots[i];
        m.position.set(x, .05, z);
        m.scale.setScalar(r * (1 + .04 * Math.sin(progress * 30)));
        m.material.opacity = .45 + .3 * progress;
      });
      if (safe) (flood.position.y = .043), (flood.material.opacity = .2 + .55 * progress);
      // 파도: 정령 둘레 고리가 짙어지다 끝에 바깥으로 퍼진다(그 안이 맞는 자리)
      const spots = zone && !safe ? zone.spots : null;
      // 그림자가 가장 짙어질 때 잉크 방울이 바닥까지 떨어진다(낙하만).
      ink.visible = zone?.kind === "drop" && progress > .84;
      if (ink.visible) drops.forEach(({ m, x, z, lag }, i) => {
        const [cx, cz] = spots[i % spots.length], t = (progress - .84) / .16 - lag;
        m.visible = t > 0 && t < .79;
        m.position.set(cx + x, 8 * (1 - (t / .79) ** 2), cz + z);
      });
      shadows.forEach(([disc, rim], i) => {
        disc.visible = rim.visible = !!spots?.[i];
        if (!disc.visible) return;
        const [x, z, r] = spots[i], s = wave ? r * (.35 + .65 * progress) : r;
        disc.position.set(x, .045, z);
        rim.position.set(x, .047, z);
        disc.scale.setScalar(s);
        rim.scale.setScalar(s);
        disc.material.opacity = .19 + .66 * progress;
        rim.material.opacity = .56 + .30 * progress;
      });
    },
    update(dt) {
      wet.value = T.MathUtils.lerp(wet.value, target, 1 - Math.exp(-dt * 10));
      mad.value += ((rage ? 1 : 0) - mad.value) * Math.min(1, dt * 2);
    },
    purify(t) {
      wet.value = target = 1;
      rage = false;
      crack.value = T.MathUtils.smoothstep(t, .22, 2.2);
      boss.visible = t < 2.5;
      boss.scale.setScalar(1 + .1 * crack.value);
      sky.value = T.MathUtils.smoothstep(t, 3.2, 7.8);
      const u = T.MathUtils.smoothstep(t, 1.8, 7.3);
      spray.visible = u > 0 && u < 1;
      if (spray.visible) for (const { m, x, z, r, y, s } of petals) {
        m.position.set(x * (1 + u * r), 1.6 + Math.sin(u * Math.PI) * y - u * 1.4, z * (1 + u * r));
        m.scale.set(s * (1 + u * 2.5), s * (1 - .7 * u), s * (1 + u * 2.5));
        m.material.opacity = Math.sin(u * Math.PI) * .83;
      }
      const wake = T.MathUtils.smoothstep(t, 6.1, 8.1);
      guardian.visible = wake > 0;
      guardian.position.set(0, 1.9 + wake * 2.2 + .22 * Math.sin(t * 1.6), 0);
      guardian.scale.setScalar(wake);
      guardian.rotation.z = .18 * Math.sin(t * 2) * (1 - T.MathUtils.smoothstep(t, 11, 16));
      bird.position.set(2.25 + .28 * Math.sin(t * 2), .24 + Math.sin(t * 4) * .27, .55);
      bird.rotation.y = .7 + .5 * Math.cos(t * 2);
      const hide = T.MathUtils.smoothstep(t, 12.1, 14.5);
      shadow.visible = t >= 10.4 && hide < 1;
      shadow.position.set(1.7 + hide * 2.9, .55 - hide * .42, 1.5 - hide * 2.7);
      shadow.scale.setScalar(1 - hide * .55);
    },
  };
}
