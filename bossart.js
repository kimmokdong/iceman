import * as T from "three";
import { material, merge, part, rng, shape as g, star, uni } from "./art.js";
import { BOSS_RULE, BOSS_Y, ORB, orbRadius } from "./bossfight.js";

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
  const wet = { value: 0 }, crack = { value: 0 }, mat = material({ FIGURE: 1 });
  mat.uniforms = { ...uni, wet, crack };
  mat.vertexShader = "varying vec3 bossLocal;\n" + mat.vertexShader.replace("vBake=bake;", "bossLocal=position; vBake=bake;");
  mat.fragmentShader = "varying vec3 bossLocal; uniform float wet,crack;\n" + mat.fragmentShader.replace(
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
    #include <colorspace_fragment>`
  );
  boss.add(new T.Mesh(geometry, mat));

  const orb = new T.Mesh(g.ball, new T.ShaderMaterial({
    uniforms: { clock: uni.clock },
    vertexShader: "varying vec3 n; varying vec3 p; void main(){p=position;n=normalize(normalMatrix*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `uniform float clock; varying vec3 n; varying vec3 p;
      void main(){
        float swirl=atan(p.y,p.x)+sin(p.z*5.+clock*2.)*.7-clock*1.7;
        vec3 color=.65+.35*cos(swirl+vec3(.15,2.24,4.34));
        float glint=smoothstep(.77,.98,dot(normalize(n),normalize(vec3(-.44,.51,.75))));
        gl_FragColor=vec4(mix(color,vec3(1.,.98,.84),.35+glint*.61),1.);
        #include <colorspace_fragment>
      }`,
  }));
  orb.position.set(ORB[0], ORB[1] - BOSS_Y, ORB[2]);
  orb.visible = false;
  boss.add(orb);
  const arms = [];
  for (const s of [-1, 1]) {
    part(arms, g.ball, INK, s * 1.17, -.37, 1.67, 1.28, .43, .45, 0, s * .37, s * .24);
    part(arms, g.ball, "#514258", s * .35, -.29, 2.1, .65, .58, .46, 0, 0, s * .24);
  }
  const cover = new T.Mesh(merge(arms), material({ FIGURE: 1 }));
  cover.visible = false;
  boss.add(cover);
  const ringGeo = new T.CircleGeometry(BOSS_RULE.rainRadius, 64), lineGeo = new T.RingGeometry(BOSS_RULE.rainRadius - .09, BOSS_RULE.rainRadius, 64);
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

  let target = 0;
  return {
    state(b) {
      target = b.points / b.goal;
      cover.visible = target < 1 && b.action === "cover";
      orb.visible = target < 1 && !cover.visible;
      orb.scale.setScalar(orbRadius(b));
    },
    rain(spots, progress) {
      // 그림자가 가장 짙어질 때 잉크 방울이 바닥까지 떨어진다.
      ink.visible = !!spots && progress > .84;
      if (ink.visible) drops.forEach(({ m, x, z, lag }, i) => {
        const [cx, cz] = spots[i % spots.length], t = (progress - .84) / .16 - lag;
        m.visible = t > 0 && t < .79;
        m.position.set(cx + x, 8 * (1 - (t / .79) ** 2), cz + z);
      });
      shadows.forEach(([disc, rim], i) => {
        disc.visible = rim.visible = !!spots;
        if (!spots) return;
        const [x, z] = spots[i];
        disc.position.set(x, .045, z);
        rim.position.set(x, .047, z);
        disc.material.opacity = .19 + .66 * progress;
        rim.material.opacity = .56 + .30 * progress;
      });
    },
    update(dt) {
      wet.value = T.MathUtils.lerp(wet.value, target, 1 - Math.exp(-dt * 10));
    },
    purify(t) {
      wet.value = target = 1;
      orb.visible = false;
      cover.visible = false;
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
