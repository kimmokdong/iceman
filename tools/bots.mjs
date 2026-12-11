// 봇 학생(시스템 설계 9-8): 서버에 진짜 학생과 같은 메시지로 붙어 걷고, 안 칠한 물체를 쏘고, 방울을 줍는다.
//   node tools/bots.mjs --rooms 2 --per 30 --secs 60 [--url ws://127.0.0.1:5179/ws] [--pass dev] [--human]
// --human: 사람 빠르기(M3 장 길이 재기). 15m 안에서 0.5~1초마다 한 발, 30%는 빗나가 근처 다른 물체에, 물체를 끝내면 1.5~3초 둘러보고
//   가까운 남은 물체(무작위 셋 중 가장 가까운 것)로 간다. 끝에 몰림(물체 하나를 4명 이상이 노린 시간)을 보고한다.
// 방마다 선생님 봇이 방을 만들고 시작한다. 방 r의 봇은 물체 번호 % rooms === r 인 것만 쏜다:
// 끝에 서버가 판정한 완성 물체가 모두 자기 몫이면 방끼리 섞이지 않은 것이다(로드맵 M2 완료 조건).
// 선생님 봇이 시작하면 프롤로그(PRD 9장)가 끝나 1장 플레이가 될 때까지 기다린다. 보고 prologue: 시작·끝 시각(서버 ms), 모든 봇이 같은 시각을 받았는지.
// --to 2 또는 3: 장 전환은 선생님 봇이 넘긴다. --to 4는 마을 귀환부터 축제까지 재생한다.
// --to 5: 축제에서 가까운 친구에게 눈덩이를 던지고(0.6~1.4초마다) 감정을 가끔 쓴다. 선생님 봇이 5분을 정했다가 --hold초(기본 20) 뒤 「엔딩」.
// --to 6: 「엔딩」 뒤 엔딩 컷신(PRD 16장)이 끝나 표지(phase ended)에 닿을 때까지 기다린다. 모두 같은 컷신 시각을 받았는지,
//   단체사진 자리(서버가 명단 순서로 반원 3줄, 서로 겹치지 않음, ceremony.js photoSeat와 같은 자리)를 보고한다.
// --only N: N장만 잰다(1~3). 프롤로그와 앞 장은 건너뛴다. 장 길이를 맞출 때 쓴다: node tools/bots.mjs --per 24 --human --only 2 --secs 900
// --spare N: 봇이 안 쓰는 명단 자리 N개(브라우저가 같은 방에 들어와 보기, 명단은 30명까지라 --per 29 --spare 1). 방 번호는 stderr에 쓴다.
// 봇 0이 들은 칠하기·빼앗기·완성/되돌림 사건을 Node에서 다시 칠해 서버 격자와 해시를 비교한다.
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import WebSocket from "ws";
import { paintCore, parseBake } from "../paintcore.js";
import * as map1 from "../stage1map.js";
import * as map2 from "../stage2map.js";
import * as map3 from "../stage3map.js";
import * as P from "../protocol.js";
import { MOB, mobCap } from "../mobsim.js";
import { BOSS_RULE, inZone, ORB, rainSpots } from "../bossfight.js";
import { COUNT_MS, PHOTO, photoSeat, RING_RADIUS } from "../ceremony.js";
import { CUTS } from "../cutscenes.js";

const arg = (k, d) => {
  let i = process.argv.indexOf("--" + k);
  return i > 0 ? process.argv[i + 1] : d;
};
const ROOMS = +arg("rooms", 1),
  PER = +arg("per", 30),
  LAP = +arg("lap", 0), // 성능 시험 방(서버 BENCH): 장마다 LAP초 놀고 선생님 봇이 「남은 곳 채우기」로 넘긴다. 3장은 채운 뒤 보스와 LAP초 더 싸운다
  SECS = +arg("secs", 0) || LAP,
  ADDR = arg("url", "ws://127.0.0.1:5179/ws"),
  PASS = arg("pass", "dev"),
  HUMAN = process.argv.includes("--human"),
  HELP = process.argv.includes("--help"),
  LATE = process.argv.includes("--late"), // 첫 잉크 비 직후 빈 자리에 입장해 격자를 비교한다
  JOIN = arg("join", null), // 이미 연 방에 들어가기(선생님·시작은 부른 쪽이 한다): --join 방번호 --offset 첫 자리
  OFFSET = +arg("offset", 0),
  STAY = process.argv.includes("--stay"), // --join과 함께(트레일러 촬영): 부른 쪽이 장을 넘기면 다음 장도 하고, 3장 뒤에도 방에 남는다
  ONLY = +arg("only", 0), // 그 장만 잰다(장 길이 맞추기): 프롤로그를 넘기고 앞 장은 선생님 「남은 곳 채우기」로 지나간다. 앞 장은 해시를 비교하지 않아 ok는 false다
  TO = Math.max(+arg("to", 1), ONLY), // 몇 장까지 할지
  CALM = process.argv.includes("--calm"), // 몬스터를 쏘지 않는다(빼앗기·되돌림 시험)
  SPARE = +arg("spare", 0),
  HOLD = +arg("hold", 20);

// 장마다 구운 격자·지도. core는 물체 칸·가운데 계산용(칠하지 않는다)
const MAPS = { 1: map1, 2: map2, 3: map3 };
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
    let ws = new WebSocket(ADDR, process.argv.includes("--insecure") ? { rejectUnauthorized: false } : undefined); // --insecure: 부하 측정용 임시 프록시(자체 서명 인증서)
    ws.binaryType = "arraybuffer";
    ws.once("open", () => ok(ws));
    ws.once("error", no);
  });
const json = (ws, o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
const next = (ws, t) => new Promise((ok) => ws.on("message", function f(d, bin) { if (bin) return; let m = JSON.parse(d); if (m.t === t || m.t === "error") ws.off("message", f), ok(m); }));

const report = { rooms: [] };
async function runRoom(r) {
  let began = 0;
  const teacher = JOIN ? null : await open();
  if (teacher) json(teacher, { t: "create", pass: PASS, cls: `봇 반 ${r + 1}`, names: Array.from({ length: PER + Number(LATE) + SPARE }, (_, i) => `봇${String(i + 1).padStart(2, "0")}`) });
  const room = teacher ? await next(teacher, "room") : { t: "room", code: JOIN };
  if (room.t === "error") throw new Error("방 만들기 실패: " + room.why);
  console.error("방 " + room.code);
  if (SPARE && teacher) console.error("선생님 " + room.token); // 빈 자리 시험: 브라우저 선생님 화면이 엔딩 중에 이어받는다(학급명·사진 내려받기)
  const out = { code: room.code, joined: 0, shots: 0, rejects: {}, maxPlayers: 0, foreignIds: 0, paintEvents: 0, pickups: 0, gifts: 0, combos: 0, bytesIn: 0 };
  const ceremony = TO >= 4 ? (out.ceremony = {}) : null;
  const fest = TO >= 5 ? (out.festival = { thrown: 0, heard: 0, hits: 0, shields: 0, blocked: 0, emotes: 0, emotesSeen: 0 }) : null;
  const end = TO >= 6 ? (out.ending = {}) : null;
  let photo = []; // 봇 0이 엔딩 중에 들은 학생 자리
  const spare = (id) => id >= PER + Number(LATE) && id < PER + Number(LATE) + SPARE;
  const outside = (id) => id >= PER + OFFSET && !(LATE && id === PER) && !spare(id);
  let players = []; // 봇 0이 들은 모든 학생 자리(브라우저 포함)
  report.rooms.push(out);
  let C = chapter(1),
    { core, map, things, TREE } = C,
    mine = things.filter((t) => t.index % ROOMS === r),
    ch = { n: 1 }, // 이 장 결과(out.chapters)
    mobs = new Map(), // 봇 0이 들은 몬스터 칸 → [x, z]
    phase = "wait",
    boss = null,
    springs = [],
    rainAt = 0, lateWs, lateStarted = false, lateSnap,
    lastP = 0,
    brush; // 서버가 알린 이번 장의 붓 범위(welcome·brush 메시지)
  const frozen = new Map(), lateHeard = [];
  out.chapters = [ch];
  const done = new Set(),
    heard = [], // 봇 0이 들은 이 방의 사건 전부(들은 차례): ["p", 칠하기 사건] / ["t", 물체, 완성?] / ["b", 배경 겹]
    flow = { finale: false, clear: 0, guide: [], auto: false };
  // 봇 0이 새 장 welcome을 받으면 그 뒤 사건은 새 장 것이다(같은 연결은 차례가 지켜진다)
  function nextChapter(n) {
    C = chapter(n);
    ({ core, map, things, TREE } = C);
    mine = things.filter((t) => t.index % ROOMS === r);
    out.chapters.push((ch = n === 3 ? { n, rain: 0, frozen: 0, rescues: 0, thaws: 0, mobMax: 0, coveredShots: 0 } : { n }));
    done.clear();
    heard.length = 0;
    mobs.clear();
    Object.assign(flow, { finale: false, clear: 0, auto: false });
    lastP = 0;
    began = Date.now();
  }
  async function joinLate() {
    lateWs = await open();
    lateWs.on("message", (d, bin) => {
      if (bin) {
        const kind = new Uint8Array(d)[0];
        if (kind === P.SNAP) lateSnap = P.unpackSnapshot(inflateSync(Buffer.from(d, 1)));
        else if (kind === P.PAINT && lateSnap) for (const e of P.decodePaint(d).events) lateHeard.push(["p", e]);
        return;
      }
      const m = JSON.parse(d);
      if (m.t === "ask") json(lateWs, { t: "pick", name: "늦은봇", look: {} });
      else if (m.t === "welcome") ch.lateStage = m.boss?.stage;
      else if (lateSnap && m.t === "thing") lateHeard.push(["t", m.i, m.done]);
      else if (lateSnap && m.t === "backdrop") lateHeard.push(["b", m.tier]);
    });
    json(lateWs, { t: "join", code: room.code });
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
          if (i === 0) {
            // 서버가 0.1초마다 보내는 위치 묶음이 얼마나 늦게 오는지(부하 측정): 도착 간격(ms)
            let now = performance.now();
            if (lastP) (ch.gaps ??= []).push(now - lastP);
            lastP = now;
            players = list;
            if (end && phase === "ending") photo = list;
            if (fest) fest.emotesSeen += list.filter((p) => p.act >= 2 && p.act <= 5).length;
          }
          if (ceremony && i === 0 && phase === "lighting") {
            ceremony.seated = list.length;
            ceremony.radiusError = Math.max(...list.map(({ x, z }) => Math.abs(Math.hypot(x, z) - RING_RADIUS)));
            ceremony.facingError = Math.max(...list.map(({ x, z, yaw }) => Math.abs(Math.atan2(Math.sin(yaw - Math.atan2(-x, -z)), Math.cos(yaw - Math.atan2(-x, -z))))));
            ceremony.distinct = new Set(list.map(({ x, z }) => `${x},${z}`)).size;
          }
          out.maxPlayers = Math.max(out.maxPlayers, list.length);
          out.foreignIds += list.filter((p) => outside(p.id)).length;
        } else if (kind === P.PAINT && i === 0) {
          let { events } = P.decodePaint(d);
          out.paintEvents += events.length;
          for (let e of events) {
            heard.push(["p", e]);
            if (e.id !== MOB.id) continue;
            ch.drains = (ch.drains ?? 0) + 1;
            if (!rainSpots(e.cell, e.seed)) continue;
            ch.rain++;
            if (LATE && !lateStarted) {
              lateStarted = true;
              joinLate().catch((err) => (ch.lateError = err.message));
            }
          }
          out.foreignIds += events.filter((e) => outside(e.id) && e.id !== P.COMBO.id && e.id !== MOB.id).length;
        }
        return;
      }
      let m = JSON.parse(d);
      if (m.t === "welcome" && m.chapter === 4 && m.phase === "ending") {
        bot.endingAt = m.cut?.at; // 엔딩 시작: 자리·시각을 welcome 하나로 받는다
        if (i === 0) phase = m.phase;
        return;
      }
      if (m.t === "welcome" && m.chapter === 4) {
        Object.assign(bot, { x: m.pos[0], z: m.pos[1] }); // 점등식 자리(축제는 여기서 걷기 시작)
        if (i === 0) {
          phase = m.phase;
          ch.nextAt = +((Date.now() - began) / 1000).toFixed(1);
          ch.result = "끝";
          if (ceremony) ceremony.returnAt = m.cut?.at;
        }
        return;
      }
      if (fest && i === 0 && m.t === "snow") {
        fest.heard++;
        if (m.blocked) fest.blocked++;
        else if (m.hit >= 0) fest.hits++;
        if (m.shield) fest.shields++;
      }
      if (fest && i === 0 && m.t === "festivalTime") fest.timeLeft = m.end && Math.round((m.end - Date.now()) / 1000);
      if (i === 0 && m.brush) brush = m.brush;
      if (m.t === "cutscene" && m.id === "prologue") bot.prologueAt = m.at;
      if (ceremony && m.t === "countdown") bot.countAt = m.at;
      if (ceremony && m.t === "cutscene" && m.id === "lightUp") bot.lightAt = m.at;
      if (ceremony && i === 0 && m.t === "cutscene" && m.id === "lightingPrep") ceremony.prepAt = m.at;
      if (m.t === "ask") json(ws, { t: "pick", name: "봇" + String(i + OFFSET + 1).padStart(2, "0"), look: {} }); // 자리 번호는 들어온 차례(서버가 정한다)
      else if (m.t === "welcome" && bot.id >= 0) {
        if (i === 0 && m.chapter > C.n) nextChapter(m.chapter); // 다음 장(봇 0이 바꾸면 그 뒤 사건은 새 장 것)
        if (i === 0) (phase = m.phase), (springs = m.springs ?? []);
        Object.assign(bot, { x: m.pos[0], z: m.pos[1], ammo: m.ammo, no: m.lastNo, drops: m.drops, target: null, orbitOf: null, cool: 0 });
      } else if (m.t === "welcome") {
        if (i === 0 && m.chapter > C.n) nextChapter(m.chapter); // --join: 이미 다음 장인 방
        if (i === 0) (phase = m.phase), (springs = m.springs ?? []);
        Object.assign(bot, { id: m.id, x: m.pos[0], z: m.pos[1], ammo: m.ammo, no: m.lastNo, drops: m.drops }), out.joined++;
      }
      else if (m.t === "ammo") (bot.ammo = m.n - (bot.no - m.lastNo)), m.gift ? out.gifts++ : out.pickups++;
      else if (m.t === "reject") {
        out.rejects[m.why] = (out.rejects[m.why] ?? 0) + 1;
        if (m.why === "cover") ch.coveredShots++;
        bot.ammo = m.ammo;
      } else if (m.t === "frozen" && i === 0) {
        if (m.on) {
          frozen.set(m.id, m);
          ch.frozen++;
          const b = bots.find((b) => b.id === m.id);
          if (b) (b.x = m.x), (b.z = m.z);
        } else {
          frozen.delete(m.id);
          if (m.reason === "rescue") ch.rescues++;
          if (m.reason === "timeout") ch.thaws++;
        }
      }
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
      else if (i === 0 && m.t === "seal") (ch.seals ??= {})[m.i] = +((Date.now() - began) / 1000).toFixed(1);
      else if (i === 0 && m.t === "spring") springs[m.i] = m.at, (ch.springs = (ch.springs ?? 0) + 1);
      else if (i === 0 && m.t === "cutscene" && m.id === "bossIntro") ch.bossIntro = m.at;
      else if (i === 0 && m.t === "cutscene" && m.id === "ch3end") {
        ch.purifyAt = +((Date.now() - began) / 1000).toFixed(1);
        ch.bossSecs = +(ch.purifyAt - ch.bossAt).toFixed(1);
        if (teacher && TO < 4) json(teacher, { t: "skip" });
      } else if (i === 0 && m.t === "boss") {
        if (m.action && boss?.actionNo !== m.actionNo) {
          ch.patterns = ch.patterns ?? {};
          ch.patterns[m.action] = (ch.patterns[m.action] ?? 0) + 1;
          rainAt = Date.now();
          for (const b of bots) b.rainDelay = HUMAN && Math.random() < .3 ? 2800 : 0;
        }
        boss = m;
        if (m.stage === 3) ch.stage3At ??= +((Date.now() - began) / 1000).toFixed(1);
        Object.assign(ch, { orbHits: m.hits, points: m.points, goal: m.goal, helped: m.help });
      }
      else if (i === 0 && m.t === "phase") {
        phase = m.phase;
        if (phase === "boss") {
          ch.bossAt = +((Date.now() - began) / 1000).toFixed(1);
          ch.introSecs = +((Date.now() - ch.bossIntro) / 1000).toFixed(2);
          for (const b of bots) b.cool = 0;
          if (HELP && teacher) json(teacher, { t: "help" });
        }
        if (ceremony && phase === "festival") ceremony.result = "끝";
        if (fest && phase === "ending") fest.endingAt = +((Date.now() - fest.began) / 1000).toFixed(1);
      }
      else if (m.t === "fix") (bot.x = m.x), (bot.z = m.z);
    });
    json(ws, { t: "join", code: room.code });
    bots.push(bot);
  }
  while (out.joined < PER) await sleep(50);
  if (teacher) json(teacher, { t: "start" });
  if (teacher && ONLY) {
    while (phase !== "cut") await sleep(100);
    json(teacher, { t: "skip" });
  }
  // 프롤로그 동안은 걷지도 쏘지도 않는다(서버도 받지 않는다). 끝나면 1장 플레이.
  const until = Date.now() + (CUTS.prologue.dur + 15) * 1000;
  while ((teacher && phase === "wait") || phase === "cut") {
    if (Date.now() > until) throw new Error("프롤로그가 끝나지 않았다");
    await sleep(100);
  }
  if (teacher) {
    const stamps = bots.map((b) => b.prologueAt), at = stamps[0];
    out.prologue = { at, end: at + CUTS.prologue.dur * 1000, playAt: Date.now(), secs: +((Date.now() - at) / 1000).toFixed(1), clients: stamps.filter(Number.isFinite).length, same: Number.isFinite(at) && stamps.every((s) => s === at) };
    out.prologue.ok = out.prologue.same && out.prologue.clients === PER && phase === "play" && out.prologue.secs >= CUTS.prologue.dur;
  }
  began = Date.now();

  // 10Hz: 목표 물체 쪽 길 위로 걸어가 25m 안이면 0.2초마다 쏜다. 물감이 없으면 가까운 방울로.
  for (;;) {
  if (teacher && C.n < ONLY) {
    // 앞 장: 채우고, 장 끝 컷신을 넘겨 다음 장으로
    let n = C.n;
    json(teacher, { t: "fill" });
    for (let k = 0; k < 600 && !flow.clear; k++) await sleep(100);
    for (let k = 0; k < 60 && C.n === n; k++) json(teacher, { t: "skip" }), await sleep(1000);
    if (C.n === n) throw new Error("다음 장으로 넘어가지 않았다");
    while (phase !== "play") await sleep(100);
    began = Date.now();
    continue;
  }
  const dt = 0.1,
    end = Date.now() + (SECS || (PER <= 8 ? 300 : C.n === 3 ? 180 : 60)) * 1000;
  let tickN = 0;
  while ((Date.now() < end || (ch.purifyAt != null && Date.now() < began + (ch.purifyAt + 45) * 1000) || (!SECS && ch.bossAt && Date.now() < began + (ch.bossAt + 120) * 1000)) && !flow.clear && !ch.nextAt) {
    if (C.n === 3 && phase === "cut") {
      await sleep(dt * 1000);
      continue;
    }
    for (let b of bots) {
      if (frozen.has(b.id)) continue;
      // 보스전: 방패병이 있으면 방패병부터(아래 몬스터 쏘기), 없으면 정령 몸
      const orb = phase === "boss" && !mobs.size && b.id % 4 !== 3,
        fight = phase === "boss";
      // 마무리: 큰 나무가 깨어날 때까지 모두 큰 나무로 모인다
      if (flow.finale && TREE >= 0 && !done.has(TREE) && mine.includes(things[TREE])) b.target = things[TREE];
      if (!orb && (!b.target || done.has(b.target.index) || (b.target.index === TREE && !flow.finale))) {
        let left = mine.filter((t) => !done.has(t.index) && (t.index !== TREE || flow.finale)),
          needed = C.n === 3 ? left.filter((t) => t.zone < 4 && !(t.zone in (ch.seals ?? {}))) : [];
        if (needed.length) left = needed;
        let pick = () => left[Math.floor(Math.random() * left.length)] ?? mine[0];
        if (HUMAN) {
          // 사람은 눈에 보이는 가까운 것부터 칠한다: 30m 안에 남은 것이 있으면 그 가운데서 고른다(지도가 커져도 같은 잣대)
          let seen = left.filter((t) => Math.hypot(t.x - b.x, t.z - b.z) < 30);
          if (seen.length) left = seen;
          let c = [pick(), pick(), pick()].sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z));
          b.target = c[0];
          b.cool = 1.5 + Math.random() * 1.5; // 둘러보기
        } else b.target = pick();
      }
      let goal;
      if (b.ammo <= 0) {
        let ready = map.SPRINGS?.filter((_, i) => springs[i] <= Date.now()) ?? [],
          near = [...b.drops.filter(Boolean), ...ready].sort((p, q) => Math.hypot(p[0] - b.x, p[1] - b.z) - Math.hypot(q[0] - b.x, q[1] - b.z))[0];
        goal = near ?? [b.x, b.z];
      } else if (orb) {
        goal = [((b.id % 9) - 4) * 1.25, 6 + (b.id % 5) * 1.1];
      } else if (fight) {
        goal = [((b.id % 9) - 4) * 1.25, 7 + (b.id % 5) * 1.1]; // 방패병을 쏘며 광장 앞에 선다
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
      const rain = fight && boss?.zone, inRain = (x, z) => inZone(x, z, rain), wet = rain && inRain(b.x, b.z);
      if (rain) {
        if (wet && Date.now() - rainAt >= b.rainDelay) {
          const exits = [];
          for (let r = .5; r <= 9 && !exits.length; r += .5) for (let i = 0; i < 24; i++) {
            const a = i * Math.PI / 12, x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r;
            if (map.inside(x, z) && !inRain(x, z)) exits.push([x, z]);
          }
          goal = exits[0] ?? goal;
        } else if (wet || inRain(...goal)) goal = [b.x, b.z];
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
      if (fight && frozen.size) {
        const friend = [...frozen.values()].find((p) => Math.hypot(p.x - b.x, p.z - b.z) <= 8);
        if (friend) {
          const dx = friend.x - b.x, dz = friend.z - b.z, dy = -.6, len = Math.hypot(dx, dy, dz);
          if ((b.rescueAt ?? 0) <= Date.now()) {
            b.rescueAt = Date.now() + 400;
            json(b.ws, { t: "shot", no: ++b.no, rescue: [b.x, 1.5, b.z, dx / len, dy / len, dz / len] });
            out.shots++;
          }
          continue;
        }
      }
      if (wet && Date.now() - rainAt >= b.rainDelay) continue;
      if (orb) {
        const [x, y, z] = ORB, dy = y - 1.25,
          length = Math.hypot(x - b.x, dy, z - b.z);
        if (b.cool <= 1e-9 && b.ammo > 0 && b.z >= 4 && length <= (HUMAN ? 15 : 25)) {
          b.cool = HUMAN ? .5 + Math.random() * .5 : P.LIMITS.cooldown;
          b.ammo--;
          json(b.ws, { t: "shot", no: ++b.no, orb: [b.x, 1.25, b.z, (x - b.x) / length, dy / length, (z - b.z) / length] });
          out.shots++;
        }
        continue;
      }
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
      if (fight) continue;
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
  if (!teacher && STAY) {
    let n = C.n;
    while (C.n === n) await sleep(200); // 다음 장 welcome을 기다린다(3장 뒤에는 꺼질 때까지 남는다)
    continue;
  }
  if (!teacher) break;
  if (LAP && !flow.clear && !ch.lapFill && !ch.purifyAt) {
    ch.lapFill = true;
    json(teacher, { t: "fill" });
    if (C.n === 3) {
      for (let k = 0; k < 900 && phase !== "boss"; k++) await sleep(100); // 채우면 보스 등장 컷신 뒤 보스전
      continue;
    }
    for (let k = 0; k < 600 && !flow.clear; k++) await sleep(100);
  }
  await check();
  if (!flow.clear || C.n >= Math.min(3, TO)) break;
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
  if (ceremony && ch.nextAt) {
    const until = Date.now() + 75_000;
    while (phase !== "festival" && Date.now() < until) {
      if (phase === "lighting" && !bots[0].countAt) json(teacher, { t: "countdown" });
      await sleep(500);
    }
    const stamps = bots.map((b) => b.countAt);
    ceremony.countAt = stamps[0];
    ceremony.countSame = Number.isFinite(stamps[0]) && stamps.every((at) => at === stamps[0]);
    ceremony.countClients = stamps.filter(Number.isFinite).length;
    ceremony.lightAt = bots[0].lightAt;
    ceremony.lightSame = bots.every((b) => b.lightAt === ceremony.countAt + COUNT_MS);
    ceremony.ok = ceremony.result === "끝" && ceremony.prepAt > ceremony.returnAt && ceremony.countSame && ceremony.lightSame &&
      ceremony.seated === PER && ceremony.distinct === PER && ceremony.radiusError < .02 && ceremony.facingError < .02;
  }
  if (fest && phase === "festival") await festival();
  if (end && phase === "ending") await ending();
  json(teacher, { t: "close" });
  lateWs?.close();
  for (let b of bots) b.ws.close();
  teacher.close();

  // 자유 축제(PRD 15장): 사람 빠르기 눈싸움과 감정. 선생님 봇은 5분을 정했다가 HOLD초 뒤 「엔딩」.
  async function festival() {
    fest.began = Date.now();
    console.error("축제 " + room.code); // 빈 자리로 브라우저를 넣을 때
    json(teacher, { t: "festivalTime", min: 5 });
    const endAt = fest.began + HOLD * 1000;
    for (const b of bots) (b.cool = Math.random()), (b.act = 0), (b.actUntil = 0);
    while (phase !== "ending" && Date.now() < endAt + 10_000) {
      if (Date.now() >= endAt && !fest.endingSent) (fest.endingSent = true), json(teacher, { t: "ending" });
      const now = Date.now();
      for (const b of bots) {
        const near = players.filter((p) => p.id !== b.id).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0];
        if (!near) continue;
        let dx = near.x - b.x, dz = near.z - b.z, d = Math.hypot(dx, dz);
        // 5m까지 다가간다. 감정 중에는 서 있다.
        if (b.actUntil < now && d > 5) {
          const nx = b.x + dx / d * .3, nz = b.z + dz / d * .3;
          if (map2.inside(nx, nz)) (b.x = nx), (b.z = nz);
        }
        if (b.actUntil < now) b.act = 0;
        if (!b.act && Math.random() < .004) (b.act = 2 + Math.floor(Math.random() * 4)), (b.actUntil = now + 3000), fest.emotes++;
        b.ws.send(P.encodeMove({ x: b.x, z: b.z, yaw: Math.atan2(dx, dz), pitch: 0, act: b.act || (d > 5 ? 1 : 0) }));
        if ((b.cool -= .1) > 0 || d > 15 || b.act || fest.endingSent) continue;
        b.cool = .6 + Math.random() * .8;
        const dy = .9 - 1.5, len = Math.hypot(dx, dy, dz);
        json(b.ws, { t: "snow", no: ++b.no, ray: [b.x, 1.5, b.z, dx / len, dy / len, dz / len] });
        fest.thrown++;
      }
      await sleep(100);
    }
    await sleep(500);
    fest.ending = phase === "ending";
    fest.ok = fest.ending && fest.timeLeft > 290 && fest.thrown > 0 && fest.heard >= fest.thrown && fest.hits > 0 && fest.shields > 0 && fest.emotes > 0 && fest.emotesSeen > 0;
  }
  // 엔딩(PRD 16장): 컷신이 끝나 표지(ended)에 닿기까지. 같은 시각, 단체사진 자리(반원 3줄, 겹치지 않음, 명단 순서)
  async function ending() {
    const until = Date.now() + (CUTS.ending.dur + 20) * 1000;
    while (phase !== "ended" && Date.now() < until) await sleep(200);
    const stamps = bots.map((b) => b.endingAt), list = [...photo].sort((a, b) => a.id - b.id);
    Object.assign(end, { at: stamps[0], same: Number.isFinite(stamps[0]) && stamps.every((s) => s === stamps[0]), clients: stamps.filter(Number.isFinite).length });
    end.secs = +((Date.now() - end.at) / 1000).toFixed(1);
    end.result = phase === "ended" ? "끝" : phase;
    end.seated = list.length;
    end.rows = PHOTO.rows.map((r) => list.filter(({ x, z }) => Math.abs(Math.hypot(x, z) - r) < 0.02).length);
    end.minGap = Infinity;
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) end.minGap = Math.min(end.minGap, Math.hypot(list[a].x - list[b].x, list[a].z - list[b].z));
    end.minGap = +end.minGap.toFixed(2);
    end.layoutError = +Math.max(...list.map((p, k) => { const s = photoSeat(k, list.length); return Math.hypot(p.x - s.x, p.z - s.z); })).toFixed(3);
    end.ok = end.result === "끝" && end.same && end.clients === PER && end.secs >= CUTS.ending.dur && end.seated >= PER &&
      end.rows.every((n) => n > 0) && end.rows.reduce((a, n) => a + n, 0) === end.seated && end.minGap >= 1 && end.layoutError < 0.02;
  }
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
  replay.setBrush(brush);
  ch.brush = brush;
  // 사건 사이에 무작위로 조금씩 번지게 한다: 서버·학생 화면마다 번짐 진행이 달라도 같은 그림이 되는지(빼앗기의 settle)
  function applyEvents(core, events) {
    for (let [k, e, d] of events) {
      core.step(Math.random() * .4, Infinity);
      if (k === "t") core.apply({ type: d ? "done" : "undone", i: e });
      else if (k === "b") core.apply({ type: "backdrop", tier: e });
      else if (e.id === MOB.id) {
        const rain = rainSpots(e.cell, e.seed);
        if (rain) core.drainRain(rain, BOSS_RULE.rainRadius);
        else core.drain(e.cell, MOB.radius, MOB.amount, e.seed);
      } else if (e.id === P.COMBO.id) core.hit(e.cell, e.seed, P.COMBO.reach, P.COMBO.spread);
      else core.hit(e.cell, e.seed);
    }
  }
  applyEvents(replay, heard);
  for (let k = 0; k < 5000 && (replay.busy() || k < 2); k++) replay.step(1 / 20, Infinity);
  // 장이 끝났으면(마무리 번짐·자동 채움) 남은 물체를 채운다. 채움은 물체 칸을 모두 물들여 순서와 상관없이 같은 그림이 된다.
  if (flow.clear) {
    for (let t of replay.things) replay.forceDone(t.index);
    for (let k = 0; k < 5000 && replay.busy(); k++) replay.step(1 / 20, Infinity);
  }
  ch.replayDigest = replay.digest();
  ch.same = ch.replayDigest === ch.digest;
  if (ch.n === 3 && lateSnap) {
    replay.restore(lateSnap);
    for (const [cell, seed, ago, big] of lateSnap.recent)
      replay.hit(cell, seed, big ? P.COMBO.reach : undefined, big ? P.COMBO.spread : undefined, ago / 1000);
    applyEvents(replay, lateHeard);
    for (let k = 0; k < 5000 && replay.busy(); k++) replay.step(.05, Infinity);
    ch.lateDigest = replay.digest();
    ch.lateSame = ch.lateDigest === ch.digest;
  }
  }
}
const t0 = Date.now();
await Promise.all(Array.from({ length: ROOMS }, (_, r) => runRoom(r)));
report.secs = Math.round((Date.now() - t0) / 1000);
report.ok = report.rooms.every((o) => o.foreignIds === 0 && o.chapters.every((c) =>
  c.same && !(c.mobMax > c.cap) && (c.n === 3
    ? c.bossAt > 0 && c.introSecs >= 5 && Object.keys(c.seals ?? {}).length === 4 && c.stage3At >= c.bossAt &&
      c.purifyAt >= c.stage3At && c.nextAt >= c.purifyAt && c.points === c.goal && (!HELP || c.helped) &&
      (!LATE || c.lateStage === 3 && c.lateSame)
    : TO === 1 || c.clearAt > 0),
) && o.maxPlayers <= PER + Number(LATE) + SPARE && o.joined === PER && o.chapters.length === Math.min(3, TO) && (JOIN || o.prologue?.ok === true) && (TO < 4 || o.ceremony.ok === true) && (TO < 5 || o.festival.ok === true) && (TO < 6 || o.ending.ok === true));
// 위치 묶음 도착 간격: 정상은 100ms. 서버가 밀리면 p95·최대가 늘어난다
for (const o of report.rooms)
  for (const c of o.chapters) {
    const g = (c.gaps ?? []).sort((a, b) => a - b);
    delete c.gaps;
    if (g.length) c.gap = { n: g.length, p50: Math.round(g[g.length >> 1]), p95: Math.round(g[Math.floor(g.length * 0.95)]), p99: Math.round(g[Math.floor(g.length * 0.99)]), max: Math.round(g.at(-1)) };
  }
report.botCpuSecs = +((process.cpuUsage().user + process.cpuUsage().system) / 1e6).toFixed(1); // 봇 프로세스가 쓴 CPU(서버와 같은 기계에서 잴 때 빼고 본다)
report.botRssMB = Math.round(process.memoryUsage().rss / 1048576);
console.log(JSON.stringify(report, null, 1));
process.exit(0);
