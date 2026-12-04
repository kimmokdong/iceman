import * as T from "three";
import { shape as g, star, uni } from "./art.js";

function relief(points, depth = 0.09) {
  const path = new T.Shape();
  points.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  return new T.ExtrudeGeometry(path, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.035,
    bevelSegments: 1,
  });
}
export function castleGate(p, l, cx, cz) {
  // 성문 아치는 중앙 통로를 비워 두고 돌 하나씩 쌓는다.
  const metal = "#493742";
  p(g.box, "#646987", cx, 4.12, cz - 3.5, 7.6, 2.4, 1.15);
  p(g.box, "#b0bad6", cx, 5.35, cz - 3.5, 7.9, 0.23, 1.4);
  for (let tower of [-1, 0, 1]) {
    let x = cx + tower * 2.9,
      y = tower ? 5 : 7;
    p(g.pole, "#7e819d", x, y * 0.5, cz - 6, 1.16, y, 1.16);
    p(g.cone, "#434e83", x, y + 1.3, cz - 6, 1.4, 2.7, 1.4);
    l(g.box, "#ffc575", x, y - 0.7, cz - 4.87, 0.48, 0.88, 0.12);
  }
  for (let s of [-1, 1]) {
    let x = cx + s * 4.0;
    p(g.pole, "#646384", x, 3.4, cz, 1.7, 6.8, 1.7);
    p(g.pole, "#9691af", x, 6.7, cz, 1.91, 0.55, 1.91);
    for (let j = 0; j < 8; j++) {
      let a = (j * Math.PI) / 4;
      p(
        g.box,
        "#8e8fab",
        x + Math.sin(a) * 1.6,
        7.22,
        cz + Math.cos(a) * 1.6,
        0.66,
        0.82,
        0.66,
        0,
        a,
      );
      p(
        g.box,
        "#dbd9ec",
        x + Math.sin(a) * 1.6,
        7.65,
        cz + Math.cos(a) * 1.6,
        0.73,
        0.14,
        0.73,
        0,
        a,
      );
    }
    p(g.pole, "#686a9a", x, 8.25, cz, 1.04, 2.1, 1.04);
    p(g.cone, "#363a76", x, 10.63, cz, 1.58, 3.4, 1.58);
    p(g.cone, "#bcbde7", x, 11.09, cz, 1.09, 2.52, 1.09);
    l(g.box, "#ffbd54", x, 8.38, cz + 1, 0.44, 0.81, 0.1);
    p(g.pole, metal, x, 12.56, cz, 0.055, 0.95, 0.055);
    p(
      relief([
        [0, 0],
        [0.85, -0.18],
        [0, -0.38],
      ]),
      "#e6af58",
      x,
      12.95,
      cz,
      1,
    );
  }
  for (let j = 0; j < 13; j++) {
    let a = ((j + 0.5) * Math.PI) / 13;
    p(
      g.box,
      ["#7e7792", "#8a829e"][j % 2],
      cx + Math.cos(a) * 2.7,
      2.55 + Math.sin(a) * 2.7,
      cz,
      0.85,
      0.97,
      1.45,
      0,
      0,
      a - Math.PI * 0.5,
    );
  }
  for (let s of [-1, 1])
    p(g.box, "#71728c", cx + s * 2.75, 1.4, cz, 1.1, 2.8, 1.5);
  for (let k = 0; k < 5; k++)
    p(
      g.box,
      "#c8c4de",
      cx,
      0.1 + k * 0.12,
      cz + 5.1 - k * 0.83,
      5,
      0.2 + k * 0.24,
      0.87,
    );
}

export function landmarks(p, l) {
  const ornament = star(),
    red = "#bc193e",
    gold = "#ffc449",
    metal = "#493742";
  const beam = (a, b, w, color) => {
    let v = new T.Vector3(...a),
      u = new T.Vector3(...b),
      d = u.clone().sub(v),
      m = v.lerp(u, 0.5),
      r = new T.Euler().setFromQuaternion(
        new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          d.clone().normalize(),
        ),
      );
    p(g.box, color, m.x, m.y, m.z, w, d.length(), w, r.x, r.y, r.z);
  };
  const bow = relief([
    [0, 0.12],
    [-0.62, 0.46],
    [-0.79, 0.38],
    [-0.83, -0.19],
    [-0.71, -0.27],
    [0, -0.13],
    [0.71, -0.27],
    [0.83, -0.19],
    [0.79, 0.38],
    [0.62, 0.46],
  ]);
  const tail = relief([
    [-0.12, 0.07],
    [-0.52, -0.64],
    [-0.3, -0.58],
    [-0.21, -0.76],
    [0.05, -0.13],
    [0.25, -0.78],
    [0.36, -0.57],
    [0.58, -0.66],
    [0.14, 0.04],
  ]);
  function ribbon(x, y, z, s, angle) {
    p(bow, red, x, y, z, s, s, s, 0, angle);
    p(tail, "#a51838", x, y - 0.08 * s, z, s, s, s, 0, angle);
    p(g.ball, "#e02b47", x, y, z + 0.08, 0.17 * s, 0.2 * s, 0.15 * s);
  }
  // 실크 리본의 앞·뒷면과 금 테두리를 나선형 곡면으로 만든다.
  for (let strip = 0; strip < 3; strip++) {
    let pts = [],
      indices = [];
    for (let j = 0; j <= 160; j++) {
      let f = j / 160,
        a = f * Math.PI * 6 + 0.68,
        h = 1.85 + 8.6 * f,
        r = 4.06 * (1 - f * 0.9),
        w = 0.61 * (1 - f * 0.46),
        offset = strip === 1 ? w * 0.5 : strip === 2 ? -w * 0.5 : 0,
        half = strip ? 0.024 : w * 0.5;
      for (let sign of [-1, 1])
        pts.push(
          Math.sin(a) * (r + (strip ? 0.035 : 0)),
          h + offset + sign * half,
          Math.cos(a) * (r + (strip ? 0.035 : 0)),
        );
      if (j) {
        let k = j * 2;
        indices.push(k - 2, k, k - 1, k - 1, k, k + 1);
      }
    }
    let geom = new T.BufferGeometry();
    geom.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    p(geom, strip ? gold : red, 0, 0, 0);
    geom.dispose();
  }
  for (let j = 0; j < 12; j++) {
    let f = (j + 0.36) / 12,
      a = f * Math.PI * 6 + 0.68 + 0.32 * Math.sin(j * 1.3),
      r = 4.18 * (1 - f * 0.9);
    let x = Math.sin(a) * r,
      z = Math.cos(a) * r,
      y = 1.85 + 8.6 * f;
    if (j % 2 === 0) ribbon(x, y, z, 0.91 - f * 0.36, a);
    else l(ornament, "#ffba3b", x, y, z, 0.45, 0.45, 0.45, 0, a);
  }
  ribbon(-1.29, 5.0, 2.43, 1.08, -0.38);
  ribbon(0.73, 8.35, 1.15, 0.8, 0.4);
  p(g.disc, "#82414c", 0, 0.69, 0, 4.75, 0.4, 4.75);
  p(g.disc, "#e2a44f", 0, 0.9, 0, 4.83, 0.11, 4.83);
  p(g.disc, "#dfc5ce", 0, 0.99, 0, 4.72, 0.12, 4.72);
  // 중앙 진입 방향을 비워 관객 사이로 트리를 읽을 수 있게 한다.
  // 바닥의 줄눈은 art.js의 월드 좌표 셰이더에서 그린다.
  castleGate(p, l, 10, -27);
  function lantern(x, z, height, size) {
    let y = height,
      frame = metal;
    p(g.pole, frame, x, height * 0.5, z, 0.1, height, 0.1);
    p(g.pole, "#926640", x, 0.27, z, 0.26, 0.54, 0.26);
    p(
      new T.CylinderGeometry(0.4, 0.23, 0.16, 4),
      frame,
      x,
      y - 0.43 * size,
      z,
      size,
      size,
      size,
      0,
      0.785,
    );
    l(
      new T.CylinderGeometry(0.33, 0.25, 0.65, 4),
      "#ffc868",
      x,
      y,
      z,
      size,
      size,
      size,
      0,
      0.785,
    );
    for (let sx of [-1, 1])
      for (let sz of [-1, 1])
        beam(
          [x + sx * 0.18 * size, y - 0.34 * size, z + sz * 0.18 * size],
          [x + sx * 0.24 * size, y + 0.34 * size, z + sz * 0.24 * size],
          0.047 * size,
          frame,
        );
    p(
      new T.ConeGeometry(0.49, 0.36, 4),
      frame,
      x,
      y + 0.5 * size,
      z,
      size,
      size,
      size,
      0,
      0.785,
    );
    p(g.gem, "#bb8548", x, y + 0.74 * size, z, 0.097 * size);
  }
  const pennant = relief([
    [-0.48, 0.58],
    [0.48, 0.58],
    [0.48, -0.36],
    [0, -0.67],
    [-0.48, -0.36],
  ]);
  for (let s of [-1, 1]) {
    let x = s * 6.8,
      z = 10.5;
    lantern(x, z, 3.65, 1.48);
    beam([x, 3.08, z], [x + s * 1.16, 3.08, z], 0.07, metal);
    p(pennant, "#9f294b", x + s * 0.71, 2.43, z, 0.98, 1.08, 1);
    l(ornament, "#ffdfaa", x + s * 0.71, 2.45, z + 0.13, 0.23, 0.23, 0.23);
  }
  // 겨울 시장의 지붕·줄무늬 차양·상품을 가까운 거리에서도 입체로 읽게 한다.
  function kiosk(x, z, theme) {
    p(g.box, "#78493d", x, 0.65, z, 3.5, 1.3, 1.65);
    p(g.box, "#be895b", x, 1.36, z, 3.85, 0.18, 1.95);
    for (let s of [-1, 1])
      p(g.box, "#633e39", x + s * 1.55, 2.04, z, 0.16, 2.95, 0.16);
    p(g.box, "#a65d43", x, 3.1, z, 3.65, 0.86, 1.64);
    for (let s of [-1, 1]) {
      p(
        g.box,
        "#75404a",
        x + s * 0.91,
        3.74,
        z,
        2.11,
        0.22,
        2.08,
        0,
        0,
        -s * 0.39,
      );
      p(
        g.box,
        "#ded8e9",
        x + s * 0.91,
        3.86,
        z,
        2.16,
        0.16,
        2.17,
        0,
        0,
        -s * 0.39,
      );
    }
    for (let j = 0; j < 9; j++) {
      let tint = j % 2 ? "#ffe4c6" : theme;
      p(g.box, tint, x + (j - 4) * 0.42, 2.73, z + 0.8, 0.42, 0.21, 1.25, 0.23);
      p(g.low, tint, x + (j - 4) * 0.42, 2.52, z + 1.37, 0.225, 0.19, 0.13);
    }
    for (let j = 0; j < 6; j++) {
      let xx = x + (j - 2.5) * 0.47;
      p(
        g.pole,
        j % 2 ? "#a53b43" : "#e5c785",
        xx,
        1.58,
        z + 0.4,
        0.13,
        0.35,
        0.13,
      );
      p(g.ring, "#e2bd86", xx + 0.15, 1.58, z + 0.4, 0.093, 0.105, 0.08);
    }
    l(ornament, "#ffa845", x, 3.27, z + 0.9, 0.41, 0.41, 0.41);
    lantern(x - 1.65, z + 0.9, 2.16, 0.83);
  }
  kiosk(-8.1, 4.9, "#c8434d");
  kiosk(9, 1.9, "#b63b48");
  const stageX = 10.7,
    stageZ = -8;
  p(g.box, "#7d3e3b", stageX, 2.0, stageZ - 1.55, 5.1, 3.05, 0.36);
  for (let s of [-1, 1]) {
    p(
      g.box,
      "#ae3042",
      stageX + s * 2.1,
      1.98,
      stageZ - 1.23,
      0.72,
      3.3,
      0.33,
      0,
      0,
      -s * 0.12,
    );
    p(
      g.box,
      "#824a42",
      stageX + s * 1.38,
      4.02,
      stageZ,
      3.22,
      0.27,
      3.75,
      0,
      0,
      -s * 0.39,
    );
    p(
      g.box,
      "#e4d8e2",
      stageX + s * 1.38,
      4.18,
      stageZ,
      3.27,
      0.16,
      3.85,
      0,
      0,
      -s * 0.39,
    );
  }
  l(ornament, "#ffbf4d", stageX, 4.19, stageZ + 1.9, 0.51, 0.51, 0.51);
  for (let k = 0; k < 9; k++)
    l(
      g.ball,
      "#ffd27c",
      stageX + (k - 4) * 0.57,
      3.45 + 0.38 * Math.cos((k - 4) * 0.63),
      stageZ + 1.82,
      0.095,
    );
}

export function lightHalos(scene, locations) {
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(locations, 3));
  const mat = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    blending: T.AdditiveBlending,
    uniforms: { ...uni, spread: { value: 0.58 } },
    vertexShader: `varying float y;void main(){y=position.y;vec4 v=modelViewMatrix*vec4(position,1.);v.z+=.31;gl_Position=projectionMatrix*v;gl_PointSize=clamp(750./max(1.,-v.z),4.,95.);}`,
    fragmentShader: `uniform float spread,glow,ceremony;varying float y;void main(){float r=length(gl_PointCoord-.5)*2.;float alpha=pow(max(0.,1.-r),3.)*spread*glow*smoothstep(.13,.22,ceremony-y*.028);gl_FragColor=vec4(1.,.53,.13,alpha);}`,
  });
  const points = new T.Points(geo, mat);
  scene.add(points);
  return mat;
}
export function nightSky(scene, restored = false) {
  const sky = new T.Mesh(
    new T.SphereGeometry(135, 64, 32),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: uni,
      vertexShader: `varying float height;varying vec3 q;void main(){q=normalize(position);height=q.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      // 귀환 이후 밤하늘: 그라데이션 위에 해시로 작은 별(격자 칸마다 10%, 칸 안 자리도 해시). 지평선 쪽은 흐리게, 천천히 반짝인다.
      fragmentShader: restored ? `varying float height;varying vec3 q;uniform float clock;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){
        vec3 c=mix(vec3(.047,.078,.254),vec3(.014,.023,.091),smoothstep(-.03,.68,height));
        vec2 u=q.xz/(1.+max(q.y,0.))*90.,i=floor(u),f=fract(u)-.5-(vec2(hs(i+7.1),hs(i+3.3))-.5)*.6;
        float r=hs(i),s=step(.9,r)*smoothstep(.17,.02,length(f))*smoothstep(.04,.3,height)*(.7+.3*sin(clock*1.7+r*60.));
        c+=vec3(1.,.93,.78)*s*(.5+5.*(r-.9));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }` : `varying float height;varying vec3 q;uniform float mode,ceremony,farFill;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}
void main(){float h=smoothstep(-.02,.39,height);vec3 horizon=mode==2.?vec3(.105,.083,.29):(mode==1.||mode==4.)?vec3(.16,.24,.52):vec3(.18,.14,.30);vec3 c=mix(horizon,(mode==1.||mode==4.)?vec3(.02,.045,.17):vec3(.012,.018,.087),h);if(mode==4.){vec2 u=q.xz/(q.y+.35);c=mix(vec3(.78,.72,.9),vec3(.17,.18,.5),pow(h,.8));float b=vn(u*1.6)*.6+vn(u*5.)*.4;c=mix(c,vec3(.48,.38,.7),.35*smoothstep(.45,.8,b));c=mix(c,vec3(.86,.82,.93),.3*(1.-smoothstep(.2,.55,b))*(1.-h));c*=.94+.1*vn(u*14.);c=mix(mix(vec3(.9,.88,.91),vec3(.72,.72,.8),h),c,farFill);}gl_FragColor=vec4(c*mix(.72,1.,ceremony),1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  sky.renderOrder = -5;
  scene.add(sky);
  const moon = new T.Mesh(
    new T.SphereGeometry(1, 36, 20),
    new T.MeshBasicMaterial({ color: "#ffdf92" }),
  );
  // 종이로 오린 달: 납작한 원판을 광장 쪽으로 세운다.
  moon.position.set(-23, 22, -65);
  moon.scale.set(4.35, 4.35, 0.3);
  moon.lookAt(0, 22, 0);
  scene.add(moon);
  // 동화책 시안처럼 달 주위에 부드러운 후광을 둔다.
  const glow = document.createElement("canvas");
  glow.width = glow.height = 128;
  const gc = glow.getContext("2d"),
    gr = gc.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,236,170,.55)");
  gr.addColorStop(0.35, "rgba(255,226,150,.22)");
  gr.addColorStop(1, "rgba(255,220,140,0)");
  gc.fillStyle = gr;
  gc.fillRect(0, 0, 128, 128);
  const halo = new T.Sprite(
    new T.SpriteMaterial({ map: new T.CanvasTexture(glow), transparent: true, depthWrite: false, blending: T.AdditiveBlending }),
  );
  halo.position.copy(moon.position).multiplyScalar(1.06); // 달 원판 뒤에 두어 원판을 반만 밝히지 않게 한다.
  halo.scale.setScalar(26);
  halo.renderOrder = -4;
  scene.add(halo);
}
