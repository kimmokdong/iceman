import * as T from "three";
import { rng } from "./art.js";

// 물감 요정. 컷신은 날아가는 경로를 주고, 요정은 그 경로 위에 몸과 물감 가루를 그린다.
export function paintFairy(scene) {
  const root = new T.Group();
  const sphere = new T.SphereGeometry(1, 20, 14);
  const mesh = (parent, color, pos, size, opacity = 1) => {
    const m = new T.Mesh(sphere, new T.MeshBasicMaterial({ color, opacity, transparent: opacity < 1, depthWrite: opacity === 1 }));
    m.position.set(...pos);
    m.scale.set(...size);
    parent.add(m);
    return m;
  };
  mesh(root, "#98def5", [0, 0, 0], [.47, .59, .39]);
  mesh(root, "#a4e9fa", [-.1, .41, -.07], [.25, .31, .25]).rotation.z = .37;
  mesh(root, "#eaf8ef", [0, -.08, .24], [.35, .34, .19]);
  for (const side of [-1, 1]) {
    mesh(root, "#262143", [side * .116, .015, .412], [.035, .05, .026]);
    mesh(root, "#f9adbd", [side * .206, -.098, .373], [.067, .032, .035]);
    mesh(root, "#a4e9fa", [side * .4, -.21, .2], [.12, .09, .12]);
  }
  mesh(root, "#665178", [0, -.13, .422], [.04, .024, .018]);
  const wings = [-1, 1].map((side) => {
    const wing = new T.Group();
    root.add(wing);
    wing.position.set(side * .24, .15, -.15);
    mesh(wing, "#e3d5ff", [side * .36, .24, 0], [.47, .17, .035], .66).rotation.z = side * .55;
    mesh(wing, "#a2efe9", [side * .27, -.12, 0], [.31, .115, .03], .6).rotation.z = -side * .37;
    return wing;
  });
  const random = rng(602), pathPoint = new T.Vector3(), count = 64,
    positions = new Float32Array(count * 3), colors = new Float32Array(positions.length);
  const dust = Array.from({ length: count }, (_, i) => {
    new T.Color(["#ffc966", "#ff9ec5", "#8fe9ee", "#d0b5ff"][i % 4]).toArray(colors, i * 3);
    return [(random() - .5) * 2, random(), (random() - .5) * 2];
  });
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(positions, 3));
  geo.setAttribute("color", new T.BufferAttribute(colors, 3));
  const trail = new T.Points(geo, new T.PointsMaterial({ size: .12, vertexColors: true, transparent: true, opacity: .78, depthWrite: false }));
  trail.frustumCulled = false;
  scene.add(root, trail);
  return {
    root,
    update(t, path, visible) {
      root.visible = trail.visible = visible;
      if (!visible) return;
      path(t, root.position);
      wings.forEach((wing, i) => (wing.rotation.y = (i ? 1 : -1) * Math.sin(t * 23) * .75));
      for (let i = 0; i < count; i++) {
        const age = i / count * 1.65;
        path(Math.max(0, t - age), pathPoint);
        const [x, y, z] = dust[i];
        pathPoint.set(pathPoint.x + x * age * .57, pathPoint.y - y * age * .57, pathPoint.z + z * age * .57).toArray(positions, i * 3);
      }
      geo.attributes.position.needsUpdate = true;
    },
  };
}
