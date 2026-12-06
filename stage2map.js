// 2장 지도의 모양(Three.js 없음): 서버와 브라우저가 같이 쓴다. 걸을 수 있는 곳, 출발점, 구역, 방울 자리, 잉크 맨홀(PRD 11장).
// 124m 네모 안에 광장, 십자 큰길, 안팎 순환로와 네 구역이 있다.
// 각도는 1장과 같이 x = r·sin(a), z = r·cos(a). 남쪽(+z)이 출발 쪽이다.
export const HALF = 62, // 걸을 수 있는 네모의 반 너비
  PLAZA = 11, // 트리 광장 반지름
  ROAD = 5, // 십자 큰길 폭
  ALLEY = 21, // 네모 골목 가운데 선(|x| 또는 |z|)
  ALLEY_W = 3,
  OUTER = 41.5, // 바깥 순환로 가운데 선
  OUTER_W = 3.6,
  spawn = [0, 13], // 광장 남쪽 끝. 트리(북쪽)를 보고 선다
  FACE = Math.PI, // 출발 때 보는 방향(-z)
  TREE = [0, 0]; // 커다란 트리(별이 없어 칠할 물체에서 빠진다)

// 진행 띠·선생님 화면 구역 순서(UI 4-2): A 시장(남서), B 주택가(북서), C 시계탑 광장(북동), D 연못 골목(남동), 가운데 트리 광장
export const ZONES = ["시장 쪽", "주택가 쪽", "시계탑 쪽", "연못 골목 쪽", "트리 광장"];
export const QUAD = [[-1, 1], [-1, -1], [1, -1], [1, 1]]; // 구역마다 x, z 부호

export const CORNER = 73; // 네모 모서리를 이 반지름으로 깎는다.
export const inside = (x, z) => Math.abs(x) < HALF && Math.abs(z) < HALF && Math.hypot(x, z) < CORNER;
export function zoneAt(x, z) {
  if (Math.hypot(x, z) < PLAZA + 1) return 4;
  return x < 0 ? (z > 0 ? 0 : 1) : z < 0 ? 2 : 3;
}

// 물감 방울 자리(random: 0~1 함수): 광장 안쪽 트리 둘레(4m)만 빼고 고르게
export function spot(random = Math.random) {
  for (;;) {
    let x = (random() * 2 - 1) * (HALF - 1.5),
      z = (random() * 2 - 1) * (HALF - 1.5);
    if (inside(x, z) && Math.hypot(x, z) > 4.5) return [x, z];
  }
}

// 잉크 맨홀(PRD 7-5): 구역마다 둘, 네모 골목 위. [x, z, 구역]
export const HOLES = QUAD.flatMap(([sx, sz], zone) => [
  [sx * ALLEY, sz * 11, zone],
  [sx * 11, sz * ALLEY, zone],
]).concat(QUAD.flatMap(([sx, sz], zone) => [
  [sx * OUTER, sz * 24, zone],
  [sx * 24, sz * OUTER, zone],
]));

// 물감 방울 수: 인원 × 3개 + 몬스터·정령이 주는 것(넓은 마을 어디서나 가까이 있게. 서버 상한 90개)
export const DROP_RATE = 3;
