// 잉크 몬스터 그리기(PRD 6-4, 11장, 아트 7장): 무릎 높이 동글동글한 잉크 덩어리. 무섭지 않은 둥근 눈.
// 체력바 대신 맞을수록 몸의 검정이 물감 색으로 바뀐다. 움직임은 서버(방) 또는 mobsim(혼자)이 정하고 여기서는 따라 그린다.
// 맨홀: 열린 동안 잉크가 고여 출렁이고, 그 구역이 80% 되찾으면 잉크가 걷힌다.
// puddles.js와 같은 함수(ray, poke, set, near, update, onBurst)를 가져 paintgame이 같은 길로 쏜다.
import * as T from "three";
import { MOB } from "./mobsim.js";

const R = MOB.body,
  INK = new T.Color("#2d2838"),
  bodyGeo = new T.SphereGeometry(R, 22, 14).scale(1, 0.82, 1).translate(0, R * 0.8, 0),
  dripGeo = new T.SphereGeometry(R * 0.32, 10, 6).scale(1, 0.5, 1),
  shineGeo = new T.SphereGeometry(0.09, 8, 6).scale(1.6, 0.6, 0.8),
  eyeGeo = new T.SphereGeometry(0.1, 12, 8).scale(1, 1.2, 0.5),
  dotGeo = new T.SphereGeometry(0.05, 8, 6).scale(1, 1.2, 0.5),
  poolGeo = new T.CircleGeometry(0.95, 28).rotateX(-Math.PI / 2),
  sipGeo = new T.SphereGeometry(0.09, 8, 6),
  white = new T.MeshBasicMaterial({ color: "#fffdf6" }),
  pupil = new T.MeshBasicMaterial({ color: "#1d1826" }),
  shineMat = new T.MeshBasicMaterial({ color: "#8f86b8" }),
  sipMat = new T.MeshBasicMaterial({ color: "#2d2838", transparent: true, opacity: 0.85 }),
  PAINTS = ["#e25b5b", "#f0a63c", "#5aa0dc", "#5fb36a", "#c47fd0", "#f07fae"];

export function monsterField({ scene, holes, floorY = () => 0, max = MOB.max }) {
  const v = new T.Vector3();
  // 맨홀 잉크 웅덩이(열린 동안)
  const pools = holes.map(([x, z]) => {
    let m = new T.Mesh(poolGeo, new T.MeshBasicMaterial({ color: "#2d2838", transparent: true, opacity: 0.85, depthWrite: false }));
    m.position.set(x, floorY(x, z) + 0.05, z);
    scene.add(m);
    return { m, open: true, k: 1 };
  });
  const items = Array.from({ length: max }, (_, i) => {
    let g = new T.Group(),
      mat = new T.MeshBasicMaterial({ color: INK.clone() }),
      body = new T.Mesh(bodyGeo, mat),
      face = new T.Group();
    for (let s of [-1, 1]) {
      let e = new T.Mesh(eyeGeo, white),
        d = new T.Mesh(dotGeo, pupil);
      e.position.set(s * 0.15, R * 1.05, R * 0.82);
      d.position.set(s * 0.14, R * 1.02, R * 0.88);
      face.add(e, d);
    }
    let shine = new T.Mesh(shineGeo, shineMat);
    shine.position.set(-0.17, R * 1.4, R * 0.5);
    for (let k = 0; k < 4; k++) {
      let d = new T.Mesh(dripGeo, mat),
        a = (k / 4) * Math.PI * 2 + 0.4;
      d.position.set(Math.sin(a) * R * 0.9, 0.04, Math.cos(a) * R * 0.9);
      body.add(d);
    }
    body.add(face, shine);
    g.add(body);
    g.visible = false;
    scene.add(g);
    return { g, body, mat, on: false, x: 0, z: 0, tx: 0, tz: 0, hp: MOB.hp, yaw: 0, wob: 0, grow: 0, gulp: 0, paint: new T.Color(PAINTS[i % PAINTS.length]), phase: i * 1.7 };
  });
  const sips = []; // 빼앗은 색이 몬스터 입으로 빨려 드는 작은 잉크 방울
  let onBurst = null;
  const centre = (p) => v.set(p.x, floorY(p.x, p.z) + R * 0.85, p.z);

  function appear(p, x, z, hp) {
    Object.assign(p, { on: true, x, z, tx: x, tz: z, hp, grow: 0, wob: 0 });
    p.g.visible = true;
  }
  // 남은 횟수 바뀜(맞음·정화). at: 서버가 알려 준 자리
  function set(i, hp, at) {
    let p = items[i];
    if (!p) return;
    if (at) (p.tx = at[0]), (p.tz = at[1]);
    if (!p.on && hp > 0) return appear(p, p.tx, p.tz, hp);
    if (!p.on) return;
    if (hp < p.hp) p.wob = 1;
    p.hp = hp;
    if (hp <= 0) {
      onBurst?.(i, centre(p).clone(), p.paint);
      p.on = false;
      p.g.visible = false;
    }
  }
  return {
    onBurst: (f) => (onBurst = f),
    // 서버(또는 mobsim)의 몬스터 목록 [[칸, x, z, hp]]: 새로 생긴 것은 맨홀에서 솟고, 사라진 것은 숨긴다
    setList(list) {
      let seen = new Set();
      for (let [i, x, z, hp] of list) {
        let p = items[i];
        if (!p) continue;
        seen.add(i);
        if (!p.on) appear(p, x, z, hp);
        else (p.tx = x), (p.tz = z), hp < p.hp && (p.wob = 1), (p.hp = hp);
      }
      items.forEach((p, i) => !seen.has(i) && p.on && ((p.on = false), (p.g.visible = false)));
    },
    set,
    setHoles(open) {
      open?.forEach((o, i) => pools[i] && (pools[i].open = !!o));
    },
    // 쏜 방향 광선이 몬스터 몸에 닿는가: { i, t, point } (가장 가까운 것) 또는 null
    ray(o, d, start, max) {
      let best = null;
      items.forEach((p, i) => {
        if (!p.on) return;
        let c = centre(p),
          ox = o.x - c.x,
          oy = o.y - c.y,
          oz = o.z - c.z,
          b = ox * d.x + oy * d.y + oz * d.z,
          q = b * b - (ox * ox + oy * oy + oz * oz - (R + 0.3) ** 2);
        if (q < 0) return;
        let t = -b - Math.sqrt(q);
        if (t < start || t > max || (best && t > best.t)) return;
        best = { i, t, point: o.clone().addScaledVector(d, t) };
      });
      return best;
    },
    // 내 방울이 닿았다: 흔들리기만 하고 남은 횟수는 서버(혼자는 mobsim)가 정한다
    poke(i) {
      let p = items[i];
      if (p?.on) p.wob = 1;
    },
    hp: (i) => (items[i]?.on ? items[i].hp : 0),
    spots: () => items.flatMap((p) => (p.on ? [[p.x, p.z]] : [])), // 미니맵
    near(x, z, r) {
      return items.some((p) => p.on && Math.hypot(p.x - x, p.z - z) < r);
    },
    // 빼앗기 한 번: point에서 가장 가까운 몬스터로 잉크 방울 셋이 빨려 들고, 몬스터가 꿀꺽한다
    sip(point) {
      let best = null,
        bd = 8;
      for (let p of items) if (p.on && Math.hypot(p.x - point.x, p.z - point.z) < bd) (bd = Math.hypot(p.x - point.x, p.z - point.z)), (best = p);
      if (!best) return;
      best.gulp = 1;
      for (let k = 0; k < 3; k++) {
        let m = new T.Mesh(sipGeo, sipMat);
        m.position.copy(point);
        scene.add(m);
        sips.push({ m, from: point.clone().add(new T.Vector3((Math.random() - 0.5) * 0.6, Math.random() * 0.4, (Math.random() - 0.5) * 0.6)), p: best, t: -k * 0.08 });
      }
    },
    update(dt, now) {
      for (let h of pools) {
        h.k += ((h.open ? 1 : 0) - h.k) * Math.min(1, dt * 1.5);
        h.m.visible = h.k > 0.02;
        h.m.material.opacity = 0.85 * h.k;
        h.m.scale.setScalar(0.4 + 0.6 * h.k + 0.04 * Math.sin(now * 2 + h.m.position.x));
      }
      let k = 1 - Math.exp(-dt * 6);
      for (let p of items) {
        if (!p.on) continue;
        let dx = p.tx - p.x,
          dz = p.tz - p.z;
        p.x += dx * k;
        p.z += dz * k;
        let moving = Math.hypot(dx, dz) > 0.03;
        if (moving) p.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - p.yaw), Math.cos(Math.atan2(dx, dz) - p.yaw)) * Math.min(1, dt * 8);
        p.grow = Math.min(1, p.grow + dt / 0.8);
        p.wob = Math.max(0, p.wob - dt * 2.5);
        p.gulp = Math.max(0, p.gulp - dt * 2);
        // 기어가기: 몸이 앞뒤로 늘었다 줄었다. 맞으면 출렁, 꿀꺽하면 부푼다
        let crawl = moving ? Math.sin(now * 9 + p.phase) * 0.08 : Math.sin(now * 2.5 + p.phase) * 0.04,
          sq = Math.sin(p.wob * 18) * p.wob * 0.25,
          s = p.grow * (1 + p.gulp * 0.15);
        p.g.position.set(p.x, floorY(p.x, p.z), p.z);
        p.g.rotation.y = p.yaw;
        p.body.scale.set(s * (1 + sq - crawl * 0.5), s * (1 - sq + crawl), s * (1 + sq - crawl * 0.5));
        // 맞을수록 검정이 물감 색으로(3 → 0)
        p.mat.color.copy(INK).lerp(p.paint, (MOB.hp - p.hp) / MOB.hp);
      }
      for (let i = sips.length - 1; i >= 0; i--) {
        let s = sips[i];
        s.t += dt;
        let u = Math.max(0, Math.min(1, s.t / 0.5));
        s.m.position.lerpVectors(s.from, centre(s.p), u * u);
        s.m.scale.setScalar(1 - u * 0.6);
        if (u >= 1 || !s.p.on) {
          scene.remove(s.m);
          sips.splice(i, 1);
        }
      }
    },
  };
}
