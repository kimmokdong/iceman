// 서버·학생·선생님이 같이 쓰는 점등식 자리와 시각.
export const RING_RADIUS = 10.7;
// 별을 꽂는 프레임부터 10초를 센다. 준비 연출을 일찍 넘기면 그때 별이 놓인다.
export const PLACE_STAR = 6, STAR_WAIT_MS = 10000, COUNT_MS = 10000;
export const countdownAt = (prepAt, now) => Math.min(prepAt + PLACE_STAR * 1000, now) + STAR_WAIT_MS;
export const WAIT_CAMERA = { pos: [14, 17, 27], look: [0, 5.6, 0] };

export function plazaSeat(i, count) {
  const a = i * 2 * Math.PI / count;
  const x = RING_RADIUS * Math.sin(a), z = RING_RADIUS * Math.cos(a);
  return { x, z, yaw: Math.atan2(-x, -z), pitch: 0, act: 0 };
}

// 단체사진은 10명씩 최대 세 줄. 가까운 줄의 간격을 좁혀 사진 속 이름표 간격을 맞춘다.
export const PHOTO = { eye: 26, gap: 1.97 };
export const photoRows = (count) => count <= 10 ? [7.85] : count <= 20 ? [6.45, 10.15] : [4.2, 7.85, 10.9];
export function photoSeat(i, count) {
  const depths = photoRows(count), rows = depths.length;
  const n = Math.floor(count / rows), extra = count % rows;
  let row = 0;
  while (row < rows - 1 && i >= n + Number(row < extra)) {
    i -= n + Number(row < extra);
    row++;
  }
  const size = n + Number(row < extra), z = depths[row];
  const x = (i - (size - 1) / 2) * PHOTO.gap * (PHOTO.eye - z) / 18;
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
