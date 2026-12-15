// 트레일러 촬영: 게임 화면을 프레임으로 받아 trailer/clips/<이름>.mp4 (30fps)로 저장한다.
//   node tools/trailer-shoot.mjs prologue | class | boss | lighting
// 개발 서버(5178)가 켜져 있어야 한다. 방 장면은 방 서버(5179)를 이 스크립트가 켜고, 끝나면 자기가 켠 것만 끈다.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import net from "node:net";
import WebSocket from "ws";

const root = join(dirname(fileURLToPath(import.meta.url)), ".."),
  clips = join(root, "trailer", "clips"),
  BASE = "http://localhost:5178",
  FPS = 30,
  [W, H] = [1920, 1080],
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  // 게임 글자는 모두 숨긴다(자막과 안내는 편집 때 얹는다)
  HIDE = "#cutSub,.skipCut,#hud,#progressStrip,#spiritBubbles,#touchUi,#watchHelp,#watchStatus,.watchChip,.netState,.fullChip{display:none!important}";

const browser = await chromium.launch({ channel: "msedge", headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--autoplay-policy=no-user-gesture-required"] });
const kids = [];

async function open(path, storage) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  if (storage) await ctx.addInitScript((s) => Object.entries(s).forEach(([k, v]) => localStorage.setItem(k, v)), storage);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error("쪽 오류:", e.message));
  await page.goto(BASE + path);
  await page.addStyleTag({ content: HIDE });
  return page;
}

// 화면 받기: 프레임이 온 시각대로 30fps 칸을 채워(빈 칸은 앞 프레임을 되풀이) ffmpeg에 넘긴다
async function record(page, name) {
  const cdp = await page.context().newCDPSession(page),
    ff = spawn("ffmpeg", ["-y", "-v", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-crf", "15", "-preset", "fast", "-pix_fmt", "yuv420p", "-r", String(FPS), join(clips, name + ".mp4")], { stdio: ["pipe", "inherit", "inherit"] });
  let t0 = null,
    written = 0,
    got = 0,
    lastBuf = null,
    marks = {};
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    let buf = Buffer.from(data, "base64");
    t0 ??= metadata.timestamp;
    let idx = Math.round((metadata.timestamp - t0) * FPS);
    while (lastBuf && written < idx) ff.stdin.write(lastBuf), written++; // 늦게 온 만큼 앞 프레임으로 채운다
    if (written <= idx) ff.stdin.write(buf), written++;
    lastBuf = buf;
    got++;
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 93, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  return {
    time: () => written / FPS,
    mark: (k, v = null) => (marks[k] = { clip: +(written / FPS).toFixed(2), v }),
    async stop() {
      await cdp.send("Page.stopScreencast");
      await sleep(200);
      ff.stdin.end();
      await new Promise((r) => ff.on("close", r));
      writeFileSync(join(clips, name + ".json"), JSON.stringify({ secs: written / FPS, frames: got, fps: +(got / (written / FPS)).toFixed(1), marks }, null, 1));
      console.log(`${name}: ${(written / FPS).toFixed(1)}초, 받은 프레임 ${got}장(${(got / (written / FPS)).toFixed(1)}fps)`);
    },
  };
}

// ── 방 장면 도우미 ──
const portBusy = (port) => new Promise((r) => { let s = net.connect(port, "127.0.0.1"); s.on("connect", () => (s.destroy(), r(true))); s.on("error", () => r(false)); });
async function room(bots) {
  if (await portBusy(5179)) throw new Error("5179를 다른 프로그램이 쓰고 있어요. 방 서버를 따로 켜지 않고 멈춥니다.");
  const server = spawn("node", ["server/index.mjs"], { cwd: root, stdio: "ignore" });
  kids.push(server);
  for (let i = 0; i < 40 && !(await portBusy(5179)); i++) await sleep(250);
  const ws = new WebSocket("ws://127.0.0.1:5179/ws"),
    waits = [];
  let last = {};
  ws.on("message", (d, bin) => {
    if (bin) return;
    let m = JSON.parse(d);
    last[m.t] = m;
    waits.filter((w) => w.ok(m)).forEach((w) => (waits.splice(waits.indexOf(w), 1), w.done(m)));
  });
  const until = (ok, ms = 60000) => new Promise((done, fail) => { waits.push({ ok, done }); setTimeout(() => fail(new Error("기다리다 시간이 넘었어요")), ms); });
  await new Promise((r) => ws.on("open", r));
  let made = until((m) => m.t === "room");
  ws.send(JSON.stringify({ t: "create", pass: "dev", cls: "별빛 반", names: Array.from({ length: bots }, (_, i) => `친구${i + 1}`) }));
  const { code, token } = await made;
  const bot = spawn("node", ["tools/bots.mjs", "--join", code, "--per", String(bots), "--secs", "900", "--to", "4", "--stay"], { cwd: root, stdio: "ignore" });
  kids.push(bot);
  // 선생님 화면에 오는 방 상태가 조건에 맞을 때까지 기다린다
  const state = async (ok, ms = 120000) => {
    for (let end = Date.now() + ms; Date.now() < end; await sleep(150)) if (last.room && ok(last.room)) return last.room;
    throw new Error("방 상태를 기다리다 시간이 넘었어요: " + JSON.stringify({ phase: last.room?.phase, chapter: last.room?.chapter }));
  };
  return { code, token, state, last: () => last, until, say: (t, more = {}) => ws.send(JSON.stringify({ t, ...more })), close: () => ws.close() };
}
const watcher = (r, q = "") => open("/stage.html?watch=room" + q, { "iceman.teacher": JSON.stringify({ code: r.code, token: r.token }) });
const ready = (page, what = "lab?.paint") => page.waitForFunction(`!!window.${what}`, null, { timeout: 60000 });
// 친구들이 모인 곳(가운데)을 기준으로 카메라 길을 잡는다. pos·look은 가운데에서 잰 거리(높이는 그대로)
const around = (page, keys) =>
  page.evaluate((keys) => {
    let p = [...lab.room.peers.values()].filter((o) => o.mesh.visible).map((o) => o.mesh.position),
      n = p.length || 1,
      cx = p.reduce((a, v) => a + v.x, 0) / n,
      cz = p.reduce((a, v) => a + v.z, 0) / n;
    lab.cam.ui(false);
    lab.cam.fly(keys.map((k) => ({ at: k.at, pos: [cx + k.pos[0], k.pos[1], cz + k.pos[2]], look: [cx + k.look[0], k.look[1], cz + k.look[2]] })));
    return [+cx.toFixed(1), +cz.toFixed(1), p.length];
  }, keys);
const cutIs = (page, id, ms = 120000) => page.waitForFunction((id) => (window.lab?.cut?.id() ?? null) === id, id, { timeout: ms, polling: 100 });
const peers = (page, n) => page.waitForFunction((n) => (window.lab?.room?.peers?.size ?? 0) >= n && !!lab.paint && !lab.cut.id(), n, { timeout: 90000, polling: 200 });

const SHOTS = {
  // 프롤로그 전체(책 → 왕국 → 그림자 → 회색 숲의 눈사람 → 첫 물감). 컷 1~5 앞부분의 재료
  async prologue() {
    const page = await open("/stage.html");
    await ready(page, "lab?.cut");
    await page.waitForFunction("lab.cut.time() !== null", null, { timeout: 60000 });
    const rec = await record(page, "prologue");
    rec.mark("cut", await page.evaluate("lab.cut.time()"));
    await page.waitForFunction("lab.cut.time() === null || lab.cut.time() > 64.6", null, { timeout: 90000 });
    await rec.stop();
  },
  // 방 하나에서 차례로: 함께 칠하기(1장) → 1장 끝 컷신 → 마을(2장) → 2장 끝 컷신 → 왕궁·보스(3장) → 점등식
  async story() {
    const N = 28,
      r = await room(N),
      page = await watcher(r);
    console.log("방", r.code);
    await r.state((m) => m.online.filter(Boolean).length >= N);
    await ready(page, "lab?.cut");
    r.say("start");
    await cutIs(page, "prologue");
    r.say("skip");
    // 1장: 위에서 내려오며 친구들이 색을 칠하는 모습
    await peers(page, N - 4);
    let rec = await record(page, "class");
    console.log("1장 가운데", await around(page, [
      { at: 0, pos: [3, 30, 34], look: [0, 0, 0] },
      { at: 7, pos: [7, 6.5, 15], look: [0, 1.2, 0] },
      { at: 12, pos: [-2, 4.2, 12], look: [-1, 1.4, 0] },
      { at: 22, pos: [-12, 5.5, 9], look: [0, 1.5, -2] },
    ]));
    await sleep(22500);
    await rec.stop();
    rec = await record(page, "ch1end");
    r.say("fill");
    await cutIs(page, "ch1end");
    rec.mark("cut", await page.evaluate("lab.cut.time()"));
    await page.waitForFunction("lab.cut.time() === null || lab.cut.time() > 30", null, { timeout: 60000 });
    await rec.stop();
    r.say("skip");
    // 2장: 마을
    await r.state((m) => m.chapter === 2 && m.phase === "play");
    await peers(page, N - 4);
    await sleep(6000); // 조금 칠해진 뒤부터
    rec = await record(page, "village");
    console.log("2장 가운데", await around(page, [
      { at: 0, pos: [10, 16, 26], look: [0, 2, 0] },
      { at: 8, pos: [-6, 6, 15], look: [0, 2, -2] },
      { at: 16, pos: [-14, 4.5, 4], look: [0, 2, -4] },
    ]));
    await sleep(16500);
    await rec.stop();
    rec = await record(page, "ch2end");
    r.say("fill");
    await cutIs(page, "ch2end");
    rec.mark("cut", await page.evaluate("lab.cut.time()"));
    await page.waitForFunction("lab.cut.time() === null || lab.cut.time() > 30", null, { timeout: 60000 });
    await rec.stop();
    r.say("skip");
    // 3장: 왕궁을 조금 보여 주고, 봉인석을 채워 보스를 부른다
    await r.state((m) => m.chapter === 3 && m.phase === "play");
    await peers(page, N - 4);
    await sleep(5000);
    rec = await record(page, "boss");
    console.log("3장 가운데", await around(page, [
      { at: 0, pos: [8, 20, 30], look: [0, 3, 0] },
      { at: 7, pos: [-5, 8, 18], look: [0, 3, 0] },
    ]));
    await sleep(7200);
    r.say("fill");
    await cutIs(page, "bossIntro");
    rec.mark("intro");
    await r.state((m) => m.phase === "boss");
    await cutIs(page, null);
    rec.mark("fight");
    await sleep(1500);
    console.log("보스전 가운데", await around(page, [
      { at: 0, pos: [0, 16, 26], look: [0, 4, 0] },
      { at: 9, pos: [12, 5, 14], look: [0, 4.5, 0] },
      { at: 20, pos: [-10, 4, 13], look: [0, 4.5, 0] },
      { at: 32, pos: [-3, 9, 20], look: [0, 4, 0] },
    ]));
    await sleep(32500);
    await rec.stop();
    r.say("help");
    await r.state((m) => m.phase !== "boss", 400000);
    console.log("보스 뒤", r.last().room.phase);
    // 3장 끝 컷신 → 마을 귀환 컷신은 넘기고 점등식으로
    for (let i = 0; i < 40 && r.last().room.phase !== "lighting"; i++) {
      if (["cut", "return"].includes(r.last().room.phase)) r.say("skip");
      await sleep(1500);
    }
    await r.state((m) => m.phase === "lighting" && !m.cut, 60000);
    await cutIs(page, null);
    await sleep(4000);
    rec = await record(page, "lighting");
    await page.evaluate(() => {
      lab.cam.ui(false);
      lab.cam.fly([
        { at: 0, pos: [16, 12, 30], look: [0, 6, 0] },
        { at: 9, pos: [9, 7.5, 24], look: [0, 6.5, 0] },
      ]);
    });
    await sleep(3000);
    rec.mark("count");
    // 별을 올린 뒤 서버가 자동으로 카운트다운을 진행한다.
    await cutIs(page, "lightUp", 30000).catch(() => console.log("lightUp 컷신이 오지 않았어요"));
    rec.mark("lightUp");
    await page.waitForFunction("lab.cut.time() === null || lab.cut.time() > 15", null, { timeout: 40000 });
    await rec.stop();
    r.close();
  },
};

const name = process.argv[2];
try {
  if (!SHOTS[name]) throw new Error("장면 이름: " + Object.keys(SHOTS).join(", "));
  await SHOTS[name]();
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  for (let k of kids) k.kill(); // 이 스크립트가 켠 것만 끈다
  await browser.close();
}
