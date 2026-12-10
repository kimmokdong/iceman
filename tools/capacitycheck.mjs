// 서버 여유 계산(server/capacity.mjs) 자가 점검: node tools/capacitycheck.mjs
import assert from "node:assert/strict";
import { seats, CAP } from "../server/capacity.mjs";

const jelly = (used, icemanLoad = 0) => ({ capacity: 190, limit: 240, available: Math.max(0, 240 - used), icemanLoad });
assert.deepEqual(seats(0, 6, null), { available: 180, state: "free" }, "젤리를 못 읽으면 이 게임 한도만");
assert.deepEqual(seats(0, 6, jelly(0)), { available: 180, state: "free" }, "빈 서버: 이 게임 한도 180");
assert.deepEqual(seats(90, 3, jelly(90, 90)), { available: 90, state: "free" }, "세 반째까지 여유(90 + 30 = 120)");
assert.deepEqual(seats(120, 2, jelly(120, 120)), { available: 60, state: "busy" }, "다섯 반째는 혼잡");
assert.deepEqual(seats(180, 0, jelly(180, 180)), { available: 0, state: "full" }, "여섯 반이면 가득");
assert.deepEqual(seats(0, 6, jelly(150)), { available: 90, state: "free" }, "젤리 150명: 240 - 150, 한 반 더해도 190 이하");
assert.deepEqual(seats(0, 6, jelly(170)), { available: 70, state: "busy" }, "젤리 170명: 한 반 더하면 190을 넘는다");
assert.deepEqual(seats(0, 6, jelly(220)), { available: 20, state: "full" }, "남은 자리가 한 반(30)보다 적으면 가득");
assert.deepEqual(seats(0, 6, jelly(300)), { available: 0, state: "full" }, "젤리 장부가 넘쳤으면 가득");
assert.deepEqual(seats(30, 5, jelly(100, 0)), { available: 110, state: "free" }, "젤리가 아직 못 본 새 방(30)은 지금 값으로 뺀다: 140 - 30");
assert.deepEqual(seats(0, 5, jelly(130, 30)), { available: 140, state: "free" }, "젤리가 아직 세고 있는 닫힌 방(30)은 돌려 넣는다");
assert.deepEqual(seats(20, 0, jelly(20, 20)), { available: 160, state: "full" }, "방 수 한도(6개)가 찼으면 자리가 남아도 가득");
assert.equal(CAP.weight, 1);
console.log("capacitycheck ok");
