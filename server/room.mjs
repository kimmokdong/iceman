// 방 하나(시스템 설계 9-2, 9-3): 명단, 학생 자리, 칠하기 판정(paintcore), 물감 양과 방울, 위치 묶어 보내기.
// 서버가 정한다: 위치(속도 상한·지도 경계), 발사 허용, 완성·배경 판정, 물감 양, 방울 줍기와 다시 생기기.
import { randomBytes, randomInt } from "node:crypto";
import { deflateSync } from "node:zlib";
import { paintCore, brushFor } from "../paintcore.js";
import * as map1 from "../stage1map.js";
import * as map2 from "../stage2map.js";
import * as map3 from "../stage3map.js";
import * as P from "../protocol.js";
import { chapterFlow } from "../flow.js";
import { CUTS } from "../cutscenes.js";
import { COUNT_MS, photoSeat, plazaSeat } from "../ceremony.js";
import { mobSim, MOB } from "../mobsim.js";
import { advanceBoss, beginBoss, BOSS_RULE, freezeInRain, friendDistance, ORB, orbDistance, orbCombo, purifyHit, rainEvent, sealHelp, thaw } from "../bossfight.js";

const MAPS = { 1: map1, 2: map2, 3: map3 }; // 장 번호 → 지도 모양(걸을 곳, 출발점, 방울 자리, 웅덩이·맨홀)
const PALACE_WAVE_MS = CUTS.ch3end.events.find((e) => e.name === "bloomWave").at * 1000;

const L = P.LIMITS,
  MIN_DROPS = 30, // 인원이 적어도 이만큼은 깐다(혼자 놀기 paintgame.js DROPS와 같은 값)
  MAX_DROPS = 90, // 지도가 넓어져 늘렸다(paintgame.js와 같은 값)
  RESPAWN = 6, // 주운 방울이 다른 곳에 다시 생기기까지(초)
  STARVE = 10, // 물감 3 아래로 이만큼(초) 지나면 6을 준다
  SPEED = 6.5, // 걷기 3, 달리기 5, 터치 4 + 지연 여유(m/s)
  REACH = L.range + 8, // 카메라가 눈사람 뒤 약 3m + 지연 중 걸음
  PUDDLE_HP = 3, // 잠든 잉크 웅덩이: 이만큼 맞으면 터진다(PRD 10장)
  PUDDLE_BACK = 45; // 터진 웅덩이가 다시 차오르기까지(초)

// 연사 판정: 순간 간격 대신 들통(0.2초에 1발씩 차고 6발까지 담김). 와이파이가 1초쯤 멈췄다 몰려 도착한 발도 받는다.
const BURST = 6;
function credit(seat, now) {
  seat.credit = Math.min(BURST, seat.credit + (now - seat.creditAt) / (L.cooldown * 1000));
  seat.creditAt = now;
  return seat.credit;
}

const newSeat = (id, name) => ({ id, name, token: null, look: null, ws: null, x: 0, z: 0, yaw: Math.PI, pitch: 0, act: 0, ammo: L.start, lastNo: 0, credit: BURST, creditAt: 0, starve: 0 });

export class Room {
  constructor({ code, cls, bakes, onEmpty }) {
    this.code = code;
    this.cls = cls;
    this.seed = randomInt(1, 2 ** 31);
    this.teacherToken = randomBytes(16).toString("hex");
    this.teacher = null;
    this.watcher = null;
    this.locked = false;
    this.phase = "wait"; // wait → play/cut/boss → return → lighting → festival → ending(엔딩 컷신) → ended(표지에서 멈춤)
    this.cut = null; // 지금 컷신 {id, at(서버 ms)}
    this.countAt = null;
    this.festivalEnd = null; // 선생님이 정한 축제 끝 시각(서버 ms). 「자유」면 null
    this.paused = false;
    this.seats = []; // 학생이 닉네임을 치고 들어올 때마다 하나씩 늘어난다(내보낸 자리는 gone으로 남아 번호가 겹치지 않는다)
    this.bakes = bakes; // 장 번호 → 구운 표면 격자
    this.drops = Array.from({ length: MAX_DROPS + P.BONUS + P.SPIRIT_SLOTS }, (_, i) => ({ x: 0, z: 0, on: false, wait: 0, bonus: i >= MAX_DROPS }));
    this.setChapter(1);
    this.onEmpty = onEmpty;
    this.emptyTimer = null;
    this.ticks = 0;
    this.stats = { in: 0, out: 0, tickMs: 0, tickMax: 0, n: 0 };
    this.teacherDirty = true;
    this.checkEmpty();
  }

  // 장 하나의 판(설계 3장): 칠하기 격자·흐름·방울·웅덩이(1장)·몬스터(2장)를 새로 만든다.
  setChapter(n) {
    const bake = this.bakes[n],
      map = MAPS[n];
    this.n = n;
    this.map = map;
    this.core = paintCore({ min: bake.min, cells: bake.cells, occ: bake.occ, things: bake.things, backdrop: bake.backdrop, zones: bake.zones });
    this.obstacles = bake.obstacles ?? [];
    // 정령(구운 파일의 자리)과 짝이 되는 물체 번호. 색을 되찾으면 한 번씩 물감을 뿌린다
    this.spirits = (bake.spirits ?? []).slice(0, P.SPIRIT.max).map(([x, z, r]) => ({ x, z, r, thing: this.core.things.findIndex((t) => Math.abs(t.x - x) < 0.01 && Math.abs(t.z - z) < 0.01), given: false }));
    let tree = map.TREE ? this.core.things.findIndex((t) => Math.hypot(t.x - map.TREE[0], t.z - map.TREE[1]) < 0.5) : -1;
    this.flow = chapterFlow({ core: this.core, finale: tree >= 0 ? tree : null, finishOnPaint: !map.SEALS });
    this.seals = map.SEALS?.map(() => false);
    this.boss = null;
    this.springReady = map.SPRINGS?.map(() => 0);
    this.batch = []; // 다음 묶음에 보낼 칠하기 사건(빼앗기는 번호 MOB.id)
    this.recent = []; // 최근 2초 발(스냅숏에 넣어 번지는 중인 것까지 맞춘다)
    this.hits = []; // 최근 1초 맞은 자리(함께 쏘기 판정)
    this.combos = []; // 최근 터진 자리(쉬는 시간)
    for (let d of this.drops) Object.assign(d, { on: false, wait: 0 });
    this.puddles = (map.PUDDLES ?? []).map(([x, z]) => ({ x, z, hp: PUDDLE_HP, wait: 0 }));
    this.mobs = map.HOLES ? mobSim({ core: this.core, holes: map.HOLES, inside: map.inside, obstacles: this.obstacles, settleOnClose: n === 2, ease: n === 2 }) : null;
    this.mobsShown = false;
    this.dropsDirty = true;
  }
  // 컷신이 끝났다(프롤로그는 1장 플레이로). 장 전환 컷신이면 다음 장이 구워져 있으면 모두 그 장 출발점으로(물감은 이어지되 최소 15, PRD 7-4), 없으면 next.
  afterCut() {
    if (this.cut.id === "prologue") {
      this.cut = null;
      this.setPhase("play"); // 1장은 시작 상태 그대로(자리·물감은 입장 때 정했다)
      this.sendTeacher(true);
      return;
    }
    if (this.cut.id === "ch3end") {
      this.n = 4; // 왕궁 격자는 기존 검증용으로 두고, 이동 지도만 밤 마을로 바꾼다
      this.map = map2;
      this.mobs = null;
      this.boss = null;
      this.flush();
      for (const s of this.seats) Object.assign(s, plazaSeat(s.id, this.seats.length));
      this.phase = "return";
      this.cut = { id: "return", at: Date.now() + 500 };
      for (const s of this.online()) this.send(s.ws, this.welcome(s));
      this.welcomeWatcher();
      this.sendTeacher(true);
      return;
    }
    if (this.cut.id === "return") {
      this.cut = { id: "lightingPrep", at: Date.now() + 250 };
      this.setPhase("lighting");
      this.broadcast({ t: "cutscene", ...this.cut });
      this.sendTeacher(true);
      return;
    }
    if (this.cut.id === "ending") {
      this.cut = null;
      this.setPhase("ended"); // 표지에서 멈춘다(방은 선생님이 닫는다)
      this.sendTeacher(true);
      return;
    }
    if (this.cut.id === "lightingPrep" || this.cut.id === "lightUp") {
      const phase = this.cut.id === "lightUp" ? "festival" : "lighting";
      this.cut = null;
      this.setPhase(phase);
      this.sendTeacher(true);
      return;
    }
    if (this.cut.id === "bossIntro") {
      this.cut = null;
      this.boss = beginBoss(this.online().length);
      this.orbHits = new Map();
      this.orbComboAt = -Infinity;
      this.setPhase("boss");
      this.sendBoss();
      return;
    }
    let n = this.n + 1;
    if (!this.bakes[n] || !MAPS[n]) return this.setPhase("next");
    this.setChapter(n);
    this.setBrush();
    this.cut = null;
    this.phase = "play";
    for (let s of this.seats) if (s.token) this.spawnAt(s), (s.ammo = Math.max(L.start, s.ammo)), (s.starve = 0);
    for (let s of this.online()) this.send(s.ws, this.welcome(s)), this.sendSnapshot(s);
    this.welcomeWatcher();
    this.teacherDirty = true;
    if (this.teacher) this.sendTeacher(true);
  }
  spawnAt(seat) {
    let [x, z] = this.map.spawn;
    Object.assign(seat, { x: x + (Math.random() - 0.5) * 6, z: z - Math.random() * 3 });
  }

  // ── 보내기 ──
  send(ws, msg) {
    if (!ws || ws.readyState !== 1) return;
    let data = typeof msg === "string" || msg instanceof ArrayBuffer || ArrayBuffer.isView(msg) ? msg : JSON.stringify(msg);
    this.stats.out += data.byteLength ?? data.length;
    ws.send(data);
  }
  online = () => this.seats.filter((s) => s.ws);
  broadcast(msg, except) {
    let data = typeof msg === "object" && !(msg instanceof ArrayBuffer) ? JSON.stringify(msg) : msg;
    for (let s of this.seats) if (s.ws && s !== except) this.send(s.ws, data);
    this.send(this.watcher?.ws, data);
  }
  peers = () => this.seats.filter((s) => s.token).map((s) => ({ id: s.id, name: s.name, look: s.look, online: !!s.ws }));

  // 빈 방: 선생님과 학생이 모두 나가고 10분 뒤 지운다.
  checkEmpty() {
    if (this.closed) return;
    let empty = !this.teacher && !this.seats.some((s) => s.ws);
    if (empty && !this.emptyTimer) this.emptyTimer = setTimeout(() => this.onEmpty(this), L.emptyMs);
    if (!empty && this.emptyTimer) clearTimeout(this.emptyTimer), (this.emptyTimer = null);
  }

  // ── 선생님 ──
  attachTeacher(ws) {
    if (this.teacher && this.teacher !== ws) this.send(this.teacher, { t: "replaced" }), this.teacher.close();
    this.teacher = ws;
    this.checkEmpty();
    this.sendTeacher(true);
  }
  attachWatcher(ws) {
    this.flush();
    const previous = this.watcher?.ws;
    if (previous && previous !== ws) this.send(previous, { t: "replaced" }), previous.close();
    this.watcher = { ws };
    this.welcomeWatcher();
  }
  welcomeWatcher() {
    if (!this.watcher) return;
    this.send(this.watcher.ws, this.welcome());
    this.sendSnapshot(this.watcher);
  }
  detach(ws) {
    if (this.teacher === ws) this.teacher = null;
    if (this.watcher?.ws === ws) this.watcher = null;
    for (let s of this.seats)
      if (s.ws === ws) {
        s.ws = null;
        this.broadcast({ t: "peers", list: this.peers() });
      }
    this.teacherDirty = true;
    this.checkEmpty();
  }
  sendTeacher(now = false) {
    if (!this.teacher || (!now && !this.teacherDirty)) return;
    this.teacherDirty = false;
    let core = this.core;
    this.send(this.teacher, {
      t: "room",
      code: this.code,
      token: this.teacherToken,
      cls: this.cls,
      names: this.seats.map((s) => (s.gone ? null : s.name)), // 내보낸 자리는 null
      trial: this.seats.some((s) => s.trial), // 시험 모드(선생님 혼자): 교실 화면을 띄우지 않는다
      taken: this.seats.map((s) => !!s.token),
      online: this.seats.map((s) => !!s.ws),
      locked: this.locked,
      phase: this.phase,
      chapter: this.n,
      paused: this.paused,
      cut: this.cut, // 선생님 화면이 내레이션 자막을 같은 시각으로 띄운다
      // 엔딩: 단체사진(선생님 화면이 이 자리로 그려 PNG로 내려받는다. 서버에 저장하지 않음)
      photo: this.phase === "ending" || this.phase === "ended" ? this.seats.filter((s) => s.token).map((s) => ({ name: s.name, look: s.look, x: +s.x.toFixed(2), z: +s.z.toFixed(2) })) : null,
      countAt: this.countAt,
      festivalEnd: this.festivalEnd,
      boss: this.boss,
      progress: core.progress(),
      zoneNames: core.zones.every((z) => typeof z === "string") ? core.zones : null,
      zones: core.zones.map((_, z) => {
        let list = core.things.filter((t) => t.zone === z);
        return list.length ? list.filter((t) => t.done).length / list.length : 1;
      }),
    });
  }
  teacherMessage(m) {
    if (m.t === "lock") this.locked = !!m.v;
    else if (m.t === "start" && this.phase === "wait") {
      this.phase = "play";
      this.setBrush();
      this.broadcast({ t: "brush", brush: this.brush });
      this.startCut("prologue"); // 프롤로그(PRD 9장)가 끝나면 1장 플레이
    } else if (m.t === "pause") {
      this.paused = !!m.v;
      this.broadcast({ t: "pause", v: this.paused });
    } else if ((m.t === "fill" || m.t === "next") && this.phase === "play") {
      // 남은 곳 채우기·다음 장으로(PRD 8-4): 남은 물체를 번지며 채우면 100%라 바로 장 전환으로 간다(1·2장). 일시정지 중이어도.
      this.judged(this.flow.fillRest());
      this.judged(this.flow.update(0));
      if (this.seals) this.updateSeals();
    }
    else if (m.t === "help" && this.phase === "boss" && !this.boss.help) {
      this.boss.help = true;
      this.sendBoss();
    }
    else if (m.t === "countdown" && this.phase === "lighting" && !this.cut && this.countAt === null) {
      this.countAt = Date.now() + 500;
      this.broadcast({ t: "countdown", at: this.countAt });
      this.sendTeacher(true);
    }
    // 축제 시간(PRD 19장): 5분·10분이면 끝 시각을 정해 방송하고, 「자유」면 지운다. 「엔딩」은 바로.
    else if (m.t === "festivalTime" && this.phase === "festival" && [0, 5, 10].includes(m.min)) {
      this.festivalEnd = m.min ? Date.now() + m.min * 60000 : null;
      this.broadcast({ t: "festivalTime", end: this.festivalEnd });
      this.sendTeacher(true);
    }
    else if (m.t === "ending" && this.phase === "festival") this.startEnding();
    else if (m.t === "skip" && (this.phase === "cut" || this.phase === "return" || this.phase === "ending")) {
      this.paintPalace();
      this.cut.skipped = true; // 늦게 들어온·다시 붙은 학생은 끝 상태로
      this.broadcast({ t: "cutsceneSkip" });
      this.afterCut();
    }
    else if (m.t === "stats") return this.send(this.teacher, { t: "stats", digest: this.core.digest(), done: this.core.things.filter((t) => t.done).map((t) => t.index), busy: this.core.busy() });
    this.teacherDirty = true;
  }

  // ── 학생 입장 ── 토큰이 맞으면 같은 자리로 돌아온다(재접속). 아니면 명단을 보낸다.
  join(ws, token) {
    let seat = token && this.seats.find((s) => s.token === token);
    if (seat) return this.enter(ws, seat);
    if (token) return this.send(ws, { t: "error", why: "stale" }); // 같은 번호의 다른(새) 방: 남의 반 명단을 보여 주지 않는다
    const why = this.cantJoin();
    if (why) return this.send(ws, { t: "error", why });
    this.send(ws, { t: "ask", code: this.code, cls: this.cls }); // 닉네임을 치게 한다
    return null;
  }
  cantJoin() {
    if (this.locked) return "locked";
    if (this.seats.filter((s) => s.token && !s.trial).length >= L.students || this.seats.length >= 120) return "full"; // 번호 254·255는 칠하기 사건이 쓴다
  }
  // 학생 닉네임(index.mjs가 글자를 거른다). 같은 이름이 있으면 뒤에 숫자를 붙인다.
  pick(ws, name, look) {
    const why = this.cantJoin();
    if (why) return this.send(ws, { t: "error", why });
    const used = new Set(this.seats.filter((s) => s.token).map((s) => s.name));
    let nick = name;
    for (let k = 2; used.has(nick); k++) nick = name.slice(0, L.name - String(k).length) + k;
    const seat = newSeat(this.seats.length, nick);
    this.seats.push(seat);
    this.claim(seat, look);
    return this.enter(ws, seat);
  }
  // 선생님: 내보내기. 그 자리는 비우고(번호는 다시 쓰지 않는다) 그 기기에 알린다.
  kick(id) {
    const seat = this.seats[id];
    if (!seat || seat.gone || seat.trial) return;
    Object.assign(seat, { gone: true, token: null });
    if (seat.ws) this.send(seat.ws, { t: "kicked" }), seat.ws.close();
    seat.ws = null;
    this.broadcast({ t: "peers", list: this.peers() });
    this.teacherDirty = true;
  }
  claim(seat, look) {
    seat.token = randomBytes(16).toString("hex");
    seat.look = P.cleanLook(look);
    if (this.phase === "ending" || this.phase === "ended") this.seatPhoto(true); // 엔딩 중에 새로 들어옴: 사진 자리를 다시 나눈다
    else if (this.n === 4) Object.assign(seat, plazaSeat(seat.id, this.seats.length));
    else this.spawnAt(seat);
    seat.ammo = L.start;
  }
  // 선생님 시험 모드: 명단 밖 「선생님」 자리를 하나 만들고 그 표를 돌려준다. 선생님 화면이 새 탭(학생 화면)을 이 표로 연다.
  trySeat() {
    let seat = this.seats.find((s) => s.trial);
    if (!seat) this.seats.push((seat = Object.assign(newSeat(this.seats.length, "선생님"), { trial: true })));
    if (!seat.token) this.claim(seat, {});
    this.teacherDirty = true;
    return seat.token;
  }
  enter(ws, seat) {
    if (seat.ws && seat.ws !== ws) this.send(seat.ws, { t: "replaced" }), seat.ws.close(); // 같은 이름은 연결 하나
    seat.ws = ws;
    seat.moveAt = Date.now();
    this.checkEmpty();
    this.teacherDirty = true;
    this.send(ws, this.welcome(seat));
    this.sendSnapshot(seat);
    this.broadcast({ t: "peers", list: this.peers() }, seat);
    return seat;
  }
  // 이번 장의 붓 범위(소인원 버프): 장을 시작할 때 인원으로 정하고 장이 끝날 때까지 그대로 둔다
  setBrush() {
    this.brush = brushFor(this.online().length);
    this.core.setBrush(this.brush);
  }
  welcome(seat) {
    return {
      t: "welcome",
      code: this.code,
      cls: this.cls,
      ...(seat ? {
        id: seat.id,
        name: seat.name,
        token: seat.token,
        look: seat.look,
        ammo: seat.ammo,
        lastNo: seat.lastNo,
        pos: [seat.x, seat.z],
        yaw: seat.yaw,
      } : {
        players: this.online().map(({ id, x, z, yaw, act }) => ({ id, x, z, yaw, act })),
      }),
      seed: this.seed,
      phase: this.phase,
      chapter: this.n,
      brush: this.brush,
      paused: this.paused,
      peers: this.peers(),
      drops: this.dropList(),
      puddles: this.puddles.map((p) => p.hp),
      mobs: this.mobList(),
      holes: this.mobs?.open ?? [],
      seals: this.seals,
      boss: this.boss,
      springs: this.springReady,
      frozen: this.online().filter((s) => s.frozenUntil).map((s) => this.freezeState(s)),
      flow: this.flow.step(),
      cut: this.cut,
      countAt: this.countAt,
      festivalEnd: this.festivalEnd,
      shields: this.online().filter((s) => s.shieldUntil > Date.now()).map((s) => [s.id, s.shieldUntil]), // 늦게 들어온 학생에게 남은 눈 방패
      time: Date.now(),
    };
  }
  mobList = () => (this.mobs ? this.mobs.slots.flatMap((m, i) => (m ? [[i, Math.round(m.x * 100) / 100, Math.round(m.z * 100) / 100, m.hp]] : [])) : []);
  // 스냅숏: 표면 칸 값 + 최근 2초 발. 늦게 들어온 학생과 재접속이 같은 그림에서 시작한다(설계 9-6).
  // 거절된 발이 이미 학생 화면에 번졌을 때도 다시 보낸다(resync, 자리마다 3초에 한 번까지).
  sendSnapshot(viewer, again = false) {
    if (this.n === 4) return;
    let now = Date.now();
    if (again && now - (viewer.syncAt ?? 0) < 3000) return;
    viewer.syncAt = now;
    this.flush(); // 아직 안 보낸 사건이 스냅숏 값과 두 번 겹치지 않게(빼앗기는 두 번 하면 그림이 달라진다)
    let packed = deflateSync(P.packSnapshot(this.core.snapshot(), this.recent.map((r) => (r.id === P.COMBO.id ? [r.cell, r.seed, now - r.t, 1] : [r.cell, r.seed, now - r.t])))),
      out = new Uint8Array(1 + packed.length);
    out[0] = P.SNAP;
    out.set(packed, 1);
    this.send(viewer.ws, out);
  }

  // ── 학생 메시지 ──
  move(seat, p) {
    if (!p || this.phase === "cut" || this.phase === "next" || (this.n === 4 && this.phase !== "festival")) return;
    let now = Date.now(),
      dt = Math.min(1, (now - seat.moveAt) / 1000);
    seat.moveAt = now;
    if (seat.frozenUntil) {
      if (Math.hypot(p.x - seat.x, p.z - seat.z) > .03) this.send(seat.ws, { t: "fix", x: seat.x, z: seat.z });
      return;
    }
    let d = Math.hypot(p.x - seat.x, p.z - seat.z);
    // 너무 빠르거나 지도 밖이면 서버 자리로 되돌린다(학생 화면을 당긴다).
    if (d > SPEED * dt + 0.6 || !this.map.inside(p.x, p.z)) return this.send(seat.ws, { t: "fix", x: seat.x, z: seat.z });
    // 동작 번호: 0 대기, 1 이동, 2~5 감정(축제·대기 때만)
    const act = p.act < 2 || (p.act < 2 + P.EMOTES.length && (this.phase === "festival" || this.phase === "wait")) ? p.act : 0;
    Object.assign(seat, { x: p.x, z: p.z, yaw: p.yaw, pitch: p.pitch, act });
  }
  // mob: 1장은 웅덩이 번호, 2장은 몬스터 칸 번호(그때 cell은 -1). 물감은 똑같이 하나 쓴다.
  shot(seat, no, cell, mob, orb, rescue) {
    if (this.n === 4) return;
    let core = this.core,
      now = Date.now(),
      why = null,
      friend;
    if ((this.phase !== "play" && this.phase !== "boss") || this.paused) why = "phase";
    else if (seat.frozenUntil) why = "frozen";
    else if (!Number.isInteger(no) || no <= seat.lastNo) why = "order";
    else if (credit(seat, now) < 1) why = "fast"; // 평균 초당 5발
    else if (seat.ammo <= 0 && !(this.phase === "boss" && this.boss.stage === 3)) why = "ammo";
    else if (rescue !== undefined) {
      if (this.phase === "boss" && this.boss.stage === 3) friend = this.rescueTarget(seat, rescue);
      if (!friend) why = "rescue";
    } else if (orb !== undefined) {
      if (this.phase !== "boss" || !this.orbInSight(seat, orb)) why = "orb";
    } else if (mob !== undefined) {
      let p = Number.isInteger(mob) && (this.mobs ? this.mobs.slots[mob] : this.puddles[mob]);
      if (!p || p.hp <= 0) why = "mob";
      else if (Math.hypot(p.x - seat.x, p.z - seat.z) > REACH) why = "far";
    } else if (!Number.isInteger(cell) || cell < 0 || cell >= core.occ.length || !core.occ[cell]) why = "cell";
    else if (this.flow.held(cell)) why = "sleep"; // 큰 나무는 마무리 때 다 같이
    else {
      let [x, , z] = core.centre(cell);
      if (Math.hypot(x - seat.x, z - seat.z) > REACH) why = "far";
    }
    if (why) return this.send(seat.ws, { t: "reject", no, why, ammo: seat.ammo, lastNo: seat.lastNo });
    seat.lastNo = no;
    seat.credit--;
    if (!(this.phase === "boss" && this.boss.stage === 3)) seat.ammo--;
    if (friend) return this.releaseIce(friend, now, "rescue");
    if (orb !== undefined && this.boss.action === "cover")
      return this.send(seat.ws, { t: "reject", no, why: "cover", ammo: seat.ammo, lastNo: seat.lastNo });
    if (orb !== undefined) return this.hitOrb(seat, now);
    if (mob !== undefined) return this.mobs ? this.hitMob(mob, seat) : this.poke(mob, seat);
    let seed = P.shotSeed(this.seed, seat.id, no),
      f = core.hit(cell, seed);
    let e = { id: seat.id, cell, seed, t: now, f };
    this.batch.push(e);
    this.recent.push(e);
    this.together(seat, cell, seed, now);
  }
  // 눈싸움(PRD 15장): 축제에만, 물감 없이 무제한(연사는 같은 들통). 광선 위 가장 가까운 다른 학생을 맞힌다.
  // 점수·체력은 없다. 3초 안에 3번 맞으면 2초 눈 방패, 방패 중에는 튕긴다(blocked).
  snow(seat, no, ray) {
    const now = Date.now();
    if (this.phase !== "festival" || this.paused || !this.validRay(seat, ray) || credit(seat, now) < 1) return;
    seat.credit--;
    const from = ray.slice(0, 3), dir = ray.slice(3), start = this.rayStart(seat, ray);
    let hit = null, d = P.snowEnd(ray);
    for (const s of this.online()) {
      const t = s === seat ? Infinity : friendDistance(from, dir, { x: s.x, y: .9, z: s.z }, start);
      if (t < d) (hit = s), (d = t);
    }
    const m = { t: "snow", by: seat.id, no: Number.isInteger(no) ? no : 0, ray: ray.map((v) => Math.round(v * 1000) / 1000), hit: hit ? hit.id : -1, d: Math.round(d * 100) / 100 };
    if (hit?.shieldUntil > now) m.blocked = true;
    else if (hit) {
      hit.snowHits = (hit.snowHits ?? []).filter((t) => t > now - P.SNOW.window);
      hit.snowHits.push(now);
      if (hit.snowHits.length >= P.SNOW.hits) (hit.snowHits = []), (m.shield = hit.shieldUntil = now + P.SNOW.shield);
    }
    this.broadcast(m);
  }
  validRay(seat, ray) {
    if (!Array.isArray(ray) || ray.length !== 6 || !ray.every(Number.isFinite)) return false;
    const [x, y, z, dx, dy, dz] = ray;
    return Math.hypot(x - seat.x, z - seat.z) <= 8 && y >= .5 && y <= 5 && Math.abs(Math.hypot(dx, dy, dz) - 1) <= .001;
  }
  orbInSight(seat, ray) {
    return this.validRay(seat, ray) && Math.hypot(ORB[0] - seat.x, ORB[2] - seat.z) <= REACH &&
      this.clearRay(seat, ray, orbDistance(ray.slice(0, 3), ray.slice(3), this.boss));
  }
  rayStart(seat, [x, y, z, dx, dy, dz]) {
    return Math.max(.5, (seat.x - x) * dx - y * dy + (seat.z - z) * dz);
  }
  clearRay(seat, ray, end) {
    if (!Number.isFinite(end)) return false;
    const [x, y, z, dx, dy, dz] = ray, start = this.rayStart(seat, ray);
    for (let t = start; t < end; t += .2) {
      const h = y + dy * t;
      if (h < 0 || (h >= .5 && this.core.occ[this.core.cell(x + dx * t, h, z + dz * t)])) return false;
    }
    return true;
  }
  rescueTarget(seat, ray) {
    if (!this.validRay(seat, ray)) return null;
    const from = ray.slice(0, 3), dir = ray.slice(3), start = this.rayStart(seat, ray);
    let best = null, end = Infinity;
    for (const s of this.online()) {
      if (s === seat || !s.frozenUntil) continue;
      const t = friendDistance(from, dir, { x: s.x, y: .9, z: s.z }, start);
      if (t < end && this.clearRay(seat, ray, t)) (best = s), (end = t);
    }
    return best;
  }
  freezeState(s, reason) {
    return { t: "frozen", id: s.id, on: !!s.frozenUntil, x: s.x, z: s.z, reason };
  }
  releaseIce(s, now, reason) {
    thaw(s, now);
    this.broadcast(this.freezeState(s, reason));
  }
  updateBoss(dt, people, now) {
    const active = this.map.sealActive(this.core.things), stage = this.boss.stage;
    if (sealHelp(this.boss, dt * 1000, active)) this.pointsChanged(stage);
    if (this.boss.points >= this.boss.goal) return;
    const event = advanceBoss(this.boss, dt * 1000, this.seed, people, active);
    if (!event) return;
    if (event.action === "mobs") {
      const raid = this.boss.raid;
      this.mobs.spit(people.length, BOSS_RULE.spitCount, raid === null ? null : this.map.SEALS[raid]);
      this.broadcast({ t: "mobs", l: this.mobList() });
    }
    if (event.rain) {
      const { cell, seed } = rainEvent(event.rain);
      this.recordDrain({ cell, seed, ...this.core.drainRain(event.rain, BOSS_RULE.rainRadius) }, now);
      this.flush();
      for (const s of people) if (freezeInRain(s, event.rain, now)) {
        s.act = 0;
        this.broadcast(this.freezeState(s));
      }
    }
    this.sendBoss();
  }
  sendBoss() {
    this.broadcast({ t: "boss", ...this.boss });
    this.bossDirty = false;
    this.teacherDirty = true;
  }
  hitOrb(seat, now) {
    const stage = this.boss.stage;
    purifyHit(this.boss);
    if (orbCombo(this.orbHits, seat.id, now) && now >= this.orbComboAt + P.COMBO.rest * 1000 && this.boss.points < this.boss.goal) {
      purifyHit(this.boss, true);
      this.broadcast({ t: "combo", orb: true, ids: [...this.orbHits.keys()] });
      this.orbHits.clear();
      this.orbComboAt = now;
    }
    this.pointsChanged(stage);
  }
  // 정화량이 바뀐 뒤: 단계가 바뀌면 바로 알리고(무지개 물감), 다 찼으면 3장 끝 컷신
  pointsChanged(stage) {
    this.bossDirty = true;
    if (this.boss.stage !== stage) {
      this.flush();
      this.sendBoss();
      for (const s of this.online()) this.send(s.ws, { t: "ammo", n: s.ammo, lastNo: s.lastNo });
    } else if (this.boss.points === this.boss.goal) this.sendBoss();
    if (this.boss.points === this.boss.goal) this.startCut("ch3end");
  }
  // 함께 쏘기: 이 발 둘레 3m 안에서 1초 안에 맞힌 학생이 3명 이상이면 터진다. 쓴 발은 지워 같은 발로 두 번 터지지 않는다.
  // 누가 몇 번 했는지는 남기지 않는다(PRD 7-6).
  together(seat, cell, seed, now) {
    const C = P.COMBO,
      [x, y, z] = this.core.centre(cell);
    this.hits.push({ id: seat.id, x, y, z, t: now });
    while (this.hits[0].t < now - C.window) this.hits.shift();
    let group = this.hits.filter((h) => Math.hypot(h.x - x, h.y - y, h.z - z) <= C.near),
      ids = [...new Set(group.map((h) => h.id))];
    if (ids.length < C.need) return;
    this.combos = this.combos.filter((c) => c.t > now - C.rest * 1000);
    if (this.combos.some((c) => Math.hypot(c.x - x, c.y - y, c.z - z) < C.apart)) return;
    this.combos.push({ x, y, z, t: now });
    this.hits = this.hits.filter((h) => !group.includes(h));
    let big = { id: C.id, cell, seed: (seed ^ 0x5bd1e995) >>> 0, t: now };
    big.f = this.core.hit(cell, big.seed, C.reach, C.spread);
    this.batch.push(big);
    this.recent.push(big);
    this.broadcast({ t: "combo", cell, ids });
  }

  // ── 잠든 잉크 웅덩이(PRD 10장): 공격하지 않는다. 3번 맞으면 터지며 방울 2개, 45초 뒤 다시 차오른다 ──
  poke(i, seat) {
    let p = this.puddles[i];
    p.hp--;
    if (p.hp === 0) {
      p.wait = PUDDLE_BACK;
      // 웅덩이 양옆에 방울 둘(웅덩이 번호로 칸이 정해진다)
      this.bonusDrops(i, [p.x, p.z]);
    }
    this.broadcast({ t: "puddle", i, hp: p.hp, by: seat.id });
  }
  // 색을 되찾은 정령이 둘레에 방울 셋을 뿌린다(정령마다 한 장에 한 번)
  spiritGift(index) {
    let k = this.spirits.findIndex((s) => s.thing === index && !s.given);
    if (k < 0) return;
    let s = this.spirits[k],
      free = (x, z) => this.map.inside(x, z) && this.obstacles.every(([ox, oz, r]) => Math.hypot(x - ox, z - oz) > r + 0.5);
    s.given = true;
    P.spiritDrops([s.x, s.z, s.r], free).forEach(([x, z], j) => Object.assign(this.drops[MAX_DROPS + P.BONUS + k * P.SPIRIT.drops + j], { x, z, on: true, wait: 0 }));
    this.dropsDirty = true;
  }
  // 웅덩이·몬스터 번호 i의 방울 두 칸을 그 자리 양옆에(지도 안으로)
  bonusDrops(i, at) {
    P.puddleDrops(at).forEach(([x, z], k) => {
      if (!this.map.inside(x, z)) [x, z] = at;
      Object.assign(this.drops[MAX_DROPS + i * 2 + k], { x, z, on: true });
    });
    this.dropsDirty = true;
  }

  // ── 잉크 몬스터(2장, PRD 7-5): 3번 맞히면 정화되어 방울 2개 ──
  hitMob(i, seat) {
    let r = this.mobs.hit(i);
    if (!r) return;
    if (r.hp <= 0) this.bonusDrops(i, [r.x, r.z]);
    this.broadcast({ t: "mob", i, hp: r.hp, x: Math.round(r.x * 100) / 100, z: Math.round(r.z * 100) / 100, by: seat.id });
  }
  updateMobs(dt) {
    let r = this.mobs.update(dt, this.online().length, this.phase === "play"),
      now = Date.now();
    for (let d of r.drains) this.recordDrain(d, now);
    if (r.holes) this.broadcast({ t: "holes", open: this.mobs.open });
  }
  recordDrain({ cell, seed, near }, now) {
    this.batch.push({ id: MOB.id, cell, seed, t: now });
    // 끝 상태로 마친 발은 스냅숏 값에 들어 있다. 최근 발로 다시 보내면 빼앗긴 색이 되살아난다.
    if (near) this.recent = this.recent.filter((e) => !e.f || !e.f.cells.some((c) => near.has(c)));
  }
  updatePuddles(dt) {
    this.puddles.forEach((p, i) => {
      if (p.hp > 0 || (p.wait -= dt) > 0) return;
      p.hp = PUDDLE_HP;
      this.broadcast({ t: "puddle", i, hp: p.hp });
    });
  }

  updateSeals() {
    for (let i of this.map.wakeSeals(this.core.things, this.seals)) this.broadcast({ t: "seal", i });
    if (this.seals.every(Boolean)) this.startCut("bossIntro");
  }

  // ── 물감 방울(PRD 7-4): 인원 × 1.5개, 주운 자리는 6초 뒤 다른 곳에 ──
  place(d) {
    for (let tries = 0; tries < 50; tries++) {
      [d.x, d.z] = this.map.spot();
      if (this.obstacles.every(([ox, oz, r]) => Math.hypot(d.x - ox, d.z - oz) > r + 0.6)) break;
    }
    d.on = true;
    d.wait = 0;
    this.dropsDirty = true;
  }
  dropList = () => this.drops.map((d) => (d.on ? [Math.round(d.x * 100) / 100, Math.round(d.z * 100) / 100] : 0));
  updateDrops(dt) {
    let want = Math.min(MAX_DROPS, Math.max(MIN_DROPS, Math.ceil(this.online().length * (this.map.DROP_RATE ?? 1.5))));
    this.drops.forEach((d, i) => {
      if (d.bonus) return;
      if (i >= want) {
        if (d.on || d.wait) (d.on = false), (d.wait = 0), (this.dropsDirty = true);
        return;
      }
      if (!d.on && (d.wait -= dt) <= 0) this.place(d);
    });
    if (this.phase !== "play" && this.phase !== "boss") return;
    let now = Date.now();
    for (let s of this.online()) {
      for (let d of this.drops)
        if (d.on && s.ammo < L.carry && Math.hypot(d.x - s.x, d.z - s.z) < 1.4) {
          let before = s.ammo;
          s.ammo = Math.min(L.carry, s.ammo + L.pick);
          d.on = false;
          d.wait = d.bonus ? 0 : RESPAWN;
          this.dropsDirty = true;
          this.send(s.ws, { t: "ammo", n: s.ammo, gained: s.ammo - before, lastNo: s.lastNo, at: [d.x, d.z] });
        }
      if (this.springReady && !this.paused && s.ammo < L.carry) {
        let i = this.map.springAt(s.x, s.z, this.springReady, now);
        if (i >= 0) {
          let gained = L.carry - s.ammo;
          s.ammo = L.carry;
          this.springReady[i] = now + this.map.SPRING_REST;
          this.broadcast({ t: "spring", i, at: this.springReady[i] });
          this.send(s.ws, { t: "ammo", n: s.ammo, gained, lastNo: s.lastNo, at: this.map.SPRINGS[i] });
        }
      }
      // 교착 방지: 3 아래로 10초 넘으면 요정이 6을 나눠 준다
      const magic = this.phase === "boss" && this.boss.stage === 3;
      s.starve = s.ammo < 3 && !this.paused && !magic ? s.starve + dt : 0;
      if (s.starve > STARVE) {
        s.starve = 0;
        s.ammo += 6;
        this.send(s.ws, { t: "ammo", n: s.ammo, gained: 6, lastNo: s.lastNo, gift: true });
      }
    }
  }

  // 서버 틱(초당 20번). 위치·칠하기 묶음은 두 틱(100ms)마다.
  tick(dt) {
    let t0 = performance.now(),
      core = this.core;
    core.step(dt, 4);
    let events = this.n === 4 ? [] : core.judge();
    if (this.phase === "play" && !this.paused) events.push(...this.flow.update(dt));
    this.judged(events);
    if (this.seals && this.phase === "play" && !this.paused) this.updateSeals();
    const people = this.online(), now = Date.now();
    if (this.phase === "boss") {
      for (const s of this.seats) if (s.frozenUntil && now >= s.frozenUntil) this.releaseIce(s, now, "timeout");
      if (!this.paused && people.length) this.updateBoss(dt, people, now);
    }
    if (this.mobs && (this.phase === "play" || this.boss?.stage === 3 && this.phase === "boss") &&
        !this.paused && people.length) this.updateMobs(dt);
    this.updateDrops(dt);
    this.updatePuddles(dt);
    this.updateCut();
    if (this.phase === "festival" && this.festivalEnd && now >= this.festivalEnd) this.startEnding();
    if (this.dropsDirty) {
      this.dropsDirty = false;
      this.broadcast({ t: "drops", list: this.dropList() });
    }
    if (++this.ticks % 2 === 0) {
      let on = this.online();
      if (on.length) this.broadcast(P.encodePlayers(on));
      this.flush();
      if (this.bossDirty) this.sendBoss();
      let cut = Date.now() - 2000;
      while (this.recent.length && this.recent[0].t < cut) this.recent.shift();
    }
    // 몬스터 자리(초당 5번). 다 사라지면 빈 목록을 한 번 보낸다.
    if (this.mobs && this.ticks % 4 === 0) {
      let list = this.mobList();
      if (list.length || this.mobsShown) this.broadcast({ t: "mobs", l: list });
      this.mobsShown = list.length > 0;
    }
    if (this.ticks % 10 === 0) this.sendTeacher(); // 선생님 화면은 바뀐 것이 있을 때 초당 2번까지
    let ms = performance.now() - t0;
    this.stats.tickMs += ms;
    this.stats.tickMax = Math.max(this.stats.tickMax, ms);
    this.stats.n++;
  }

  // 쌓인 칠하기·빼앗기 사건을 지금 보낸다
  flush() {
    if (!this.batch.length) return;
    this.broadcast(P.encodePaint(Date.now(), this.batch));
    this.batch = [];
  }
  // 판정·흐름 사건을 모두에게. 흐름 사건(guide, finale, auto, clear)은 그대로 보낸다.
  // 먼저 쌓인 칠하기 묶음을 보낸다: 학생 화면이 완성(채움)과 빼앗기를 서버와 같은 차례로 적용해야 같은 그림이 된다.
  judged(events) {
    if (events.length) this.flush();
    for (let e of events) {
      if (e.t) {
        this.broadcast(e);
        if (e.t === "clear") this.startCut(`ch${this.n}end`);
      } else {
        this.broadcast(e.type === "backdrop" ? { t: "backdrop", tier: e.tier } : { t: "thing", i: e.thing.index, done: e.type === "done" });
        if (e.type === "done") this.spiritGift(e.thing.index);
      }
      this.teacherDirty = true;
    }
  }

  // 장 전환 컷신(설계 6-2): 모든 화면이 같은 서버 시각에 시작한다(0.5초 뒤). 끝나면 next.
  setPhase(p) {
    this.phase = p;
    this.broadcast({ t: "phase", phase: p });
    this.teacherDirty = true;
  }
  // 엔딩(PRD 16장): 단체사진 자리를 정하고 모두에게 같은 시각의 엔딩 컷신을 보낸다(welcome 하나로 자리·시각·phase를 함께)
  startEnding() {
    this.festivalEnd = null;
    this.phase = "ending";
    this.cut = { id: "ending", at: Date.now() + 500 };
    this.seatPhoto(false);
    for (const s of this.online()) this.send(s.ws, this.welcome(s));
    this.welcomeWatcher();
    this.sendTeacher(true);
  }
  // 들어온 학생마다 명단 순서로 반원 3줄 자리(ceremony.js photoSeat). tell이면 바뀐 자리를 알린다(fix).
  seatPhoto(tell) {
    const list = this.seats.filter((s) => s.token);
    list.forEach((s, i) => {
      Object.assign(s, photoSeat(i, list.length));
      if (tell && s.ws) this.send(s.ws, { t: "fix", x: s.x, z: s.z, yaw: s.yaw });
    });
  }
  // 학급명(PRD 19장): 선생님이 바꾸면 모두에게(표지 「이야기를 완성한 사람들」). 글자 검사는 index.mjs clean.
  setCls(cls) {
    this.cls = cls;
    this.broadcast({ t: "cls", cls });
    this.sendTeacher(true);
  }
  startCut(id) {
    if (this.phase !== "play" && this.phase !== "boss") return;
    this.cut = { id, at: Date.now() + 500 };
    this.mobs?.clear(); // 몬스터는 마무리 번짐에 씻겨 사라진다
    if (this.phase === "boss") for (const s of this.seats) if (s.frozenUntil) this.releaseIce(s, Date.now(), "cut");
    this.setPhase("cut");
    this.broadcast({ t: "cutscene", ...this.cut });
    if (this.teacher) this.sendTeacher(true);
  }
  updateCut() {
    if (this.phase === "lighting" && this.countAt !== null && !this.cut) {
      const at = this.countAt + COUNT_MS;
      if (Date.now() >= at) {
        this.cut = { id: "lightUp", at };
        this.broadcast({ t: "cutscene", ...this.cut });
        this.sendTeacher(true);
      }
    }
    if (!this.cut || this.phase === "next") return;
    const elapsed = Date.now() - this.cut.at;
    if (elapsed >= PALACE_WAVE_MS) this.paintPalace();
    if (elapsed > CUTS[this.cut.id].dur * 1000) this.afterCut();
  }
  paintPalace() {
    if (this.cut.id !== "ch3end" || this.cut.painted) return;
    this.cut.painted = true;
    this.judged(this.flow.fillRest());
  }

  // 선생님 연결은 닫지 않는다(만들기 화면으로 돌아가 같은 연결로 새 방을 연다)
  close() {
    if (this.closed) return;
    this.closed = true;
    this.broadcast({ t: "closed" });
    if (this.teacher) this.send(this.teacher, { t: "closed" });
    clearTimeout(this.emptyTimer);
    this.emptyTimer = null;
    for (let s of this.seats) s.ws?.close();
    this.watcher?.ws.close();
    this.watcher = null;
    this.teacher = null;
  }
}
