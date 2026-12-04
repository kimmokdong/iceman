import * as T from "three";
import { rng, uni, settings } from "./art.js";
export function effects(scene, village = false) {
  const random = rng(370),
    count = 1600,
    flakes = new Float32Array(count * 3);
  for (let i = 0; i < flakes.length; i += 3) {
    flakes[i] = (random() - 0.5) * 68;
    flakes[i + 1] = random() * 26;
    flakes[i + 2] = (random() - 0.5) * 68;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(flakes, 3));
  const snow = new T.Points(
    geo,
    new T.ShaderMaterial({
      uniforms: { t: { value: 0 }, mode: uni.mode },
      vertexShader: `uniform float t,mode;varying float seed;void main(){seed=fract(sin(dot(position,vec3(12.9898,78.233,37.719)))*43758.5453);vec3 p=position;p.y=mod(p.y-t*.68,26.);p.x+=.45*sin(t*.5+p.z);vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=mode==4.?clamp((200.+420.*seed*seed)/-v.z,3.,22.):clamp(38./-v.z,1.,4.);}`,
      fragmentShader: `uniform float mode;varying float seed;void main(){vec2 d=gl_PointCoord-.5;
 if(mode==4.){float a=atan(d.y,d.x);float r=.36+.07*sin(a*3.+seed*20.)+.05*sin(a*5.-seed*31.);float l=length(d);if(l>r)discard;gl_FragColor=vec4(.99,.98,.95,(1.-smoothstep(r*.7,r,l))*.6+.4);return;}
 if(length(d)>.5)discard;gl_FragColor=vec4(.97,.97,1.,.83);}`,
      transparent: true,
      depthWrite: false,
    }),
  );
  snow.frustumCulled = false;
  scene.add(snow);
  const sparks = new Float32Array(270 * 3),
    tints = new Float32Array(sparks.length),
    vectors = [];
  for (let i = 0; i < 270; i++) {
    let a = random() * 6.28,
      b = Math.acos(2 * random() - 1);
    vectors.push([
      Math.sin(b) * Math.cos(a),
      Math.cos(b),
      Math.sin(b) * Math.sin(a),
    ]);
    new T.Color(["#ffd487", "#ff98b9", "#9debe3"][Math.floor(i / 90)]).toArray(
      tints,
      i * 3,
    );
  }
  let fireGeo = new T.BufferGeometry();
  fireGeo.setAttribute("position", new T.BufferAttribute(sparks, 3));
  fireGeo.setAttribute("color", new T.BufferAttribute(tints, 3));
  let fires = new T.Points(
    fireGeo,
    new T.PointsMaterial({
      size: 0.14,
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  fires.frustumCulled = false;
  scene.add(fires);
  const tailPositions = new Float32Array(270 * 6),
    tailColors = new Float32Array(270 * 6);
  for (let i = 0; i < 270; i++)
    for (let k = 0; k < 3; k++) {
      tailColors[i * 6 + k] = tints[i * 3 + k];
      tailColors[i * 6 + 3 + k] = tints[i * 3 + k] * 0.12;
    }
  const tailGeometry = new T.BufferGeometry();
  tailGeometry.setAttribute(
    "position",
    new T.BufferAttribute(tailPositions, 3),
  );
  tailGeometry.setAttribute("color", new T.BufferAttribute(tailColors, 3));
  const trails = new T.LineSegments(
    tailGeometry,
    new T.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  );
  trails.frustumCulled = false;
  scene.add(trails);
  let ribbon = new T.PlaneGeometry(95, 13, 72, 5),
    ribbonMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: { t: { value: 0 } },
      vertexShader: `varying vec2 uvv;uniform float t;void main(){uvv=uv;vec3 p=position;p.y+=3.*sin(p.x*.094+t*.25);p.z+=sin(p.x*.16)*3.;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader: `varying vec2 uvv;void main(){float a=sin(uvv.y*3.14159)*sin(uvv.x*3.14159)*(.40+.13*sin(uvv.x*147.));gl_FragColor=vec4(mix(vec3(.40,.91,.83),vec3(.73,.53,1.),uvv.x),a);}`,
    });
  let aurora = new T.Mesh(ribbon, ribbonMat);
  aurora.position.set(0, 13.5, -39);
  scene.add(aurora);
  return function (t, elapsed) {
    geo.setDrawRange(0, settings.snow);
    snow.material.uniforms.t.value = t;
    let event = elapsed >= 0;
    if (!village) uni.ceremony.value = event
      ? Math.min(1, Math.max(0.03, (elapsed - 3) / 5))
      : 1;
    snow.visible = !village || elapsed > 7;
    aurora.visible = fires.visible = trails.visible = event && elapsed > 7;
    ribbonMat.uniforms.t.value = t;
    if (fires.visible) {
      for (let i = 0; i < 270; i++) {
        let group = Math.floor(i / 90),
          phase = (elapsed + group * 1.1) % 3.6,
          rad = Math.min(phase, 1.6) * 3.6;
        for (let j = 0; j < 3; j++)
          sparks[i * 3 + j] =
            vectors[i][j] * rad +
            [
              [-13, 12.5, -15],
              [2, 15.2, -22],
              [15, 11.7, -12],
            ][group][j];
        sparks[i * 3 + 1] -= phase * phase * 0.55;
        for (let k = 0; k < 3; k++) {
          tailPositions[i * 6 + k] = sparks[i * 3 + k];
          tailPositions[i * 6 + 3 + k] =
            sparks[i * 3 + k] -
            vectors[i][k] * Math.min(rad * 0.4, 1.75) +
            (k === 1 ? phase * 0.12 : 0);
        }
      }
      fireGeo.attributes.position.needsUpdate =
        tailGeometry.attributes.position.needsUpdate = true;
    }
    return event && elapsed < 3 ? String(3 - Math.floor(elapsed)) : "";
  };
}
