import * as T from "three";
import { colors } from "./crowd.js";
import { uni } from "./art.js";
// 원거리에서도 모자와 표정이 보이도록 여섯 모습을 한 장에 그린다.
export function atlas() {
  let canvas = document.createElement("canvas");
  canvas.width = 96 * 6;
  canvas.height = 144;
  let c = canvas.getContext("2d");
  for (let i = 0; i < 6; i++) {
    c.save();
    c.translate(i * 96, 0);
    c.strokeStyle = "#595064";
    c.lineWidth = 2;
    const oval = (x, y, w, h, tint) => {
      c.fillStyle = tint;
      c.beginPath();
      c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    };
    c.beginPath();
    c.moveTo(40, 91);
    c.lineTo(9, 78);
    c.lineTo(5, 70);
    c.moveTo(57, 91);
    c.lineTo(85, 74);
    c.stroke();
    oval(48, 107, 31, 31, "#dce7ef");
    oval(48, 70, 25, 24, "#fff2df");
    oval(48, 88, 25, 7, colors[i]);
    c.fillStyle = colors[i];
    c.fillRect(57, 89, 9, 20);
    if (i % 3 === 0) {
      c.fillStyle = "#3e4256";
      c.fillRect(31, 24, 34, 26);
      c.fillStyle = colors[i];
      c.fillRect(30, 43, 36, 7);
      oval(48, 51, 27, 5, "#414558");
    }
    if (i % 3 === 1) {
      oval(48, 49, 24, 16, colors[i]);
      oval(48, 31, 6, 6, "#f9e7cf");
    }
    if (i % 3 === 2) {
      c.fillStyle = colors[i];
      c.beginPath();
      c.moveTo(23, 52);
      c.lineTo(39, 20);
      c.lineTo(72, 52);
      c.closePath();
      c.fill();
      oval(40, 21, 6, 6, "#fff0d3");
      oval(48, 52, 25, 5, "#f7e8d3");
    }
    for (let x of [39, 57]) oval(x, 67, 2.4, 3.3, "#443d43");
    c.fillStyle = "#dd8b44";
    c.beginPath();
    c.moveTo(45, 70);
    c.lineTo(61, 73);
    c.lineTo(46, 76);
    c.fill();
    for (let y of [102, 114]) oval(48, y, 2, 2, "#584650");
    c.restore();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const mat = new T.MeshBasicMaterial({
    map,
    alphaTest: 0.45,
    side: T.DoubleSide,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.ceremony = uni.ceremony;
    shader.fragmentShader =
      "uniform float ceremony;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        "outgoingLight*=mix(.43,1.,ceremony);\n#include <opaque_fragment>",
      );
  };
  let forms = colors.map((_, i) => {
    let g = new T.PlaneGeometry(1.27, 1.9);
    g.translate(0, 0.91, 0);
    let uv = g.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setX(j, (uv.getX(j) + i) / 6);
    return g;
  });
  return { mat, forms };
}
