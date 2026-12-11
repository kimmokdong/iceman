// 미니맵(오른쪽 아래): 지도 모양 그대로(1장은 둥글게, 2장은 모서리 깎인 네모) 걸을 수 있는 땅과 막힌 곳을 그리고, 그 밖은 비워 둔다.
// 칠한 곳은 마을을 위에서 본 것처럼: 집은 지붕 네모, 나무는 초록 동그라미, 소품은 노란 점(색은 이 셋뿐). 안 칠한 것은 같은 모양의 옅은 회색.
// 완성한 물체 둘레의 눈은 밝아져서 얼마나 되찾았는지 넓이로 보인다.
// 3장 봉인석(구역 진행 고리, 보스전에는 켜진 것에서 보스로 빛줄기), 잉크 몬스터, 물감 방울, 친구, 나(바라보는 쪽 화살표).
// 지도 전체를 북쪽 위로 고정해 보여 준다. 땅·막힌 곳은 장마다 한 번 그려 두고, 나머지는 0.25초마다 다시 그린다.
import { Vector3 } from "three";
import * as map1 from "./stage1map.js";
import * as map2 from "./stage2map.js";
import * as map3 from "./stage3map.js";

const MAPS = { 1: map1, 2: map2, 3: map3 },
  EXTENT = 70, // 세 장 모두 ±70m 안(땅 둘레 2m와 테두리까지)
  EDGE = 2, // 땅을 이만큼(m) 넓혀 그린다: 경계에 걸친 물체가 밖으로 삐져나오지 않게
  PX = 180,
  ROOF = "#c9583f", TREE = "#3d8a57", PROP = "#e0aa3e", BARE = "#b4b8c8";
// 물체 종류는 크기로 가린다(자료에 종류가 없다): 큰 것은 집, 가늘고 높은 것은 나무, 나머지는 소품
const kindOf = (t) => (t.r >= 2.5 && t.h >= 2 ? ROOF : t.r > 0.6 && t.h / t.r >= 3.9 ? TREE : PROP);

export function minimap({ id, world, game, room, camera, player }) {
  const map = MAPS[id];
  if (!map?.inside) return null;
  const dpr = Math.min(2, devicePixelRatio || 1),
    S = PX * dpr,
    k = S / (EXTENT * 2),
    sx = (x) => (x + EXTENT) * k,
    sz = (z) => (z + EXTENT) * k;
  const sheet = () => Object.assign(document.createElement("canvas"), { width: S, height: S }),
    around = (x, z, d) => { // (x, z)에서 d m 안에 땅이 있는가(여덟 방향만 본다)
      if (map.inside(x, z)) return true;
      for (let a = 0; a < 8; a++) if (map.inside(x + Math.cos(a * Math.PI / 4) * d, z + Math.sin(a * Math.PI / 4) * d)) return true;
      return false;
    };
  // 바탕: 땅(아직 색을 잃은 옅은 회색 눈), 막힌 곳, 테두리. 땅 밖은 투명
  const ground = sheet(), g = ground.getContext("2d"), rim = sheet(), r = rim.getContext("2d"),
    gi = g.createImageData(S, S), ri = r.createImageData(S, S), W = 3 * dpr / k;
  for (let py = 0; py < S; py++)
    for (let px = 0; px < S; px++) {
      const x = (px + 0.5) / k - EXTENT, z = (py + 0.5) / k - EXTENT, o = (py * S + px) * 4;
      if (around(x, z, EDGE)) gi.data.set(map.inside(x, z) ? [226, 229, 237, 245] : [205, 209, 221, 245], o);
      else if (around(x, z, EDGE + W)) ri.data.set([251, 246, 236, 255], o);
    }
  g.putImageData(gi, 0, 0);
  r.putImageData(ri, 0, 0);
  g.globalCompositeOperation = "source-atop"; // 땅 위에만
  if (map.ROADS) { // 길(1장): 어디로 이어지는지 보이게 흙색으로
    g.strokeStyle = "#bfa27c";
    for (const [rad, w] of map.ROADS.rings) g.lineWidth = Math.max(2, w * k), g.beginPath(), g.arc(sx(0), sz(0), rad * k, 0, 7), g.stroke();
    for (const [[x0, z0], [x1, z1], w] of map.ROADS.lines) g.lineWidth = Math.max(2, w * k), g.beginPath(), g.moveTo(sx(x0), sz(z0)), g.lineTo(sx(x1), sz(z1)), g.stroke();
  }
  g.fillStyle = "rgba(120, 128, 150, .4)";
  for (const [x, z, rad] of world.obstacles ?? []) {
    g.beginPath();
    g.arc(sx(x), sz(z), Math.max(1, rad * k), 0, 7);
    g.fill();
  }
  const base = sheet(), b = base.getContext("2d");
  b.drawImage(ground, 0, 0);
  b.drawImage(rim, 0, 0);
  const canvas = Object.assign(sheet(), { className: "minimap" });
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "미니맵: 칠한 곳과 안 칠한 곳, 내 위치");
  canvas.style.cssText = `position:fixed;inset:auto 14px 14px auto;width:${PX}px;height:${PX}px;filter:drop-shadow(0 4px 8px rgba(30,20,50,.4));z-index:5;pointer-events:none`;
  document.body.append(canvas);
  const c = canvas.getContext("2d"), dir = new Vector3(),
    layer = sheet(), l = layer.getContext("2d"),
    order = game.core.things.map((t, i) => i).sort((p, q) => game.core.things[q].r - game.core.things[p].r), // 큰 것부터 그려 작은 것이 가려지지 않게
    mark = (t, color, grow) => {
      const X = sx(t.x), Y = sz(t.z), R = Math.max(1.5 * dpr, t.r * k) + grow;
      c.fillStyle = color;
      if (kindOf(t) === ROOF) c.fillRect(X - R * 0.85, Y - R * 0.85, R * 1.7, R * 1.7); // 집: 위에서 본 지붕
      else c.beginPath(), c.arc(X, Y, R, 0, 7), c.fill();
    },
    SEAL_COLORS = ["#d2524a", "#f0c24e", "#4c86c8", "#5aa06a"];
  let blink = 0;
  function draw() {
    const st = game.hud.state();
    canvas.hidden = !(st === "play" || st === "boss");
    if (canvas.hidden) return;
    c.drawImage(base, 0, 0);
    // 되찾은 눈밭: 완성한 물체 둘레를 밝게. 따로 그려 한 번에 얹어서 이웃끼리 한 덩어리로 보인다(땅 밖으로는 안 나간다).
    const things = game.core.things;
    l.globalCompositeOperation = "source-over";
    l.clearRect(0, 0, S, S);
    l.fillStyle = "#fffdf6";
    for (const t of things) if (t.done) l.beginPath(), l.arc(sx(t.x), sz(t.z), Math.max(1.5 * dpr, t.r * k) + 5 * dpr, 0, 7), l.fill();
    l.globalCompositeOperation = "destination-in";
    l.drawImage(ground, 0, 0);
    c.drawImage(layer, 0, 0);
    // 물체: 안 칠한 것은 옅은 회색, 칠할수록 제 색(지붕·나무·소품)이 올라온다
    for (const i of order) {
      const t = things[i], p = t.done ? 1 : Math.min(1, game.core.ratio(t) / 0.7); // 0.7이면 완성(paintcore DONE)
      if (p < 1) mark(t, BARE, 0);
      if (p >= 0.04) (c.globalAlpha = p), mark(t, kindOf(t), p >= 1 ? 0.5 * dpr : 0), (c.globalAlpha = 1);
    }
    // 봉인석(3장): 구역 진행을 고리로. 다 차면 제 색으로 켜진다. 보스전에는 켜진 것에서 광장 보스로 빛줄기, 꺼진 것은 깜빡인다.
    if (map.SEALS) {
      const fight = st === "boss";
      blink = (blink + 1) % 4;
      for (const [x, z, i] of map.SEALS) {
        const share = Math.min(1, map.zoneShare(things, i) / map.SEAL_AT), on = share >= 1, X = sx(x), Y = sz(z), R = 6 * dpr;
        if (fight && on) {
          c.strokeStyle = SEAL_COLORS[i], c.lineWidth = 2 * dpr, c.globalAlpha = 0.7;
          c.beginPath(), c.moveTo(X, Y), c.lineTo(sx(0), sz(0)), c.stroke();
          c.globalAlpha = 1;
        }
        c.fillStyle = on ? SEAL_COLORS[i] : fight && blink < 2 ? "#2b2236" : "#6d6680";
        c.strokeStyle = "#fff", c.lineWidth = 1.5 * dpr;
        c.beginPath(), c.arc(X, Y, R * 0.6, 0, 7), c.fill(), c.stroke();
        if (!on) {
          c.strokeStyle = SEAL_COLORS[i], c.lineWidth = 2.5 * dpr;
          c.beginPath(), c.arc(X, Y, R, -Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2), c.stroke();
        }
      }
    }
    c.fillStyle = "#3a2a52"; // 잉크 몬스터
    c.strokeStyle = "#e7d8ff";
    c.lineWidth = 1 * dpr;
    for (const [x, z] of game.monsters?.spots?.() ?? []) c.beginPath(), c.arc(sx(x), sz(z), 2.6 * dpr, 0, 7), c.fill(), c.stroke();
    c.fillStyle = "#3bb4e6"; // 물감 방울
    for (const [x, z] of game.drops?.() ?? []) c.beginPath(), c.arc(sx(x), sz(z), 1.8 * dpr, 0, 7), c.fill();
    c.fillStyle = "#fff"; // 친구
    c.strokeStyle = "#5b4b6b";
    for (const o of room?.peers?.values?.() ?? []) {
      const p = o.mesh?.position;
      if (!p || !o.mesh.visible) continue;
      c.beginPath(), c.arc(sx(p.x), sz(p.z), 2.4 * dpr, 0, 7), c.fill(), c.stroke();
    }
    // 나: 카메라가 보는 쪽으로 화살표
    camera.getWorldDirection(dir);
    const a = Math.atan2(dir.x, dir.z), x = sx(player.position.x), y = sz(player.position.z), r = 7 * dpr;
    c.save();
    c.translate(x, y);
    c.rotate(-a);
    c.beginPath();
    c.moveTo(0, r), c.lineTo(r * 0.7, -r * 0.6), c.lineTo(0, -r * 0.25), c.lineTo(-r * 0.7, -r * 0.6), c.closePath();
    c.fillStyle = "#c32c45";
    c.strokeStyle = "#fff";
    c.lineWidth = 2 * dpr;
    c.stroke(), c.fill();
    c.restore();
  }
  const timer = setInterval(draw, 250);
  draw();
  return { dispose: () => (clearInterval(timer), canvas.remove()) };
}
