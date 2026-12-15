// 엔딩 「우리가 완성한 동화책」(PRD 16장): 밤 마을 트리 앞에서 요정이 부르고 → 반원 3줄 단체사진(이름 표시, 구석에 작은 그림자 정령) →
// 찰칵(흰빛) → 수채 삽화 → 책상 위 동화책의 마지막 쪽이었음 → 첫 쪽으로 돌아가 겨울 숲부터 한 쪽씩 넘김 → 책이 덮이고 표지(학급명).
// 연출은 모두 재생 위치 t의 함수다: 늦게 들어와도, 건너뛰어도 같은 순간이면 같은 그림이다. 카메라·자막·박자는 cutscenes.js(END).
// 쪽 그림은 이 화면이 찍어 둔 것(transition.js pages, 메모리만, 서버로 보내지 않음). 없는 쪽은 장 원화나 기본 삽화로 대신한다.
import * as T from "three";
import { material, merge, part, shape as g, uni } from "./art.js";
import { END, PAGE_PIC, PHOTO_CAMERA } from "./cutscenes.js";
import { buildDesk } from "./prologue.js";
import { paintFairy } from "./fairy.js";
import { pages } from "./transition.js";
import { L } from "./lines.js"; // 게임 속 글은 대사.md에서 읽는다

const clamp = (u) => Math.max(0, Math.min(1, u)),
  ramp = (t, a, b) => {
    const u = clamp((t - a) / (b - a));
    return u * u * (3 - 2 * u);
  },
  TITLES = [L("K-1", "겨울 숲"), L("K-2", "시간이 멈춘 마을"), L("K-3", "잉크에 잠긴 왕궁"), L("K-4", "다시 빛난 트리"), L("K-5", "신나는 축제")],
  // 그 쪽을 찍지 못한 화면(늦게 들어옴·새로고침)의 대신 그림: 1~3장 원화 띠, 점등식·축제는 마을 삽화
  SPARE = ["/assets/ui/strip-1-color.png", "/assets/ui/strip-2-color.png", "/assets/ui/strip-3-color.png", "/assets/village-illustration.webp", "/assets/village-illustration.webp"],
  PW = 512, // 쪽 그림 판(1.22 × 1.6m)
  PH = 669,
  PIC = { x: 24, y: 69, w: 464, h: 261 }, // 쪽 안 사진 칸(cutscenes.js PAGE_PIC과 같은 자리)
  PHOTO_W = 1280, // 단체사진(16:9)
  WATERCOLOR = "saturate(1.15) contrast(1.05) sepia(0.12)", // 장 전환 삽화(style.css #storyBook)와 같은 느낌
  DESK = { nightVillage: 0, shadow: "#b9a7c9", lamp: "#fff0d8", pools: 0 }, // 프롤로그 책상과 같은 빛
  SHADE = [11.2, 9.5]; // 작은 그림자 정령: 앞줄 오른쪽 끝 바깥(사진 구석)

// render(scene, camera): 화면에 그린다(수채 후처리). canvas: 렌더러 캔버스. figures(): 사진에 나올 눈사람 [{key, mesh, name}].
// cls(): 학급명(선생님이 바꾸면 표지도 바뀐다). onSkip: 혼자 놀기 건너뛰기(방에서는 null)
export function endingScene({ scene, camera, canvas, render, figures, cls, onSkip }) {
  const keep = { nightVillage: uni.nightVillage.value, shadow: "#" + uni.shadow.value.getHexString(), lamp: "#" + uni.lamp.value.getHexString(), pools: uni.pools.value };
  const look = (v) => {
    uni.nightVillage.value = v.nightVillage;
    uni.shadow.value.set(v.shadow);
    uni.lamp.value.set(v.lamp);
    uni.pools.value = v.pools;
  };
  const born = performance.now();

  // ── 밤 마을: 요정과 작은 그림자 정령(3장 정화 컷신의 회색 그림자) ──
  const fairy = paintFairy(scene),
    shade = shadowSpirit(),
    tmp = new T.Vector3(),
    fly = new T.CatmullRomCurve3([[0, 11.6, 0.8], [2, 8.2, 3.2], [1.5, 4.5, 4.6]].map((v) => new T.Vector3(...v)));
  shade.position.set(SHADE[0], 0.5, SHADE[1]);
  shade.rotation.y = Math.atan2(-SHADE[0], PHOTO_CAMERA.pos[2] - SHADE[1]);
  scene.add(shade);
  const fairyAt = (t, out) => {
    fly.getPoint(ramp(t, 0, END.call + 0.5), out); // 트리 꼭대기에서 앞으로 내려온다
    out.lerp(tmp.set(3.3, 4.5, 6.4), ramp(t, END.line, END.line + 2.5)); // 사진에서는 반 위 오른쪽
    out.y += Math.sin(t * 2.2) * 0.12;
    return out;
  };

  // ── 책상 위 동화책(prologue.js 책상을 다시 쓴다): 앞표지를 다 펼치고 팝업은 접는다 ──
  const desk = buildDesk(),
    book = desk.bookRoot;
  book.rotation.y = 0;
  desk.pop.visible = false;
  desk.print.visible = false;
  desk.hinge.rotation.z = Math.PI;
  const plane = new T.PlaneGeometry(1.22, 1.6).rotateX(-Math.PI / 2),
    under = new T.PlaneGeometry(1.22, 1.6).rotateX(Math.PI / 2),
    blank = new T.MeshBasicMaterial({ color: "#efe6d4" });
  // 넘기는 쪽 다섯 장(겨울 숲 ~ 축제): 책등(앞표지와 같은 축)을 돌아 넘어간다. 오른쪽에서는 앞 쪽이 위, 왼쪽에서는 나중에 넘긴 쪽이 위.
  // 높이: 오른쪽 0.176~0.184(종이 묶음 0.175 위), 왼쪽 0.236~0.244(펼친 앞표지 안쪽 0.235 위)
  const leaves = TITLES.map((title, k) => {
    const p = page(() => title),
      pivot = new T.Group(),
      d = 0.026 + 0.002 * k,
      front = new T.Mesh(plane, new T.MeshBasicMaterial({ map: p.tex })),
      back = new T.Mesh(under, blank);
    pivot.position.set(-0.65, 0.21, 0);
    front.position.set(0.66, -d, 0);
    back.position.set(0.66, -d - 0.0006, 0);
    pivot.add(front, back);
    book.add(pivot);
    return { ...p, pivot };
  });
  // 마지막 쪽(단체사진): 종이 묶음 바로 위
  const last = page(() => L("K-7", "{학급} 단체사진", { 학급: cls() })),
    lastMesh = new T.Mesh(plane, new T.MeshBasicMaterial({ map: last.tex }));
  lastMesh.position.set(PAGE_PIC.x, PAGE_PIC.y - book.position.y, 0);
  book.add(lastMesh);
  // 표지 글씨: 앞표지 바깥면(별 위·아래)
  const title = label(1.12, 0.34, (c, w, h) => {
      c.fillStyle = "#7a2338";
      c.font = "800 78px 'Malgun Gothic', sans-serif";
      c.fillText(L("K-6", "우리가 되찾은 크리스마스"), w / 2, h / 2 + 4, w - 60);
    }),
    credit = label(1.12, 0.38, (c, w, h) => {
      c.fillStyle = "#6d5a63";
      c.font = "700 44px 'Malgun Gothic', sans-serif";
      c.fillText(L("K-8", "이야기를 완성한 사람들"), w / 2, h * 0.3, w - 60);
      c.fillStyle = "#7a2338";
      c.font = "800 92px 'Malgun Gothic', sans-serif";
      c.fillText(cls(), w / 2, h * 0.68, w - 60);
    });
  title.mesh.position.set(0.65, 0.04, -0.6);
  credit.mesh.position.set(0.65, 0.04, 0.5);
  desk.hinge.add(title.mesh, credit.mesh);
  let shownCls = cls();

  // ── 쪽 그림 모으기: 찍어 둔 그림(캔버스·data URL), 없으면 대신 그림 ──
  const kinds = TITLES.map((_, k) => (pages[k] ? "찍음" : "대체")),
    pics = [];
  TITLES.forEach((_, k) => {
    const src = pages[k] ?? SPARE[k];
    if (typeof src !== "string") return void leaves[k].paint((pics[k] = src));
    const img = new Image();
    img.onload = () => leaves[k].paint((pics[k] = img));
    img.onerror = () => leaves[k].paint(null);
    img.src = src;
  });

  // ── 화면 덮개: 찰칵 흰빛, 멈춘 삽화, 이름표, 저장·건너뛰기 단추 ──
  const flash = Object.assign(document.createElement("div"), { id: "endingFlash" }),
    still = Object.assign(document.createElement("div"), { id: "endingStill" }),
    names = Object.assign(document.createElement("div"), { id: "endingNames" }),
    save = Object.assign(document.createElement("button"), { type: "button", className: "skipCut endingSave", textContent: "사진 내려받기", hidden: true }),
    skip = onSkip && Object.assign(document.createElement("button"), { type: "button", className: "skipCut", textContent: "건너뛰기 ▸" });
  save.onclick = download;
  if (skip) skip.onclick = onSkip;
  document.body.append(flash, still, names, save, ...(skip ? [skip] : []));
  const tags = new Map(); // key → 이름표
  const photoCam = camera.clone();
  let photo = null,
    view = null,
    waving = null;

  function nameTags(on) {
    const seen = new Set();
    if (on)
      for (const f of figures()) {
        if (!f.mesh.visible) continue;
        let tag = tags.get(f.key);
        if (!tag) names.append((tag = document.createElement("span"))), tags.set(f.key, tag);
        if (tag.textContent !== f.name) tag.textContent = f.name; // 이름은 글자로만(설계 10장)
        tmp.copy(f.mesh.position).setY(1.5).project(camera);
        if (tmp.z > 1) continue;
        seen.add(f.key);
        tag.style.transform = `translate(${((tmp.x + 1) / 2) * innerWidth}px, ${((1 - tmp.y) / 2) * innerHeight}px) translate(-50%, -100%)`;
      }
    for (const [key, tag] of tags) tag.hidden = !seen.has(key);
  }
  // 단체사진: 사진 카메라 자리에서 마을을 그려 작은 캔버스로(수채 느낌, 이름 글씨까지). 늦게 들어온 화면도 같은 자리에서 찍는다.
  function takePhoto() {
    look(keep);
    fairy.update(END.snap, fairyAt, true);
    shade.visible = true;
    photoCam.aspect = camera.aspect;
    // 세로로 긴 화면을 16:9로 자를 때도 별과 맨 앞줄이 사진 안에 남게 한다.
    photoCam.zoom = Math.min(1, camera.aspect * 9 / 16);
    photoCam.position.set(...PHOTO_CAMERA.pos);
    photoCam.lookAt(...PHOTO_CAMERA.look);
    photoCam.updateProjectionMatrix();
    photoCam.updateMatrixWorld();
    render(scene, photoCam);
    const c = Object.assign(document.createElement("canvas"), { width: PHOTO_W, height: (PHOTO_W * 9) / 16 }),
      x = c.getContext("2d");
    x.filter = WATERCOLOR;
    cover(x, canvas, { x: 0, y: 0, w: c.width, h: c.height });
    x.filter = "none";
    // 이름표: 화면 비율이 16:9가 아니어도 사진 칸 기준으로
    const sw = canvas.width, sh = canvas.height, s = Math.max(c.width / sw, c.height / sh);
    x.font = "700 15px 'Malgun Gothic', sans-serif";
    x.textAlign = "center";
    x.textBaseline = "middle";
    const group = figures().filter((f) => f.mesh.visible);
    c.dataset.people = String(group.length);
    for (const f of group) {
      tmp.copy(f.mesh.position).setY(1.5).project(photoCam);
      const px = ((tmp.x + 1) / 2) * sw * s + (c.width - sw * s) / 2,
        py = ((1 - tmp.y) / 2) * sh * s + (c.height - sh * s) / 2 - 12,
        w = Math.min(78, x.measureText(f.name).width + 14);
      x.fillStyle = "rgba(251, 246, 236, 0.85)";
      x.beginPath();
      x.roundRect(px - w / 2, py - 12, w, 24, 8);
      x.fill();
      x.fillStyle = "#3b3145";
      x.fillText(f.name, px, py + 1, w - 12);
    }
    // 가장자리가 바랜 종이 사진처럼
    const v = x.createRadialGradient(c.width / 2, c.height / 2, c.height * 0.45, c.width / 2, c.height / 2, c.width * 0.62);
    v.addColorStop(0, "rgba(120, 90, 60, 0)");
    v.addColorStop(1, "rgba(120, 90, 60, 0.32)");
    x.fillStyle = v;
    x.fillRect(0, 0, c.width, c.height);
    photo = pages[5] = c;
    last.paint(c);
    const img = new Image();
    img.alt = "";
    img.src = c.toDataURL("image/jpeg", 0.9);
    still.replaceChildren(img);
  }
  // 마지막 쪽 → 첫 쪽으로 돌아가기(나중 쪽부터), 그다음 첫 쪽부터 한 쪽씩 넘긴다
  function leafAngle(k, t) {
    const back = END.rewind + (TITLES.length - 1 - k) * 0.25,
      turn = END.turn + k * END.gap;
    return t < turn ? Math.PI * (1 - ramp(t, back, back + 0.7)) : Math.PI * ramp(t, turn, turn + 1.3);
  }
  function download() {
    const w = 1600, h = 1060, c = Object.assign(document.createElement("canvas"), { width: w, height: h }), x = c.getContext("2d");
    x.fillStyle = "#f6efe1";
    x.fillRect(0, 0, w, h);
    x.textAlign = "center";
    x.fillStyle = "#7a2338";
    x.font = "800 52px 'Malgun Gothic', sans-serif";
    x.fillText(L("K-6", "우리가 되찾은 크리스마스"), w / 2, 78);
    x.fillStyle = "#6d5a63";
    x.font = "700 28px 'Malgun Gothic', sans-serif";
    x.fillText(`${L("K-8", "이야기를 완성한 사람들")}: ${cls()}`, w / 2, 124);
    [...TITLES, L("K-7", "{학급} 단체사진", { 학급: cls() })].forEach((t, k) => {
      const box = { x: 60 + (k % 3) * 500, y: 170 + Math.floor(k / 3) * 440, w: 480, h: 270 };
      x.fillStyle = "#e9e0cf";
      x.fillRect(box.x, box.y, box.w, box.h);
      const pic = k < 5 ? pics[k] : photo;
      if (pic) fit(x, pic, box);
      x.fillStyle = "#57505c";
      x.font = "700 28px 'Malgun Gothic', sans-serif";
      x.fillText(t, box.x + box.w / 2, box.y + box.h + 46);
    });
    c.toBlob((blob) => {
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "우리가 완성한 동화책.png" });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, "image/png");
  }

  return {
    // t: 엔딩 재생 위치(초). 끝(표지)에서는 dur로 계속 부른다.
    frame(t) {
      const deskOn = t >= END.snap;
      const zoom = deskOn ? 1 : 1 - ramp(t, END.line, END.line + 3) * (1 - Math.min(1, camera.aspect * 9 / 16));
      if (camera.zoom !== zoom) {
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
      }
      view = deskOn ? desk.scene : null;
      // 사진: 찰칵 순간에 찍는다. 늦게 들어온 화면은 다른 학생 자리를 받은 뒤(1.2초) 찍는다.
      if (!photo && t >= END.snap - 0.05 && (t < END.snap + 0.5 || performance.now() - born > 1200)) takePhoto();
      look(deskOn ? DESK : keep);
      fairy.update(t, fairyAt, !deskOn);
      fairy.root.rotation.set(0, 0, 0); // 화면(사진 카메라)을 본다
      shade.visible = !deskOn;
      shade.position.y = 0.5 + Math.abs(Math.sin(t * 2.4)) * 0.12;
      // 줄 서서 손을 흔든다. 방의 눈사람 몸짓은 online.js가 프레임마다 정하므로 그 뒤에 덮어쓴다.
      waving = t >= END.line && t < END.snap;
      if (waving || t < END.snap + 1) for (const f of figures()) f.mesh.material.uniforms.gesture.value = waving ? 1 : 0;
      nameTags(t >= END.line && t < END.snap);
      flash.style.opacity = t >= END.snap - 0.05 ? 1 - ramp(t, END.snap, END.snap + 0.8) : 0;
      still.style.opacity = deskOn ? 1 - ramp(t, END.back - 0.8, END.back) : 0;
      // 책: 덮이는 동안 왼쪽 쪽들이 앞표지와 함께 오른쪽으로 넘어간다
      const shut = Math.PI * (1 - ramp(t, END.close, END.close + 1.8));
      desk.hinge.rotation.z = shut;
      leaves.forEach((l, k) => {
        l.pivot.rotation.z = Math.min(leafAngle(k, t), shut);
        l.pivot.visible = shut > 0.01;
      });
      lastMesh.visible = shut > 0.01;
      if (cls() !== shownCls) {
        shownCls = cls();
        credit.paint();
        last.paint(photo);
      }
      save.hidden = t < END.close + 3;
      if (skip) skip.hidden = t >= END.dur;
    },
    view: () => view,
    wave: () => waving, // 시험용
    photo: () => photo,
    info: () => ({ kinds, photo: !!photo, cls: shownCls }), // 시험용: 쪽마다 찍은 그림인지 대신 그림인지
    download,
    dispose() {
      flash.remove();
      still.remove();
      names.remove();
      save.remove();
      skip?.remove();
    },
  };

  // 쪽 그림 판: 종이, 사진 칸, 쪽 이름. paint(그림)을 다시 부르면 다시 그린다.
  function page(caption) {
    const c = Object.assign(document.createElement("canvas"), { width: PW, height: PH }),
      tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    const paint = (img) => {
      const x = c.getContext("2d");
      x.fillStyle = "#f6efe1";
      x.fillRect(0, 0, PW, PH);
      x.strokeStyle = "#e2d6bf";
      x.lineWidth = 3;
      x.strokeRect(10, 10, PW - 20, PH - 20);
      x.fillStyle = "#e9e0cf";
      x.fillRect(PIC.x, PIC.y, PIC.w, PIC.h);
      if (img) fit(x, img, PIC);
      x.textAlign = "center";
      x.fillStyle = "#57505c";
      x.font = "700 34px 'Malgun Gothic', sans-serif";
      x.fillText(caption(), PW / 2, PIC.y + PIC.h + 72, PW - 60);
      x.fillStyle = "#c9a86a";
      x.font = "28px serif";
      x.fillText("✦", PW / 2, PIC.y + PIC.h + 124);
      tex.needsUpdate = true;
    };
    paint(null);
    return { tex, paint };
  }
}

// 엔딩 쪽 그림 찍기(점등식·축제): 방금 그린 화면을 작은 16:9 캔버스로(메모리만)
export function shrink(src, w = 640) {
  const c = Object.assign(document.createElement("canvas"), { width: w, height: Math.round((w * 9) / 16) });
  cover(c.getContext("2d"), src, { x: 0, y: 0, w: c.width, h: c.height });
  return c;
}
// 그림을 칸에 맞춘다: 장 원화 띠(가로로 아주 긴 그림)는 다 보이게, 나머지는 칸을 꽉 채워 잘라서
function fit(x, img, box) {
  const w = img.naturalWidth || img.width,
    h = img.naturalHeight || img.height;
  if (w / h > 3) {
    const s = Math.min(box.w / w, box.h / h);
    x.drawImage(img, box.x + (box.w - w * s) / 2, box.y + (box.h - h * s) / 2, w * s, h * s);
  } else cover(x, img, box);
}
function cover(x, img, box) {
  const w = img.naturalWidth || img.width,
    h = img.naturalHeight || img.height,
    s = Math.max(box.w / w, box.h / h),
    sw = box.w / s,
    sh = box.h / s;
  x.drawImage(img, (w - sw) / 2, (h - sh) / 2, sw, sh, box.x, box.y, box.w, box.h);
}
// 표지 글씨 판: 크림색 종이 띠에 가운데 맞춤 글씨
function label(w, h, draw) {
  const W = 1024,
    H = Math.round((W * h) / w),
    c = Object.assign(document.createElement("canvas"), { width: W, height: H }),
    tex = new T.CanvasTexture(c),
    mesh = new T.Mesh(new T.PlaneGeometry(w, h).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: tex }));
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const paint = () => {
    const x = c.getContext("2d");
    x.clearRect(0, 0, W, H);
    x.fillStyle = "#f6efe1";
    x.fillRect(0, 0, W, H);
    x.strokeStyle = "#e8b84a";
    x.lineWidth = 10;
    x.strokeRect(14, 14, W - 28, H - 28);
    x.textAlign = "center";
    x.textBaseline = "middle";
    draw(x, W, H);
    tex.needsUpdate = true;
  };
  paint();
  return { mesh, paint };
}
// 작은 그림자 정령: 3장 정화 컷신의 회색 그림자(bossart.js)와 같은 모양
function shadowSpirit() {
  const list = [];
  part(list, g.ball, "#665b70", 0, 0, 0, 0.52, 0.42, 0.39);
  for (const s of [-1, 1]) {
    part(list, g.ball, "#b0a5b1", s * 0.27, -0.12, 0, 0.31, 0.2, 0.25);
    part(list, g.ball, "#fff2dc", s * 0.124, 0.072, 0.37, 0.058, 0.081, 0.035);
  }
  return new T.Mesh(merge(list), material({ FIGURE: 1 }));
}
