import * as T from "three";
import { landmarks, nightSky, lightHalos } from "./landmarks.js";
import { paperPine, paperRidges } from "./popup.js";
import { loadHomes } from "./assets.js";
import { part, merge, material, rng, shape as g, star } from "./art.js";
// 다른 장(평평한 땅)에서는 광장 단 높이를 쓰지 않는다.
let flat = false;
export const flatGround = (v) => (flat = v);
export function floorY(r) {
  if (flat) return 0;
  return r < 4.72 ? 1.05 : r < 5 ? 0.53 : r < 10 ? 0.36 : r < 15 ? 0.18 : 0;
}
export async function buildWorld(scene) {
  let solid = [],
    light = [],
    random = rng(2425),
    ornaments = star();
  const bough = new T.SphereGeometry(1, 16, 10);
  let tips = bough.attributes.position;
  for (let i = 0; i < tips.count; i++) {
    let z = tips.getZ(i),
      x = tips.getX(i),
      y = tips.getY(i);
    tips.setXYZ(i, x * (1 - 0.65 * z), y * (1 - 0.6 * z) - z * z * 0.42, z);
  }
  bough.computeVertexNormals();
  const haloPoints = [];
  // [x, z, 반지름, 높이]. 카메라는 높이보다 위면 지나갈 수 있다.
  const obstacles = [[0, 0, 5.0, 14], [-8.1, 4.9, 2.1, 4.5], [9, 1.9, 2.1, 4.5], [11, -8, 3.1, 4.5], [6.8, 10.5, 0.5, 4], [-6.8, 10.5, 0.5, 4], [0, 27, 3.9, 1.8]];
  const p = (...a) => part(solid, ...a),
    l = (...a) => {
      part(light, ...a);
      if (a[0] !== ornaments) haloPoints.push(a[2], a[3], a[4]);
    };
  p(g.disc, "#e1e7f3", 0, -0.5, 0, 97, 1, 97);
  for (let [r, y, c] of [
    [15, 0.18, "#c9cce1"],
    [10, 0.36, "#e0dbdf"],
    [5, 0.53, "#e6d5ce"],
  ])
    p(g.disc, c, 0, y - 0.12, 0, r, 0.24, r);
  for (let i = 0; i < 80; i++) {
    let a = (i * Math.PI) / 40;
    p(
      g.box,
      "#f8eddb",
      14.6 * Math.sin(a),
      0.19,
      14.6 * Math.cos(a),
      0.5,
      0.025,
      0.16,
      0,
      a,
    );
  }
  function pine(x, z, h, hero = false, variant = 0) {
    p(g.pole, "#73534d", x, h * 0.12, z, h * 0.055, h * 0.26, h * 0.055);
    let tiers = hero ? 8 : 4;
    for (let j = 0; j < tiers; j++) {
      let f = j / tiers,
        r = h * (hero ? 0.315 : 0.27) * (1 - f * 0.91),
        y = h * (0.13 + 0.84 * f),
        height = h * (hero ? 0.27 : 0.39) * (1 - f * 0.46);
      let geo = new T.ConeGeometry(1, 1, hero ? 24 : 12, 4);
      let pos = geo.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        let a = Math.atan2(pos.getZ(k), pos.getX(k)),
          level = 0.5 - pos.getY(k);
        pos.setY(
          k,
          pos.getY(k) +
            (0.05 * Math.cos(6 * a + j) + 0.025 * Math.sin(3 * a + variant)) *
              level,
        );
        let scale = 1 + 0.09 * Math.cos(6 * a + j) * level;
        pos.setX(k, pos.getX(k) * scale);
        pos.setZ(k, pos.getZ(k) * scale);
      }
      geo.computeVertexNormals();
      p(
        geo,
        ["#275348", "#3d6542", "#547747"][j % 3],
        x,
        y + height / 2,
        z,
        r,
        height,
        r,
      );
      p(
        geo,
        "#d1e8eb",
        x,
        y + height * 0.66,
        z,
        r * 0.82,
        height * 0.78,
        r * 0.82,
      );
      geo.dispose();
    }
    if (hero) {
      for (let tier = 0; tier < 6; tier++) {
        let f = tier / 7,
          rad = h * 0.3 * (1 - f),
          y = h * (0.18 + 0.84 * f),
          num = 17 - tier;
        for (let j = 0; j < num; j++) {
          let a = (j / num) * 6.283 + tier * 0.73,
            dx = Math.sin(a),
            dz = Math.cos(a),
            x1 = x + dx * rad * 0.89,
            z1 = z + dz * rad * 0.89;
          p(
            bough,
            ["#30553e", "#416943", "#4e753e"][j % 3],
            x1,
            y + 0.16,
            z1,
            rad * 0.245,
            0.32,
            rad * 0.47,
            0.14,
            a,
          );
          if ((j + tier) % 3 !== 0)
            p(
              bough,
              "#d6e6e6",
              x1,
              y + 0.35,
              z1,
              rad * 0.21,
              0.17,
              rad * 0.43,
              0.14,
              a,
            );
        }
      }
      let prev;
      for (let i = 0; i <= 160; i++) {
        let f = i / 160,
          a = f * Math.PI * 10,
          r = h * 0.34 * (1 - f * 0.96),
          y = h * (0.22 + 0.76 * f);
        let cur = new T.Vector3(x + Math.cos(a) * r, y, z + Math.sin(a) * r);
        if (prev) {
          let d = cur.clone().sub(prev),
            mid = cur.clone().lerp(prev, 0.5),
            rot = new T.Euler().setFromQuaternion(
              new T.Quaternion().setFromUnitVectors(
                new T.Vector3(0, 1, 0),
                d.clone().normalize(),
              ),
            );
          p(
            g.pole,
            "#ebbc68",
            mid.x,
            mid.y,
            mid.z,
            0.045,
            d.length(),
            0.045,
            rot.x,
            rot.y,
            rot.z,
          );
        }
        if (i % 2 === 0)
          l(
            g.ball,
            ["#ffda82", "#ff846f", "#ffeaaa"][i % 3],
            cur.x,
            cur.y,
            cur.z,
            0.12,
          );
        if (i % 9 === 0)
          p(
            g.ball,
            ["#ce2545", "#e6a744", "#5586b4"][i % 3],
            cur.x,
            cur.y - 0.29,
            cur.z,
            0.24,
          );
        prev = cur;
      }
      l(ornaments, "#ffd472", x, h * 1.045, z, 1.05, 1.05, 1.05, 0, 0.25);
    }
  }
  nightSky(scene);
  landmarks(p, l);
  paperRidges(p, random);
  pine(0, 0, 11, true);
  for (let i = 0; i < 100; i++) {
    let a = random() * 6.283,
      r = 30 + random() * 21;
    let x = Math.sin(a) * r,
      z = Math.cos(a) * r,
      h = 3.4 + random() * 5;
    // 숲 나무는 두 장을 엇갈려 끼운 팝업북 종이 나무로 세운다.
    obstacles.push([x, z, h * 0.45, h]);
    paperPine(p, x, z, h, i);
  }
  const houses = await loadHomes();
  for (let i = 0; i < 16; i++) {
    let a = ((i + 1) * Math.PI * 2) / 18,
      r = 18.8 + (i % 3) * 1.4,
      house = houses[i % 5].scene;
    if (
      Math.cos(a) > 0.75 ||
      (Math.sin(a) > 0.22 && Math.sin(a) < 0.58 && Math.cos(a) < -0.5)
    )
      continue;
    house.rotation.y = a + Math.PI;
    house.position.set(Math.sin(a) * r, 0, Math.cos(a) * r);
    obstacles.push([house.position.x, house.position.z, 2.8, 8]);
    house.updateMatrixWorld(true);
    house.traverse((o) => {
      if (!o.isMesh) return;
      let geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      part(
        o.material.name.includes("창빛") ? light : solid,
        geo,
        o.material.color,
        0,
        0,
        0,
      );
      geo.dispose();
    });
  }
  function gift(x, y, z, s, i) {
    p(
      g.box,
      ["#d7354f", "#478d80", "#c8813c"][i % 3],
      x,
      y + s / 2,
      z,
      s,
      s,
      s,
    );
    p(g.box, "#efd292", x, y + s / 2, z, s * 0.17, s * 1.02, s * 1.02);
    p(g.box, "#efd292", x, y + s / 2, z, s * 1.02, s * 1.03, s * 0.16);
    for (let k of [-1, 1])
      p(
        g.ring,
        "#f6ca80",
        x + k * s * 0.17,
        y + s * 1.11,
        z,
        s * 0.17,
        s * 0.1,
        s * 0.12,
        0,
        0,
        k * 0.5,
      );
  }
  for (let i = 0; i < 21; i++) {
    let a = i * 0.93,
      r = 3.89 + random() * 0.6;
    gift(r * Math.cos(a), 1.05, r * Math.sin(a), 0.51 + random() * 0.7, i);
  }
  for (let i = 1; i < 14; i++) {
    let a = (i * Math.PI) / 7,
      x = Math.sin(a) * 15.8,
      z = Math.cos(a) * 15.8;
    obstacles.push([x, z, 0.4, 3.4]);
    p(g.pole, "#41555a", x, 1.2, z, 0.1, 2.4, 0.1);
    p(g.pole, "#4e6465", x, 0.22, z, 0.25, 0.44, 0.25);
    l(g.ball, "#ffcc7d", x, 2.62, z, 0.28, 0.43, 0.28);
    p(g.cone, "#485a61", x, 3.05, z, 0.43, 0.38, 0.43);
  }
  for (let i = 0; i < 3; i++) {
    let x = -11 + i * 3.5,
      z = -13 - (i % 2);
    obstacles.push([x, z, 1.7, 3.2]);
    p(g.box, "#935f52", x, 0.6, z, 2.9, 1.2, 1.8);
    for (let s of [-1, 1])
      p(g.pole, "#845449", x + s * 1.32, 1.65, z, 0.08, 2.45, 0.08);
    for (let k = 0; k < 7; k++)
      p(
        g.box,
        k % 2 ? "#f9e7cc" : ["#b54d55", "#427e74", "#926a91"][i],
        x + (k - 3) * 0.46,
        2.9,
        z,
        0.46,
        0.23,
        2.5,
        0.16,
      );
    for (let k = 0; k < 4; k++) gift(x + (k - 1.5) * 0.53, 1.2, z, 0.39, k);
  }
  for (let span = 0; span < 4; span++) {
    let x0 = -13 + span * 5.4,
      z = -12.5;
    p(g.pole, "#785e54", x0, 2.4, z, 0.065, 4.8, 0.065);
    for (let k = 0; k < 12; k++) {
      let f = k / 12,
        x = x0 + f * 5.4,
        y = 4.65 - 0.7 * Math.sin(f * Math.PI),
        y2 = 4.65 - 0.7 * Math.sin((f + 1 / 12) * Math.PI);
      p(
        g.box,
        "#766764",
        x + 0.225,
        (y + y2) / 2,
        z,
        0.46,
        0.035,
        0.035,
        0,
        0,
        Math.atan2(y2 - y, 0.45),
      );
      if (k % 2 === 0)
        l(
          g.ball,
          ["#ffdc94", "#e8b79e", "#ffe5a4"][k % 3],
          x,
          y - 0.1,
          z,
          0.09,
          0.12,
          0.09,
        );
    }
  }
  p(g.disc, "#795e68", 11, 0.35, -8, 3, 0.7, 2.8);
  for (let i = 0; i < 4; i++)
    p(g.pole, "#af7958", 9.2 + i * 1.2, 2, -10, 0.09, 4, 0.09);
  p(g.box, "#a34259", 11, 3.8, -10, 4.6, 0.5, 0.35);
  for (let s of [-1, 1])
    for (let i = 0; i < 7; i++) {
      let x = s * 3.4,
        z = 19 + i * 1.8;
      p(g.pole, "#937765", x, 0.55, z, 0.15, 1.1, 0.15);
      p(g.ball, "#edf0f6", x, 1.12, z, 0.2, 0.13, 0.2);
      if (i < 6) p(g.box, "#ac8d76", x, 0.7, z + 0.9, 0.18, 0.23, 1.8);
    }
  for (let i = 0; i < 36; i++) {
    let a = random() * 6.28,
      r = 24 + random() * 8,
      x = r * Math.sin(a),
      z = r * Math.cos(a);
    obstacles.push([x, z, 0.9, 1.3]);
    p(g.gem, "#9396a9", x, 0.36, z, 0.8, 0.65, 1);
    p(g.low, "#e7eaf1", x, 0.62, z, 0.84, 0.45, 1);
  }
  let base = new T.Mesh(merge(solid), material()),
    lamps = new T.Mesh(merge(light), material({ LIGHT: 1 }));
  scene.add(base, lamps);
  let outline = new T.Mesh(base.geometry, material({ INK: 1 }));
  scene.add(outline);
  let landing = new T.Mesh(
    new T.CylinderGeometry(3, 3.7, 1.8, 24),
    materialForDeck(),
  );
  landing.position.set(0, 0.7, 27);
  scene.add(landing);
  return { outline, lamps, obstacles, halos: lightHalos(scene, haloPoints) };
}
function materialForDeck() {
  return new T.MeshBasicMaterial({ color: "#b9bdcf" });
}
