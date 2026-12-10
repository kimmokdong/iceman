// 몬스터 수 식과 막힘 방지 확인: node tools/mobcheck.mjs
import assert from "node:assert/strict";
import { MOB, mobCap, mobEase, mobSim } from "../mobsim.js";

assert.deepEqual([0, 1, 3, 4, 6, 12, 24, 30, 40].map(mobCap), [2, 2, 2, 3, 3, 5, 9, 11, 12]);

// 물체 10개 중 하나만 완성, 맨홀 하나. 아무도 더 칠하지 않으면 60초 뒤 쉬고, 기록이 3%(올림 1개) 더 오르면 다시 빼앗는다.
const things = Array.from({ length: 10 }, (_, i) => ({ index: i, x: 3 + i * 40, z: 0, r: 0.5, done: i === 0, zone: 0, samples: [i], own: new Set([i]) }));
let drains = 0;
const sim = mobSim({ core: { things, hold: new Set(), drain: () => (drains++, null) }, holes: [[0, 0, 0]], inside: () => true, random: () => 0.5 });
const run = (secs, gatesOpen = true) => {
  const before = drains;
  for (let t = 0; t < secs; t += 0.25) sim.update(0.25, 1, gatesOpen);
  return drains - before;
};
assert.ok(run(MOB.stall) > 0, "처음 60초에는 빼앗는다");
assert.equal(run(120), 0, "기록이 안 늘면 쉰다");
assert.equal(sim.count(), 2, "쉬는 동안 새로 나오지 않는다(혼자면 상한 2)");
assert.ok(run(10, false) > 0, "보스전에서는 쉬지 않는다");
things[1].done = true;
assert.ok(run(30) > 0, "기록이 3% 더 오르면 다시 빼앗는다");
// 소인원 버프: 4명이면 3배 느리게, 12명부터는 그대로. 켠 쪽이 같은 시간에 덜 빼앗는다.
assert.deepEqual([1, 4, 6, 8, 12, 24].map(mobEase), [3, 3, 2, 1.5, 1, 1]);
const drainsIn = (ease) => {
  const ts = things.map((t) => ({ ...t, done: t.index === 0 }));
  let n = 0;
  const s = mobSim({ core: { things: ts, hold: new Set(), drain: () => (n++, null) }, holes: [[0, 0, 0]], inside: () => true, ease, random: () => 0.5 });
  for (let t = 0; t < 50; t += 0.25) s.update(0.25, 4, true);
  return n;
};
assert.ok(drainsIn(true) > 0 && drainsIn(true) * 2 < drainsIn(false), "버프를 켜면 4명 방에서 절반도 못 빼앗는다");
console.log("mobcheck ok");
