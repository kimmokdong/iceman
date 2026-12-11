// 1장 지도의 모양(Three.js 없음): 서버와 브라우저가 같이 쓴다. 걸을 수 있는 곳, 출발점, 구역, 방울 자리(PRD 10장).
// 지름 107m의 둥근 숲. 가운데 빈터와 안쪽 오솔길을 바깥 순환길이 둘러싸고, 바깥 순환길 너머 나무 한 줄까지가 땅이다.
// 연결길 넷이 빈터 → 안쪽 오솔길 → 바깥 순환길을 곧게 잇는다(초3이 길을 잃지 않게: 2026-12-11 수업 뒤 129m에서 줄였다).
// 각도 a는 x = r·sin(a), z = r·cos(a). 남쪽(+z)이 출발 쪽이다.
export const INNER_RADIUS = 33.5, // 원래 숲 배치에 쓰던 경계
  RADIUS = 53.5, // 걸을 수 있는 둥근 땅: 바깥 순환길 바깥 가장자리(48.1) + 나무 한 줄. 이 밖은 배경 숲
  CLEARING = 10, // 가운데 빈터 반지름
  RING = 19, // 순환 오솔길 가운데 반지름
  RING_W = 4, // 오솔길 폭
  OUTER_RING = 46.5,
  OUTER_W = 3.2,
  TRAIL_START = 20.7, // 연결길: 안쪽 오솔길 바깥 가장자리에서
  TRAIL_END = 46.5, // 바깥 순환길 가운데까지
  TRAIL_W = 2.6,
  TRAIL_ANGLES = [0, Math.PI / 2, Math.PI, -Math.PI / 2],
  spawn = [0, 7], // 빈터 남쪽. 바깥 숲(남쪽)을 보고 선다: 큰 나무는 마지막에 다 같이 깨운다
  FACE = 0, // 출발 때 보는 방향(라디안, +z)
  TREE = [0, -2]; // 거대한 나무 정령(장 마무리)

// 진행 띠·선생님 화면 구역 순서(UI 4-2): A 오두막, B 개울, C 정원, D 등불 길, 가운데 큰 나무
export const ZONES = ["오두막 쪽", "개울 쪽", "정원 쪽", "등불 길 쪽", "큰 나무"];
// 구역 가운데 방향(라디안): A 남서, B 북서, C 북동, D 남동
export const ZONE_ANGLE = [-Math.PI / 4, (-3 * Math.PI) / 4, (3 * Math.PI) / 4, Math.PI / 4];

export const inside = (x, z) => Math.hypot(x, z) < RADIUS;
export const polar = (a, r) => [r * Math.sin(a), r * Math.cos(a)];
// 미니맵에 그리는 길: 둥근 길 [반지름, 폭], 곧은 길 [[x0, z0], [x1, z1], 폭](빈터 → 안쪽 오솔길 → 바깥 순환길)
export const ROADS = {
  rings: [[RING, RING_W], [OUTER_RING, OUTER_W]],
  lines: TRAIL_ANGLES.flatMap((a) => [[polar(a, CLEARING), polar(a, RING), 2.6], [polar(a, TRAIL_START), polar(a, TRAIL_END), TRAIL_W]]),
};
// 그 자리가 속한 구역(빈터 안은 4)
export function zoneAt(x, z) {
  if (Math.hypot(x, z) < CLEARING + 1) return 4;
  return x < 0 ? (z > 0 ? 0 : 1) : z < 0 ? 2 : 3;
}

// 물감 방울 자리(random: 0~1 함수). 빈터 가장자리부터 지도 끝 조금 안쪽까지 고르게.
export function spot(random = Math.random) {
  let a = random() * Math.PI * 2,
    r = Math.sqrt(CLEARING ** 2 + random() * ((RADIUS - 2) ** 2 - CLEARING ** 2));
  return polar(a, r);
}

// 잠든 잉크 웅덩이(PRD 10장): 순환 오솔길 바깥쪽 가장자리 6곳(30°마다 띄워 60° 간격). 길은 물체를 비워 두므로 겹치지 않는다.
export const PUDDLES = [1, 3, 5, 7, 9, 11].map((k) => polar((k * Math.PI) / 6, RING + 0.8).map((v) => Math.round(v * 100) / 100));

// 물감 방울 수: 인원 × 3개(숲이 넓어져 그만큼 늘렸다. 서버 상한 90개)
export const DROP_RATE = 3;
