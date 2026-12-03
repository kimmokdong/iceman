import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
export async function loadHomes() {
  const loader = new GLTFLoader();
  return await Promise.all(
    Array.from({ length: 5 }, (_, i) =>
      loader.loadAsync("/assets/chalet-" + i + ".glb"),
    ),
  );
}
