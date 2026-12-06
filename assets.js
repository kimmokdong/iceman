import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
// 집 모델 다섯 채. 파일은 한 번만 받아 두고(장·프롤로그·밤 마을마다 다시 받지 않게), 장면은 부를 때마다 새로 풀어 장끼리 섞이지 않게 한다.
// which: 쓸 번호만 고른다(1장은 1번 한 채). 돌려주는 배열은 번호 그대로라 안 고른 자리는 비어 있다.
const files = new Map(); // 번호 → 받은 파일(ArrayBuffer) 약속
function file(i) {
  if (!files.has(i))
    files.set(
      i,
      fetch("/assets/chalet-" + i + ".glb")
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("집 모델을 받지 못했습니다: " + r.status))))
        .catch((e) => {
          files.delete(i); // 다음에 다시 받아 본다
          throw e;
        }),
    );
  return files.get(i);
}
export async function loadHomes(which = [0, 1, 2, 3, 4]) {
  const loader = new GLTFLoader(),
    homes = [];
  await Promise.all(which.map(async (i) => (homes[i] = await loader.parseAsync(await file(i), "/assets/"))));
  return homes;
}
