import * as T from "three";

// 수채 동화 후처리: 장면을 한 번 그린 뒤 그 그림 위에 연필 선, 물감 번짐, 안료 고임, 종이 결을 다시 칠한다.
const noiseFns = `
float hs(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);} // sin 해시는 화면 좌표처럼 큰 값에서 사선 줄무늬가 생긴다
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+1.),f.x),f.y);}
`;
// 화면 자리에만 매인 잡음(시간·장면과 무관)은 화면 크기가 바뀔 때 한 번만 구워 두 장에 담는다(크롬북 GPU 부담, 2026-12-07).
// A: 번짐 x·y(±4px → 0~1), 덜 칠한 틈 얼룩, 물 얼룩 지수(−0.5). B: 종이 결, 연필 굵기, 흑연 거칠기, 종이 여백 흔들림.
const noiseFragment = `
uniform float scale,which;
${noiseFns}
void main(){
 vec2 q=gl_FragCoord.xy/scale;
 if(which<.5){
  vec2 bleed=(vec2(vn(q*.011),vn(q*.011+17.))-.5)*6.+(vec2(vn(q*.06+3.),vn(q*.06+9.))-.5)*2.;
  gl_FragColor=vec4(bleed/8.+.5,vn(q*.05+7.),.5+.45*(vn(q*.0045)-.5)+.2*(vn(q*.017+5.)-.5));
 }else gl_FragColor=vec4(vn(q*.42)*.55+vn(q*1.1)*.3+vn(q*.13)*.15,vn(q*.02),vn(q*1.3),vn(q*.008));
}`;
const fragment = `
uniform sampler2D tColor,tDepth,tNoiseA,tNoiseB;
uniform vec2 res;
uniform float near,far,scale,glowK;
varying vec2 vUv;
${noiseFns}
vec3 col(vec2 uv){return pow(max(texture2D(tColor,uv).rgb,0.),vec3(1./2.2));}
float zat(vec2 uv){float d=texture2D(tDepth,uv).x;return near*far/(far-d*(far-near));}
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
void main(){
 // 모든 크기는 CSS 픽셀 기준이라 해상도 배율이 바뀌어도 그림체가 같다.
 vec2 q=gl_FragCoord.xy/scale,px=scale/res;
 vec4 nA=texture2D(tNoiseA,vUv),nB=texture2D(tNoiseB,vUv);
 // 1. 물감 번짐: 색만 종이 결을 따라 몇 픽셀 밀려서 선과 어긋난다.
 vec2 bleed=(nA.xy-.5)*8.;
 vec2 uv=vUv+bleed*px;
 vec3 c=col(uv),o=col(vUv);
 vec3 b=vec3(0.);
 for(int i=0;i<8;i++){float a=float(i)*.785398;b+=col(uv+vec2(cos(a),sin(a))*3.*px);}
 b/=8.;
 // 전구·창문·별처럼 스스로 빛나는 곳은 선과 얼룩을 피하고 주변으로 빛이 번진다.
 float light=smoothstep(.78,.92,max(o.r,max(o.g,o.b)))*smoothstep(.12,.3,max(o.r,max(o.g,o.b))-min(o.r,min(o.g,o.b)));
 // 2. 안료 고임: 같은 면 안의 색 경계만 살짝 진해진다(군중 둘레 회색 테두리 방지로 약하게).
 c*=1.-clamp(abs(lum(b)-lum(c))*.9,0.,.16)*(1.-light);
 // 2-1. 칠이 덜 된 틈: 앞 물체 윤곽 안쪽에 종이가 드문드문 남는다(번진 좌표 기준이라 연필 선과 어긋난다).
 float zc=zat(uv),gap=0.;
 for(int i=0;i<4;i++){float a=float(i)*1.5708+.6;gap=max(gap,zat(uv+vec2(cos(a),sin(a))*2.6*px)-zc);}
 // 종이색을 주변 밝기에 맞춰 낮춰야 점등식 어두운 단계에서 흰 테두리처럼 뜨지 않는다. 먼 산·탑에는 넣지 않는다.
 vec3 bare=min(vec3(.985,.965,.925),vec3(lum(b)*1.25+.08));
 c=mix(c,bare,smoothstep(.04,.12,gap/zc)*smoothstep(.38,.62,nA.z)*.75*(1.-light)*(1.-smoothstep(28.,60.,zc)));
 // 3. 물 얼룩: 넓은 영역의 물감 농도가 고르지 않다.
 c=pow(c,vec3(nA.w+.5));
 c=mix(vec3(lum(c)),c,1.14);
 // 4. 종이 결과 입자: 종이 골짜기에 안료가 더 낀다(어두운 색일수록 더 거칠게).
 float paper=nB.x;
 c*=1.-(paper-.5)*(.08+.26*(1.-lum(c)));
 // 5. 가장 밝은 곳은 칠하지 않은 종이로 남긴다.
 c=mix(c,vec3(.985,.965,.925),smoothstep(.82,.96,lum(c))*.7*(1.-light));
 // 6. 연필 선: 깊이가 꺾이는 곳(윤곽·주름)과 같은 면 안에서 어두워지는 색 경계에 가늘고 옅게.
 float r=.9+nB.y*.7;
 vec2 dx=vec2(r,0.)*px,dy=vec2(0.,r)*px;
 float z=zat(vUv),zl=zat(vUv-dx),zr=zat(vUv+dx),zd=zat(vUv-dy),zu=zat(vUv+dy);
 float zmin=min(z,min(min(zl,zr),min(zd,zu)));
 float crease=max(abs(zl+zr-2.*z),abs(zd+zu-2.*z))/zmin;
 float edge=smoothstep(.015,.08,crease);
 vec3 cl=col(vUv-dx),cr=col(vUv+dx),cd=col(vUv-dy),cu=col(vUv+dy);
 float darker=step(lum(o),lum(cl+cr+cd+cu)*.25+.01); // 색 경계선은 어두운 쪽에만 긋는다
 float white=smoothstep(.86,.96,max(max(lum(cl),lum(cr)),max(lum(cd),lum(cu)))); // 눈송이처럼 흰 점 둘레에는 색 경계선을 긋지 않는다
 edge=max(edge,.45*darker*(1.-white)*smoothstep(.2,.45,length(cr-cl)+length(cu-cd)));
 edge*=(1.-smoothstep(28.,75.,zmin))*(1.-light); // 먼 산·별과 빛나는 점에는 선을 긋지 않는다
 edge*=mix(.35,1.,smoothstep(.22,.42,vn(q*.045+zmin)))*(.6+.4*nB.z); // 끊어지고 흑연이 거친 선
 c=mix(c,c*vec3(.46,.44,.5),edge*.7);
 // 7. 빛 번짐: 주변 밝은 빛이 종이 위로 따뜻하게 스민다.
 vec3 glow=vec3(0.);
 if(glowK>0.)for(int i=0;i<8;i++){float a=float(i)*.785398+.39;vec3 g=col(vUv+vec2(cos(a),sin(a))*9.*px);glow+=g*smoothstep(.86,.97,max(g.r,max(g.g,g.b)))*smoothstep(.15,.35,max(g.r,max(g.g,g.b))-min(g.r,min(g.g,g.b)));}
 c+=vec3(1.,.78,.42)*glow*.09*glowK;
 // 8. 종이 여백: 화면 가장자리는 물감이 덜 닿아 종이색으로 바랜다.
 vec2 m=(vUv-.5)*vec2(res.x/res.y,1.);
 c=mix(c,vec3(.97,.95,.91),smoothstep(.62,1.,length(m)+(nB.w-.5)*.25)*.75);
 gl_FragColor=vec4(c,1.);
}`;

export function watercolor(renderer) {
  const size = renderer.getDrawingBufferSize(new T.Vector2()),
    target = new T.WebGLRenderTarget(size.x, size.y, {
      samples: 4,
      depthTexture: new T.DepthTexture(size.x, size.y),
    });
  target.texture.colorSpace = T.SRGBColorSpace;
  const mat = new T.ShaderMaterial({
      uniforms: {
        tColor: { value: target.texture },
        tDepth: { value: target.depthTexture },
        res: { value: size },
        near: { value: 0.1 },
        far: { value: 100 },
        scale: { value: 1 },
        glowK: { value: 1 }, // 빛 번짐 세기(품질 단계)
        tNoiseA: { value: null },
        tNoiseB: { value: null },
      },
      vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: fragment,
      depthTest: false,
      depthWrite: false,
    }),
    quad = new T.Mesh(new T.PlaneGeometry(2, 2), mat),
    post = new T.Scene(),
    flat = new T.Camera();
  quad.frustumCulled = false;
  post.add(quad);
  // 화면 자리 잡음 두 장(크기·배율이 바뀔 때만 다시 굽는다)
  const noiseOpts = { minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false },
    noise = [new T.WebGLRenderTarget(1, 1, noiseOpts), new T.WebGLRenderTarget(1, 1, noiseOpts)],
    noiseMat = new T.ShaderMaterial({
      uniforms: { scale: { value: 1 }, which: { value: 0 } },
      vertexShader: mat.vertexShader,
      fragmentShader: noiseFragment,
      depthTest: false,
      depthWrite: false,
    }),
    noiseScene = new T.Scene().add(Object.assign(new T.Mesh(quad.geometry, noiseMat), { frustumCulled: false }));
  mat.uniforms.tNoiseA.value = noise[0].texture;
  mat.uniforms.tNoiseB.value = noise[1].texture;
  let noiseKey = "";
  const bakeNoise = (scale) => {
    const key = size.x + "x" + size.y + "@" + scale;
    if (key === noiseKey) return;
    noiseKey = key;
    noiseMat.uniforms.scale.value = scale;
    noise.forEach((t, i) => {
      t.setSize(size.x, size.y);
      noiseMat.uniforms.which.value = i;
      renderer.setRenderTarget(t);
      renderer.render(noiseScene, flat);
    });
  };
  const paint = (scene, camera) => {
    renderer.getDrawingBufferSize(size);
    if (target.width !== size.x || target.height !== size.y)
      target.setSize(size.x, size.y);
    mat.uniforms.near.value = camera.near;
    mat.uniforms.far.value = camera.far;
    mat.uniforms.scale.value = renderer.getPixelRatio();
    bakeNoise(mat.uniforms.scale.value);
    // 연구 통계(그리기 호출·삼각형)가 마지막 후처리 패스 값으로 덮이지 않게 두 패스를 합산한다.
    renderer.info.autoReset = false;
    renderer.info.reset();
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(post, flat);
    renderer.info.autoReset = true;
  };
  // 품질 단계(설계 7-1): MSAA 표본 수와 빛 번짐 세기. 빛 번짐 0이면 8번 읽는 반복도 건너뛴다.
  paint.setQuality = ({ msaa, glow }) => {
    mat.uniforms.glowK.value = glow;
    if (target.samples !== msaa) {
      target.samples = msaa;
      target.dispose(); // 다음 그리기에서 새 표본 수로 다시 만든다
    }
  };
  return paint;
}
