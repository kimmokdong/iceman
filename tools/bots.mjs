// 봇 학생(시스템 설계 9-8): 서버에 진짜 학생과 같은 메시지로 붙어 걷고, 안 칠한 물체를 쏘고, 방울을 줍는다.
//   node tools/bots.mjs --rooms 2 --per 30 --secs 60 [--url ws://127.0.0.1:5179/ws] [--pass dev] [--human]
// --human: 사람 빠르기(M3 장 길이 재기). 15m 안에서 0.5~1초마다 한 발, 30%는 빗나가 근처 다른 물체에, 물체를 끝내면 1.5~3초 둘러보고
//   가까운 남은 물체(무작위 셋 중 가장 가까운 것)로 간다. 끝에 몰림(물체 하나를 4명 이상이 노린 시간)을 보고한다.
// 방마다 선생님 봇이 방을 만들고 시작한다. 방 r의 봇은 물체 번호 % rooms === r 인 것만 쏜다:
// 끝에 서버가 판정한 완성 물체가 모두 자기 몫이면 방끼리 섞이지 않은 것이다(로드맵 M2 완료 조건).
// --to 2: 1장을 끝내면 선생님 봇이 컷신을 넘겨 2장까지 한다(M4). 2장에서는 12m 안 잉크 몬스터를 먼저 쏘고,
//   봇 0이 들은 칠하기·빼앗기·완성/되돌림 사건을 들은 차례대로 Node에서 다시 칠해 서버 격자와 해시를 비교한다.
import { readFileSync } from "node:fs";
import WebSocket from "ws";
import { paintCore, parseBake } from "../paintcore.js";
import * as map1 from "../stage1map.js";
import * as map2 from "../stage2map.js";
import * as P from "../protocol.js";
import { MOB, mobCap } from "../mobsim.js";

const arg = (k, d) => {
  let i = process.argv.indexOf("--" + k);
  return i > 0 ? process.argv[i + 1] : d;
};
const ROOMS = +arg("rooms", 1),
  PER = +arg("per", 30),
  SECS = +arg("secs", 60),
  ADDR = arg("url", "ws://127.0.0.1:5179/ws"),
  PASS = arg("pass", "dev"),
  HUMAN = process.argv.includes("--human"),
  JOIN = arg("join", null), // 이미 연 방에 들어가기(선생님·시작은 부른 쪽이 한다): --join 방번호 --offset 첫 자리
  OFFSET = +arg("offset", 0),
  TO = +arg("to", 1), // 몇 장까지 할지
  CALM = process.argv.includes("--calm"); // 몬스터를 쏘지 않는다(빼앗기·되돌림 시험)

// 장마다 구운 격자·지도. core는 물체 칸·가운데 계산용(칠하지 않는다)
const MAPS = { 1: map1, 2: map2 };
function chapter(n) {
  const raw = readFileSync(new URL(`../public/chapters/ch${n}.bake.bin`, import.meta.url)),
    bake = parseBake(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)),
    core = paintCore({ min: bake.min, cells: bake.cells, occ: bake.occ, things: bake.things, backdrop: [], zones: bake.zones }),
    map = MAPS[n],
    things = core.things,
    TREE = map.TREE ? things.findIndex((t) => Math.hypot(t.x - map.TREE[0], t.z - map.TREE[1]) < 0.5) : -1; // 마무리 큰 나무(90%까지 못 칠한다)
  return { n, bake, core, map, things, TREE };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const open = () =>
  new Promise((ok, no) => {
    let ws = new WebSocket(ADDR);
    ws.binaryType = "arraybuffer";
    ws.once("open", () => ok(ws));
    ws.once("error", no);
  });
const json = (ws, o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
const next = (ws, t) => new Promise((ok) => ws.on("message", function f(d, bin) { if (bin) return; let m = JSON.parse(d); if (m.t === t || m.t === "error") ws.off("message", f), ok(m); }));

const report = { rooms: [] };
let began = 0;
async function runRoom(r) {
  const teacher = JOIN ? null : await open();
  if (teacher) json(teacher, { t: "create", pass: PASS, cls: `봇 반 ${r + 1}`, names: Array.from({ length: PER }, (_, i) => `봇${String(i + 1).padStart(2, "0")}`) });
  const room = teacher ? await next(teacher, "room") : { t: "room", code: JOIN };
  if (room.t === "error") throw new Error("방 만들기 실패: " + room.why);
  const out = { code: room.code, joined: 0, shots: 0, rejects: {}, maxPlayers: 0, foreignIds: 0, paintEvents: 0, pickups: 0, gifts: 0, combos: 0, bytesIn: 0 };
  report.rooms.push(out);
  let C = chapter(1),
    { core, map, things, TREE } = C,
    mine = things.filter((t) => t.index % ROOMS === r),
    ch = { n: 1 }, // 이 장 결과(out.chapters)
    mobs = new Map(); // 봇 0이 들은 몬스터 칸 → [x, z]
  out.chapters = [ch];
  const done = new Set(),
    heard = [], // 봇 0이 들은 이 방의 사건 전부(들은 차례): ["p", 칠하기 사건] / ["t", 물체, 완성?] / ["b", 배경 겹]
    flow = { finale: false, clear: 0, guide: [], auto: false };
  // 봇 0이 새 장 welcome을 받으면 그 뒤 사건은 새 장 것이다(같은 연결은 차례가 지켜진다)
  function nextChapter(n) {
    C = chapter(n);
    ({ core, map, things, TREE } = C);
    mine = things.filter((t) => t.index % ROOMS === r);
    out.chapters.push((ch = { n }));
    done.clear();
    heard.length = 0;
    mobs.clear();
    Object.assign(flow, { finale: false, clear: 0, auto: false });
    began = Date.now();
  }
  const bots = [];
  for (let i = 0; i < PER; i++) {
    const ws = await open(),
      bot = { ws, id: -1, x: 0, z: 0, ammo: 0, no: 0, target: null, cool: 0, drops: [] };
    ws.on("message", (d, bin) => {
      out.bytesIn += d.byteLength ?? d.length;
      if (bin) {
        let kind = new Uint8Array(d)[0];
        if (kind === P.PLAYERS) {
          let list = P.decodePlayers(d);
          out.maxPlayers = Math.max(out.maxPlayers, list.length);
          out.foreignIds += list.filter((p) => p.id >= PER + OFFSET).length;
        } else if (kind === P.PAINT && i === 0) {
          let { events } = P.decodePaint(d);
          out.paintEvents += events.length;
          for (let e of events) heard.push(["p", e]), e.id === MOB.id && (ch.drains = (ch.drains ?? 0) + 1);
          out.foreignIds += events.filter((e) => e.id >= PER + OFFSET && e.id !== P.COMBO.id && e.id !== MOB.id).length;
        }
        return;
      }
      let m = JSON.parse(d);
      if (m.t === "roster") json(ws, { t: "pick", id: i + OFFSET, look: {} });
      else if (m.t === "welcome" && bot.id >= 0) {
        if (i === 0 && m.chapter > C.n) nextChapter(m.chapter); // 다음 장(봇 0이 바꾸면 그 뒤 사건은 새 장 것)
        Object.assign(bot, { x: m.pos[0], z: m.pos[1], ammo: m.ammo, no: m.lastNo, drops: m.drops, target: null, orbitOf: null });
      } else if (m.t === "welcome") {
        if (i === 0 && m.chapter > C.n) nextChapter(m.chapter); // --join: 이미 다음 장인 방
        Object.assign(bot, { id: m.id, x: m.pos[0], z: m.pos[1], ammo: m.ammo, no: m.lastNo, drops: m.drops }), out.joined++;
      }
      else if (m.t === "ammo") (bot.ammo = m.n - (bot.no - m.lastNo)), m.gift ? out.gifts++ : out.pickups++;
      else if (m.t === "reject") (out.rejects[m.why] = (out.rejects[m.why] ?? 0) + 1), (bot.ammo = m.ammo);
      else if (m.t === "drops") bot.drops = m.list;
      else if (m.t === "thing" && i === 0) {
        heard.push(["t", m.i, m.done]);
        m.done ? done.add(m.i) : (done.delete(m.i), (ch.undone = (ch.undone ?? 0) + 1));
      } else if (m.t === "backdrop" && i === 0) heard.push(["b", m.tier]);
      else if (m.t === "mobs" && i === 0) {
        mobs = new Map(m.l.map(([k, x, z]) => [k, [x, z]]));
        ch.mobMax = Math.max(ch.mobMax ?? 0, mobs.size);
      } else if (m.t === "mob" && i === 0) m.hp > 0 ? mobs.set(m.i, [m.x, m.z]) : (mobs.delete(m.i), (ch.purified = (ch.purified ?? 0) + 1));
      else if (m.t === "combo" && i === 0) out.combos++;
      else if (i === 0 && m.t === "finale") (flow.finale = true), (ch.finaleAt = +((Date.now() - began) / 1000).toFixed(1));
      else if (i === 0 && m.t === "guide") ch["guide" + m.step] = +((Date.now() - began) / 1000).toFixed(1);
      else if (i === 0 && m.t === "auto") ch.auto = true;
      else if (i === 0 && m.t === "clear") (flow.clear = Date.now()), (ch.clearAt = +((Date.now() - began) / 1000).toFixed(1));
      else if (m.t === "fix") (bot.x = m.x), (bot.z = m.z);
    });
    json(ws, { t: "join", code: room.code });
    bots.push(bot);
  }
  while (out.joined < PER) await sleep(50);
  if (teacher) json(teacher, { t: "start" });
  began = Date.now();

  // 10Hz: 목표 물체 쪽 길 위로 걸어가 25m 안이면 0.2초마다 쏜다. 물감이 없으면 가까운 방울로.
  for (;;) {
  const dt = 0.1,
    end = Date.now() + SECS * 1000;
  let tickN = 0;
  while (Date.now() < end && !flow.clear) {
    for (let b of bots) {
      // 마무리: 큰 나무가 깨어날 때까지 모두 큰 나무로 모인다
      if (flow.finale && TREE >= 0 && !done.has(TREE) && mine.includes(things[TREE])) b.target = things[TREE];
      if (!b.target || done.has(b.target.index) || (b.target.index === TREE && !flow.finale)) {
        let left = mine.filter((t) => !done.has(t.index) && (t.index !== TREE || flow.finale)),
          pick = () => left[Math.floor(Math.random() * left.length)] ?? mine[0];
        if (HUMAN) {
          let c = [pick(), pick(), pick()].sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z));
          b.target = c[0];
          b.cool = 1.5 + Math.random() * 1.5; // 둘러보기
        } else b.target = pick();
      }
      let goal;
      if (b.ammo <= 0) {
        let near = b.drops.filter(Boolean).sort((p, q) => Math.hypot(p[0] - b.x, p[1] - b.z) - Math.hypot(q[0] - b.x, q[1] - b.z))[0];
        goal = near ?? [b.x, b.z];
      } else if (HUMAN) {
        // 사람: 물체에서 3m 떨어져 천천히 돌며 보이는 쪽을 칠한다
        let t = b.target;
        if (b.orbitOf !== t) (b.orbitOf = t), (b.orbit = Math.atan2(b.x - t.x, b.z - t.z));
        if (Math.hypot(t.x - b.x, t.z - b.z) < t.r + 5) b.orbit += 0.25 * dt;
        goal = [t.x + Math.sin(b.orbit) * (t.r + 3), t.z + Math.cos(b.orbit) * (t.r + 3)];
        if (!map.inside(...goal)) goal = [t.x * 0.8, t.z * 0.8];
      } else {
        // 물체 앞(지도 가운데 쪽) 2m에 선다
        let t = b.target,
          d0 = Math.hypot(t.x, t.z) || 1,
          k = Math.max(0, d0 - t.r - 2) / d0;
        goal = [t.x * k, t.z * k];
      }
      let dx = goal[0] - b.x,
        dz = goal[1] - b.z,
        d = Math.hypot(dx, dz),
        step = Math.min(d, 3 * dt);
      if (d > 0.01) {
        let nx = b.x + (dx / d) * step,
          nz = b.z + (dz / d) * step;
        if (map.inside(nx, nz)) (b.x = nx), (b.z = nz);
      }
      b.ws.send(P.encodeMove({ x: b.x, z: b.z, yaw: Math.atan2(dx, dz), pitch: 0, act: d > 0.1 ? 1 : 0 }));
      b.cool = Math.max(0, b.cool - dt);
      // 잉크 몬스터: 가까이(사람 12m, 빠른 봇 20m) 있으면 먼저 쏜다
      let mob = null,
        md = HUMAN ? 12 : 20;
      for (let [k, [x, z]] of mobs) if (Math.hypot(x - b.x, z - b.z) < md) (md = Math.hypot(x - b.x, z - b.z)), (mob = k);
      if (mob !== null && !CALM && b.cool <= 1e-9 && b.ammo > 0) {
        b.cool = HUMAN ? 0.5 + Math.random() * 0.5 : P.LIMITS.cooldown;
        b.ammo--;
        json(b.ws, { t: "shot", no: ++b.no, mob });
        out.shots++;
        ch.mobShots = (ch.mobShots ?? 0) + 1;
      }
      if (b.cool <= 1e-9 && b.ammo > 0 && Math.hypot(b.target.x - b.x, b.target.z - b.z) <= (HUMAN ? 15 : 25)) {
        let aim = b.target;
        if (HUMAN) {
          b.cool = 0.5 + Math.random() * 0.5;
          if (Math.random() < 0.3) {
            let near = things.filter((t) => t !== b.target && t.index !== TREE && Math.hypot(t.x - b.target.x, t.z - b.target.z) < 8);
            if (near.length) aim = near[Math.floor(Math.random() * near.length)];
          }
        } else b.cool = P.LIMITS.cooldown;
        b.ammo--;
        let cell = aim.cells[Math.floor(Math.random() * aim.cells.length)];
        // 사람은 자기 쪽에서 보이는 면만 맞힌다(물체 가운데에서 내 쪽 반)
        for (let k = 0; HUMAN && k < 12; k++) {
          let [cx, , cz] = core.centre(cell);
          if ((cx - aim.x) * (b.x - aim.x) + (cz - aim.z) * (b.z - aim.z) > 0) break;
          cell = aim.cells[Math.floor(Math.random() * aim.cells.length)];
        }
        json(b.ws, { t: "shot", no: ++b.no, cell });
        out.shots++;
      }
    }
    // 몰림(M3 완료 조건): 1초마다 물체마다 그것을 노리며 8m 안에 있는 봇 수. 4명 이상이면 그 봇들의 몰린 시간에 더한다.
    if (++tickN % 10 === 0) {
      let count = new Map();
      for (let b of bots) if (b.target && Math.hypot(b.target.x - b.x, b.target.z - b.z) < 8) count.set(b.target, (count.get(b.target) ?? 0) + 1);
      for (let [t, n] of count) {
        if (t.index === TREE && flow.finale) continue; // 마무리 큰 나무는 일부러 다 모인다
        out.crowdMax = Math.max(out.crowdMax ?? 0, n);
        if (n > 3) out.crowdBotSecs = (out.crowdBotSecs ?? 0) + n;
      }
      out.botSecs = (out.botSecs ?? 0) + bots.length;
    }
    await sleep(dt * 1000);
  }
  if (!teacher) break;
  await check();
  if (!flow.clear || C.n >= TO) break;
  // 컷신을 넘기고 다음 장 welcome을 기다린다
  let n = C.n;
  json(teacher, { t: "skip" });
  for (let k = 0; k < 100 && C.n === n; k++) await sleep(100);
  if (C.n === n) throw new Error("다음 장으로 넘어가지 않았다");
  }
  if (!teacher) {
    for (let b of bots) b.ws.close();
    return;
  }
  json(teacher, { t: "close" });
  for (let b of bots) b.ws.close();
  teacher.close();

  // 서버의 번짐·채움이 다 끝날 때까지 기다린다
  async function check() {
  let stats;
  for (;;) {
    await sleep(500);
    json(teacher, { t: "stats" });
    stats = await next(teacher, "stats");
    if (!stats.busy) break;
  }
  ch.done = stats.done.length;
  ch.digest = stats.digest;
  ch.cap = mobCap(PER);
  // 섞임 확인: 이 방에서 들은 사건만 들은 차례대로 Node에서 다시 칠해 서버 격자와 해시가 같아야 한다(다른 방 발이 섞였으면 달라진다).
  // 방에 들어간 브라우저처럼 완성·되돌림은 서버 판정(apply)을 따른다. 빼앗기는 차례를 타므로 차례대로 적용한다.
  const bake = C.bake,
    replay = paintCore({ min: bake.min, cells: bake.cells, occ: bake.occ, things: bake.things, backdrop: bake.backdrop, zones: bake.zones });
  // 사건 사이에 무작위로 조금씩 번지게 한다: 서버·학생 화면마다 번짐 진행이 달라도 같은 그림이 되는지(빼앗기의 settle)
  for (let [k, e, d] of heard)
    if ((replay.step(Math.random() * 0.4, Infinity), k === "t")) replay.apply({ type: d ? "done" : "undone", i: e });
    else if (k === "b") replay.apply({ type: "backdrop", tier: e });
    else if (e.id === MOB.id) replay.drain(e.cell, MOB.radius, MOB.amount, e.seed);
    else e.id === P.COMBO.id ? replay.hit(e.cell, e.seed, P.COMBO.reach, P.COMBO.spread) : replay.hit(e.cell, e.seed);
  for (let k = 0; k < 5000 && (replay.busy() || k < 2); k++) replay.step(1 / 20, Infinity);
  // 장이 끝났으면(마무리 번짐·자동 채움) 남은 물체를 채운다. 채움은 물체 칸을 모두 물들여 순서와 상관없이 같은 그림이 된다.
  if (flow.clear) {
    for (let t of replay.things) replay.forceDone(t.index);
    for (let k = 0; k < 5000 && replay.busy(); k++) replay.step(1 / 20, Infinity);
  }
  ch.replayDigest = replay.digest();
  ch.same = ch.replayDigest === ch.digest;
  }
}
const t0 = Date.now();
await Promise.all(Array.from({ length: ROOMS }, (_, r) => runRoom(r)));
report.secs = Math.round((Date.now() - t0) / 1000);
report.ok = report.rooms.every((o) => o.foreignIds === 0 && o.chapters.every((c) => c.same && !(c.mobMax > c.cap)) && o.maxPlayers <= PER && o.joined === PER && o.chapters.length === TO);
console.log(JSON.stringify(report, null, 1));
process.exit(0);
