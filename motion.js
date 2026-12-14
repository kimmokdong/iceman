import { rng } from "./art.js";
import { floorY } from "./world.js";
export function population(n) {
  let random = rng(927);
  return Array.from({ length: n }, (_, i) => {
    let a = i * 2.39996323,
      r = Math.sqrt(random() * (15.1 ** 2 - 4.4 ** 2) + 4.4 ** 2);
    // 상점과 무대 내부를 비우고 트리 앞쪽에 보행 통로를 둔다.
    let x = r * Math.sin(a),
      z = r * Math.cos(a);
    if (
      (Math.abs(x + 8.1) < 2.6 && Math.abs(z - 4.9) < 2) ||
      (Math.abs(x - 9) < 2.5 && Math.abs(z - 1.9) < 2) ||
      (Math.abs(x - 10.7) < 3 && Math.abs(z + 8) < 2.8)
    ) {
      z = -z - 2;
    }
    if (z > 5 && Math.abs(x) < 1.85) x += x < 0 ? -2.0 : 2.0;
    return {
      id: i,
      x,
      z,
      angle: a,
      phase: random() * 6.28,
      size: 0.52 + random() * 0.24,
      variant: i % 6,
    };
  });
}
export function pose(actor, t, action) {
  if (action === "자유 활동")
    action =
      ["이동", "대기", "춤", "이동", "손 흔들기"][actor.id % 5] ?? "이동";
  let s = Math.sin(t * 4 + actor.phase),
    f = Math.sin(t * 0.37 + actor.phase),
    x = actor.x,
    z = actor.z,
    rot = actor.angle,
    bob = 0,
    tilt = 0,
    stretch = 1;
  if (action === "이동" || action === "자유 활동" || action === "달리기") {
    let speed = action === "달리기" ? 1.8 : 1;
    x += Math.sin(t * 0.54 * speed + actor.phase) * 1.25;
    z += Math.cos(t * 0.54 * speed + actor.phase) * 1.25;
    rot = t * 0.54 * speed + actor.phase + 1.57;
    const hop = Math.abs(s);
    bob = hop * 0.12;
    stretch = 0.955 + hop * 0.085;
    tilt = 0.12 * s;
  }
  if (action === "집결") {
    let factor = 1 - 0.28 * (1 - Math.exp(-t * 0.5));
    x *= factor;
    z *= factor;
    rot = Math.atan2(-x, -z);
  }
  if (["춤", "축제", "환호", "점프", "놀라기"].includes(action)) {
    let beat = action === "점프" ? Math.sin(t * 4) : s;
    bob = Math.max(0, beat) * (action === "춤" ? 0.17 : 0.52);
    tilt = s * 0.21;
    stretch = 1 + s * 0.09;
    rot += f * 0.37;
  }
  if (action === "손 흔들기") tilt = 0.18 * s;
  if (action === "넘어지기") tilt = 1.27 * Math.max(0, Math.sin(t * 1.5));
  if (action === "미끄러지기") {
    z += f * 2;
    tilt = 0.21;
  }
  if (action === "대기") stretch = 1 + s * 0.016;
  return { x, z, y: floorY(Math.hypot(x, z)) + bob, rot, tilt, stretch };
}
