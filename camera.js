import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
export function plazaCamera(renderer, s) {
  const camera = new T.PerspectiveCamera(s.fov, 1, 0.15, 180),
    controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 4.8, 0);
  camera.position.set(1.8, 5.4, 23.8);
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.minDistance = 2.6;
  controls.maxDistance = 31;
  controls.enablePan = false;
  controls.update();
  return { camera, controls };
}
