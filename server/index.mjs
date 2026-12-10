// 게임 서버(시스템 설계 9장): npm run server  (PORT 기본 5179). 힙 상한 128MB: 방 6개 × 30명에서 살아 있는 힙은 30~45MB, 상한이 없으면 GC가 늦어 힙이 110MB, 전체가 240MB까지 부푼다(공유 Lightsail 2GB)
// - 개발: Vite(5178)가 화면을 주고, 브라우저는 ws://<호스트>:5179/ws로 붙는다.
// - 배포: dist/(vite build 결과)를 같은 포트에서 주고 /ws로 붙는다.
// 개인정보(설계 10장): 명단은 메모리에만 둔다. 로그에는 방 코드와 숫자만 남기고 이름은 남기지 않는다.
import http from "node:http";
import { readFileSync, existsSync, statSync, createReadStream } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { scryptSync, timingSafeEqual, randomInt, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { WebSocketServer } from "ws";
import { parseBake } from "../paintcore.js";
import * as P from "../protocol.js";
import { Room } from "./room.mjs";
import { CAP, seats } from "./capacity.mjs";

const PORT = +(process.env.PORT || 5179),
  ROOT = fileURLToPath(new URL("..", import.meta.url)),
  DIST = join(ROOT, "dist"),
  L = P.LIMITS;

// ── 구운 격자: 서버와 브라우저가 같은 파일. 장마다 하나(없는 장은 그 앞 장에서 끝난다) ──
const bakes = {};
for (let n = 1; existsSync(join(ROOT, `public/chapters/ch${n}.bake.bin`)); n++) {
  let raw = readFileSync(join(ROOT, `public/chapters/ch${n}.bake.bin`));
  bakes[n] = parseBake(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
}

// ── 교사 비밀번호(설계 10장): server/secret.json(소스에 넣지 않음)에 scrypt 해시. node server/setpass.mjs 로 만든다.
// 파일이 없으면 개발용으로만 "dev"를 받고, 배포(NODE_ENV=production)에서는 방을 만들 수 없다.
const secretFile = process.env.SECRET_FILE || join(ROOT, "server/secret.json"), // 배포는 컨테이너 밖 파일(SECRET_FILE)
  secret = existsSync(secretFile) ? JSON.parse(readFileSync(secretFile, "utf8")) : null;
if (!secret) console.warn(process.env.NODE_ENV === "production" ? "secret.json이 없어 방을 만들 수 없습니다." : "secret.json이 없어 개발용 교사 비밀번호 dev를 씁니다.");
function passOk(pass) {
  if (typeof pass !== "string" || pass.length > 100) return false;
  if (benchPass && pass === benchPass) return true;
  if (!secret) return process.env.NODE_ENV !== "production" && pass === "dev";
  let a = scryptSync(pass, Buffer.from(secret.salt, "hex"), 32),
    b = Buffer.from(secret.hash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
// ── 30명 성능 시험(BENCH=1일 때만, M8): play.html?bench 가 {t:"bench"}를 보내면 봇 29명 방(tools/bots.mjs)을 열고 번호를 알려 준다.
// 한 번에 하나, 20분이면 끈다. 봇은 이 서버에 127.0.0.1로 붙고, 서버가 정한 일회용 비밀번호로 방을 만든다.
const benchPass = process.env.BENCH === "1" ? randomBytes(16).toString("hex") : null;
let bench = null;
function startBench(send) {
  const child = spawn(process.execPath, ["--max-old-space-size=96", join(ROOT, "tools/bots.mjs"), "--per", "29", "--spare", "1", "--human", "--to", "3", "--lap", process.env.BENCH_LAP || "180", "--url", `ws://127.0.0.1:${PORT}/ws`, "--pass", benchPass], { stdio: ["ignore", "ignore", "pipe"] });
  const stop = setTimeout(() => child.kill(), 20 * 60000);
  let told = false, buf = "";
  child.stderr.on("data", (d) => {
    process.stderr.write(d);
    if (told) return;
    const m = /방 (\d{4})/.exec((buf += d));
    if (m) (told = true), send({ t: "benchRoom", code: m[1] });
  });
  child.on("exit", (c) => {
    clearTimeout(stop);
    bench = null;
    if (!told) send({ t: "error", why: "nobench" });
    console.log(`성능 시험 봇 끝남 (${c})`);
  });
  console.log("성능 시험 봇 시작");
  return child;
}
// 잇달아 5번 틀리면 그 주소는 1분 기다린다.
const fails = new Map();
const waitFor = (ip) => {
  let f = fails.get(ip);
  return f && f.count >= 5 && Date.now() < f.until ? Math.ceil((f.until - Date.now()) / 1000) : 0;
};
// 없는 방 번호: 한 주소에서 1분에 60번까지(한 반이 같은 학교 주소로 나오므로 넉넉히). 번호를 훑어 명단을 모으는 것을 막는다.
const misses = new Map();
const missed = (ip) => {
  let m = misses.get(ip);
  if (!m || Date.now() > m.until) misses.set(ip, (m = { count: 0, until: Date.now() + 60000 }));
  return ++m.count > 60;
};
const tooMany = (ip) => (misses.get(ip)?.count ?? 0) > 60 && Date.now() < misses.get(ip).until;
setInterval(() => {
  let now = Date.now();
  for (let [ip, f] of fails) if (now > f.until + 600000) fails.delete(ip);
  for (let [ip, m] of misses) if (now > m.until) misses.delete(ip);
}, 60000).unref();
// 프록시(같은 기계의 Caddy) 뒤에서는 모든 연결이 127.0.0.1이므로 프록시가 붙인 주소를 쓴다.
const clientIp = (req) => {
  let ip = req.socket.remoteAddress ?? "";
  if (/^(::1|127\.|::ffff:127\.)/.test(ip)) ip = String(req.headers["x-forwarded-for"] ?? ip).split(",").pop().trim();
  return ip;
};

// ── 방 목록 ──
const rooms = new Map();

// ── 서버 여유(server/capacity.mjs): 같은 서버의 캠프젤리가 세 게임의 부하를 한 장부로 센다 ──
// PEER_STATUS_URL = 캠프젤리 /healthz. 없거나 못 읽으면 이 게임 한도만 지킨다. 젤리는 이 서버의 /status를 10초마다 읽는다.
const PEER_URL = process.env.PEER_STATUS_URL || "";
let peer = null,
  peerAt = -Infinity,
  peerBusy = null;
function refreshPeer(force) {
  if (peerBusy) return peerBusy;
  if (!PEER_URL || (!force && Date.now() - peerAt < 10000)) return Promise.resolve();
  peerAt = Date.now();
  return (peerBusy = fetch(PEER_URL, { signal: AbortSignal.timeout(1500) })
    .then((r) => r.json())
    .then((b) => (peer = [b?.capacity, b?.limit, b?.available].every(Number.isFinite) ? b : null))
    .catch(() => (peer = null))
    .finally(() => (peerBusy = null)));
}
// 장부를 읽은 뒤에 이어 하는 일의 예외가 서버를 내리지 않게 한다
const after = (p, f) => p.then(f).catch((e) => console.error("서버 여유 처리 오류:", e.message));
const playing = () => [...rooms.values()].reduce((n, r) => n + r.online().length, 0);
// 부하(명): 아직 모이는 대기실 방은 만든 뒤 10분 동안 정원만큼 찬 것으로 센다
const ownLoad = (now = Date.now()) =>
  [...rooms.values()].reduce((n, r) => n + (r.phase === "wait" && now - (r.openedAt ?? 0) < CAP.reserveMs ? Math.max(r.online().length, CAP.seat) : r.online().length), 0);
const status = () => ({ rooms: rooms.size, players: playing(), load: ownLoad(), ...seats(ownLoad(), L.rooms - rooms.size, peer) });
function newCode() {
  for (;;) {
    let c = String(randomInt(1000, 10000));
    if (!rooms.has(c)) return c;
  }
}
const removeRoom = (room) => {
  room.close();
  if (rooms.get(room.code) !== room) return; // 이미 지운 방(같은 번호가 새 방에 갔을 수 있다)
  rooms.delete(room.code);
  console.log(`방 ${room.code} 지움 (남은 방 ${rooms.size})`);
};
// 글자만: 줄바꿈·제어 문자를 빼고 앞뒤 공백을 지우고 길이를 자른다(화면에는 textContent로만 넣는다).
const clean = (s) =>
  (typeof s === "string" ? s : "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, L.name);

// 학생 닉네임: 한글·영문·숫자·띄어쓰기만 8자까지(이모지·기호를 막는다). 이상한 이름은 선생님이 대기방에서 내보낸다.
const nick = (s) => clean(s).replace(/[^가-힣ㄱ-ㅎㅏ-ㅣa-zA-Z0-9 ]/g, "").replace(/\s+/g, " ").trim().slice(0, 8);

// ── 연결 ──
function onConnection(ws, req) {
  const ip = clientIp(req),
    me = { room: null, seat: null, teacher: false, watch: false, count: 0, second: 0 };
  ws.binaryType = "arraybuffer";
  ws.on("message", (data, isBinary) => {
    // 빈도 상한: 초당 60개 넘게 보내면 그 초의 나머지는 버린다(위치 10 + 발사 5 + 여유)
    let sec = Math.floor(Date.now() / 1000);
    if (sec !== me.second) (me.second = sec), (me.count = 0);
    if (++me.count > 60) return;
    let room = me.room;
    if (room) room.stats.in += data.byteLength ?? data.length;
    if (isBinary) {
      if (me.seat && room && new Uint8Array(data)[0] === P.MOVE) room.move(me.seat, P.decodeMove(data));
      return;
    }
    let m;
    try {
      m = JSON.parse(data.toString());
    } catch {
      return;
    }
    if (!m || typeof m !== "object") return;
    try {
      handle(m);
    } catch (e) {
      console.error("메시지 처리 오류:", e?.message); // 한 연결의 이상한 메시지로 서버 전체가 죽지 않게
    }
  });
  ws.isAlive = true;
  ws.on("pong", () => (ws.isAlive = true));
  ws.on("close", () => me.room?.detach(ws));
  ws.on("error", () => {});
  const send = (o) => ws.readyState === 1 && ws.send(JSON.stringify(o));
  // 다른 방·자리로 옮기기 전에 지금 방에서 뗀다(소켓 하나가 방 하나, 자리 하나만 잡는다)
  const leave = () => {
    me.room?.detach(ws);
    Object.assign(me, { room: null, seat: null, teacher: false, watch: false });
  };

  function handle(m) {
    if (me.watch && m.t !== "ping" && m.t !== "watch" && m.t !== "resync") return;
    switch (m.t) {
      case "ping":
        return send({ t: "pong", c: m.c, s: Date.now() });
      // 시작 메뉴: 서버 여유. 선생님이 지금 방을 만들지 정할 때 본다
      case "load":
        return after(refreshPeer(), () => send({ t: "load", ...status() }));
      // 선생님: 방 만들기
      case "create": {
        let wait = waitFor(ip);
        if (wait) return send({ t: "error", why: "wait", secs: wait });
        if (!passOk(m.pass)) {
          let f = fails.get(ip) ?? { count: 0, until: 0 };
          f.count++;
          if (f.count >= 5) f.until = Date.now() + 60000;
          fails.set(ip, f);
          return send({ t: "error", why: "pass", secs: waitFor(ip) });
        }
        fails.delete(ip);
        // 새 방이 정원까지 차도 서버 허가선을 넘지 않을 때만 연다(캠프젤리 장부를 방금 값으로 다시 읽는다). 이미 열린 방의 입장은 막지 않는다
        return after(refreshPeer(true), () => {
          if (me.teacher || ws.readyState !== 1) return; // 이미 방을 연 연결(만들기를 두 번 누름), 그새 끊긴 연결
          if (status().state === "full") return send({ t: "error", why: "rooms" });
          leave();
          let room = new Room({ code: newCode(), cls: clean(m.cls) || "우리 반", bakes, onEmpty: removeRoom });
          room.openedAt = Date.now();
          rooms.set(room.code, room);
          console.log(`방 ${room.code} 열림 (방 ${rooms.size}개)`);
          me.room = room;
          me.teacher = true;
          room.attachTeacher(ws);
        });
      }
      case "bench":
        if (!benchPass) return send({ t: "error", why: "nobench" });
        if (bench || rooms.size) return send({ t: "error", why: "busy" }); // 수업 방이 열려 있으면 하지 않는다(봇이 서버 CPU·메모리를 나눠 쓴다)
        bench = startBench(send);
        return;
      // 선생님: 다시 붙기(탭을 닫았다 열어도 방은 그대로)
      case "teacher": {
        let room = typeof m.code === "string" && rooms.get(m.code);
        if (!room || m.token !== room.teacherToken) return send({ t: "error", why: "nocode" });
        leave();
        me.room = room;
        me.teacher = true;
        return room.attachTeacher(ws);
      }
      case "watch": {
        let room = typeof m.code === "string" && rooms.get(m.code);
        if (!room || m.token !== room.teacherToken) return send({ t: "error", why: "nocode" });
        leave();
        me.room = room;
        me.watch = true;
        return room.attachWatcher(ws);
      }
      case "lock":
      case "start":
      case "fill":
      case "next":
      case "skip":
      case "help":
      case "pause":
      case "stats":
      case "countdown":
      case "festivalTime":
      case "ending":
        return me.teacher && me.room?.teacherMessage(m);
      case "try": // 선생님 시험 모드(혼자 해 보기)
        return me.teacher && me.room && send({ t: "try", code: me.room.code, token: me.room.trySeat() });
      case "kick":
        return me.teacher && me.room?.kick(m.i);
      case "cls":
        return me.teacher && me.room?.setCls(clean(m.v) || "우리 반");
      case "close":
        if (!me.teacher || !me.room) return;
        removeRoom(me.room);
        return leave();
      // 학생: 방 코드(+ 재접속 토큰)
      case "join": {
        if (me.seat || me.teacher) return; // 자리를 잡은 연결은 다른 자리를 더 잡지 못한다
        if (tooMany(ip)) return send({ t: "error", why: "wait" });
        let room = typeof m.code === "string" && rooms.get(m.code);
        if (!room) return missed(ip), send({ t: "error", why: "nocode" });
        if (me.room !== room) leave();
        me.room = room;
        me.seat = room.join(ws, typeof m.token === "string" ? m.token : null);
        return;
      }
      case "pick":
        if (!me.room || me.seat || me.teacher) return;
        {
          const name = nick(m.name);
          if (!name) return send({ t: "error", why: "name" });
          me.seat = me.room.pick(ws, name, m.look) || null;
        }
        return;
      case "shot":
        return me.seat && me.room.shot(me.seat, m.no, m.cell, m.mob, m.orb, m.rescue);
      case "snow":
        return me.seat && me.room.snow(me.seat, m.no, m.ray);
      case "resync":
        if (me.seat) return me.room.sendSnapshot(me.seat, true);
        if (me.room?.watcher?.ws === ws) return me.room.sendSnapshot(me.room.watcher, true);
    }
  }
}

// ── 정적 파일(배포 때 dist/) ──
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".bin": "application/octet-stream", ".glb": "model/gltf-binary", ".woff2": "font/woff2", ".mp3": "audio/mpeg" };
const server = http.createServer((req, res) => {
  let path;
  try {
    path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  } catch {
    res.writeHead(400);
    return res.end();
  }
  if (path === "/health") return res.end("ok");
  // 캠프젤리 서버가 읽는 이 게임의 부하(명). 이름·방 번호는 없다. 여기서 젤리를 읽으면 서로 기다리게 되므로 읽지 않는다
  if (path === "/status") return res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify({ ok: true, rooms: rooms.size, players: playing(), load: ownLoad() }));
  // 맨 앞 주소는 시작 메뉴(teacher.html). 예전 연구 화면은 /plaza.html
  let file = normalize(join(DIST, path === "/" ? "teacher.html" : path));
  let stat = file.startsWith(DIST + sep) && existsSync(file) ? statSync(file) : null;
  if (!stat?.isFile()) {
    res.writeHead(404);
    return res.end();
  }
  // 캐시: 이름에 해시가 든 묶음(js·css)은 바뀌지 않으니 오래 둔다. 나머지(html, 집 모델, 구운 격자, 그림)는
  // 받을 때마다 꼬리표(크기-고친 시각)만 물어보고 같으면 다시 보내지 않는다. 30명이 장마다 같은 파일을 통째로 다시 받지 않게.
  const etag = `"${stat.size.toString(36)}-${Math.round(stat.mtimeMs).toString(36)}"`,
    head = {
      "content-type": TYPES[extname(file)] ?? "application/octet-stream",
      "cache-control": /-[\w-]{8}\.(js|css)$/.test(file) ? "public, max-age=31536000, immutable" : "no-cache",
      etag,
    };
  if (req.headers["if-none-match"] === etag) {
    res.writeHead(304, head);
    return res.end();
  }
  res.writeHead(200, { ...head, "content-length": stat.size });
  createReadStream(file)
    .on("error", () => res.destroy())
    .pipe(res);
});
const wss = new WebSocketServer({ server, path: "/ws", maxPayload: 16 * 1024 }).on("connection", onConnection);
// 반쯤 끊긴 연결(와이파이가 말없이 끊김)은 20초 안에 끊어 「연결 끊김」으로 보이게 한다.
setInterval(() => {
  for (let ws of wss.clients) {
    if (!ws.isAlive) ws.terminate();
    else (ws.isAlive = false), ws.ping();
  }
}, 20000).unref();

// ── 틱과 기록 ──
let last = performance.now();
setInterval(() => {
  let now = performance.now(),
    dt = Math.min(0.2, (now - last) / 1000);
  last = now;
  // 한 방의 예외가 다른 방(최대 6개)을 끊지 않게 방마다 감싼다
  for (let r of rooms.values())
    try {
      r.tick(dt);
    } catch (e) {
      console.error(`방 ${r.code} 틱 오류:`, e.message);
    }
}, 50);
let cpu0 = process.cpuUsage();
setInterval(() => {
  let cpu = process.cpuUsage(cpu0); // 지난 10초 동안 쓴 CPU(코어 하나 = 100%)
  cpu0 = process.cpuUsage();
  if (!rooms.size) return;
  let mem = process.memoryUsage();
  for (let r of rooms.values()) {
    let s = r.stats;
    console.log(`방 ${r.code}: 접속 ${r.online().length}, 받음 ${(s.in / 10240).toFixed(1)}KB/s, 보냄 ${(s.out / 10240).toFixed(1)}KB/s, 틱 평균 ${(s.tickMs / Math.max(1, s.n)).toFixed(2)}ms 최대 ${s.tickMax.toFixed(1)}ms`);
    Object.assign(s, { in: 0, out: 0, tickMs: 0, tickMax: 0, n: 0 });
  }
  console.log(`메모리 ${(mem.rss / 1048576).toFixed(0)}MB (힙 ${(mem.heapUsed / 1048576).toFixed(0)}MB), 방 ${rooms.size}개, 접속 ${[...rooms.values()].reduce((n, r) => n + r.online().length, 0)}명, CPU ${((cpu.user + cpu.system) / 1e5).toFixed(0)}%`);
}, 10000);

server.listen(PORT, process.env.HOST || "0.0.0.0", () => console.log(`서버: http://localhost:${PORT}  (웹소켓 /ws)`));
