// 서버 여유(시작 메뉴·방 만들기 허가): Lightsail 한 대를 캠프젤리·캠프 페인트와 나눠 쓴다.
// 실측(2026-12-10, 실제 서버, deploy/cloudshell-loadtest.sh, 사람 빠르기 봇): 서버 + HTTPS 프록시가 쓴 CPU(코어 하나 = 100%)는
// 30명 13%, 90명 32%, 180명 54%. 캠프젤리 장부의 단위(젤리 1명 ≈ 0.64%)로는 1명이 0.5~0.7명분이라 올림해 1로 둔다.
// 이 서버 컨테이너(0.6코어)는 180명에서 평균 34~36%, 위치 묶음 간격 p95 132ms(정상 100ms)·p99 300ms 안팎이었다. 그 위는 재지 않았다.
export const CAP = {
  weight: 1, // 이 게임 1명 = 젤리 몇 명분
  limit: 180, // 이 게임만의 허가선(잰 최대치, 방 6개 × 30명)
  capacity: 120, // 여기까지는 「여유」
  seat: 30, // 새 방 하나가 차지할 자리(방 정원)
  reserveMs: 10 * 60_000, // 대기실 방은 만든 뒤 이 동안 정원만큼 찬 것으로 센다(캠프젤리와 같다)
};

// own: 이 게임 부하(명), roomsLeft: 더 열 수 있는 방 수,
// peer: 캠프젤리 /healthz({capacity, limit, available, icemanLoad}, 젤리 인원 단위). 못 읽었으면 null: 이 게임 한도만 지킨다.
export function seats(own, roomsLeft, peer) {
  // 젤리가 마지막으로 본 이 게임 몫(icemanLoad, 10초마다 읽는다)을 빼고 지금 값을 넣는다
  const shared = !peer ? Infinity : peer.available <= 0 ? 0 : peer.available / CAP.weight + (peer.icemanLoad ?? 0) - own,
    available = Math.max(0, Math.floor(Math.min(CAP.limit - own, shared))),
    full = roomsLeft <= 0 || available < CAP.seat,
    busy = own + CAP.seat > CAP.capacity || (peer && peer.limit - (shared - CAP.seat) * CAP.weight > peer.capacity);
  return { available, state: full ? "full" : busy ? "busy" : "free" };
}
