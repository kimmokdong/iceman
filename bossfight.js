// 보스전 규칙. 방 서버와 혼자 놀기가 같은 계산을 쓴다.
import { LIMITS } from "./protocol.js";
import { hash } from "./paintcore.js";
import { PLAZA } from "./stage3map.js";

// 보스전(2026-12-11 다시 설계): 몸 어디든 맞히면 정화. 정화 50%에서 화가 나 2페이즈.
// 패턴 셋(잉크 낙하·잉크 파도·안전지대)은 바닥 예고 뒤 떨어지고, 그 안에 있으면 2초 기절(친구가 쏴 주면 풀림).
// 잉크 방패병(몬스터 1종)이 보스 둘레를 지키는 동안은 보스를 맞혀도 정화되지 않는다. 다 잡으면 잠시 뒤 다시 나온다.
// 무지개 무한 물감·색 구슬·함께 쏘기·풀린 뒤 무적·몸 가리기·봉인석 습격은 뺐다.
export const BOSS_RULE = {
  perPlayer: 80, minPlayers: 4, help: 2, frozenMs: 2000, friendRadius: .8,
  // 켜진 봉인석(그 구역 80% 이상)이 sealMs마다 정화량의 sealShare씩 돕는다. 넷이 2분 내내 켜져 있으면 약 3할
  sealMs: 3000, sealShare: .002, shield: 3.75,
  rage: .5, // 정화가 이만큼이면 2페이즈
  first: 4000, // 보스가 내려온 뒤 첫 패턴까지
  gap: [4000, 2500], // 패턴이 끝나고 다음 패턴까지(1페이즈, 2페이즈)
  warn: { drop: 2000, wave: 2000, safe: 3000 }, // 바닥 예고 시간(이 시간이 지나면 떨어진다)
  dropRadius: 3, waveRadius: 6.5, safeRadius: 2.6, safeEvery: 30000,
  rainRadius: 3, // 잉크 낙하가 바닥·물체 색을 빼앗는 반지름(dropRadius와 같다)
  guards: [2, 4], guardFirst: 6000, guardGap: [16000, 12000], guardRing: 4.4, guardHp: 3,
};
export const BOSS_Y = 1.75;
const BODY = [2.3, 1.65, 1.63]; // 보스 몸 타원체 반지름(x, y, z), 가운데 (0, BOSS_Y, 0)
export const ORB = [0, BOSS_Y, 1]; // 몸 앞 가운데(봇·성능 시험이 겨누는 곳)
const phaseOf = (boss) => (boss.stage === 3 ? 1 : 0);

export function beginBoss(players) {
  return { stage: 2, points: 0, goal: Math.max(players, BOSS_RULE.minPlayers) * BOSS_RULE.perPlayer, hits: 0, help: false,
    actionClock: 0, nextActionAt: BOSS_RULE.first, nextGuardAt: BOSS_RULE.guardFirst, guardsUp: false, safeAt: -Infinity, actionNo: 0, action: null, zone: null };
}

export function purifyHit(boss) {
  if (boss.points >= boss.goal) return;
  boss.hits++;
  addPoints(boss, boss.help ? BOSS_RULE.help : 1);
}

// 봉인석 도움: active = 봉인석마다 켜졌는지. 상태(boss.seals)가 바뀌었거나 점수가 올랐으면 true
export function sealHelp(boss, ms, active) {
  if (boss.points >= boss.goal) return false;
  const changed = String(active) !== String(boss.seals);
  boss.seals = active;
  boss.sealClock = (boss.sealClock ?? 0) + ms;
  if (boss.sealClock < BOSS_RULE.sealMs) return changed;
  boss.sealClock -= BOSS_RULE.sealMs;
  const n = active.filter(Boolean).length;
  if (n) addPoints(boss, n * boss.goal * BOSS_RULE.sealShare);
  return changed || n > 0;
}

function addPoints(boss, points) {
  boss.points = Math.min(boss.goal, boss.points + points);
  if (boss.stage === 2 && boss.points >= boss.goal * BOSS_RULE.rage) {
    boss.stage = 3; // 2페이즈: 화가 났다. 하던 패턴은 마저 하고, 다음 패턴은 곧
    if (!boss.action) boss.nextActionAt = Math.min(boss.nextActionAt, boss.actionClock + 1500);
  }
}

const RAIN_EVENT = 0x80000000;
const packAxis = (spots, axis) => spots.reduce((word, spot, i) => word | ((Math.round(spot[axis] * 20) + 256) << (i * 9)), 0);
export const rainEvent = (spots) => ({ cell: RAIN_EVENT + packAxis(spots, 0), seed: packAxis(spots, 1) });
export const rainSpots = (cell, seed) => cell >= RAIN_EVENT
  ? [0, 9, 18].map((shift) => [cell, seed].map((word) => (((word >>> shift) & 511) - 256) / 20))
  : null;
// 패턴 바닥: zone = {kind, spots: [[x, z, r]]}. 안전지대는 광장 전체가 위험하고 spots(빛나는 원)만 안전하다.
export function inZone(x, z, zone) {
  if (!zone) return false;
  const inside = zone.spots.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) <= r);
  return zone.kind === "safe" ? Math.hypot(x, z) <= PLAZA + .5 && !inside : inside;
}

export function startBossAction(boss, action, seed, players) {
  boss.action = boss.lastAction = action;
  boss.actionNo = (boss.actionNo ?? 0) + 1;
  boss.actionAt = boss.actionClock;
  boss.actionEnd = boss.actionAt + BOSS_RULE.warn[action];
  const roll = (i, n) => hash(seed, boss.actionNo, i, n);
  if (action === "wave") boss.zone = { kind: "wave", spots: [[0, 0, BOSS_RULE.waveRadius]] };
  else if (action === "safe") {
    boss.safeAt = boss.actionClock;
    const turn = roll(0, 5) * Math.PI * 2;
    boss.zone = { kind: "safe", spots: [0, 1, 2].map((i) => {
      const a = turn + i * Math.PI * 2 / 3, r = 6.5;
      return [Math.round(Math.sin(a) * r * 20) / 20, Math.round(Math.cos(a) * r * 20) / 20, BOSS_RULE.safeRadius];
    }) };
  } else {
    // 잉크 낙하: 셋 가운데 둘은 광장 안 학생 발밑 가까이, 하나는 광장 아무 데나
    const limit = PLAZA - BOSS_RULE.dropRadius - .05,
      nearby = players.filter(({ x, z }) => Math.hypot(x, z) <= PLAZA + 2);
    const spots = Array.from({ length: 3 }, (_, i) => {
      const p = i < 2 && nearby.length ? nearby[Math.floor(roll(i, 1) * nearby.length)] : null,
        a = roll(i, 2) * Math.PI * 2,
        r = Math.sqrt(roll(i, 3)) * (p ? 1.5 : limit),
        x = (p?.x ?? 0) + Math.cos(a) * r,
        z = (p?.z ?? 0) + Math.sin(a) * r,
        fit = Math.min(1, limit / (Math.hypot(x, z) || 1));
      return [x * fit, z * fit];
    });
    // 예고·피격·빼앗기가 전송 격자에서 같은 원을 쓴다.
    const { cell, seed: packedZ } = rainEvent(spots);
    boss.zone = { kind: "drop", spots: rainSpots(cell, packedZ).map(([x, z]) => [x, z, BOSS_RULE.dropRadius]) };
  }
}

// 시계를 ms만큼 돌린다. guards: 지금 살아 있는 방패병 수.
// 돌려주는 사건: {ended, zone}(패턴이 떨어졌다), {action}(새 패턴 예고), {guards: n}(방패병 n마리를 내보낸다). 없으면 undefined
export function advanceBoss(boss, ms, seed, players, guards = 0) {
  if (!boss || boss.points >= boss.goal) return;
  boss.actionClock += ms;
  const clock = boss.actionClock, phase = phaseOf(boss);
  let out = null;
  if (guards > 0) boss.guardsUp = true;
  else if (boss.guardsUp) (boss.guardsUp = false), (boss.nextGuardAt = clock + BOSS_RULE.guardGap[phase]);
  if (!guards && !boss.guardsUp && clock >= boss.nextGuardAt) {
    boss.nextGuardAt = Infinity; // 다 잡히면 다시 정한다
    boss.guardsUp = true;
    out = { guards: BOSS_RULE.guards[phase] };
  }
  if (boss.action && clock >= boss.actionEnd) {
    out = { ...out, ended: boss.action, zone: boss.zone };
    boss.action = boss.zone = null;
    boss.nextActionAt = clock + BOSS_RULE.gap[phase];
  } else if (!boss.action && clock >= boss.nextActionAt) {
    // 낙하와 파도를 번갈아, 2페이즈에는 30초마다 안전지대를 끼운다
    const next = phase && clock - boss.safeAt >= BOSS_RULE.safeEvery ? "safe" : boss.lastAction === "drop" ? "wave" : "drop";
    startBossAction(boss, next, seed, players);
    out = { ...out, action: next };
  }
  return out ?? undefined;
}

// 패턴이 떨어졌다: 그 바닥 안에 있으면 2초 기절
export function freezeInZone(person, zone, now) {
  if (person.frozenUntil || !inZone(person.x, person.z, zone)) return false;
  person.frozenUntil = now + BOSS_RULE.frozenMs;
  return true;
}

export function thaw(person) {
  person.frozenUntil = 0;
}

function sphereEntry(x, y, z, dx, dy, dz, radius) {
  const a = dx * dx + dy * dy + dz * dz;
  const b = x * dx + y * dy + z * dz;
  const c = x * x + y * y + z * z - radius * radius;
  const d = b * b - a * c;
  return d < 0 ? Infinity : c <= 0 ? 0 : (-b - Math.sqrt(d)) / a;
}

export function friendDistance([x, y, z], [dx, dy, dz], friend, start) {
  const t = sphereEntry(x + dx * start - friend.x, y + dy * start - friend.y, z + dz * start - friend.z, dx, dy, dz, BOSS_RULE.friendRadius) + start;
  return t >= start && t <= LIMITS.range ? t : Infinity;
}

// 보스 몸(타원체)까지 거리. 어디를 맞혀도 된다.
export function orbDistance(origin, dir, boss, reach = LIMITS.range) {
  const [x, y, z] = origin, [dx, dy, dz] = dir, [a, b, c] = BODY;
  const t = sphereEntry(x / a, (y - BOSS_Y) / b, z / c, dx / a, dy / b, dz / c, 1.08);
  return t < 0 || t > reach ? Infinity : t;
}

// 1단계 보호막(보스 둘레 공): 맞으면 튕긴다. 거리 또는 Infinity
export function shieldDistance([x, y, z], [dx, dy, dz], [bx, bz, by], reach) {
  const t = sphereEntry(x - bx, y - by, z - bz, dx, dy, dz, BOSS_RULE.shield);
  return t > 0 && t <= reach ? t : Infinity;
}
