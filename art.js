import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// 스타일별 색·선 기본값. 스타일을 바꾸면 이 값이 제어판에 덮어써진다.
export const looks = {
  base: { steps: 3, softness: 0.13, saturation: 1.12, light: 0.95, lightColor: "#fff0d5", shadow: "#7975ba", ink: "#2b2036", width: 0.034 },
  // 동화책 시안: 흰 눈, 옅은 하늘색 그늘, 따뜻한 빛, 진한 갈색 외곽선
  // 수채 동화: 부드러운 2단 명암, 옅은 보라 그늘, 종이처럼 밝은 빛, 세피아 선
  4: { steps: 2, softness: 0.3, saturation: 1.05, light: 1.16, lightColor: "#fff3dc", shadow: "#c3bfe8", ink: "#5d4b55", width: 0.022 },
  1: { steps: 3, softness: 0.07, saturation: 1.3, light: 1.08, lightColor: "#fff1d6", shadow: "#a9b2e6", ink: "#3a2630", width: 0.03 },
};
export const settings = {
  style: 4,
  ...looks[4],
  rim: 0.22,
  ao: 0.32,
  baked: 0.28,
  matcap: 0.1,
  outline: true,
  emission: 1,
  bloom: 0.58,
  snow: 340,
  resolution: 1,
  fov: 44,
  lod: true,
  range: 16,
  shade: 1,
};
export const uni = Object.fromEntries(
  Object.entries({
    mode: 4,
    bands: 3,
    soft: 0.13,
    sat: 1,
    rim: 0.22,
    ao: 0.32,
    baked: 0.28,
    matcap: 0.1,
    lux: 1,
    lamp: new T.Color(),
    shadow: new T.Color(),
    ink: new T.Color(),
    width: 0.023,
    glow: 1,
    clock: 0,
    gesture: 0,
    ceremony: 1,
    nightVillage: 0,
    plazaDim: 0,
    goldenReach: -8,
    foot: new T.Vector2(1e4, 1e4), // 걷는 눈사람 아래의 수채 그림자 중심
    village: 1, // 별빛 광장 전용 바닥 무늬·가로등 빛 웅덩이. 다른 장에서는 0
    pools: 1, // 원점 둘레 따뜻한 빛 웅덩이 세기(프롤로그 책상 장면은 0: 원점에 놓인 작은 책상이 온통 노래진다)
    // 색 되찾기 격자(paintgame.js가 채운다). 기본값은 1칸짜리 "모두 칠해짐"이라 게임 밖에서는 평소처럼 보인다.
    paint: Object.assign(new T.Data3DTexture(new Uint8Array([255]), 1, 1, 1), { format: T.RedFormat, needsUpdate: true }),
    paintMin: new T.Vector3(-1, -1, -1),
    paintSize: new T.Vector3(2, 2, 2),
    farFill: 1,
    // 장 마무리 물결(transition.js): restFrom에서 반지름 restWave(m)까지는 격자 안 표면도 모두 색을 되찾은 것으로 그린다.
    // 물체로 세지 않는 표면(물체 사이 땅, 물체 둘레 밖으로 나온 가지·지붕, 바깥 숲)이 장 끝 전경에 흰 채로 남지 않게 한다. 꺼짐 = -1e4
    restFrom: new T.Vector2(),
    restWave: -1e4,
  }).map(([k, value]) => [k, { value }]),
);
const vertex = `
attribute vec2 bake; varying vec2 vBake; varying vec3 vColor,vN,vP; varying float vDepth;
uniform float width,clock,gesture,mode;
 #ifdef FIGURE
 attribute float arm,ink;
 #endif 
void main(){
 bool book=mode==1.||mode==4.;
 vBake=bake; vec3 p=position;
 #ifdef FIGURE
 if(arm!=0.){vec2 pivot=vec2(arm*.36,.56);float a=arm*gesture*(.62+.42*sin(clock*6.));float co=cos(a),si=sin(a);p.xy=pivot+mat2(co,si,-si,co)*(p.xy-pivot);}
 #endif
 #if defined(INK)
 if(!book) p+=normal*width;
 #endif
 vec4 w=vec4(p,1.); vec3 n=normal;
 #ifdef USE_INSTANCING
 w=instanceMatrix*w; n=mat3(instanceMatrix)*n;
 #endif
 w=modelMatrix*w; vN=normalize(mat3(modelMatrix)*n);
 #ifdef INK
 // 동화책: 멀리 있어도 선이 사라지지 않게 거리에 비례해 월드 공간에서 두께를 준다.
 #ifdef FIGURE
 if(book) w.xyz+=vN*width*clamp(length(cameraPosition-w.xyz)*.035,.55,1.3);
 #else
 if(book) w.xyz+=vN*width*clamp(length(cameraPosition-w.xyz)*.075,.8,3.2);
 #endif
 #endif
 vP=w.xyz; vColor=color;
 vec4 view=viewMatrix*w; vDepth=-view.z; gl_Position=projectionMatrix*view;
 #if defined(INK) && defined(FIGURE)
 if(ink<.5) gl_Position=vec4(0.,0.,2.,1.); // 작은 부품의 외곽선은 화면 밖으로 버린다
 #endif
}`;
const fragment = `
varying vec3 vColor,vN,vP; varying float vDepth;
varying vec2 vBake; uniform float baked,matcap; uniform float mode,bands,soft,sat,rim,ao,lux,glow,ceremony,clock,village;
uniform vec3 shadow,ink,lamp;
uniform float nightVillage,plazaDim,goldenReach,pools;
 #ifndef FIGURE
uniform vec2 foot;
uniform sampler3D paint; uniform vec3 paintMin,paintSize; uniform float farFill,restWave; uniform vec2 restFrom;
 #ifdef SPIRIT
 uniform float awake;
 #endif
 #endif
float hsh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hsh(i),hsh(i+vec2(1,0)),f.x),mix(hsh(i+vec2(0,1)),hsh(i+1.),f.x),f.y);}
void main(){
 bool book=mode==1.||mode==4.;
 vec3 n=normalize(vN),c=vColor;
 float d=dot(n,normalize(vec3(-.48,.91,.36)))*.5+.5;
 float stages=max(2.,bands+(book?1.:0.));
 float a=d*(stages-1.);
 float brush=mode==4.?vn(vP.xz*1.3+vP.y*1.1):.5;
 if(mode==4.) a+=(brush-.5)*.50; // 수채: 그늘 경계를 붓으로 칠한 듯 흔들리게
 float edge=mode==2.?.019:soft+.012;
 float ramp=(floor(a)+smoothstep(.52-edge,.52+edge,fract(a)))/(stages-1.);
 if(mode==4.) ramp=smoothstep(.15,.95,a/(stages-1.)); // 수채: 칸 나눔 없이 부드럽게 번진 그늘
 #ifdef FIGURE
 if(mode==3.) ramp=floor(d*2.99)/2.;
 #endif
 if(mode==0.) {n=normalize(cross(dFdx(vP),dFdy(vP)));ramp=.25+.75*max(0.,dot(n,normalize(vec3(-.48,.91,.36))));}
 c*=mix(mode==0.?vec3(.56):shadow+vec3(.034),lamp*lux+.035,ramp);
 if(mode==3.){c=mix(c,c*vec3(.95,.91,1.12)+vec3(.015,.011,.028),.52);}
 if(mode==2.)c=mix(vec3(dot(c,vec3(.21,.72,.07))),c,1.24)*mix(.88,1.05,step(.55,d));
 if(mode!=0.&&mode!=4.){
 float grain=sin(vP.x*3.1+sin(vP.z*2.)+vP.y*4.);
 c*=1.+grain*(mode==2.?.009:.034);
 // 동화책: 종이 섬유처럼 잘게 얼룩진 질감
 if(book)c*=.975+.05*fract(sin(dot(floor(vP*22.),vec3(12.9898,78.233,37.719)))*43758.5453);
 c*=1.-ao*max(0.,-n.y);
 c*=mix(1.,vBake.x,ao)*mix(1.,vBake.y,baked);
 vec3 vn=normalize(mat3(viewMatrix)*n);
 c+=vec3(.86,.69,.49)*matcap*pow(max(0.,dot(vn,normalize(vec3(-.36,.58,.72)))),12.);
 c+=vec3(.15,.17,.29)*rim*pow(1.-max(dot(n,normalize(cameraPosition-vP)),0.),3.);
 }
 #ifndef FIGURE
 float pool=pools*exp(-.047*dot(vP.xz,vP.xz));
 if(village>.5) pool+=pools*(exp(-.22*dot(vP.xz-vec2(-8.1,4.9),vP.xz-vec2(-8.1,4.9)))+exp(-.22*dot(vP.xz-vec2(9.,1.9),vP.xz-vec2(9.,1.9))));
 #ifdef VILLAGE_SQUARE
 if(vP.y<.05 && n.y>.996 && dot(vP.xz,vP.xz)<225.){
 #else
 if(village>.5 && vP.y<.38 && n.y>.996 && dot(vP.xz,vP.xz)<225.){
 #endif
 vec2 pavement=vP.xz*vec2(.76,1.04);pavement.x+=.5*mod(floor(pavement.y),2.);
 vec2 cell=floor(pavement);vec2 tile=fract(pavement);tile=min(tile,1.-tile);
 float seam=smoothstep(.006,.035,min(tile.x,tile.y));
 float stone=fract(sin(dot(cell,vec2(17.13,47.77)))*4183.);
 c*=mix(.76,.89+stone*.17,seam);
 #ifdef VILLAGE_SQUARE
 // 나무와 선물 밑의 그늘은 바닥색에 직접 섞는다.
 float shade=nightVillage>0.?1.-smoothstep(5.,12.,dot(vP.xz,vP.xz)):1.-smoothstep(.2,2.,dot(vP.xz,vP.xz));
 c*=mix(vec3(1.),vec3(.38,.41,.61),shade);
 #endif
 }
 if(village>.5 && mode==4.&&n.y>.9&&vP.y<.4){
 float k=floor(atan(vP.x,vP.z)/.448799+.5);
 if(k<-6.) k=7.; // 각도 -π 근처는 뒤쪽 가로등(k=7)과 같은 자리
 if(k==0.) k=sign(vP.x)+(vP.x==0.?1.:0.);
 // 광장 둘레 가로등 13개 + 트리 앞 큰 등 두 개(±6.8, 10.5). 등불(LIGHT)과 같은 순서로 점등식 때 켜진다.
 vec2 ring=15.8*vec2(sin(k*.448799),cos(k*.448799)),big=vec2(sign(vP.x)*6.8,10.5);
 float lr=length(vP.xz-ring),lb=length(vP.xz-big);
 vec2 lp=lr<lb?ring:big;
 float ld=min(lr,lb)+(vn(vP.xz*1.4)-.5)*1.4;
 float on=smoothstep(.57+.14*sin(lp.x*.5),.68+.14*sin(lp.x*.5),ceremony);
 c=mix(min(c,vec3(1.)),vec3(1.,.7,.3),(1.-smoothstep(.7,3.4,ld))*.82*on); // 바닥은 이미 1을 넘게 밝아 곱하면 잘려서 흰색이 된다: 색을 섞는다
 }
 c*=book?mix(vec3(.93,.95,1.04),vec3(1.22,1.,.78),min(1.,pool*.8)):mix(vec3(.71,.66,.96),vec3(1.24,.95,.71),min(1.,pool*.86));
 #endif
 if(mode==4.){
 // 수채: 물체에 붙은 물감 농도 얼룩과 따뜻한·차가운 물감 섞임. 선·번짐·종이 결은 watercolor.js 후처리가 맡는다.
 // 한 번 구한 수채 얼룩을 번짐, 색 온도와 종이의 여백에도 공유한다.
 float stain=vn(vP.xz*.34+vP.y*.48);
 float wash=.58*stain+.42*brush;
 c*=mix(vec3(.86,.81,.86),vec3(1.20,1.18,1.12),wash);
 c*=mix(1.,vBake.x,ao)*mix(1.,vBake.y,baked);
 c*=1.-ao*max(0.,-n.y);
 #ifdef FIGURE
 // 직접광이 강한 왕궁에서도 흰 얼굴의 형태를 보존한다.
 c=mix(c,min(c,vec3(1.,.96,.97)),.81);
 #endif
 }
 // 동화책: 눈·돌처럼 무채색인 면은 그대로 두고 빨강·초록 같은 색만 채도를 올린다.
 float chroma=max(vColor.r,max(vColor.g,vColor.b))-min(vColor.r,min(vColor.g,vColor.b));
 c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,book?mix(1.,sat,smoothstep(.06,.25,chroma)):sat);
 c*=mix(.43,1.,ceremony);
 #ifdef LIGHT
 float delay=length(vP.xz)>6.?.57+.14*sin(vP.x*.5):vP.y*.046;
 float lit=smoothstep(delay,delay+.11,ceremony);
 c=mix(vColor*.095,vColor*(1.+glow*.42)*vec3(1.12,.82,.69),lit);
 #endif
 if(nightVillage>0.){
 float d=length(vP.xz);
 float gold=1.-smoothstep(goldenReach-4.,goldenReach+4.,d);
 float wave=(1.-smoothstep(.4,3.5,abs(d-goldenReach)))*smoothstep(0.,8.,goldenReach);
 float air=mix(.66,.90,gold)*(1.-plazaDim*.30*(1.-smoothstep(4.,18.,d)));
 // 야경의 청보라 그늘을 유지한 채 점등 파동과 트리 주변만 호박색으로 비춘다.
 float warmth=gold*(1.-smoothstep(2.,13.,d));
 c*=mix(vec3(.47,.61,1.06),vec3(.97,.88,.84),gold*.58+warmth*.42)*air;
 c+=(warmth*.23+wave)*vec3(.19,.105,.022);
 #ifdef LIGHT
 c=mix(c,vColor*(1.05+.75*gold),1.-plazaDim*.72*(1.-smoothstep(5.,16.,d)));
 #endif
 #ifdef TREE_LIGHT
 c=mix(vColor*.08,vColor*(1.25+glow*.65),gold);
 #elif defined(TREE_STAR)
 c=mix(vColor*.50,vColor*(1.25+glow*.65),gold);
 #endif
 }
 #ifndef FIGURE
 if(mode==4.){
 // 색 되찾기: 아직 색을 못 찾은 곳은 연필 스케치로 그린다. paint 격자 값(0~1)이 되찾은 정도. 눈사람(FIGURE)은 늘 색이 있다.
 vec3 g=(vP-paintMin)/paintSize;
 float f=all(greaterThanEqual(g,vec3(0.)))&&all(lessThanEqual(g,vec3(1.)))?max(texture(paint,g).r,1.-smoothstep(restWave-5.,restWave,length(vP.xz-restFrom))):farFill;
 #ifdef SPIRIT
 f=max(f,awake); // 깨어난 정령은 움직여도 색이 그대로(spirits.js)
 #endif
 // 격자(0.5m) 모양이 드러나지 않게 큰 얼룩 + 잔 번짐 두 겹 잡음으로 경계를 흔든다.
 // 완전히 마른 종이나 복원이 끝난 곳은 어느 잡음값에서도 경계가 생기지 않는다.
 float edgeN=brush;
 if(f>0. && f<1.) edgeN=brush*.6+vn(vP.zx*4.3-vP.y*3.1+7.)*.4;
 float wet=smoothstep(.4,.6,f+(edgeN-.5)*.55);
 if(wet>=1.){
   c*=.96+.08*brush;
 }else{
   float l=dot(vColor,vec3(.3,.59,.11));
   vec3 sk=mix(vec3(.55,.54,.68),vec3(.965,.93,.86),ramp)*(.76+.24*l);
   sk*=1.-.1*step(.5,fract((gl_FragCoord.x-gl_FragCoord.y)*.15))*(1.-smoothstep(.25,.6,ramp)); // 그늘에만 연필 빗금
   sk*=mix(.43,1.,ceremony);
   #ifdef BACKDROP
   sk=mix(sk,vec3(.97,.95,.91),.72); // 칠할 수 없는 배경: 빗금 없이 옅은 밑그림(색을 넣지 않고 칠할 물체와 구별)
   #endif
   // 번진 가장자리는 안료가 고여 진한 테두리로 남는다(수채화의 마른 테두리). 테두리 안쪽은 종이 결 얼룩.
   float rim=smoothstep(.0,.25,wet)*(1.-smoothstep(.35,.8,wet));
   // 복원된 면 안쪽은 선명하게, 아직 젖은 경계에는 얇은 금빛 종이 여백을 남긴다.
   float fringe=4.*wet*(1.-wet);
   c=mix(sk,c*(.96+.08*brush),wet)*(1.-.32*rim);
   c+=vec3(.22,.125,.032)*fringe*smoothstep(.26,.75,brush);
 }
 if(vP.y<.08 && n.y>.94 && village<.5){
   vec2 offset=(vP.xz-foot)*vec2(1.42,1.94);
   float contact=1.-smoothstep(.09,1.04,dot(offset,offset)+.11*(brush-.5));
   c*=mix(vec3(1.),vec3(.49,.50,.68),contact);
 }
 }
 #endif
 #ifdef INK
 c=mix(ink,vColor,book?.06:mode==2.?.008:.066);
 #endif
 if(nightVillage>0.) c=mix(c,vec3(.058,.085,.213),smoothstep(21.,100.,vDepth)*.69);
 else if(mode==4.) c=mix(c,vec3(.6,.58,.8),smoothstep(23.,92.,vDepth)*.58); else c=book?mix(c,vec3(.16,.22,.45),smoothstep(38.,105.,vDepth)*.6):mix(c,vec3(.090,.096,.235),smoothstep(32.,98.,vDepth)*.76);
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
}`;
export function material(flags = {}) {
  return new T.ShaderMaterial({
    vertexColors: true,
    uniforms: uni,
    defines: flags,
    vertexShader: vertex,
    fragmentShader: fragment,
    side: flags.INK ? T.BackSide : T.FrontSide,
  });
}
export function syncArt() {
  let s = settings,
    u = uni;
  for (let [k, v] of Object.entries({
    mode: s.style,
    bands: s.steps,
    soft: s.softness,
    sat: s.saturation,
    rim: s.rim,
    ao: s.ao,
    baked: s.baked,
    matcap: s.matcap,
    lux: s.light,
    width: s.width * (s.style === 2 ? 1.65 : 1),
    glow: s.emission,
  }))
    u[k].value = v;
  for (let [k, v] of [
    ["shadow", s.shadow],
    ["lamp", s.lightColor],
    ["ink", s.ink],
  ])
    u[k].value.set(v);
}
export const shape = {
  ball: new T.SphereGeometry(1, 18, 12),
  low: new T.SphereGeometry(1, 11, 7),
  box: new T.BoxGeometry(),
  cone: new T.ConeGeometry(1, 1, 22),
  pole: new T.CylinderGeometry(1, 1, 1, 18),
  disc: new T.CylinderGeometry(1, 1, 1, 64),
  ring: new T.TorusGeometry(1, 0.16, 10, 28),
  gem: new T.IcosahedronGeometry(1, 0),
};
// 크롬북 그래픽 부담(2026-12-07): 작은 물체(가장 긴 축 배율 1.5 이하)는 둘레 조각 수를 줄인 도형으로 만든다(삼각형 약 −45%).
// 크게 늘린 도형(눈 둔덕 등)은 가장자리가 각져 보여 원래 도형을 쓴다.
const lighter = new Map([
  [shape.ball, new T.SphereGeometry(1, 12, 8)],
  [shape.low, new T.SphereGeometry(1, 8, 5)],
  [shape.cone, new T.ConeGeometry(1, 1, 12)],
  [shape.pole, new T.CylinderGeometry(1, 1, 1, 10)],
  [shape.disc, new T.CylinderGeometry(1, 1, 1, 32)],
  [shape.ring, new T.TorusGeometry(1, 0.16, 6, 16)],
]);
const dummy = new T.Object3D();
export function part(
  list,
  geo,
  color,
  x,
  y,
  z,
  sx = 1,
  sy = sx,
  sz = sx,
  rx = 0,
  ry = 0,
  rz = 0,
) {
  dummy.position.set(x, y, z);
  dummy.scale.set(sx, sy, sz);
  dummy.rotation.set(rx, ry, rz);
  dummy.updateMatrix();
  if (lighter.has(geo) && Math.max(Math.abs(sx), Math.abs(sy), Math.abs(sz)) <= 1.5) geo = lighter.get(geo);
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  g.applyMatrix4(dummy.matrix);
  let source = g.getAttribute("color"),
    bake = new Float32Array(g.attributes.position.count * 2).fill(1);
  if (source)
    for (let i = 0; i < source.count; i++) {
      bake[i * 2] = source.getX(i);
      bake[i * 2 + 1] = source.getY(i);
    }
  for (let key of Object.keys(g.attributes))
    if (!["normal", "position"].includes(key)) g.deleteAttribute(key);
  g.setAttribute("bake", new T.BufferAttribute(bake, 2));
  let tint = color?.isColor ? color : new T.Color(color),
    colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
  g.setAttribute("color", new T.BufferAttribute(colors, 3));
  list.push(g);
}
// 칠할 장면을 한 덩어리 대신 size m 칸으로 나눠 합친다: 화면 밖 칸은 그리지 않는다(모양은 같다). 32m는 그리기 호출이 너무 늘어 64m.
export function mergeMesh(list, mat, size = 64) {
  const cells = new Map(), box = new T.Box3(), c = new T.Vector3();
  for (const g of list) {
    box.setFromBufferAttribute(g.attributes.position).getCenter(c);
    const key = Math.floor(c.x / size) + "," + Math.floor(c.z / size);
    (cells.get(key) ?? cells.set(key, []).get(key)).push(g);
  }
  const group = new T.Group();
  for (const part of cells.values()) {
    // 첫 프레임은 화면 밖 칸도 그려 GPU에 미리 올린다(장 끝 컷신 카메라가 처음 보는 칸을 올리느라 멈추지 않게).
    const mesh = new T.Mesh(merge(part), mat);
    mesh.frustumCulled = false;
    mesh.onAfterRender = () => {
      mesh.frustumCulled = true;
      delete mesh.onAfterRender;
    };
    group.add(mesh);
  }
  return group;
}
export function merge(list) {
  let g = mergeGeometries(list);
  list.forEach((item) => item.dispose());
  return g;
}
export function rng(seed) {
  return () =>
    ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296;
}
export function star() {
  let path = new T.Shape();
  for (let i = 0; i < 10; i++) {
    let a = Math.PI / 2 + (i * Math.PI) / 5,
      r = i % 2 ? 0.45 : 1;
    path[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r);
  }
  path.closePath();
  return new T.ExtrudeGeometry(path, {
    depth: 0.26,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.07,
    bevelThickness: 0.06,
  });
}
