// 진행 띠(UI·UX 설계 4-2, 후보 A): 장 풍경 실루엣이 구역 조각으로 나뉘어 있고, 되찾은 물체 자리부터 그 장의 색으로 물든다.
// 숫자는 없다. 오른쪽 끝 별은 95%부터 반짝이고 100%에 채워진다. pagecard.js와 같은 함수(restore, wash, full, tick)를 갖는다.
// art(장 번호)가 있으면 장마다 그린 원화 두 장(public/assets/ui/strip-N-pencil·color.png)을 쓴다: 연필 그림 위에 구역 조각마다
// 그 구역을 되찾은 비율만큼 색 그림이 번진다. 원화는 가로를 구역 수로 고르게 나눠 그렸으니 조각 너비도 고르게 둔다.
// 원화가 없거나 아직 안 왔으면 칠할 물체 원기둥([x, z, r, h])으로 실루엣을 그린다.
const W = 520,
  H = 60,
  STAR = 52, // 오른쪽 별 칸
  R = 2; // 선명하게 2배로 그린다
const PALETTE = ["#c9584a", "#e0a440", "#6c9bd1", "#8a5a3c", "#d98aa6", "#7e6bb0"];
// 원화에서 왼쪽부터 n번째 칸에 그려진 구역 번호. 1장 원화는 큰 나무(4)가 가운데, 숲속 정원(2)이 오른쪽 숲 끝이다.
const SLOTS = { 1: [0, 1, 4, 3, 2] };

export function progressStrip({ things, zones, label, art }) {
  const el = document.createElement("div");
  el.id = "progressStrip";
  el.innerHTML =
    `<canvas width="${W * R}" height="${H * R}"></canvas>` +
    '<svg class="star" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 4l5.9 12.6 13.6 1.6-10 9.4 2.6 13.5L24 34.4 11.9 41.1l2.6-13.5-10-9.4 13.6-1.6z"/></svg>' +
    `<span>${label}</span>`;
  el.setAttribute("aria-label", label + " 진행 띠");
  const ctx = el.querySelector("canvas").getContext("2d"),
    star = el.querySelector(".star");
  // 구역 순서대로 조각을 나눈다(UI 4-2). 조각 너비는 물체 수에 맞추되 작은 구역도 보이게 한다.
  const span = W - STAR,
    zi = (t) => (t.zone >= 0 && t.zone < zones.length ? t.zone : 0),
    counts = zones.map((_, i) => things.filter((t) => zi(t) === i).length),
    weight = counts.map((c) => (art ? 1 : c ? Math.sqrt(c) + 1.5 : 0)),
    sum = weight.reduce((a, b) => a + b, 0) || 1,
    slots = art && SLOTS[art]?.length === zones.length ? SLOTS[art] : zones.map((_, i) => i),
    // 칸 차례대로 너비를 쌓고, 구역 번호로 그 칸의 [왼쪽, 오른쪽]을 찾는다
    edgeAt = slots.map((_, n) => (slots.slice(0, n).reduce((a, z) => a + weight[z], 0) / sum) * span),
    left = zones.map((_, i) => edgeAt[slots.indexOf(i)]),
    right = weight.map((w, i) => left[i] + (w / sum) * span),
    seen = zones.map(() => 0),
    // 구역 안에서는 물체 순서대로 고르게 늘어놓는다
    u = (t) => left[zi(t)] + ((seen[zi(t)]++ + 0.5) / Math.max(1, counts[zi(t)])) * (right[zi(t)] - left[zi(t)]),
    top = Math.max(...things.map((t) => t.h)),
    ky = 44 / Math.min(16, top),
    kx = span / 60;

  // 물체마다 실루엣 모양과 색. 키 큰 것부터 그려 작은 것이 앞에 보인다.
  const shapes = things
    .map((t, i) => ({
      t,
      x: u(t),
      w: Math.max(5, t.r * 2 * kx),
      h: Math.max(4, Math.min(44, t.h * ky)),
      kind: t.h > t.r * 2.2 ? "pine" : t.r > 2.5 && t.h > 3 ? "house" : "round",
      fill: t.h > t.r * 2.2 ? "#4f8a5b" : PALETTE[(i * 7) % PALETTE.length],
      a: 0, // 물든 정도 0~1
      on: false,
      delay: 0,
    }))
    .sort((a, b) => b.h - a.h);
  const BASE = 54;
  function outline(c, s) {
    let { x, w, h } = s;
    c.beginPath();
    if (s.kind === "pine") {
      c.moveTo(x - w / 2, BASE);
      c.lineTo(x, BASE - h);
      c.lineTo(x + w / 2, BASE);
    } else if (s.kind === "house") {
      c.moveTo(x - w / 2, BASE);
      c.lineTo(x - w / 2, BASE - h * 0.6);
      c.lineTo(x, BASE - h);
      c.lineTo(x + w / 2, BASE - h * 0.6);
      c.lineTo(x + w / 2, BASE);
    } else c.ellipse(x, BASE, w / 2, h, 0, Math.PI, 0);
    c.closePath();
  }
  // 구역 조각: [왼쪽, 오른쪽] 화면 x, 물든 정도
  const edges = edgeAt.slice(1),
    pieces = zones.map((_, i) => ({ l: left[i], r: right[i], a: 0, on: false, delay: 0, f: 0, c: 0 })); // f 되찾은 비율, c 화면에 번진 비율
  let pics = null;
  if (art) {
    let pencil = new Image(),
      color = new Image();
    pencil.src = `/assets/ui/strip-${art}-pencil.png`;
    color.src = `/assets/ui/strip-${art}-color.png`;
    Promise.all([pencil.decode(), color.decode()]).then(() => ((pics = { pencil: tone(pencil, 0, 1.04), color: tone(color, 1.9, 0.9) }), (dirty = true)), () => {});
  }
  // 원화가 둘 다 옅어 칠한 곳이 잘 안 보였다(2026-12-11 수업): 연필 그림은 무채색으로, 색 그림은 채도를 올리고 조금 어둡게 미리 구워 둔다.
  // sat 0 = 회색, 1 = 그대로. light = 밝기 배율
  function tone(img, sat, light) {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height),
      px = d.data;
    for (let i = 0; i < px.length; i += 4) {
      const l = 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
      for (let k = 0; k < 3; k++) px[i + k] = (l + (px[i + k] - l) * sat) * light;
    }
    g.putImageData(d, 0, 0);
    return c;
  }
  function drawArt() {
    ctx.setTransform(R, 0, 0, R, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#fbf2df";
    ctx.fillRect(0, 0, span, H);
    ctx.drawImage(pics.pencil, 0, 3, span, 54);
    for (let p of pieces) {
      if (p.c <= 0) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(p.l, 0, (p.r - p.l) * Math.min(1, p.c), H); // 되찾은 비율만큼 왼쪽부터 또렷하게 채운다(막대처럼 얼마나 했는지 보인다)
      ctx.clip();
      ctx.drawImage(pics.color, 0, 3, span, 54);
      ctx.restore();
    }
    ctx.setLineDash([3, 3]); // 구역 경계: 연필 점선
    ctx.strokeStyle = "rgba(110,100,120,.5)";
    ctx.lineWidth = 1;
    for (let x of edges) {
      ctx.beginPath();
      ctx.moveTo(x, 4);
      ctx.lineTo(x, H - 4);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  function draw() {
    ctx.setTransform(R, 0, 0, R, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#f6f1e7";
    ctx.fillRect(0, 0, span, H);
    // 다 되찾은 조각은 하늘과 땅이 수채로 번져 든다(가장자리는 부드럽게)
    for (let p of pieces) {
      if (p.a <= 0) continue;
      let g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#cfe3ef");
      g.addColorStop(1, "#f4ead6");
      ctx.globalAlpha = Math.min(1, p.a);
      ctx.fillStyle = g;
      ctx.fillRect(p.l, 0, p.r - p.l, H);
    }
    ctx.globalAlpha = 1;
    for (let s of shapes) {
      outline(ctx, s);
      ctx.fillStyle = "#d9d3ca";
      ctx.fill();
      if (s.a > 0) {
        ctx.globalAlpha = s.a;
        ctx.fillStyle = s.fill;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = s.a > 0.5 ? "rgba(60,50,70,.45)" : "#8d8696";
      ctx.stroke();
    }
    ctx.fillStyle = "#ece6da";
    ctx.fillRect(0, BASE, span, H - BASE);
    ctx.setLineDash([3, 3]); // 구역 경계: 연필 점선
    ctx.strokeStyle = "rgba(110,100,120,.7)";
    ctx.lineWidth = 1;
    for (let x of edges) {
      ctx.beginPath();
      ctx.moveTo(x, 4);
      ctx.lineTo(x, H - 4);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  let dirty = true,
    done = 0;
  const total = things.length;
  function pulse(name) {
    el.classList.remove(name);
    void el.offsetWidth;
    el.classList.add(name);
  }
  function setStar() {
    let part = done / total;
    star.classList.toggle("near", part >= 0.95 && part < 1);
    star.classList.toggle("full", part >= 1);
  }
  // 화면 (sx, sy)에서 빛 방울이 띠의 그 자리로 날아가 스민다.
  function fly(sx, sy, x) {
    let box = el.getBoundingClientRect(),
      dot = document.createElement("i");
    dot.className = "lightDrop";
    dot.style.transform = `translate(${sx}px, ${sy}px)`;
    document.body.append(dot);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => (dot.style.transform = `translate(${box.left + 6 + x}px, ${box.top + box.height * 0.55}px) scale(.4)`)),
    );
    setTimeout(() => {
      dot.remove();
      pulse("sip");
    }, 900);
  }
  const zoneDone = zones.map(() => 0),
    zoneAll = counts;
  const nearest = (x, z) => shapes.find((s) => !s.on && s.t.x === x && s.t.z === z);

  return {
    el,
    restore(x, y, z, r, screen) {
      let sh = nearest(x, z);
      if (sh) (sh.on = true), (sh.delay = screen ? 0.9 : 0);
      if (screen) fly(...screen, sh ? sh.x : span / 2);
      done++;
      let k = sh ? zi(sh.t) : -1;
      if (k >= 0) pieces[k].f = (zoneDone[k] + 1) / zoneAll[k];
      if (k >= 0 && ++zoneDone[k] === zoneAll[k]) {
        Object.assign(pieces[k], { on: true, delay: 1.2 }); // 구역을 다 되찾으면 그 조각 배경도 물든다
        pulse("glow");
      }
      setStar();
    },
    // 색을 빼앗겨 미완성으로 돌아갔다(PRD 8-2): 그 물체 실루엣과(다 되찾았던 구역이면) 조각 배경이 다시 바랜다
    fade(x, y, z) {
      let sh = shapes.find((s) => s.on && s.t.x === x && s.t.z === z);
      if (!sh) return;
      sh.on = false;
      done--;
      let k = zi(sh.t);
      if (zoneDone[k]-- === zoneAll[k]) pieces[k].on = false;
      pieces[k].f = zoneDone[k] / zoneAll[k];
      setStar();
      pulse("drop");
    },
    wash() {
      pulse("glow");
    },
    full() {
      for (let p of pieces) (p.on = true), (p.f = 1);
      for (let s of shapes) s.on = true;
      done = total;
      setStar();
      pulse("glow");
    },
    zones: () => zoneDone.map((d, i) => d / Math.max(1, zoneAll[i])),
    tick(dt) {
      let moving = false;
      for (let o of [...shapes, ...pieces])
        if (o.on && o.a < 1) {
          moving = true;
          if (o.delay > 0) o.delay -= dt;
          else o.a = Math.min(1, o.a + dt / 0.8);
        } else if (!o.on && o.a > 0) (moving = true), (o.a = Math.max(0, o.a - dt / 0.8)); // 빼앗기면 바랜다
      for (let p of pieces) // 원화: 색 그림이 되찾은 비율을 천천히 따라간다
        if (p.c !== p.f) (moving = true), (p.c = p.f > p.c ? Math.min(p.f, p.c + dt / 0.8) : Math.max(p.f, p.c - dt / 0.8));
      if (moving || dirty) pics ? drawArt() : draw();
      dirty = false;
    },
  };
}
