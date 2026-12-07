// 미니맵(오른쪽 아래): 걸을 수 있는 땅, 막힌 곳(나무·집 둘레), 물체별 칠한 정도(회색 → 주황, 완성은 진하게), 물감 방울, 친구, 나(바라보는 쪽 화살표).
// 지도 전체를 북쪽 위로 고정해 보여 준다. 땅·막힌 곳은 장마다 한 번 그려 두고, 나머지는 0.25초마다 다시 그린다.
import { Vector3 } from "three";
import * as map1 from "./stage1map.js";
import * as map2 from "./stage2map.js";
import * as map3 from "./stage3map.js";

const MAPS = { 1: map1, 2: map2, 3: map3 },
  EXTENT = 66, // 세 장 모두 ±66m 안(3장은 z −39~61)
  PX = 180;

export function minimap({ id, world, game, room, camera, player }) {
  const map = MAPS[id];
  if (!map?.inside) return null;
  const dpr = Math.min(2, devicePixelRatio || 1),
    S = PX * dpr,
    k = S / (EXTENT * 2),
    sx = (x) => (x + EXTENT) * k,
    sz = (z) => (z + EXTENT) * k;
  // 바탕: 걸을 수 있는 땅(밝은 눈)과 그 밖(어두운 숲), 막힌 곳
  const base = Object.assign(document.createElement("canvas"), { width: S, height: S }),
    b = base.getContext("2d"),
    img = b.createImageData(S, S);
  for (let py = 0; py < S; py++)
    for (let px = 0; px < S; px++) {
      const ok = map.inside(px / k - EXTENT, py / k - EXTENT), o = (py * S + px) * 4;
      img.data.set(ok ? [238, 240, 246, 235] : [58, 66, 92, 200], o);
    }
  b.putImageData(img, 0, 0);
  b.fillStyle = "rgba(70, 82, 110, .55)";
  for (const [x, z, r] of world.obstacles ?? []) {
    b.beginPath();
    b.arc(sx(x), sz(z), Math.max(1, r * k), 0, 7);
    b.fill();
  }
  const canvas = Object.assign(document.createElement("canvas"), { className: "minimap", width: S, height: S });
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "미니맵: 칠한 곳과 안 칠한 곳, 내 위치");
  canvas.style.cssText = `position:fixed;inset:auto 14px 14px auto;width:${PX}px;height:${PX}px;border-radius:14px;border:3px solid #fbf6ec;box-shadow:0 4px 16px rgba(30,20,50,.35);z-index:5;pointer-events:none`;
  document.body.append(canvas);
  const c = canvas.getContext("2d"), dir = new Vector3();
  function draw() {
    const st = game.hud.state();
    canvas.hidden = !(st === "play" || st === "boss");
    if (canvas.hidden) return;
    c.drawImage(base, 0, 0);
    // 물체: 안 칠함 회색 → 칠할수록 주황, 완성은 진한 주황
    const dot = Math.max(1.6, 1.4 * dpr);
    for (const t of game.core.things) {
      const p = t.done ? 1 : game.core.ratio(t);
      c.fillStyle = t.done ? "#e0742a" : `hsl(${28 + (1 - p) * 230}, ${20 + p * 60}%, ${62 - p * 8}%)`;
      c.fillRect(sx(t.x) - dot, sz(t.z) - dot, dot * 2, dot * 2);
    }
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
