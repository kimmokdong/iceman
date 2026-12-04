// 장 진행 흐름(PRD 8-3, 8-4, 10장 마무리). 서버와 혼자 놀기가 같이 쓴다(Three.js 없음).
// 80% 남은 곳 안내 → 90% 큰 나무 마무리(1장) → 95% 빛기둥 → 남은 물체가 1%(최소 1개) 이하로 30초면 자동 채움 → 100% 장 끝.
// 마무리 물체(큰 나무)는 90%까지 칠해지지 않고(held) 완성 판정도 미룬다(core.hold). 그것이 완성되면 남은 물체가 모두 번지며 채워진다.
export const GUIDE = 0.8,
  FINALE = 0.9,
  PILLARS = 0.95,
  AUTO_WAIT = 30; // 초

export function chapterFlow({ core, finale = null, finishOnPaint = true }) {
  const things = core.things;
  if (finale != null) core.hold.add(finale);
  let step = 0, // 0 → 80 → 90 → 95 → 100
    wait = 0;
  const left = () => things.reduce((n, t) => n + !t.done, 0);
  // 남은 물체를 모두 완성으로(자동 채움, 큰 나무 마무리, 선생님 「남은 곳 채우기」). 완성 사건을 돌려준다.
  function fillRest() {
    let out = [];
    if (finale != null && core.hold.has(finale)) out.push({ t: "finale" }), (step = Math.max(step, 90)); // 학생 화면도 hold를 푼다
    core.hold.clear();
    return out.concat(things.filter((t) => !t.done).map((t) => (core.forceDone(t.index), { type: "done", thing: t })));
  }
  return {
    step: () => step,
    finale,
    // 이 칸은 아직 칠할 수 없다(마무리 전 큰 나무)
    held: (cell) => finale != null && core.hold.has(finale) && things[finale].own.has(cell),
    // 판정 뒤에 부른다. 새 사건: 완성 {type:"done", thing} 또는 흐름 {t:"guide", step} {t:"finale"} {t:"auto"} {t:"clear"}
    update(dt) {
      let out = [];
      if (step === 100) return out;
      let n = left(),
        p = 1 - n / things.length;
      if (step < 80 && p >= GUIDE) out.push({ t: "guide", step: (step = 80) });
      if (finale != null && core.hold.has(finale) && p >= FINALE - 1e-9) {
        core.hold.delete(finale);
        step = Math.max(step, 90);
        out.push({ t: "finale" });
      }
      if (step < 95 && p >= PILLARS) out.push({ t: "guide", step: (step = 95) });
      // 큰 나무가 깨어나면 숲 전체가 마무리 번짐으로 물든다(이것이 100%)
      if (finale != null && step >= 90 && things[finale].done && n > 0) out.push(...fillRest());
      else {
        wait = n > 0 && n <= Math.max(1, Math.ceil(things.length * 0.01)) && !core.hold.size ? wait + dt : 0;
        if (wait >= AUTO_WAIT) out.push({ t: "auto" }, ...fillRest());
      }
      if (finishOnPaint && !left()) out.push({ t: "clear" }), (step = 100);
      return out;
    },
    fillRest,
    // 늦게 들어온 학생: 서버의 단계로 맞춘다
    set(s) {
      step = s;
      if (s >= 90) core.hold.clear();
    },
  };
}
