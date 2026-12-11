// 잉크 몬스터 움직임(PRD 6-4, 7-5, 11장). Three.js 없음: 서버와 혼자 놀기가 같이 쓴다(flow.js처럼).
// 아직 색이 없는 구역의 잉크 맨홀에서 나와, 가까운 색이 돌아온 물체로 초속 1.2m로 기어가 그 색을 빼앗는다.
// 3번 맞히면 정화(방울 2개). 구역 진행이 80%가 되면 그 구역 맨홀은 닫히고 다시 열리지 않는다.
// 수는 "인원 ÷ 3(올림) + 1, 최소 2, 최대 12"(PRD 7-5): 한 사람이 감당하는 몬스터가 인원과 상관없이 비슷하게.
// 막힘 방지: 칠하는 동안 완성 물체 수의 최고 기록이 60초 동안 안 늘면 쉰다(새로 안 나오고 안 빼앗는다). 기록이 물체 수의 3%만큼 더 오르면 다시 움직인다.
export const MOB = {
  max: 12,
  hp: 3,
  speed: 1.2, // m/s
  radius: 1.0, // 한 번 빼앗는 반지름(m). 물체 표면만 따라간다(paintcore.drain)
  amount: 230, // 가운데에서 빼앗는 양(0~255)
  every: 0.5, // 빼앗기 간격(초)
  spawn: 6, // 새로 나오는 간격(초)
  first: 12, // 장 시작 뒤 첫 몬스터까지(초)
  close: 0.8, // 구역 진행이 이만큼이면 맨홀이 닫힌다
  clearAfter: 20, // 마지막 맨홀이 닫힌 뒤 남은 몬스터가 사라질 때까지(초)
  look: 22, // 이만큼(m) 안의 색 있는 물체를 노린다
  stall: 60, // 최고 기록이 이만큼(초) 안 늘면 쉰다
  resume: 0.03, // 쉬다가 기록이 물체 수의 이 비율만큼 더 오르면 다시 움직인다
  body: 0.45, // 몸 반지름(m, 맞히기는 조금 넓게)
  id: 254, // 칠하기 묶음에서 빼앗기 사건의 학생 번호 자리(함께 쏘기 255처럼)
};
export const mobCap = (people) => Math.max(2, Math.min(MOB.max, Math.ceil(people / 3) + 1));
// 소인원 버프(2장): 12명보다 적으면 그만큼 느리게 나오고 느리게 빼앗는다(8명 1.5배, 6명 2배, 4명 이하 3배)
export const mobEase = (people) => Math.min(3, Math.max(1, 12 / Math.max(1, people)));

// holes: [[x, z, 구역]], inside(x, z): 걸을 수 있는 땅, obstacles: [[x, z, r]], random: 0~1
export function mobSim({ core, holes, inside, obstacles = [], settleOnClose = false, ease = false, random = Math.random }) {
  const things = core.things,
    slots = Array(MOB.max).fill(null),
    open = holes.map(() => true);
  let spawnT = MOB.first,
    closedT = 0,
    best = 0, // 완성 물체 수의 최고 기록
    stallT = 0,
    restUntil = -1; // 0 이상이면 쉬는 중: 완성 물체가 이만큼 되면 다시 움직인다
  // 빼앗기는 칸이 속한 첫 물체를 따른다(paintcore.drain): 다른 물체와 겹친 칸은 빼고 고른다(그 물체가 되돌림 판정을 받게)
  const samplesOf = (t) => {
    let own = t.samples.filter((n) => things.find((o) => o.own.has(n)) === t);
    return own.length ? own : t.samples;
  };

  const zoneDone = (z) => {
    let n = 0,
      d = 0;
    for (let t of things) if (t.zone === z) n++, (d += t.done);
    return n ? d / n : 1;
  };
  // 색 있는 물체 중 가까운 것(다른 몬스터가 노리는 것은 8m 멀게 본다: 흩어지게)
  function pick(m) {
    let best = null,
      bestD = MOB.look;
    for (let t of things) {
      if (!t.done || core.hold.has(t.index)) continue;
      let d = Math.hypot(t.x - m.x, t.z - m.z) - t.r;
      if (slots.some((o) => o && o !== m && o.target === t.index)) d += 8;
      if (d < bestD) (bestD = d), (best = t.index);
    }
    return best;
  }
  function wanderGoal(m) {
    let [hx, hz] = m.origin ?? holes[m.home];
    for (let k = 0; k < 10; k++) {
      let a = random() * Math.PI * 2,
        r = 2 + random() * 4,
        g = [hx + Math.sin(a) * r, hz + Math.cos(a) * r];
      if (inside(...g)) return g;
    }
    return [hx, hz];
  }
  // 장애물(나무·집 원기둥) 밖으로 밀어낸다. 노리는 물체 쪽으로 계속 당기므로 둘레를 미끄러져 돈다.
  function push(m) {
    for (let [ox, oz, r] of obstacles) {
      let dx = m.x - ox,
        dz = m.z - oz,
        d = Math.hypot(dx, dz),
        min = r + MOB.body * 0.7;
      if (d < min && d > 1e-6) (m.x = ox + (dx / d) * min), (m.z = oz + (dz / d) * min);
    }
  }

  return {
    slots,
    open,
    count: () => slots.filter(Boolean).length,
    // raid: [x, z]가 있으면 둘째 마리마다 그 둘레(봉인석 정원)에 내려놓는다
    spit(people, count, raid = null) {
      const n = Math.max(0, Math.min(count, mobCap(people) - slots.filter(Boolean).length));
      for (let i = 0; i < n; i++) {
        const [cx, cz] = raid && i % 2 ? raid : [0, 0],
          a = i * Math.PI * 2 / count, x = cx + Math.sin(a) * 2.8, z = cz + Math.cos(a) * 2.8;
        slots[slots.indexOf(null)] = { x, z, hp: MOB.hp, origin: [x, z], target: null, goal: null, wait: MOB.every, stuck: 0, mark: [x, z] };
      }
    },
    // 보스전 잉크 방패병: 보스(광장 가운데) 둘레 ring m에 고르게 세운다. 색을 빼앗지 않고 천천히 돌며 지킨다(bossfight.js)
    guard(count, ring, hp = MOB.hp) {
      for (let i = 0; i < count; i++) {
        const free = slots.indexOf(null);
        if (free < 0) return;
        const a = (i / count) * Math.PI * 2;
        slots[free] = { guard: true, a, ring, x: Math.sin(a) * ring, z: Math.cos(a) * ring, hp };
      }
    },
    guards: () => slots.filter((m) => m?.guard).length,
    // 사건을 돌려준다: drains [{cell, seed, near}](이미 core에 적용함, near: 끝 상태로 마친 번짐 범위), holes(맨홀이 닫혔으면 true)
    update(dt, people, gatesOpen = true) {
      const out = { drains: [], holes: false },
        slow = ease ? mobEase(people) : 1;
      if (gatesOpen) holes.forEach((h, i) => {
        if (open[i] && zoneDone(h[2]) >= MOB.close) (open[i] = false), (out.holes = true);
      });
      const sealed = settleOnClose && !open.includes(true);
      if (sealed && (closedT += dt) >= MOB.clearAfter) {
        slots.fill(null);
        return out;
      }
      if (gatesOpen) {
        let done = 0;
        for (let t of things) if (t.done) done++;
        if (restUntil >= 0) {
          if (done >= restUntil) (restUntil = -1), (best = done), (stallT = 0);
        } else if (done > best) (best = done), (stallT = 0);
        else if ((stallT += dt) >= MOB.stall) restUntil = Math.min(things.length, best + Math.ceil(things.length * MOB.resume));
      }
      const resting = gatesOpen && restUntil >= 0; // 보스전(gatesOpen 아님)에서는 쉬지 않는다
      if (gatesOpen && !resting && (spawnT -= dt) <= 0) {
        spawnT = MOB.spawn * slow;
        let free = slots.indexOf(null),
          gates = open.map((o, i) => (o ? i : -1)).filter((i) => i >= 0);
        if (free >= 0 && gates.length && slots.filter(Boolean).length < mobCap(people)) {
          let home = gates[Math.floor(random() * gates.length)];
          slots[free] = { x: holes[home][0], z: holes[home][1], hp: MOB.hp, home, target: null, goal: null, wait: MOB.every, stuck: 0, mark: [holes[home][0], holes[home][1]] };
        }
      }
      for (let m of slots) {
        if (!m) continue;
        if (m.guard) { // 방패병: 보스 둘레를 천천히 돈다(초당 약 0.15바퀴의 1/3)
          m.a += dt * 0.3;
          (m.x = Math.sin(m.a) * m.ring), (m.z = Math.cos(m.a) * m.ring);
          continue;
        }
        m.skip = Math.max(0, (m.skip ?? 0) - dt); // 걸렸다 풀린 뒤 잠깐은 노리지 않고 돈다
        if ((m.target === null || !things[m.target].done) && !m.skip) (m.target = pick(m)), (m.wait = MOB.every);
        let gx, gz, reach;
        if (m.target !== null && !things[m.target].done) m.target = null; // 쉬는 동안 노리던 것이 미완성이 됐다
        if (m.target !== null) {
          let t = things[m.target],
            d = Math.hypot(m.x - t.x, m.z - t.z) || 1;
          reach = t.r + 0.6;
          gx = t.x + ((m.x - t.x) / d) * reach;
          gz = t.z + ((m.z - t.z) / d) * reach;
          // 닿았으면 그 물체 표본 칸 하나를 골라 둘레 색을 빼앗는다
          if (d <= reach + 0.3) {
            if (!sealed && !resting && (m.wait -= dt) <= 0) {
              m.wait = MOB.every * slow;
              let own = (t.ownSamples ??= samplesOf(t)),
                cell = own[Math.floor(random() * own.length)],
                seed = Math.floor(random() * 4294967296) >>> 0;
              let f = core.drain(cell, MOB.radius, MOB.amount, seed);
              out.drains.push({ cell, seed, near: f?.near });
            }
            m.stuck = 0;
            continue;
          }
        } else {
          if (!m.goal || Math.hypot(m.goal[0] - m.x, m.goal[1] - m.z) < 0.3) m.goal = wanderGoal(m);
          [gx, gz] = m.goal;
        }
        let dx = gx - m.x,
          dz = gz - m.z,
          d = Math.hypot(dx, dz),
          step = Math.min(d, MOB.speed * dt);
        if (d < 1e-6) continue;
        let nx = m.x + (dx / d) * step,
          nz = m.z + (dz / d) * step;
        if (inside(nx, nz)) (m.x = nx), (m.z = nz);
        push(m);
        // 3초 동안 1m도 못 갔으면 걸린 것: 노리던 것을 놓고 맨홀 둘레를 돈다
        if ((m.stuck += dt) > 3) {
          if (Math.hypot(m.x - m.mark[0], m.z - m.mark[1]) < 1) (m.target = null), (m.goal = wanderGoal(m)), (m.skip = 6);
          m.stuck = 0;
          m.mark = [m.x, m.z];
        }
      }
      return out;
    },
    // 물감이 맞았다: 남은 횟수를 줄이고, 0이면 자리를 비운다. {hp, x, z} 또는 null(없는 몬스터)
    hit(i) {
      let m = slots[i];
      if (!m) return null;
      m.hp--;
      if (m.hp <= 0) slots[i] = null;
      return { hp: m.hp, x: m.x, z: m.z };
    },
    clear() {
      slots.fill(null);
    },
  };
}
