import * as T from "three";
import { uni } from "./art.js";

// 그림 조각 진행 표시(PRD 7): 숫자 대신 그 장을 내려다본 작은 그림이 처음엔 연필 스케치였다가,
// 물체를 되찾은 자리부터 수채 물감이 번져 든다. 시간 제한은 없다(기획 비교 분석 「확정된 결정」).
const W = 440,
  H = 264;
export function pageCard({ renderer, scene, view, label, hide }) {
  const el = document.createElement("div");
  el.id = "pageCard";
  el.innerHTML =
    '<canvas width="' + W + '" height="' + H + '"></canvas>' +
    '<svg viewBox="0 0 224 136" aria-hidden="true"><path d="M112 2H210a12 12 0 0 1 12 12V122a12 12 0 0 1-12 12H14a12 12 0 0 1-12-12V14A12 12 0 0 1 14 2Z"/></svg>' +
    "<span>" + label + "</span>";
  el.setAttribute("aria-label", label + " 그림");
  const ctx = el.querySelector("canvas").getContext("2d"),
    layer = Object.assign(document.createElement("canvas"), { width: W, height: H }),
    lctx = layer.getContext("2d"),
    mask = Object.assign(document.createElement("canvas"), { width: W, height: H }),
    mctx = mask.getContext("2d"),
    settled = Object.assign(document.createElement("canvas"), { width: W, height: H }), // 다 번진 자국을 모아 둔 판
    sctx = settled.getContext("2d"),
    cam = new T.PerspectiveCamera(38, W / H, 0.5, 400),
    blobs = [];
  cam.position.set(...view.pos);
  cam.lookAt(...view.target);
  cam.updateMatrixWorld();
  let grey = null,
    colour = null,
    dirty = false;

  // 칠한 격자를 잠시 치우고(격자 밖 = farFill) 스케치판·완성판 두 장을 찍는다.
  function snap() {
    const target = new T.WebGLRenderTarget(W, H),
      buf = new Uint8Array(W * H * 4),
      keep = [uni.paintMin.value.clone(), uni.farFill.value],
      shown = hide.map((o) => o.visible);
    target.texture.colorSpace = T.SRGBColorSpace;
    hide.forEach((o) => (o.visible = false));
    uni.paintMin.value.set(1e5, 1e5, 1e5);
    const shot = (fill, filter) => {
      uni.farFill.value = fill;
      renderer.setRenderTarget(target);
      renderer.render(scene, cam);
      renderer.readRenderTargetPixels(target, 0, 0, W, H, buf);
      let img = new ImageData(W, H);
      for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); // 위아래 뒤집기
      let raw = Object.assign(document.createElement("canvas"), { width: W, height: H }),
        c = Object.assign(document.createElement("canvas"), { width: W, height: H }),
        cc = c.getContext("2d");
      raw.getContext("2d").putImageData(img, 0, 0);
      cc.filter = filter; // 후처리 없이 찍어 옅으므로 진하게. 한 번만 걸어 두고 매 프레임에는 필터를 쓰지 않는다
      cc.drawImage(raw, 0, 0);
      return c;
    };
    grey = shot(0, "brightness(0.9) contrast(1.6)");
    colour = shot(1, "contrast(1.2) saturate(1.5)");
    renderer.setRenderTarget(null);
    uni.paintMin.value.copy(keep[0]);
    uni.farFill.value = keep[1];
    hide.forEach((o, i) => (o.visible = shown[i]));
    target.dispose();
    dirty = true;
  }

  // 세상 좌표 원기둥을 그림 위 번짐 하나로: 물체보다 조금 넓게, 가장자리가 고르지 않게.
  const v = new T.Vector3();
  function blob(x, y, z, r, delay = 0) {
    v.set(x, y, z).project(cam);
    if (v.z > 1 || Math.abs(v.x) > 1.3 || Math.abs(v.y) > 1.3) return;
    let d = cam.position.distanceTo(new T.Vector3(x, y, z)),
      px = ((r + 0.8) / (d * Math.tan((cam.fov * Math.PI) / 360))) * (H / 2) * 1.4;
    blobs.push({
      x: ((v.x + 1) / 2) * W,
      y: ((1 - v.y) / 2) * H,
      r: Math.max(5, px),
      t: -delay,
      lobes: Array.from({ length: 5 }, () => [Math.random() - 0.5, Math.random() - 0.5, 0.55 + Math.random() * 0.45]),
    });
  }
  function stamp(c, b, k) {
    k = 1 - (1 - k) ** 3;
    for (let [ox, oy, s] of b.lobes) {
      let cx = b.x + ox * b.r * 0.8,
        cy = b.y + oy * b.r * 0.8,
        rr = b.r * s * k,
        g = c.createRadialGradient(cx, cy, 0, cx, cy, rr);
      g.addColorStop(0, "rgba(0,0,0,1)");
      g.addColorStop(0.72, "rgba(0,0,0,.9)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(cx - rr, cy - rr, rr * 2, rr * 2);
    }
  }
  // 다 번진 자국은 settled에 한 번 찍고 목록에서 뺀다. 매 프레임에는 번지는 중인 것만 다시 그린다.
  function paintMask() {
    for (let i = blobs.length - 1; i >= 0; i--)
      if (blobs[i].t >= 1.1) {
        stamp(sctx, blobs[i], 1);
        blobs.splice(i, 1);
      }
    mctx.globalCompositeOperation = "copy";
    mctx.drawImage(settled, 0, 0);
    mctx.globalCompositeOperation = "source-over";
    for (let b of blobs) if (b.t > 0) stamp(mctx, b, Math.min(1, b.t / 1.1));
  }
  function draw() {
    paintMask();
    ctx.drawImage(grey, 0, 0);
    lctx.globalCompositeOperation = "copy";
    lctx.drawImage(colour, 0, 0);
    lctx.globalCompositeOperation = "destination-in";
    lctx.drawImage(mask, 0, 0);
    ctx.drawImage(layer, 0, 0);
  }

  // 화면의 (sx, sy)에서 빛 방울이 그림으로 날아가 스민다.
  function fly(sx, sy) {
    let box = el.getBoundingClientRect(),
      dot = document.createElement("i");
    dot.className = "lightDrop";
    dot.style.transform = `translate(${sx}px, ${sy}px)`;
    document.body.append(dot);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => (dot.style.transform = `translate(${box.left + box.width / 2}px, ${box.top + box.height / 2}px) scale(.4)`)),
    );
    setTimeout(() => {
      dot.remove();
      pulse("sip");
    }, 900);
  }
  function pulse(name) {
    el.classList.remove(name);
    void el.offsetWidth;
    el.classList.add(name);
  }

  return {
    el,
    // 물체 하나를 되찾았다: 빛 방울이 날아온 뒤 그 자리가 물든다.
    restore(x, y, z, r, screen) {
      if (screen) fly(...screen);
      blob(x, y, z, r, screen ? 0.9 : 0);
    },
    // 색을 빼앗겨 미완성으로 돌아갔다(PRD 8-2): 그 자리 물감을 지워 다시 연필 그림으로
    fade(x, y, z, r) {
      v.set(x, y, z).project(cam);
      if (v.z > 1) return;
      let d = cam.position.distanceTo(new T.Vector3(x, y, z)),
        b = { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H, r: Math.max(5, ((r + 0.8) / (d * Math.tan((cam.fov * Math.PI) / 360))) * (H / 2) * 1.4), lobes: [[0, 0, 1]] };
      for (let i = blobs.length - 1; i >= 0; i--) if (Math.hypot(blobs[i].x - b.x, blobs[i].y - b.y) < b.r) blobs.splice(i, 1);
      sctx.globalCompositeOperation = "destination-out";
      stamp(sctx, b, 1);
      sctx.globalCompositeOperation = "source-over";
      dirty = true;
    },
    // 가까운 배경 한 겹: 그림이 반짝이고 그 나무들이 한꺼번에 물든다.
    wash(list) {
      list.forEach(([x, z, r, h], i) => blob(x, h * 0.5, z, r, 0.2 + (i % 7) * 0.12));
      pulse("glow");
    },
    // 다 되찾았다: 그림 전체가 물든다.
    full() {
      for (let y = 0; y < H; y += 44) for (let x = 0; x < W; x += 44) blobs.push({ x, y, r: 60, t: -Math.random() * 0.8, lobes: [[0, 0, 1]] });
      pulse("glow");
    },
    tick(dt) {
      if (!grey) snap();
      let moving = blobs.length > 0;
      for (let b of blobs) b.t += dt;
      if (moving || dirty) draw();
      dirty = false;
    },
  };
}
