// 구슬과 정화 규칙. 방 서버와 혼자 놀기가 같은 계산을 쓴다.
import { COMBO, LIMITS } from "./protocol.js";
import { hash } from "./paintcore.js";
import { PLAZA } from "./stage3map.js";

export const BOSS_RULE = {
  perPlayer: 40, minPlayers: 4, combo: 5, help: 2, actionMs: 10000, radius: .72,
  rainRadius: 4, rainMs: 3000, coverMs: 5000, spitCount: 6, spitGoalMs: 5000,
  frozenMs: 2000, immuneMs: 4000, friendRadius: .8,
  // 켜진 봉인석(그 구역 80% 이상)이 sealMs마다 정화량의 sealShare씩 돕는다. 넷이 2분 내내 켜져 있으면 약 3할
  sealMs: 3000, sealShare: .002, shield: 3.75,
};
export const BOSS_Y = 1.75;
export const ORB = [0, 1.36, 1.84];
export const orbRadius = (boss) => BOSS_RULE.radius * (boss.help ? BOSS_RULE.help : 1);

export function beginBoss(players) {
  return { stage: 2, points: 0, goal: Math.max(players, BOSS_RULE.minPlayers) * BOSS_RULE.perPlayer,
    hits: 0, combos: 0, help: false, nextActionAt: null };
}

export function purifyHit(boss, combo = false) {
  if (boss.points >= boss.goal) return;
  if (combo) boss.combos++;
  else boss.hits++;
  addPoints(boss, (combo ? BOSS_RULE.combo : 1) * (boss.help ? BOSS_RULE.help : 1));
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
  if (boss.stage === 2 && boss.points * 2 >= boss.goal) {
    boss.stage = 3;
    boss.actionClock = 0;
    boss.nextActionAt = BOSS_RULE.actionMs;
  }
}

const ACTIONS = ["rain", "mobs", "cover"];
const RAIN_EVENT = 0x80000000;
const packAxis = (spots, axis) => spots.reduce((word, spot, i) => word | ((Math.round(spot[axis] * 20) + 256) << (i * 9)), 0);
export const rainEvent = (spots) => ({ cell: RAIN_EVENT + packAxis(spots, 0), seed: packAxis(spots, 1) });
export const rainSpots = (cell, seed) => cell >= RAIN_EVENT
  ? [0, 9, 18].map((shift) => [cell, seed].map((word) => (((word >>> shift) & 511) - 256) / 20))
  : null;
export const inRain = (x, z, spots) => spots.some(([cx, cz]) => Math.hypot(x - cx, z - cz) <= BOSS_RULE.rainRadius);

export function startBossAction(boss, action, seed, players, active = []) {
  boss.action = boss.lastAction = action;
  boss.actionNo = (boss.actionNo ?? 0) + 1;
  boss.actionAt = boss.actionClock;
  boss.actionEnd = boss.actionAt + ({ rain: BOSS_RULE.rainMs, cover: BOSS_RULE.coverMs, mobs: BOSS_RULE.spitGoalMs })[action];
  // 몬스터 뱉기: 절반은 켜진 봉인석 하나의 정원으로 보내 색을 훔친다(봉인석을 지키러 가야 한다)
  const lit = active.flatMap((on, i) => (on ? [i] : []));
  boss.raid = action === "mobs" && lit.length ? lit[Math.floor(hash(seed, boss.actionNo, 4, 81) * lit.length)] : null;
  if (action !== "rain") return;
  const roll = (i, n) => hash(seed, boss.actionNo, i, n),
    limit = PLAZA - BOSS_RULE.rainRadius - .05,
    nearby = players.filter(({ x, z }) => Math.hypot(x, z) <= PLAZA);
  const spots = Array.from({ length: 3 }, (_, i) => {
    const p = i < 2 && nearby.length ? nearby[Math.floor(roll(i, 1) * nearby.length)] : null,
      a = roll(i, 2) * Math.PI * 2,
      r = Math.sqrt(roll(i, 3)) * (p ? 3 : limit),
      x = (p?.x ?? 0) + Math.cos(a) * r,
      z = (p?.z ?? 0) + Math.sin(a) * r,
      fit = Math.min(1, limit / (Math.hypot(x, z) || 1));
    return [x * fit, z * fit];
  });
  // 예고·피격·빼앗기가 전송 격자에서 같은 원을 쓴다.
  const { cell, seed: packedZ } = rainEvent(spots);
  boss.rain = rainSpots(cell, packedZ);
}

export function advanceBoss(boss, ms, seed, players, active = []) {
  if (boss?.stage !== 3 || boss.points >= boss.goal) return;
  boss.actionClock += ms;
  if (boss.action && boss.actionClock >= boss.actionEnd) {
    const ended = boss.action, rain = boss.rain;
    boss.action = boss.rain = boss.raid = null;
    return { ended, rain };
  }
  if (boss.actionClock < boss.nextActionAt) return;
  boss.nextActionAt += BOSS_RULE.actionMs;
  const actions = ACTIONS.filter((action) => !(boss.cycle ?? []).includes(action) && action !== boss.lastAction);
  const action = actions[Math.floor(hash(seed, boss.actionNo ?? 0, 3, 81) * actions.length)];
  boss.cycle = [...(boss.cycle ?? []), action];
  if (boss.cycle.length === ACTIONS.length) boss.cycle = [];
  startBossAction(boss, action, seed, players, active);
  return { action };
}

export function freezeInRain(person, spots, now) {
  if (person.frozenUntil || now < (person.immuneUntil ?? 0) || !inRain(person.x, person.z, spots)) return false;
  person.frozenUntil = now + BOSS_RULE.frozenMs;
  return true;
}

export function thaw(person, now) {
  person.frozenUntil = 0;
  person.immuneUntil = now + BOSS_RULE.immuneMs;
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

export function orbDistance(origin, dir, boss, reach = LIMITS.range) {
  const [x, y, z] = origin, [dx, dy, dz] = dir;
  const t = sphereEntry(x - ORB[0], y - ORB[1], z - ORB[2], dx, dy, dz, orbRadius(boss));
  if (t < 0 || t > reach) return Infinity;
  // 몸 뒤쪽에서는 배의 구슬이 보이지 않는다.
  const body = sphereEntry(x / 2.3, (y - BOSS_Y) / 1.65, z / 1.63, dx / 2.3, dy / 1.65, dz / 1.63, 1);
  return body >= 0 && body < t ? Infinity : t;
}

// 1단계 보호막(보스 둘레 공): 맞으면 튕긴다. 거리 또는 Infinity
export function shieldDistance([x, y, z], [dx, dy, dz], [bx, bz, by], reach) {
  const t = sphereEntry(x - bx, y - by, z - bz, dx, dy, dz, BOSS_RULE.shield);
  return t > 0 && t <= reach ? t : Infinity;
}

export function orbCombo(hits, id, now) {
  for (const [who, at] of hits) if (at < now - COMBO.window) hits.delete(who);
  hits.set(id, now);
  return hits.size >= COMBO.need;
}
