// 품질 단계(시스템 설계 7장). 값은 첫 안이고 300e 실측으로 고친다.
// 내리지 않는 것: 연필 밑그림 ↔ 수채 전환, 내 번짐 모양, 연필 선, 종이 결과 여백, 가까운 배경 3겹 물듦.
export const TIERS = [
  { name: "높음", res: 1, msaa: 4, glow: 1, particles: 1, budget: 4 },
  { name: "보통", res: 0.85, msaa: 2, glow: 0.7, particles: 0.7, budget: 3 },
  { name: "낮음", res: 0.7, msaa: 0, glow: 0.37, particles: 0.4, budget: 2 },
];
// 「최저」(해상도 0.6, 빛 번짐 없음)는 뺐다: 화면이 너무 흐려진다. 크롬북 30명 실측(2026-12-07)에서 낮음으로도 평균 35fps 안팎.
// shortcut: 외곽선 거리, 군중 LOD, 눈송이 수, 남의 번짐 간단히, 그리기 거리는 장에 군중·눈송이·방이 생길 때 단계표에 잇는다.

// 300e급(작은 화면, 코어 4개 이하, 알려진 저사양 GPU)은 "낮음"에서 시작한다(설계 7-3).
export function guessTier(gl) {
  let gpu = "";
  try {
    let ext = gl.getExtension("WEBGL_debug_renderer_info");
    gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "";
  } catch {}
  const weak =
    /UHD Graphics 60[05]|HD Graphics [45]\d\d|PowerVR|Mali|Adreno \(TM\) [1-5]\d\d|SwiftShader/i.test(gpu) ||
    ((navigator.hardwareConcurrency || 8) <= 4 && Math.max(screen.width, screen.height) * Math.min(devicePixelRatio, 1.5) <= 1366); // 학교 PC(UHD 620/630, 1366 모니터)는 높음에서 시작
  return { tier: weak ? 2 : 0, gpu };
}

/**
 * 자동 조정: 최근 5초 평균 프레임이 35ms를 넘으면(30FPS 고정 기기의 33.3ms는 그대로 둔다) 한 단계 내리고 10초는 다시 보지 않는다.
 * 올리기는 장이 바뀔 때만(chapterEnd), 지난 장 평균이 22ms 아래일 때 한 단계.
 * mode "low"(학생 설정 「낮게」)면 낮음에 고정한다.
 */
export function qualityManager({ gl, apply }) {
  const guess = guessTier(gl);
  let tier = guess.tier,
    mode = "auto",
    win = [], // [시각, 프레임 ms]
    hold = 0,
    warm = -1, // 이 시각까지는 재지 않는다(-1: 다음 프레임부터 3초)
    sum = 0,
    count = 0;
  const set = (t) => {
    tier = Math.max(0, Math.min(TIERS.length - 1, t));
    apply(TIERS[tier], tier);
  };
  set(tier);
  return {
    gpu: guess.gpu,
    tier: () => tier,
    mode: () => mode,
    setMode(m) {
      mode = m;
      set(m === "low" ? 2 : guessTier(gl).tier);
    },
    set,
    // 탭이 숨었다 돌아오거나 장을 불러온 직후에는 창을 비우고 3초는 재지 않는다.
    // 그 사이 시간이 한 프레임으로 잡히거나, 불러온 직후의 셰이더·격자 올리기·배경 미리 채움 때문에 단계가 내려가 그대로 굳지 않게.
    reset() {
      win = [];
      warm = -1;
    },
    frame(ms, now) {
      if (warm < 0) warm = now + 3000;
      if (now < warm) return;
      if (ms > 250) return; // 멈춤 한 번(셰이더 준비, 탭 전환)은 평균에 넣지 않는다
      sum += ms;
      count++;
      win.push([now, ms]);
      while (win.length && now - win[0][0] > 5000) win.shift();
      if (mode !== "auto" || now < hold || now - win[0][0] < 4500) return;
      let avg = win.reduce((a, [, m]) => a + m, 0) / win.length;
      if (avg > 35 && tier < TIERS.length - 1) {
        set(tier + 1);
        hold = now + 10000;
        win = [];
      }
    },
    chapterEnd() {
      if (mode === "auto" && count && sum / count < 22 && tier > 0) set(tier - 1);
      sum = count = 0;
    },
  };
}
