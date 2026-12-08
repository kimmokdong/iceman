// 왕궁 지도(PRD 12장). 서버와 브라우저가 같이 쓴다. 남쪽(+z)이 출발 쪽이다.
export const HALF = 62,
  PLAZA = 11,
  FACE = Math.PI,
  spawn = [0, 17],
  BOSS = [0, -29, 4.6], // 계단 위 보스 몸의 중심
  DROP_RATE = 3, // 인원 × 3개(넓은 정원 어디서나 가까이 있게. 서버 상한 90개)
  SPRING_REST = 20000; // ms

export const ZONES = ["왕실 정원", "분수 정원", "깃발 계단", "조각상 뜰", "보스 광장"];
export const QUAD = [[-1, 1], [-1, -1], [1, -1], [1, 1]];
export const SEALS = QUAD.map(([sx, sz], i) => [sx * 19, sz * 32, i]);
export const HOLES = QUAD.map(([sx, sz], i) => [sx * 28, sz * 33, i]);
// 물감 샘: 큰길가 넷(처음부터 있던 것), 바깥 산책로 넷, 남문 뜰 둘
export const SPRINGS = [
  ...QUAD.map(([sx, sz]) => [sx * 6, sz * 23]),
  ...QUAD.map(([sx, sz]) => [sx * 40.8, sz * 21.8]),
  [-9.2, 40.2], [9.2, 40.2],
];

// 성벽과 북쪽 왕궁 계단 안으로 들어가지 않는다.
export const inside = (x, z) => Math.abs(x) < HALF - 1.4 && z < HALF - 1.4 && z > -38.6 && (z > -27 || Math.abs(x) > 13);
export function zoneAt(x, z) {
  if (Math.hypot(x, z) < PLAZA) return 4;
  return x < 0 ? (z > 0 ? 0 : 1) : z < 0 ? 2 : 3;
}

// 물감 방울 자리(random: 0~1 함수): 성벽 안 어디든 고르게
export function spot(random = Math.random) {
  for (;;) {
    let x = (random() * 2 - 1) * (HALF - 3), z = -38 + random() * (HALF + 35);
    if (inside(x, z)) return [x, z];
  }
}

export const SEAL_AT = 0.8; // 구역 진행이 이만큼이면 봉인석이 켜진다
// 구역 진행 0~1(완성한 물체 비율)
export function zoneShare(things, zone) {
  let n = 0, d = 0;
  for (const t of things) if (t.zone === zone) n++, (d += t.done);
  return n ? d / n : 0;
}
// 보스전에서 봉인석마다 지금 켜져 있는지(색을 빼앗겨 80% 아래로 내려가면 꺼진다)
export const sealActive = (things) => SEALS.map(([, , i]) => zoneShare(things, i) >= SEAL_AT);

// 깨우기(1단계): 한 번 깨어난 봉인석은 보호막을 깬 채로 남는다.
export function wakeSeals(things, lit) {
  return SEALS.flatMap(([, , i]) => {
    if (lit[i] || zoneShare(things, i) < SEAL_AT) return [];
    lit[i] = true;
    return [i];
  });
}

export function springAt(x, z, ready, now) {
  return SPRINGS.findIndex(([sx, sz], i) => now >= ready[i] && Math.hypot(x - sx, z - sz) < 2);
}
