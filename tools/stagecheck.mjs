// 2·3장 바닥, 보스, 점등식, 단체사진 회귀 검사. node tools/stagecheck.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseBake, paintCore } from "../paintcore.js";
import { advanceBoss, beginBoss, freezeInZone } from "../bossfight.js";
import { countdown, photoSeat } from "../ceremony.js";
import { Room } from "../server/room.mjs";
import { runCheck } from "./paintcheck.js";

for (const ch of [2, 3]) {
  const map = await import(`../stage${ch}map.js`);
  const buf = readFileSync(new URL(`../public/chapters/ch${ch}.bake.bin`, import.meta.url));
  const bake = parseBake(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  const core = paintCore(bake);
  let total = 0;
  // 바닥을 겨냥한 발은 높이 0.05m 칸에 맞는다. 음수 높이로 구워진 눈밭은 이 검사에서 걸린다.
  for (let x = -map.HALF + .25; x < map.HALF; x += .5) {
    for (let z = -map.HALF + .25; z < map.HALF; z += .5) {
      if (!map.inside(x, z)) continue;
      const n = core.cell(x, .05, z);
      assert.ok(core.occ[n], `${ch}장 바닥 누락 (${x}, ${z})`);
      if (total++ % 500 === 0) {
        core.hit(n, total);
        core.step(1, Infinity);
        assert.ok(core.value[n] > 0);
      }
    }
  }
  assert.equal(core.things.length, bake.things.length);
  for (const t of core.things) assert.ok(map.inside(t.x, t.z), `경계 밖 목표 (${t.x}, ${t.z})`);
  // 직접 칠하는 물체와 배경으로 옮긴 물체를 합쳐 변경 전의 실제 표면 넓이를 복원한다.
  const auto = bake.backdrop.flat().filter((t) => t[4] === true).map((t) => t.slice(0, 4));
  const original = paintCore({ ...bake, things: [...bake.things, ...auto], backdrop: [] });
  const area = (ts) => new Set(ts.flatMap((t) => t.cells)).size;
  const retained = area(core.things) / area(original.things);
  assert.ok(Math.abs(retained - .8) < .02);
  assert.ok(Math.abs(core.things.length / original.things.length - .8) < .02);
  for (const [x, z] of bake.spirits) assert.ok(core.things.some((t) => t.x === x && t.z === z));
  for (let zone = 0; zone < 4; zone++) {
    const count = core.things.filter((t) => t.zone === zone).length;
    const moved = auto.filter(([x, z]) => map.zoneAt(x, z) === zone).length;
    assert.equal(moved, Math.round((count + moved) * .2));
  }

  // 낮은 물체는 60%, 높은 물체는 아래 4m만 80% 칠해도 분리된 지붕까지 채워져야 한다.
  const test = paintCore(bake);
  const small = test.things.find((t) => t.h <= 4);
  for (const n of small.samples) test.wet(n, 152);
  test.judge();
  assert.equal(small.done, false);
  for (const n of small.samples) test.wet(n, 153);
  const tall = test.things.filter((t) => t.h > 4);
  for (const t of tall) {
    for (const n of t.cells) if (test.centre(n)[1] <= 4) test.wet(n, 204);
  }
  assert.ok(tall.some((t) => test.ratio(t) < .6));
  test.judge();
  assert.ok(small.done && tall.every((t) => t.done));
  test.step(2, Infinity);
  for (const t of tall) assert.ok(t.cells.every((n) => test.value[n] === 255));

  // 자동 채움 두 단계가 끝나면 장식 조각까지 남김없이 물들어야 한다.
  for (const t of test.things.slice(0, Math.ceil(test.things.length * .6))) test.forceDone(t.index);
  test.judge();
  test.step(4, Infinity);
  for (const t of original.things.slice(core.things.length)) assert.ok(t.cells.every((n) => test.value[n] === 255));
  console.log(`${ch}장 필수 표면 ${area(original.things)} → ${area(core.things)}칸, 높은 물체 ${tall.length}개와 자동 채움 ${auto.length}개 통과`);
  assert.ok(runCheck(bake).lateSame);
  console.log(`${ch}장 바닥 ${total}칸, 목표 ${core.things.length}개, 재접속 검사 통과`);
}

for (const count of [1, 4, 20, 30]) assert.equal(beginBoss(count).goal, Math.max(4, count) * 80);
for (const [stage, gap] of [[2, 4000], [3, 2500]]) {
  const boss = beginBoss(20);
  boss.stage = stage;
  const tick = (ms) => advanceBoss(boss, ms, 1, []);
  assert.ok(tick(boss.nextActionAt).action);
  const event = tick(boss.actionEnd - boss.actionClock);
  assert.ok(event.ended);
  assert.ok(!tick(gap - 1)?.action);
  assert.ok(tick(1).action);
}
const player = { x: 0, z: 0 };
assert.ok(freezeInZone(player, { kind: "wave", spots: [[0, 0, 6.5]] }, 1000));
assert.equal(player.frozenUntil, 3000);

// 선생님 조작 없이 서버가 별 설치 10초 뒤부터 열 번 세고 점등한다.
const messages = [];
const room = Object.assign(Object.create(Room.prototype), {
  phase: "lighting", cut: { id: "lightingPrep", at: 1000 }, countAt: null,
  broadcast: (m) => messages.push(m), sendTeacher() {},
});
const now = Date.now;
try {
  let clock = 11050;
  Date.now = () => clock;
  room.updateCut();
  assert.equal(room.countAt, 17000);
  assert.deepEqual(messages.at(-1), { t: "countdown", at: 17000 });
  assert.equal(countdown(room.countAt, 16999), "");
  for (let i = 0; i < 10; i++) assert.equal(countdown(room.countAt, 17000 + i * 1000), String(10 - i));
  clock = 26999;
  room.updateCut();
  assert.equal(room.cut, null);
  clock = 27000;
  room.updateCut();
  assert.equal(countdown(room.countAt, clock), "");
  assert.deepEqual(room.cut, { id: "lightUp", at: 27000 });
} finally {
  Date.now = now;
}
for (let n = 1; n <= 30; n++) {
  const seats = Array.from({ length: n }, (_, i) => photoSeat(i, n));
  assert.equal(new Set(seats.map((s) => s.z)).size, Math.ceil(n / 10));
  for (const [i, a] of seats.entries()) {
    for (const b of seats.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 1);
  }
}
console.log("보스 체력과 빙결, 자동 점등, 1~30명 사진 자리 검사 통과");
