// 함께 쏘기 효과(PRD 7-6, 아트 디렉션 표): 무지개 고리가 퍼지고, 참여한 학생 머리 위에 작은 별과 하트가 1초 뜬다.
import * as T from "three";

const BANDS = 6,
  ringGeo = new T.RingGeometry(0.86, 1, 48);
let icons = null;
function icon(text, color) {
  let c = document.createElement("canvas");
  c.width = c.height = 64;
  let g = c.getContext("2d");
  g.font = "bold 50px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineWidth = 6;
  g.strokeStyle = "#ffffff";
  g.strokeText(text, 32, 35);
  g.fillStyle = color;
  g.fillText(text, 32, 35);
  return new T.CanvasTexture(c);
}

export function cheerFx({ scene, camera }) {
  icons ??= [icon("★", "#ffc83d"), icon("♥", "#ff6f91")];
  const live = [];
  return {
    // at: 터진 자리. 고리는 카메라를 보며 반지름 4m까지 퍼진다(번짐 반지름과 같다).
    // flat: 땅에 눕혀 퍼진다(장 마무리 번짐 파동), dur: 퍼지는 시간(초)
    ring(at, size = 4, { flat = false, dur = 1 } = {}) {
      let g = new T.Group();
      for (let i = 0; i < BANDS; i++) {
        let m = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: new T.Color().setHSL(i / BANDS, 0.85, 0.62), transparent: true, depthWrite: false, side: T.DoubleSide }));
        m.scale.setScalar(1 - i * 0.12);
        g.add(m);
      }
      g.position.copy(at);
      if (flat) g.rotation.x = -Math.PI / 2;
      scene.add(g);
      live.push({ g, t: 0, dur, size, ring: true, flat });
    },
    // head: 학생 눈사람(Object3D). 머리 위에 별과 하트.
    mark(head) {
      if (!head) return;
      let g = new T.Group();
      icons.forEach((map, k) => {
        let s = new T.Sprite(new T.SpriteMaterial({ map, transparent: true, depthWrite: false }));
        s.scale.setScalar(0.5);
        s.position.x = k ? 0.3 : -0.3;
        g.add(s);
      });
      g.position.y = 1.95;
      head.add(g);
      live.push({ g, t: 0, dur: 1.2 });
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        let e = live[i],
          k = (e.t += dt) / e.dur;
        if (k >= 1) {
          e.g.removeFromParent();
          e.g.traverse((o) => o.material?.dispose());
          live.splice(i, 1);
          continue;
        }
        if (e.ring) {
          if (!e.flat) e.g.quaternion.copy(camera.quaternion);
          e.g.scale.setScalar(0.3 + (e.size - 0.3) * (1 - (1 - k) ** 3));
        } else e.g.position.y = 1.95 + k * 0.5;
        e.g.traverse((o) => o.material && (o.material.opacity = 1 - k * k));
      }
    },
  };
}
