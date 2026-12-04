// 눈싸움 그림(PRD 15장): 짧은 포물선으로 나는 흰 눈덩이, 맞은 자리의 눈가루, 놀람(0.4초), 눈 방패(반투명 구슬).
// 판정은 서버가 한다. 여기는 받은 결과를 그리기만 한다.
import * as T from "three";
import { SNOW } from "./protocol.js";

const ballGeo = new T.SphereGeometry(0.13, 10, 8),
  dustGeo = new T.SphereGeometry(0.06, 6, 4),
  shieldGeo = new T.SphereGeometry(1, 20, 14),
  up = new T.Vector3(0, 1, 0);

export function snowFx(scene) {
  const white = new T.MeshBasicMaterial({ color: "#f4f8ff" }),
    dust = new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false }),
    bubble = new T.MeshBasicMaterial({ color: "#dff3ff", transparent: true, opacity: 0.42, depthWrite: false }),
    balls = [],
    puffs = [],
    react = new Map(), // 눈사람 → 남은 놀람(초)
    shields = new Map(); // 눈사람 → 방패 구슬(userData.left 남은 초)
  function puff(at, n = 8) {
    for (let i = 0; i < n; i++) {
      const m = new T.Mesh(dustGeo, dust);
      m.position.copy(at);
      scene.add(m);
      puffs.push({ m, v: new T.Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.3, Math.random() - 0.5).multiplyScalar(3), life: 0.5 });
    }
  }
  // from에서 to까지 날린다. 닿으면 land(공)를 부른다. 돌려준 공의 to·land는 날아가는 중에 바꿔도 된다(서버 답).
  function fly(from, to, land = null) {
    const m = new T.Mesh(ballGeo, white);
    m.position.copy(from);
    scene.add(m);
    const b = { m, from: from.clone(), to: to.clone(), t: 0, dur: Math.max(0.15, from.distanceTo(to) / 18), land };
    balls.push(b);
    return b;
  }
  const centre = (mesh) => mesh.position.clone().addScaledVector(up, 0.9);
  return {
    fly,
    // 맞음: 눈가루가 터지고 0.4초 놀란다
    hit(mesh) {
      puff(centre(mesh), 12);
      react.set(mesh, SNOW.react);
    },
    // 방패에 튕김: 공이 온 쪽으로 조금 튀어 오른다
    bounce(at, dir) {
      puff(at, 4);
      fly(at, at.clone().addScaledVector(dir, -1.4).addScaledVector(up, 0.9));
    },
    shield(mesh, secs) {
      if (!mesh || secs <= 0) return;
      let s = shields.get(mesh);
      if (!s) {
        s = new T.Mesh(shieldGeo, bubble);
        s.position.y = 0.75;
        s.scale.setScalar(0.95);
        mesh.add(s);
        shields.set(mesh, s);
      }
      s.visible = true;
      s.userData.left = secs;
    },
    surprised: (mesh) => (react.get(mesh) ?? 0) > 0,
    update(dt) {
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        b.t += dt;
        const p = Math.min(1, b.t / b.dur);
        b.m.position.lerpVectors(b.from, b.to, p).y += Math.sin(p * Math.PI) * 0.6;
        if (p < 1) continue;
        scene.remove(b.m);
        balls.splice(i, 1);
        puff(b.to, 4);
        b.land?.(b);
      }
      for (let i = puffs.length - 1; i >= 0; i--) {
        const s = puffs[i];
        s.life -= dt;
        s.v.y -= 9 * dt;
        s.m.position.addScaledVector(s.v, dt);
        s.m.scale.setScalar(Math.max(0.01, s.life / 0.5));
        if (s.life <= 0) scene.remove(s.m), puffs.splice(i, 1);
      }
      for (const [mesh, left] of react) left - dt > 0 ? react.set(mesh, left - dt) : react.delete(mesh);
      for (const s of shields.values()) {
        s.userData.left -= dt;
        s.visible = s.userData.left > 0;
        s.scale.setScalar(0.95 + Math.sin(s.userData.left * 9) * 0.03);
      }
    },
    dispose() {
      for (const o of [...balls.map((b) => b.m), ...puffs.map((p) => p.m), ...shields.values()]) o.removeFromParent();
      for (const m of [white, dust, bubble]) m.dispose();
    },
  };
}
