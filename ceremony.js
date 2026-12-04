// 서버·학생·선생님이 같이 쓰는 점등식 자리와 시각.
export const RING_RADIUS = 10.7;
export const COUNT_MS = 5000;
export const WAIT_CAMERA = { pos: [14, 17, 27], look: [0, 5.6, 0] };

export function plazaSeat(i, count) {
  const a = i * 2 * Math.PI / count;
  const x = RING_RADIUS * Math.sin(a), z = RING_RADIUS * Math.cos(a);
  return { x, z, yaw: Math.atan2(-x, -z), pitch: 0, act: 0 };
}

// 엔딩 단체사진(PRD 16장 2): 트리 앞(+z, 사진 카메라 쪽) 반원 3줄. i는 명단 순서(들어온 학생 중 몇 번째), count는 들어온 학생 수.
// 안쪽(뒷줄)부터 왼쪽→오른쪽으로 채운다. 줄 길이는 반지름에 비례(바깥 줄이 더 길다), 옆 사람 사이는 PHOTO.gap.
export const PHOTO = { rows: [5.4, 6.8, 8.2], gap: 1.3, eye: 22 }; // eye: 모두가 바라보는 사진 카메라 z
export function photoSeat(i, count) {
  const rows = PHOTO.rows.slice(count <= 4 ? 2 : count <= 10 ? 1 : 0),
    sum = rows.reduce((a, r) => a + r, 0),
    sizes = rows.map((r) => Math.floor((count * r) / sum));
  for (let k = rows.length - 1; sizes.reduce((a, n) => a + n, 0) < count; k = (k + rows.length - 1) % rows.length) sizes[k]++; // 남는 자리는 앞줄부터
  let row = 0;
  while (i >= sizes[row]) i -= sizes[row++];
  const r = rows[row], a = (i - (sizes[row] - 1) / 2) * (PHOTO.gap / r),
    x = r * Math.sin(a), z = r * Math.cos(a);
  return { x, z, yaw: Math.atan2(-x, PHOTO.eye - z), pitch: 0, act: 0 };
}

export function countdown(at, now) {
  const left = at + COUNT_MS - now;
  return at != null && now >= at && left > 0 ? String(Math.ceil(left / 1000)) : "";
}

// 축제 남은 시간 「4:30」(선생님이 시간을 켰을 때만, UI 5장)
export function clockText(left) {
  const s = Math.max(0, Math.ceil(left / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
