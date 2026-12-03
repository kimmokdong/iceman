// 칠하기 결정성 확인(로드맵 M1 완료 조건): 구운 격자로 같은 사건을 적용해 격자 해시를 낸다.
// Node(tools/paintcheck.mjs)와 브라우저가 이 함수를 똑같이 돌려 해시를 비교한다.
import { paintCore } from "../paintcore.js";

export function runCheck(bake) {
  const core = paintCore({ min: bake.min, cells: bake.cells, occ: bake.occ, things: bake.things, backdrop: bake.backdrop, zones: bake.zones });
  const settle = () => {
    for (let i = 0; i < 2000 && core.busy(); i++) {
      core.step(1 / 30, Infinity);
      core.judge();
    }
    core.judge();
  };
  // 물체 셋 중 하나를 샘플 칸마다 맞혀 완성시키고(완성 채움, 배경 30% 채움까지), 몇 곳은 한 발씩만 맞힌다.
  let seed = 1;
  core.things.forEach((t, i) => {
    if (i % 3 === 0) for (let n of t.samples) core.hit(n, seed++);
    else if (i % 7 === 1) core.hit(t.samples[0], seed++);
  });
  settle();
  const afterPaint = { digest: core.digest(), done: core.things.filter((t) => t.done).length, backdrop: core.backdrop.map((b) => b.done) };
  // 색 빼앗기: 완성된 물체 몇 개를 크게 빼앗아 되돌림(45% 아래)을 일으킨다.
  core.things
    .filter((t) => t.done)
    .slice(0, 5)
    .forEach((t, i) => t.samples.forEach((n, q) => q % 2 === 0 && core.drain(n, 2.5, 255, 500 + i * 64 + q)));
  const events = core.judge();
  settle();
  // 늦은 입장: 빼앗긴 뒤 스냅숏(표면 칸만)으로 새 격자를 만들어도 같은 해시여야 한다(빈칸 값이 표면 칸 값만으로 정해짐)
  const late = paintCore({ min: bake.min, cells: bake.cells, occ: bake.occ, things: bake.things, backdrop: bake.backdrop, zones: bake.zones });
  late.restore(core.snapshot());
  for (let i = 0; i < 2000 && late.busy(); i++) late.step(1 / 30, Infinity);
  return {
    afterPaint,
    lateSame: late.digest() === core.digest(),
    undone: events.filter((e) => e.type === "undone").length,
    digest: core.digest(),
    done: core.things.filter((t) => t.done).length,
    total: core.things.length,
  };
}
