import * as T from "three";
import { atlas } from "./atlas.js";
import { part, merge, material, shape as g, settings } from "./art.js";
import { population, pose } from "./motion.js";
export const colors = [
  "#b9474f",
  "#36867e",
  "#d39348",
  "#72629d",
  "#467da0",
  "#bf7189",
];
// 챙 안에 가려진 밑면을 생략하고 꼭짓점만 눕힌다.
const santaHat = new T.ConeGeometry(.34, .365, 12, 1, true);
santaHat.applyMatrix4(new T.Matrix4().makeShear(0, 0, -.49, 0, 0, 0));
export function figure(variant, lod, custom = {}) {
  let parts = [],
    acc = custom.color || colors[variant % 6],
    hat = custom.hat ?? variant % 3,
    face = custom.face ?? variant % 3,
    body = custom.body ?? 1;
  let p = (...args) => part(parts, ...args),
    // 외곽선은 큰 덩어리(몸·머리·목도리·모자·가방)에만 그린다. 눈·단추 같은 작은 부품의 선은 지저분해진다.
    big = (...args) => {
      p(...args);
      parts.at(-1).userData.ink = 1;
    },
    sphere = lod ? g.low : g.ball;
  big(sphere, "#e2eef2", 0, 0.48, 0, 0.5 * body, 0.49, 0.46);
  big(sphere, "#fff4dc", 0, 1.04, 0.01, 0.405, 0.37, 0.38);
  big(sphere, acc, 0, 0.83, 0, 0.397, 0.105, 0.37);
  if (lod === 2)
    for (let sign of [-1, 1])
      p(g.gem, "#514752", sign * 0.145, 1.09, 0.35, 0.048, 0.05, 0.035);
  if (lod < 2) {
    p(g.box, acc, 0.19, 0.65, 0.36, 0.16, 0.38, 0.08, 0.12, 0, 0.2);
    for (let sign of [-1, 1]) {
      p(
        sphere,
        "#463a44",
        sign * 0.145,
        1.09,
        0.346,
        0.042,
        face === 1 ? 0.024 : face === 2 ? 0.037 : 0.054,
        0.028,
      );
      p(
        g.pole,
        "#7f5f50",
        sign * 0.48,
        0.64,
        0,
        0.034,
        0.37,
        0.033,
        0,
        0,
        -sign * 0.89,
      );
      parts.at(-1).userData.arm = sign;
      if (variant % 3 === 2 && sign === 1) {
        p(g.pole, "#f3bd68", 0.63, 0.84, 0, 0.041, 0.3, 0.04, 0, 0, -0.27);
        parts.at(-1).userData.arm = sign;
      }
      if (!lod)
        p(sphere, "#edb8aa", sign * 0.22, 0.995, 0.308, 0.075, 0.034, 0.024);
    }
    p(
      g.cone,
      custom.nose || "#e79a55",
      0,
      1.015,
      0.407,
      0.067,
      0.22,
      0.067,
      Math.PI / 2,
    );
    if (!lod) {
      for (let y of [0.44, 0.61]) p(sphere, "#655053", 0, y, 0.452, 0.035);
    }
  }
  if (hat === 0) {
    big(g.pole, acc, 0, 1.37, 0, 0.37, 0.09, 0.36);
    big(g.pole, "#41465b", 0, 1.52, 0, 0.248, 0.31, 0.25);
    p(g.pole, acc, 0, 1.425, 0, 0.255, 0.075, 0.255);
  }
  if (hat === 1) {
    big(sphere, acc, 0, 1.36, 0, 0.36, 0.25, 0.34);
    big(sphere, "#fff0cd", 0.035, 1.61, 0, 0.104);
    p(g.pole, acc, 0, 1.32, 0, 0.36, 0.1, 0.34);
  }
  if (hat === 2) {
    // 산타 모자의 끝을 옆으로 접고 방울을 키워 뒤에서도 구별한다.
    big(santaHat, acc, -.089, 1.518, 0);
    big(sphere, "#fff2d7", -0.175, 1.685, 0, 0.101);
    big(g.pole, "#fff0e1", 0, 1.325, 0, 0.374, 0.123, 0.36);
  }
  if (!lod) {
    let accessory = custom.accessory ?? variant % 4;
    if (accessory === 1)
      for (let s of [-1, 1])
        p(g.ring, "#504354", s * 0.145, 1.09, 0.368, 0.091, 0.09, 0.045);
    if (accessory === 2)
      for (let s of [-1, 1])
        p(sphere, acc, s * 0.37, 1.09, 0, 0.085, 0.13, 0.12);
    if (accessory === 3) {
      big(g.box, "#9e613e", 0, 0.51, -0.415, 0.47, 0.39, 0.19);
      p(g.box, "#ba7c4d", 0, 0.59, -0.5, 0.49, 0.17, 0.09, -0.11);
      p(g.gem, "#ffe090", 0, 0.49, -0.56, 0.082, 0.09, 0.023);
      for (let x of [-0.18, 0.18])
        p(g.box, "#805037", x, 0.69, -0.37, 0.055, 0.28, 0.07);
    }
  }
  for (let part of parts) {
    part.setAttribute(
      "ink",
      new T.Float32BufferAttribute(new Float32Array(part.attributes.position.count).fill(part.userData.ink || 0), 1),
    );
    part.setAttribute(
      "arm",
      new T.Float32BufferAttribute(
        new Float32Array(part.attributes.position.count).fill(
          part.userData.arm || 0,
        ),
        1,
      ),
    );
  }
  return merge(parts);
}
export class Crowd {
  constructor(scene) {
    this.scene = scene;
    this.mat = material({ FIGURE: 1 });
    this.ink = material({ INK: 1, FIGURE: 1 });
    this.atlas = atlas();
    this.forms = [
      ...Array.from({ length: 12 }, (_, i) => figure(i % 6, Math.floor(i / 6))),
      ...this.atlas.forms,
    ];
    this.actor = new T.Object3D();
    this.group = new T.Group();
    scene.add(this.group);
    this.set(300, true);
  }
  set(n, instanced) {
    this.group.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
    });
    this.group.clear();
    this.data = population(n);
    this.instanced = instanced;
    this.individual = [];
    this.batches = [];
    this.lastLevels = new Int8Array(n).fill(-1);
    if (instanced) {
      this.forms.forEach((g, i) => {
        let mesh = new T.InstancedMesh(
          g,
          i >= 12 ? this.atlas.mat : this.mat,
          Math.ceil(n / 6) || 1,
        );
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        this.group.add(mesh);
        this.batches.push(mesh);
      });
      // 동화책 시안처럼 중거리(LOD 1) 눈사람에도 외곽선을 그린다.
      this.lines = this.batches.slice(0, 12).map((m) => {
        let line = new T.InstancedMesh(
          m.geometry,
          this.ink,
          Math.ceil(n / 6) || 1,
        );
        line.instanceMatrix = m.instanceMatrix;
        line.frustumCulled = false;
        this.group.add(line);
        return line;
      });
    } else
      this.individual = this.data.map((a) => {
        let mesh = new T.Mesh(this.forms[a.variant], this.mat);
        let line = new T.Mesh(mesh.geometry, this.ink);
        mesh.add(line);
        this.group.add(mesh);
        return mesh;
      });
  }
  update(t, action, camera) {
    let buckets = new Uint16Array(18),
      tan = Math.tan((camera.fov * Math.PI) / 360),
      view = new T.Frustum().setFromProjectionMatrix(
        new T.Matrix4().multiplyMatrices(
          camera.projectionMatrix,
          camera.matrixWorldInverse,
        ),
      );
    let sphere = new T.Sphere(new T.Vector3(), 1.8);
    for (let a of this.data) {
      let m = pose(a, t, action);
      sphere.center.set(m.x, m.y + 0.6, m.z);
      if (this.instanced && !view.intersectsSphere(sphere)) continue;
      let d =
          ((camera.position.distanceTo(sphere.center) * tan) / 0.374 / a.size) *
          0.65,
        old = this.lastLevels[a.id],
        range = settings.range;
      let level = settings.lod
        ? d < range * (old === 0 ? 1.1 : 0.95)
          ? 0
          : d < range * (old === 1 ? 2.2 : 2.05)
            ? 1
            : 2
        : 0;
      this.lastLevels[a.id] = level;
      let slot = level * 6 + a.variant,
        obj = this.actor;
      obj.position.set(m.x, m.y, m.z);
      obj.rotation.set(
        0,
        level === 2
          ? Math.atan2(camera.position.x - m.x, camera.position.z - m.z)
          : m.rot,
        m.tilt,
      );
      obj.scale.set(a.size / m.stretch, a.size * m.stretch, a.size);
      obj.updateMatrix();
      if (this.instanced)
        this.batches[slot].setMatrixAt(buckets[slot]++, obj.matrix);
      else {
        let mesh = this.individual[a.id];
        mesh.geometry = this.forms[slot];
        mesh.material = level === 2 ? this.atlas.mat : this.mat;
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(obj.matrix);
        mesh.matrixWorldNeedsUpdate = true;
        mesh.children[0].geometry = mesh.geometry;
        mesh.children[0].visible =
          level < 2 && settings.outline && settings.style !== 0 && settings.style !== 4;
      }
    }
    if (this.instanced) {
      this.batches.forEach((b, i) => {
        b.count = buckets[i];
        b.instanceMatrix.needsUpdate = true;
      });
      this.lines.forEach((l, i) => {
        l.count = buckets[i];
        l.visible = settings.outline && settings.style !== 0 && settings.style !== 4;
      });
    }
  }
}
