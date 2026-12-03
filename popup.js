import * as T from "three";

// 카툰 광장에 팝업북 느낌을 살짝 더하는 "세워 둔 2D 종이" 에셋.
// 색 면은 두껍게, 흰 종이 테두리는 얇게 만들어 양쪽 어디서 봐도 테두리가 보이게 한다.
const PAPER = "#fbf2df";

function cut(points, depth) {
  const s = new T.Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const geo = new T.ExtrudeGeometry(s, { depth, bevelEnabled: false });
  geo.translate(0, 0, -depth / 2);
  return geo;
}

const TREE = [[-0.07, 0], [0.07, 0], [0.07, 0.14], [0.42, 0.14], [0.2, 0.38], [0.34, 0.38], [0.14, 0.62], [0.25, 0.62], [0, 1], [-0.25, 0.62], [-0.14, 0.62], [-0.34, 0.38], [-0.2, 0.38], [-0.42, 0.14], [-0.07, 0.14]];
const treeFace = cut(TREE, 0.12),
  treeEdge = cut(TREE, 0.05),
  snow = [
    cut([[-0.13, 0.8], [0.13, 0.8], [0, 1]], 0.16),
    cut([[-0.34, 0.38], [0.34, 0.38], [0.24, 0.43], [0.08, 0.4], [-0.08, 0.44], [-0.24, 0.41]], 0.16),
    cut([[-0.42, 0.14], [0.42, 0.14], [0.3, 0.2], [0.1, 0.17], [-0.1, 0.21], [-0.3, 0.17]], 0.16),
  ];

// 두 장을 엇갈려 끼운 종이 나무(팝업북의 십자 끼움 구조). 어느 방향에서 걸어와도 납작해 보이지 않는다.
export function paperPine(p, x, z, h, i) {
  const k = 1.08,
    turn = i * 0.7;
  for (let ry of [turn, turn + Math.PI / 2]) {
    p(treeEdge, PAPER, x, -h * (k - 1) * 0.5, z, h * k, h * k, 1, 0, ry);
    p(treeFace, ["#2f6a4a", "#3f7d4f", "#2a5d48"][i % 3], x, 0, z, h, h, 1, 0, ry);
    for (let piece of snow) p(piece, "#f4f6fb", x, 0, z, h, h, 1, 0, ry);
  }
}

// 광장을 두른 산 능선을 오린 종이 판 두 겹으로 세운다. 각 판은 광장을 향하고, 윗선에 흰 테두리가 보인다.
// scale: 지도가 넓은 장은 능선을 그만큼 멀고 크게(표면 격자 밖에 둔다)
export function paperRidges(p, random, scale = 1) {
  for (let [r, n, low, high, color] of [[54 * scale, 16, 8 * scale, 13 * scale, "#7f8cc6"], [63 * scale, 18, 12 * scale, 19 * scale, "#5c68a3"]]) {
    const width = 2 * r * Math.sin(Math.PI / n) * 1.25;
    for (let j = 0; j < n; j++) {
      const a = ((j + (n === 18 ? 0.5 : 0)) / n) * Math.PI * 2,
        rr = r + (j % 2) * 0.7 * scale, // 겹치는 판끼리 깜박이지 않게 번갈아 앞뒤로 둔다.
        x = rr * Math.sin(a),
        z = rr * Math.cos(a),
        ry = a + Math.PI,
        out = [Math.sin(a), Math.cos(a)],
        pts = [[-width / 2, -1]],
        peaks = [];
      for (let px = -width / 2 + 2; px < width / 2 - 2; px += 6 + random() * 5) {
        const h = low + random() * (high - low);
        pts.push([px, h * 0.6], [px + 2.5, h]);
        peaks.push([px + 2.5, h]);
      }
      pts.push([width / 2, low * 0.5], [width / 2, -1]);
      p(cut(pts, 0.06), PAPER, x + out[0] * 0.1, 0.4, z + out[1] * 0.1, 1, 1, 1, 0, ry);
      p(cut(pts, 0.14), color, x, 0, z, 1, 1, 1, 0, ry);
      // 봉우리 눈: 판 앞면에 덧붙인 흰 종이
      for (let [px, h] of peaks) {
        const lx = Math.cos(ry) * px,
          lz = -Math.sin(ry) * px;
        p(cut([[-2.1, -2.3], [-0.9, -1.5], [0, -2.2], [1.1, -1.4], [2.3, -2.5], [0, 0]], 0.2), "#eef0fa", x + lx, h, z + lz, 1, 1, 1, 0, ry);
      }
    }
  }
}
