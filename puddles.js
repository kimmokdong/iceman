// 잠든 잉크 웅덩이(PRD 10장, 콘텐츠 기획서 2장): 공격하지 않는 물감 주머니. 2장 잉크 몬스터 맞히기의 예습이다.
// 맞을수록 부풀고 색이 차오르다 3번째에 터진다. 방에서는 서버가 남은 횟수를 정하고(set), 혼자 할 때는 여기서 센다(hit).
import * as T from "three";

export const HP = 3,
  BACK = 45; // 혼자 할 때 다시 차오르기까지(초). 방에서는 서버 PUDDLE_BACK
const R = 0.85; // 몸 반지름(맞히기 판정은 조금 넓게)

const bodyGeo = new T.SphereGeometry(R, 24, 14).scale(1, 0.55, 1),
  poolGeo = new T.CircleGeometry(R * 1.55, 28).rotateX(-Math.PI / 2),
  shineGeo = new T.SphereGeometry(0.17, 10, 6).scale(1.5, 0.45, 0.8),
  eyeGeo = new T.TorusGeometry(0.1, 0.028, 6, 12, Math.PI).rotateZ(Math.PI), // ∪ 감은 눈
  eyeMat = new T.MeshBasicMaterial({ color: "#f4f0ff" }),
  shineMat = new T.MeshBasicMaterial({ color: "#9d94d0" }),
  poolMat = new T.MeshBasicMaterial({ color: "#4a4170", transparent: true, opacity: 0.8, depthWrite: false }),
  SLEEP = new T.Color("#3b3160"),
  FULL = new T.Color("#8a5bb0");

// 「z」 글자 그림(웅덩이마다 같이 쓴다)
let zTex = null;
function zzz() {
  if (!zTex) {
    let c = document.createElement("canvas");
    c.width = c.height = 64;
    let g = c.getContext("2d");
    g.font = "bold 46px sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 6;
    g.strokeStyle = "#ffffff";
    g.strokeText("z", 32, 34);
    g.fillStyle = "#5b4f8f";
    g.fillText("z", 32, 34);
    zTex = new T.CanvasTexture(c);
  }
  return zTex;
}

export function puddleField({ scene, list, floorY, local }) {
  const v = new T.Vector3(),
    items = list.map(([x, z], i) => {
      let g = new T.Group(),
        y = floorY(x, z);
      g.position.set(x, y, z);
      g.rotation.y = Math.atan2(-x, -z); // 얼굴은 지도 가운데(빈터) 쪽
      let mat = new T.MeshBasicMaterial({ color: SLEEP.clone() }),
        body = new T.Mesh(bodyGeo, mat),
        pool = new T.Mesh(poolGeo, poolMat),
        shine = new T.Mesh(shineGeo, shineMat),
        z1 = new T.Sprite(new T.SpriteMaterial({ map: zzz(), transparent: true, depthWrite: false }));
      body.position.y = 0.12;
      pool.position.y = 0.025;
      shine.position.set(-0.3, 0.52, 0.42);
      body.add(shine);
      for (let s of [-1, 1]) {
        let e = new T.Mesh(eyeGeo, eyeMat);
        e.position.set(0.24 * s, 0.22, R * 0.86);
        e.rotation.x = -0.35;
        body.add(e);
      }
      z1.scale.setScalar(0.45);
      g.add(pool, body, z1);
      scene.add(g);
      return { x, z, y, g, body, mat, z1, hp: HP, wait: 0, wob: 0, grow: 1, phase: i * 1.3 };
    });

  const centre = (p) => v.set(p.x, p.y + 0.35, p.z);
  // 웅덩이가 터질 때(혼자 놀기: 방울 두 개를 꺼낸다)
  let onBurst = null;
  function set(i, hp) {
    let p = items[i];
    if (!p || hp === p.hp) return;
    if (hp < p.hp) p.wob = 1;
    if (hp === 0) onBurst?.(i, centre(p).clone());
    if (hp > 0 && p.hp === 0) p.grow = 0; // 다시 차오른다
    p.hp = hp;
    p.wait = hp === 0 ? BACK : 0;
  }

  return {
    list,
    onBurst: (f) => (onBurst = f),
    // 쏜 방향 광선이 웅덩이 몸에 닿는가: { i, t, point } (가장 가까운 것) 또는 null
    ray(o, d, start, max) {
      let best = null;
      items.forEach((p, i) => {
        if (p.hp <= 0) return;
        let c = centre(p),
          ox = o.x - c.x,
          oy = o.y - c.y,
          oz = o.z - c.z,
          b = ox * d.x + oy * d.y + oz * d.z,
          q = b * b - (ox * ox + oy * oy + oz * oz - (R + 0.25) ** 2);
        if (q < 0) return;
        let t = -b - Math.sqrt(q);
        if (t < start || t > max || (best && t > best.t)) return;
        best = { i, t, point: o.clone().addScaledVector(d, t) };
      });
      return best;
    },
    // 내 방울이 닿았다: 혼자 놀기면 한 번 센다. 방에서는 흔들리기만 하고 서버 답(set)을 기다린다.
    poke(i) {
      let p = items[i];
      if (!p || p.hp <= 0) return;
      if (local) set(i, p.hp - 1);
      else p.wob = 1;
    },
    set,
    setAll: (hps) => hps?.forEach((hp, i) => set(i, hp)),
    hp: (i) => items[i]?.hp,
    near(x, z, r) {
      return items.some((p) => p.hp > 0 && Math.hypot(p.x - x, p.z - z) < r);
    },
    update(dt, now) {
      for (let p of items) {
        if (local && p.hp === 0 && (p.wait -= dt) <= 0) set(items.indexOf(p), HP);
        p.g.visible = p.hp > 0;
        if (!p.g.visible) continue;
        p.grow = Math.min(1, p.grow + dt / 1.2);
        p.wob = Math.max(0, p.wob - dt * 2.5);
        let full = (HP - p.hp) / (HP - 1), // 0 잠듦 → 1 곧 터짐
          breathe = Math.sin(now * 1.6 + p.phase) * 0.04,
          sq = Math.sin(p.wob * 18) * p.wob * 0.25,
          s = p.grow * (1 + 0.16 * full);
        p.body.scale.set(s * (1 + sq), s * (1 + breathe - sq), s * (1 + sq));
        p.mat.color.copy(SLEEP).lerp(FULL, full);
        // z가 머리 위로 천천히 오르다 사라진다(곧 터지는 웅덩이는 깨서 z가 없다)
        let k = (now * 0.4 + p.phase) % 1;
        p.z1.visible = p.hp === HP;
        p.z1.position.set(0.35 + k * 0.3, 0.75 + k * 0.9, 0.1);
        p.z1.material.opacity = Math.sin(k * Math.PI);
      }
    },
  };
}
