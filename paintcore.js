// 칠하기 공유 모듈(시스템 설계 3장). Three.js와 DOM을 쓰지 않아 브라우저와 Node(서버)가 같이 쓴다.
// 되찾은 정도 격자(value), 표면 격자(occ), 표면을 따라 번지기(다익스트라), 물체별 자동 완성·되돌림 45%,
// 색 빼앗기(drain), 배경 3겹 채움, 큰 채움 나눠 계산을 맡는다.
// 결정성(설계 3-3): 번짐 계산 안에서는 정수 hash, Math.floor, Math.sqrt(정확히 반올림됨)와 사칙연산만 쓴다.
export const CELL = 0.5,
  DONE = 0.7, // 물체 표면이 이만큼 칠해지면 완성: 나머지가 저절로 번진다(PRD 8-2)
  UNDONE = 0.45, // 색을 빼앗겨 이 아래로 떨어지면 미완성으로 돌아간다. 사이 간격은 깜빡임 방지
  BRUSH = { reach: 1.7, spread: 0.9 }, // 한 발: 표면을 따라 번지는 최대 거리(평균 약 1.5m), 번지는 시간(초)
  TIERS = [0.3, 0.6, 0.9]; // 가까운 배경이 한 겹씩 물드는 진행(PRD 8-1)

// 2·3장 네 구역에서 약 20%를 자동으로 물드는 배경으로 돌린다. 중앙 광장과 정령은 그대로 둔다.
// 크기가 비슷한 물체 약 다섯 개마다 가장 바깥쪽 하나를 골라, 개수와 칠할 표면을 함께 줄인다.
export function paintTargets(things, backdrop, spirits) {
  const size = ([, , r, h]) => r * (r + h);
  const edge = ([x, z]) => Math.max(Math.abs(x), Math.abs(z));
  const auto = new Set();
  for (let zone = 0; zone < 4; zone++) {
    const group = things.filter((t) => t[4] === zone);
    const candidates = group.filter(([x, z]) => !spirits.some((s) => s.x === x && s.z === z));
    candidates.sort((a, b) => size(a) - size(b));
    const count = Math.min(candidates.length, Math.round(group.length * .2));
    const boundary = (i) => Math.round(i * candidates.length / count);
    for (let i = 0; i < count; i++) {
      const batch = candidates.slice(boundary(i), boundary(i + 1));
      auto.add(batch.reduce((a, b) => edge(b) > edge(a) ? b : a));
    }
  }
  // 봉인석이 켜지기 전인 30%와 60%에 나눠 채운다. 직접 칠하는 것도 가능하다.
  const tiers = backdrop.map((tier) => tier.slice());
  let i = 0;
  for (const [x, z, r, h] of auto) tiers[i++ % 2].push([x, z, r, h, true]);
  // 구운 파일에도 완성 기준을 실어 방 서버와 혼자 놀기가 같은 규칙을 쓴다.
  return { things: things.filter((t) => !auto.has(t)).map((t) => [...t, .6]), backdrop: tiers };
}

// 소인원 버프: 12명보다 적으면 한 발의 넓이가 "12 ÷ 인원"배(최대 3배)가 되게 번지는 거리를 늘린다.
// 장을 시작할 때 인원으로 서버가 정해 welcome으로 알린다(서버·학생 화면·봇이 같은 값으로 칠해야 같은 그림이 된다).
export const brushFor = (people) => Math.round(BRUSH.reach * Math.sqrt(Math.min(3, Math.max(1, 12 / Math.max(1, people)))) * 100) / 100;

export const hash = (i, j, k, s) => {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1274126177) ^ Math.imul(s, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
// 매끄러운 3D 값 잡음(0~1): 번짐마다 씨앗이 달라 꽃잎 모양이 매번 다르다.
export function noise(x, y, z, s) {
  let i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z),
    u = x - i,
    v = y - j,
    w = z - k;
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  w *= w * (3 - 2 * w);
  const l = (a, b, t) => a + (b - a) * t,
    h = (a, b, c) => hash(i + a, j + b, k + c, s);
  return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
const soak = (p) => (p < 0.22 ? (0.6 * p) / 0.22 : 0.6 + 0.4 * (1 - (1 - (p - 0.22) / 0.78) ** 2)); // 0.2초에 60%, 나머지는 천천히
const statics = new WeakMap(); // occ → 장 고정 자료
const now = typeof performance !== "undefined" ? () => performance.now() : () => Date.now();

/**
 * @param min [x, y, z] 격자 최소 좌표, cells [NX, NY, NZ]
 * @param occ 표면 칸 표시 Uint8Array(칸 수)
 * @param floorY (x, z) → 바닥 높이. 물체 표면에서 발밑 바닥을 뺄 때 쓴다
 * @param things [[x, z, 반지름, 높이, 구역?, 완성 비율?], ...] 진행에 드는 칠할 물체(원기둥)
 * @param backdrop [[[x, z, r, h, 분리된 조각도 채우기?], ...], ...] 가까운 배경 3겹
 * @param zones 구역 이름 목록(물체의 다섯째 값이 구역 번호), 또는 구역 경계 z(내림차순, 마지막은 -Infinity)
 */
export function paintCore({ min, cells, occ, floorY = () => 0, things: list = [], backdrop: tiers = [], zones = [-Infinity] }) {
  let brush = BRUSH.reach; // 한 발이 번지는 거리(setBrush로 바꾼다)
  const [MX, MY, MZ] = min,
    [NX, NY, NZ] = cells,
    value = new Uint8Array(NX * NY * NZ),
    dirty = new Uint8Array(NZ); // 값이 바뀐 z 단면(그림 쪽이 이 단면만 GPU로 올린다)
  // 이웃 26칸: [칸 번호 차이, 거리, di, dj, dk]
  const NB = [];
  for (let dk = -1; dk <= 1; dk++)
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++)
        if (di || dj || dk) NB.push([di + NX * (dj + NY * dk), Math.sqrt(di * di + dj * dj + dk * dk) * CELL, di, dj, dk]);
  const cell = (x, y, z) => {
    let i = Math.floor((x - MX) / CELL),
      j = Math.floor((y - MY) / CELL),
      k = Math.floor((z - MZ) / CELL);
    return i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ ? -1 : i + NX * (j + NY * k);
  };
  const coords = (n) => [n % NX, ((n / NX) | 0) % NY, (n / (NX * NY)) | 0];
  // 칸 가운데 좌표. out이 Vector3처럼 set을 가지면 거기에 넣는다.
  function centre(n, out = [0, 0, 0]) {
    let [i, j, k] = coords(n),
      x = MX + (i + 0.5) * CELL,
      y = MY + (j + 0.5) * CELL,
      z = MZ + (k + 0.5) * CELL;
    if (out.set) return out.set(x, y, z);
    out[0] = x;
    out[1] = y;
    out[2] = z;
    return out;
  }

  // ── 표면을 따라 번지기 ──
  // 출발 칸에서 표면 칸만 따라 칸마다 "물감이 닿는 거리"를 구한다(다익스트라). 잡음으로 비용이 달라 꽃잎 모양이 되고,
  // 위로 가는 길은 비싸서 아래로 더 흘러내린다. run(ms)으로 나눠 계산할 수 있고, 칸은 거리 오름차순으로 나온다.
  function floodJob(sources, maxD, allow, seed) {
    const best = new Map(),
      cost = new Map(), // 칸마다 잡음 비용(들어오는 쪽과 상관없이 그 칸에만 달렸으니 한 번만 계산)
      heap = [], // [거리, 칸] 최소 힙
      out = [],
      dist = [];
    const push = (d, n) => {
      heap.push([d, n]);
      for (let i = heap.length - 1; i > 0; ) {
        let up = (i - 1) >> 1;
        if (heap[up][0] <= heap[i][0]) break;
        [heap[up], heap[i]] = [heap[i], heap[up]];
        i = up;
      }
    };
    const pop = () => {
      let top = heap[0],
        last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ; ) {
          let l = 2 * i + 1,
            r = l + 1,
            m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]];
          i = m;
        }
      }
      return top;
    };
    for (let s of sources) {
      best.set(s, 0);
      push(0, s);
    }
    const job = { cells: null, dist: null, reach: 0, run };
    function run(budget = Infinity) {
      let end = now() + budget;
      for (let c = 0; heap.length; c++) {
        if ((c & 255) === 255 && now() > end) return false;
        step();
      }
      job.cells = Int32Array.from(out);
      job.dist = Float32Array.from(dist);
      job.reach = dist.length ? dist[dist.length - 1] + 0.35 : 0;
      best.clear(); // 배경 16만 칸이면 10MB가 넘으므로 다 쓴 중간 자료는 비운다
      cost.clear();
      out.length = dist.length = 0;
      return true;
    }
    function step() {
      let [d, n] = pop();
      if (d > best.get(n)) return;
      out.push(n);
      dist.push(d);
      let [i, j, k] = coords(n);
      for (let [off, len, di, dj, dk] of NB) {
        let ni = i + di,
          nj = j + dj,
          nk = k + dk;
        if (ni < 0 || nj < 0 || nk < 0 || ni >= NX || nj >= NY || nk >= NZ) continue;
        let m = n + off;
        if (!occ[m] || !allow(m)) continue;
        let w = cost.get(m);
        if (w === undefined)
          cost.set(
            m,
            (w =
              (0.6 + 0.9 * noise(ni * 0.45, nj * 0.45, nk * 0.45, seed)) * // 큰 갈래(꽃잎)
              (0.85 + 0.3 * hash(ni, nj, nk, seed + 7))), // 가장자리 잔 번짐
          );
        let nd = d + len * w * (dj > 0 ? 1.25 : dj < 0 ? 0.8 : 1); // 아래로 더 흐른다
        if (nd <= maxD && nd < (best.get(m) ?? Infinity)) {
          best.set(m, nd);
          push(nd, m);
        }
      }
    }
    return job;
  }
  const flood = (...a) => {
    let j = floodJob(...a);
    j.run();
    return j;
  };
  // 나눠 계산하는 채움 대기열. 급한 것(물체 완성)은 앞에 넣는다.
  const jobs = [];
  function runJobs(budget) {
    let end = now() + budget;
    while (jobs.length && now() < end)
      if (jobs[0].job.run(end - now())) {
        let j = jobs.shift();
        j.then(j.job);
      }
  }

  function mark(k) {
    dirty[k] = 1;
    if (k) dirty[k - 1] = 1;
    if (k + 1 < NZ) dirty[k + 1] = 1;
  }
  // 칸 하나를 칠한다. 표면 칸 둘레의 빈칸도 같은 값으로 채워야 셰이더의 선형 보간에서 색이 묽어지지 않는다.
  function wet(n, v) {
    if (v <= value[n]) return;
    value[n] = v;
    let [i, j, k] = coords(n);
    mark(k);
    for (let [off, , di, dj, dk] of NB) {
      let ni = i + di,
        nj = j + dj,
        nk = k + dk;
      if (ni < 0 || nj < 0 || nk < 0 || ni >= NX || nj >= NY || nk >= NZ) continue;
      let m = n + off;
      if (!occ[m] && v > value[m]) value[m] = v;
    }
  }
  // 칸 하나에서 색을 뺀다. 둘레 빈칸은 "둘레 표면 칸 값 중 가장 큰 것"으로 다시 맞춘다:
  // 빈칸 값이 칠하기·빼기 차례와 상관없이 표면 칸 값만으로 정해져야 늦게 들어온 학생(스냅숏은 표면 칸만)과 같은 격자가 된다.
  function halo(m, i, j, k) {
    let best = 0;
    for (let [off, , di, dj, dk] of NB) {
      let a = i + di,
        b = j + dj,
        c = k + dk;
      if (a < 0 || b < 0 || c < 0 || a >= NX || b >= NY || c >= NZ) continue;
      if (occ[m + off] && value[m + off] > best) best = value[m + off];
    }
    value[m] = best;
  }
  function dry(n, by) {
    let v = Math.max(0, value[n] - by);
    if (v >= value[n]) return;
    value[n] = v;
    let [i, j, k] = coords(n);
    mark(k);
    for (let [off, , di, dj, dk] of NB) {
      let ni = i + di,
        nj = j + dj,
        nk = k + dk;
      if (ni < 0 || nj < 0 || nk < 0 || ni >= NX || nj >= NY || nk >= NZ) continue;
      let m = n + off;
      if (!occ[m] && value[m] > v) halo(m, ni, nj, nk);
    }
  }

  const blooms = [],
    grow = (f, dur, age = 0, far = false, filling = null, lo = 0) => f.cells.length && blooms.push({ cells: f.cells, dist: f.dist, reach: f.reach, t: Math.min(age, dur), dur, lo, far, filling });
  // dist가 오름차순이라 번짐 앞쪽 띠(다 젖은 칸 lo부터 아직 안 닿은 칸 앞까지)만 본다.
  function spread(b, dt) {
    b.t = Math.min(b.dur, b.t + dt);
    let r = b.reach * soak(b.t / b.dur);
    for (let q = b.lo; q < b.cells.length; q++) {
      let v = (r - b.dist[q]) / 0.35;
      if (v <= 0) break;
      wet(b.cells[q], Math.round(255 * Math.min(1, v)));
      if (v >= 1 && q === b.lo) b.lo++;
    }
    return b.t >= b.dur;
  }

  // ── 칠할 물체: 원기둥 안 표면 칸(발밑 바닥 제외) ──
  const at = [0, 0, 0];
  function surface(x, z, r, h) {
    let cells = [];
    for (let k = Math.max(0, Math.floor((z - r - 0.3 - MZ) / CELL)); k <= Math.min(NZ - 1, Math.floor((z + r + 0.3 - MZ) / CELL)); k++)
      for (let i = Math.max(0, Math.floor((x - r - 0.3 - MX) / CELL)); i <= Math.min(NX - 1, Math.floor((x + r + 0.3 - MX) / CELL)); i++)
        for (let j = 0; j < NY; j++) {
          let n = i + NX * (j + NY * k);
          if (!occ[n]) continue;
          centre(n, at);
          let dx = at[0] - x,
            dz = at[2] - z;
          if (Math.sqrt(dx * dx + dz * dz) > r + 0.3 || at[1] > h + 0.5) continue;
          if (at[1] < floorY(at[0], at[2]) + 0.35) continue; // 발밑 바닥은 물체가 아니다
          cells.push(n);
        }
    return cells;
  }
  // 장마다 같은 자료(물체·배경 표면 칸, 배경 미리 채움)는 방이 여럿이어도 한 벌만 둔다(서버 메모리, 설계 9장).
  let st = statics.get(occ);
  if (!st || st.list !== list || st.tiers !== tiers) statics.set(occ, (st = { list, tiers, things: null, backdrop: null, flood: [], ready: [], surf: null }));
  const zoneOf = (z) => zones.findIndex((b) => z >= b);
  st.things ??= list
    .map(([x, z, r, h, zone, doneAt = DONE]) => {
      let cells = surface(x, z, r, h);
      // 완성 판정은 표면 칸 중 48개만 골라 본다.
      let samples = cells.filter((_, q) => hash(q, cells.length, 3, 9) < 48 / cells.length);
      // 2·3장의 높은 건물과 나무는 지붕이나 꼭대기를 겨누지 않아도 완성할 수 있다.
      const lower = doneAt < DONE && h > 4 ? samples.filter((n) => centre(n)[1] <= 4) : [];
      return { x, z, r, h, zone: Number.isInteger(zone) ? zone : zoneOf(z), cells, own: new Set(cells), samples, doneAt, lower };
    })
    .filter((t) => t.samples.length >= 4); // 표면이 거의 없는 것(빛나는 단색 장식 등)은 진행도에서 뺀다
  const things = st.things.map((t, index) => ({ ...t, index, done: false, fills: 0 }));
  // 가까운 배경: 진행도에 들지 않는다. 씨앗을 고정해 시작하자마자 대기열 뒤에서 미리 조금씩 계산해 둔다.
  st.backdrop ??= tiers.map((group, i) => {
    let cells = [],
      pieces = [],
      starts = [],
      seed = 9001 + i;
    for (let c of group) {
      let own = surface(...c);
      if (c[4]) pieces.push(...own);
      if (own.length) starts.push(own[own.length >> 1]); // 나무마다 한 곳씩은 번지기 시작한다
      for (let n of own) cells.push(n);
    }
    return { list: group, cells, pieces, own: new Set(cells), sources: [...starts, ...cells.filter((_, q) => hash(q, seed, 1, 2) < 0.015)], seed };
  });
  const backdrop = st.backdrop.map((s, i) => {
    const b = { list: s.list, cells: s.cells, own: s.own, done: false, ready: st.ready[i] ?? null };
    if (!b.ready) {
      // 계산도 한 벌: 여러 방이 같은 채움을 나눠 이어 계산하고, 먼저 끝난 결과를 모두 쓴다(동시에 열린 방의 중간 자료가 겹치지 않게)
      let job = (st.flood[i] ??= floodJob(s.sources, 999, (m) => s.own.has(m), s.seed));
      jobs.push({
        job: { run: (ms) => !!st.ready[i] || job.run(ms) },
        then: () => {
          const result = { cells: job.cells, dist: job.dist, reach: job.reach };
          b.ready = st.ready[i] ??= s.pieces.length ? withRest(result, s.pieces) : result;
          st.flood[i] = null; // 계산이 끝난 작업은 처음 연 방의 자료를 붙잡지 않게 놓는다
          if (b.fade) fillBackdrop(b, ...b.fade);
        },
      });
    }
    return b;
  });

  function fillBackdrop(b, age = 0, lo = 0) {
    b.done = true;
    if (!b.ready) {
      b.fade = [age, lo];
      return;
    }
    b.fade = null;
    grow(b.ready, 3.5, age, true, null, lo);
  }

  const coverage = (samples) => {
    let sum = 0;
    for (const n of samples) sum += value[n];
    return sum / samples.length / 255;
  };
  const ratio = (t) => coverage(t.samples);
  // 전체 60% 또는 아래 4m의 80%. 하단 표본이 너무 적으면 전체만 본다.
  const completion = (t) => Math.max(ratio(t) / t.doneAt, t.lower.length >= 4 ? coverage(t.lower) / .8 : 0);
  const doneCount = () => things.reduce((s, t) => s + t.done, 0);
  const hold = new Set(); // 완성 판정을 미루는 물체 번호(1장 큰 나무: 마무리 때까지, flow.js)
  // 완성: 이미 칠한 곳에서 남은 곳으로 번져 나간다. 미리 계산 중인 배경보다 앞에 넣는다.
  function fill(t) {
    t.done = true;
    let src = t.cells.filter((n) => value[n] >= 128);
    if (!src.length) src = t.samples.slice(0, 1);
    jobs.unshift({ fill: true, filling: t.index, job: floodJob(src, 999, (m) => t.own.has(m), 7000 + t.index * 16 + (t.fills++ & 15)), then: (f) => grow(withRest(f, t.cells), 1.8, 0, false, t.index) });
  }
  // 채움이 닿지 못한 물체 칸(표면이 떨어진 조각)도 맨 끝에 물들인다. 어느 칸에서 채우기 시작했는지(판정 때의 값)와
  // 상관없이 결과가 같아야 서버·학생 화면이 같은 그림으로 끝난다(설계 3-3).
  function withRest(f, cells) {
    let seen = new Set(f.cells),
      rest = cells.filter((n) => !seen.has(n));
    if (!rest.length) return f;
    let n = f.cells.length,
      out = { cells: new Int32Array(n + rest.length), dist: new Float32Array(n + rest.length), reach: f.reach + 0.35 };
    out.cells.set(f.cells);
    out.dist.set(f.dist);
    out.cells.set(rest, n);
    out.dist.fill(f.reach, n);
    return out;
  }

  // 빼앗기 직전: 기다리는 완성 채움을 다 계산하고, cells에 닿는 번짐(배경 겹 제외: 지도 밖)을 끝 상태로 마친다.
  // 다 젖은 앞부분(lo 앞)에만 닿아도 마친다: 서버는 그 발을 최근 목록에서 빼므로 스냅숏 값에 끝 상태가 들어 있어야 한다.
  function settle(cells) {
    while (jobs.length && jobs[0].fill) {
      let j = jobs.shift();
      j.job.run();
      j.then(j.job);
    }
    // 칠하기·빼기는 둘레 빈칸도 같이 바꾸므로, 뺄 칸에서 두 칸(체비쇼프 거리) 안의 칸에 닿는 번짐까지 마친다.
    let set = new Set();
    for (let n of cells) {
      let [i, j, k] = coords(n);
      for (let dk = -2; dk <= 2; dk++)
        for (let dj = -2; dj <= 2; dj++)
          for (let di = -2; di <= 2; di++) {
            let a = i + di,
              b = j + dj,
              c = k + dk;
            if (a >= 0 && b >= 0 && c >= 0 && a < NX && b < NY && c < NZ) set.add(a + NX * (b + NY * c));
          }
    }
    for (let i = blooms.length - 1; i >= 0; i--) {
      let b = blooms[i];
      if (b.far) continue;
      for (let q = 0; q < b.cells.length; q++)
        if (set.has(b.cells[q])) {
          spread(b, b.dur);
          blooms.splice(i, 1);
          break;
        }
    }
    return set;
  }

  let checkAt = 0;
  // 표면 칸 번호 목록(스냅숏 순서). 처음 쓸 때 한 번 만든다.
  function surfaceList() {
    if (st.surf) return st.surf;
    let n = 0;
    for (let q = 0; q < occ.length; q++) n += occ[q];
    const surf = new Int32Array(n);
    for (let q = 0, w = 0; q < occ.length; q++) if (occ[q]) surf[w++] = q;
    return (st.surf = surf);
  }
  return {
    CELL,
    min,
    cells,
    NX,
    NY,
    NZ,
    value,
    occ,
    dirty,
    things,
    ratio, // 전체 표면의 실제 칠한 정도 0~1
    completion, // 미니맵도 자동 완성과 같은 기준
    backdrop,
    zones,
    cell,
    coords,
    centre,
    wet,
    // 한 발: 맞은 칸에서 번짐을 시작한다. 씨앗은 설계 3-3의 hash(방, 학생, 발 번호)를 쓴다.
    // age(초): 사건이 이미 지난 시간(늦게 받은 남의 발). 그만큼 번짐을 앞당긴다.
    setBrush(r) {
      if (r > 0) brush = r;
    },
    hit(n, seed, reach = brush, dur = BRUSH.spread, age = 0) {
      if (n < 0 || n >= value.length) return null;
      let f = flood([n], reach, () => true, seed);
      grow(f, dur, age);
      return f;
    },
    // 몬스터·잉크 비가 n이 속한 물체의 둘레 radius(m) 안 색을 amount(0~255)만큼 빼앗는다. 가운데일수록 많이.
    // 돌려주는 것: 번짐 결과 + near(끝 상태로 마친 칸 범위: 서버가 최근 발 목록에서 이 범위에 닿은 발을 뺀다).
    // 빼앗기는 칠하기(늘 더하기만)와 달리 차례를 탄다. 그래서 빼기 전에 기다리는 완성 채움을 끝까지 계산하고
    // 뺄 칸에 닿는 번짐은 끝 상태로 마친다(settle). 서버·학생 화면이 같은 사건을 같은 차례로 받으면 같은 그림이 된다.
    drain(n, radius, amount, seed) {
      if (n < 0 || n >= occ.length || !occ[n]) return null;
      let t = things.find((t) => t.own.has(n)),
        f = flood([n], radius, t ? (m) => t.own.has(m) : () => true, seed);
      f.near = settle(f.cells);
      for (let q = 0; q < f.cells.length; q++) dry(f.cells[q], Math.round(amount * Math.min(1, (1 - f.dist[q] / radius) * 1.6)));
      // 되돌림 판정은 색을 빼앗긴 물체만 본다(막 채우기 시작한 물체가 아직 덜 칠해졌다고 미완성으로 깜빡이지 않게)
      if (t?.done) t.drained = true;
      return f;
    },
    // 세 원이 겹쳐도 각 표면 칸은 한 번만 줄인다. 높이와 표면 연결 여부는 상관없다.
    drainRain(spots, radius) {
      // 표면 칸 전체(13만~22만)를 칸마다 배열을 만들며 훑지 않도록, 원들이 걸치는 z 단면만 본다.
      // 칸 차례(번호 오름차순)와 거리 셈은 그대로라 고른 칸과 결과가 전과 같다.
      const cells = [], r2 = radius * radius, surf = surfaceList(), slab = NX * NY;
      let kLo = NZ, kHi = -1;
      for (const [, cz] of spots) {
        kLo = Math.min(kLo, Math.floor((cz - radius - MZ) / CELL) - 1);
        kHi = Math.max(kHi, Math.floor((cz + radius - MZ) / CELL) + 1);
      }
      const from = Math.max(0, kLo) * slab, to = (Math.min(NZ - 1, kHi) + 1) * slab;
      let lo = 0, hi = surf.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (surf[mid] < from) lo = mid + 1;
        else hi = mid;
      }
      for (let q = lo; q < surf.length && surf[q] < to; q++) {
        const n = surf[q],
          x = MX + ((n % NX) + 0.5) * CELL,
          z = MZ + (((n / slab) | 0) + 0.5) * CELL;
        for (let s = 0; s < spots.length; s++)
          if ((x - spots[s][0]) ** 2 + (z - spots[s][1]) ** 2 <= r2) {
            cells.push(n);
            break;
          }
      }
      const near = settle(cells), hit = new Set(cells);
      for (const n of cells) dry(n, Math.ceil(value[n] / 2));
      for (const t of things) if (t.done && t.cells.some((n) => hit.has(n))) t.drained = true;
      return { near };
    },
    // 쌓인 채움을 budget(ms)만큼 계산하고 번짐을 dt(초)만큼 진행한다.
    step(dt, budget = 3) {
      runJobs(budget);
      for (let i = blooms.length - 1; i >= 0; i--) if (spread(blooms[i], dt)) blooms.splice(i, 1);
    },
    // 물체를 count개씩 돌아가며 보고 사건을 돌려준다: {type: "done"|"undone", thing} / {type: "backdrop", tier}
    // 브라우저는 프레임마다 몇 개씩, 서버는 전부(Infinity) 본다. 완성·되돌림은 서버 판정만 믿는다(설계 3-3).
    judge(count = Infinity) {
      let events = [];
      for (let c = 0; c < Math.min(count, things.length); c++) {
        const t = things[checkAt++ % things.length];
        if (!t.done && !hold.has(t.index) && completion(t) >= 1) {
          fill(t);
          events.push({ type: "done", thing: t });
        } else if (t.done && t.drained && ratio(t) < UNDONE) {
          t.done = false;
          t.drained = false;
          events.push({ type: "undone", thing: t });
        }
      }
      // 진행이 다시 내려가도 이미 물든 배경은 되돌리지 않는다(설계 3-2, 사용자 확인 필요)
      let part = things.length ? doneCount() / things.length : 0;
      backdrop.forEach((b, i) => {
        if (b.done || part < TIERS[i]) return;
        fillBackdrop(b);
        events.push({ type: "backdrop", tier: i });
      });
      return events;
    },
    // 서버가 완성이라고 알리면 자기 값과 상관없이 채운다.
    forceDone(i) {
      let t = things[i];
      if (t && !t.done) fill(t);
    },
    // 서버 판정 사건을 그대로 적용한다(방에 들어간 브라우저는 judge 대신 이것을 쓴다). 화면 연출용 사건을 돌려준다.
    apply(e) {
      if (e.type === "backdrop") {
        let b = backdrop[e.tier];
        if (!b || b.done) return null;
        fillBackdrop(b);
        return { type: "backdrop", tier: e.tier };
      }
      let t = things[e.i];
      if (!t) return null;
      if (e.type === "done" && !t.done) return fill(t), { type: "done", thing: t };
      if (e.type === "undone" && t.done) return (t.done = false), { type: "undone", thing: t };
      return null;
    },
    // 재접속·늦은 입장 스냅숏(설계 9-6): 표면 칸 값(표면 칸 순서), 완성 물체, 채움 횟수, 배경 겹
    snapshot() {
      let list = surfaceList(),
        values = new Uint8Array(list.length);
      for (let q = 0; q < list.length; q++) values[q] = value[list[q]];
      const filling = [...new Set([...jobs, ...blooms].flatMap((b) => b.filling == null ? [] : [b.filling]))];
      const fading = backdrop.map((b) => {
        const bloom = b.ready && blooms.find((v) => v.far && v.cells === b.ready.cells);
        return bloom ? [bloom.t, bloom.lo] : b.fade ?? null;
      });
      return { values, filling, fading, done: things.filter((t) => t.done).map((t) => t.index), drained: things.filter((t) => t.drained).map((t) => t.index), fills: things.map((t) => t.fills), backdrop: backdrop.map((b) => b.done) };
    },
    // 서버 그림으로 덮어쓴다: 내 화면에만 있던 번짐(거절된 발 등)도 지운다.
    // 이미 끝난 채움은 스냅숏 값에 들어 있다. 진행 중인 채움만 이어서 빼앗긴 색이 되살아나지 않게 한다.
    restore({ values, done, drained = [], fills, backdrop: bd, filling = done.filter((i) => !drained.includes(i)), fading = bd?.map((d) => d ? [0, 0] : null) }) {
      let list = surfaceList();
      value.fill(0);
      dirty.fill(1);
      blooms.length = 0;
      for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].fill) jobs.splice(i, 1);
      for (let t of things) (t.done = false), (t.drained = drained.includes(t.index));
      for (let b of backdrop) (b.done = false), (b.fade = null);
      for (let q = 0; q < list.length && q < values.length; q++) if (values[q]) wet(list[q], values[q]);
      things.forEach((t, i) => (t.fills = Math.max(0, (fills[i] ?? 0) - Number(filling.includes(i)))));
      for (const i of filling) if (things[i]) fill(things[i]);
      for (const t of things) t.done = done.includes(t.index);
      bd?.forEach((done, i) => {
        const b = backdrop[i];
        if (!done || !b) return;
        if (fading[i]) fillBackdrop(b, ...fading[i]);
        else b.done = true;
      });
    },
    hold,
    progress: () => (things.length ? doneCount() / things.length : 0),
    busy: () => jobs.length + blooms.length,
    // 격자 값 전체의 FNV-1a 해시(브라우저와 Node 결과 비교용)
    digest() {
      let h = 2166136261;
      for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value[i], 16777619);
      return (h >>> 0).toString(16);
    },
  };
}

// ── 구운 격자 파일(설계 4-1) ──
// "ICB1" + JSON 길이(u32, 리틀 엔디언) + JSON(min, cells, triangles, things, backdrop, zones) + 표면 비트(칸 하나에 1비트)
const MAGIC = [73, 67, 66, 49];
export function packBake(meta, occ) {
  const json = new TextEncoder().encode(JSON.stringify(meta)),
    bits = new Uint8Array(Math.ceil(occ.length / 8));
  for (let n = 0; n < occ.length; n++) if (occ[n]) bits[n >> 3] |= 1 << (n & 7);
  const out = new Uint8Array(8 + json.length + bits.length);
  out.set(MAGIC);
  new DataView(out.buffer).setUint32(4, json.length, true);
  out.set(json, 8);
  out.set(bits, 8 + json.length);
  return out;
}
// 구운 파일이 아니면(없는 주소에 개발 서버가 index.html을 돌려줄 때 등) null
export function parseBake(buffer) {
  const u8 = new Uint8Array(buffer);
  if (u8.length < 8 || MAGIC.some((b, i) => u8[i] !== b)) return null;
  const len = new DataView(u8.buffer, u8.byteOffset).getUint32(4, true),
    meta = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + len))),
    [NX, NY, NZ] = meta.cells,
    bits = u8.subarray(8 + len),
    occ = new Uint8Array(NX * NY * NZ);
  for (let n = 0; n < occ.length; n++) occ[n] = (bits[n >> 3] >> (n & 7)) & 1;
  meta.zones = meta.zones?.map((z) => (z === null ? -Infinity : z)); // JSON에는 -Infinity가 null로 남는다
  return { ...meta, occ };
}
