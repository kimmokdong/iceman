// 크롬북 성능 시험(M8): stage.html?bench&ch=1 로 열면 1~3장을 차례로 혼자 걸으며 장마다 25초씩 재고 결과 표를 띄운다.
// play.html?bench 는 서버(BENCH=1)가 연 봇 29명 방에 30번째 학생으로 들어가 프롤로그부터 3장 보스전까지 스스로 놀며 장면별로 잰다(runRoom).
// 품질은 그 기기가 스스로 고르는 대로 둔다(학생이 실제로 보는 단계). 결과는 화면의 「복사」로 가져간다.
import { ORB } from "./bossfight.js";

const WARM = 5000, SPAN = 25000;
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

// GPU 시간: 렌더 호출마다 질의를 걸어 끝난 것부터 sink(ms)로 넘긴다. 확장이 없는 기기(일부 크롬북)는 false.
function gpuTimer(R, sink) {
  const gl = R.getContext(), ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  if (!ext) return false;
  let pend = [];
  const orig = R.render.bind(R);
  R.render = (s, c) => {
    const q = gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    orig(s, c);
    gl.endQuery(ext.TIME_ELAPSED_EXT);
    pend.push(q);
  };
  (function poll() {
    pend = pend.filter((q) => {
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return true;
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) sink(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(q);
      return false;
    });
    requestAnimationFrame(poll);
  })();
  return true;
}

export async function run(lab) {
  const R = lab.renderer, gl = R.getContext();
  let gpu = [];
  const ext = gpuTimer(R, (ms) => gpu.push(ms));
  const note = banner();
  const rows = [];
  for (const ch of [1, 2, 3]) {
    note(`${ch}장 준비 중…`);
    if (ch > 1) await lab.reload(ch);
    await wait(WARM);
    const [x0, z0] = lab.pos(), tiers = new Set();
    lab.rec = [];
    gpu = [];
    const t0 = performance.now();
    for (let i = 0; performance.now() - t0 < SPAN; i++) {
      note(`${ch}장 재는 중… ${Math.ceil((SPAN - (performance.now() - t0)) / 1000)}초`);
      const a = i * 2.1;
      lab.walk(x0 + Math.cos(a) * 10, z0 + Math.sin(a) * 10);
      tiers.add(lab.quality.tier());
      await wait(3000);
    }
    const rec = lab.rec;
    lab.rec = null;
    // 셋째 프레임부터: 렌더 호출 둘(장면·후처리)이 한 프레임이라 GPU는 둘씩 더한다
    const dts = rec.map((f) => f.dt).filter((d) => d > 0),
      worst = [...dts].sort((a, b) => b - a),
      g = [];
    for (let i = 0; i + 1 < gpu.length; i += 2) g.push(gpu[i] + gpu[i + 1]);
    rows.push({
      ch,
      fps: +(1000 / mean(dts)).toFixed(1),
      low1: +(1000 / mean(worst.slice(0, Math.max(1, Math.ceil(worst.length / 100))))).toFixed(1),
      over100: dts.filter((d) => d > 100).length,
      cpuMs: +mean(rec.map((f) => f.update + f.render)).toFixed(1),
      gpuMs: g.length ? +mean(g).toFixed(1) : null,
      tiers: [...tiers].join(">"),
      buffer: `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`,
      triangles: R.info.render.triangles,
    });
  }
  note(null);
  show(rows, {
    when: new Date().toLocaleString("ko-KR"),
    ua: navigator.userAgent,
    gpu: lab.quality.gpu,
    cores: navigator.hardwareConcurrency,
    memoryGB: navigator.deviceMemory ?? null,
    screen: `${screen.width}x${screen.height}@${devicePixelRatio}`,
    timer: !!ext,
  });
}

function banner() {
  const el = document.createElement("div");
  el.style.cssText = "position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:99;background:#2d2833e6;color:#fff;font:600 18px system-ui;padding:8px 16px;border-radius:8px";
  document.body.append(el);
  return (text) => (text ? (el.textContent = "성능 시험: " + text) : el.remove());
}

const TIER = ["높음", "보통", "낮음", "최저"];
function show(rows, info) {
  const box = document.createElement("section");
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-label", "성능 시험 결과");
  box.style.cssText = "position:fixed;inset:5% 8%;z-index:100;overflow:auto;background:#faf8f4;color:#2d2833;font:16px/1.5 system-ui;padding:20px 24px;border-radius:12px;box-shadow:0 8px 40px #0006";
  const ok = rows.every((r) => r.fps >= 30);
  box.innerHTML = `<h2 style="margin:0 0 8px;font-size:22px">성능 시험 결과 ${ok ? "✅ 모든 장 30fps 이상" : "⚠️ 30fps 아래인 장이 있어요"}</h2>
  <table style="border-collapse:collapse;width:100%;margin-bottom:12px">
  <tr>${["장", "평균 fps", "하위 1% fps", "0.1초 넘는 멈춤", "CPU ms", "GPU ms", "품질 단계", "화면"].map((h) => `<th style="text-align:left;border-bottom:2px solid #ccc;padding:4px 8px">${h}</th>`).join("")}</tr>
  ${rows.map((r) => `<tr>${[r.label ?? r.ch + "장", r.fps, r.low1, r.over100 + "번", r.cpuMs, r.gpuMs ?? "못 잼", r.tiers.split(">").map((t) => TIER[t]).join("→"), r.buffer].map((v) => `<td style="border-bottom:1px solid #ddd;padding:4px 8px">${v}</td>`).join("")}</tr>`).join("")}
  </table>
  <p style="margin:0 0 8px">아래 「복사」를 눌러 결과를 Claude에게 붙여 주세요.</p>
  <textarea readonly aria-label="결과 원문" style="width:100%;height:120px;font:12px monospace">${JSON.stringify({ info, rows })}</textarea>
  <p><button type="button" style="font:600 18px system-ui;padding:10px 20px;min-height:48px">복사</button> <a href="${location.pathname}?bench${location.pathname.includes("stage") ? "&ch=1" : ""}" style="margin-left:12px">다시 재기</a></p>`;
  const btn = box.querySelector("button"), text = box.querySelector("textarea");
  btn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(text.value);
    } catch {
      text.select();
      document.execCommand("copy");
    }
    btn.textContent = "복사했어요";
  };
  document.body.append(box);
}

// ── 30명 방 시험(play.html?bench) ──
// 프레임 기록(lab.rec)을 1초마다 비워 그때 장면(1~3장 놀이, 보스전, 컷신)에 쌓는다. 장면이 바뀐 뒤 2초(불러오기 멈춤)는 빼고 잰다.
// 스스로 놀기: 가장 가까운 안 칠한 물체로 걸어가 14m 안이면 0.4초마다 쏜다. 물감이 없으면 가까운 방울로, 보스전에서는 보스 가슴(ORB)을 쏜다.
// 1.5초 동안 0.5m도 못 가면 걸린 것으로 보고 옆으로 비켜 걷고, 그 목표는 15초 동안 고르지 않는다.
export function runRoom(lab) {
  const R = lab.renderer, gl = R.getContext(), buckets = new Map(), note = banner();
  let gpuSum = 0, gpuN = 0, key = null, since = 0, stuckAt = 0, last = null, detour = 0, players = 0;
  const skipUntil = new Map(), started = performance.now();
  const timer = gpuTimer(R, (ms) => ((gpuSum += ms), gpuN++));
  lab.rec = [];
  const scene = () => {
    const st = lab.paint?.hud.state();
    return st === "boss" ? "3장 보스전" : st === "play" ? `${lab.chId}장` : st === "cutscene" ? "컷신·장 넘김" : null;
  };
  const drain = setInterval(() => {
    const k = scene(), rec = lab.rec;
    lab.rec = [];
    const g = gpuSum;
    gpuSum = gpuN = 0;
    if (k !== key) (key = k), (since = performance.now());
    if (!k || performance.now() - since < 2000 || !rec.length) return;
    const b = buckets.get(k) ?? buckets.set(k, { dts: [], cpu: [], gpu: 0, tiers: new Set(), players: 0 }).get(k);
    for (const f of rec) if (f.dt > 0) b.dts.push(f.dt), b.cpu.push(f.update + f.render);
    b.gpu += g;
    b.tiers.add(lab.quality.tier());
    b.players = Math.max(b.players, (lab.room?.peers?.size ?? 0) + 1);
    players = Math.max(players, b.players);
    const secs = Math.round((performance.now() - started) / 1000);
    note(`${k} 재는 중 · 함께 ${b.players}명 · ${Math.floor(secs / 60)}분 ${secs % 60}초`);
  }, 1000);

  const near = (x, z, list) => list.reduce((best, p) => (Math.hypot(p[0] - x, p[1] - z) < Math.hypot(best[0] - x, best[1] - z) ? p : best));
  const shootAt = (x, y, z) => {
    const c = lab.camera.position;
    lab.paint.shoot({ x: x - c.x, y: y - c.y, z: z - c.z }); // shoot이 Vector3에 복사해 정규화한다
  };
  const play = setInterval(() => {
    const g = lab.paint, st = g?.hud.state();
    if (st !== "play" && st !== "boss") return void (last = null);
    const now = performance.now(), [x, z] = lab.pos();
    // 걸림: 걷는 중인데 1.5초 동안 0.5m도 못 갔다
    if (last && lab.walking() && now - stuckAt > 1500) {
      if (Math.hypot(x - last[0], z - last[1]) < 0.5 && now > detour) {
        const a = Math.random() * Math.PI * 2;
        lab.walk(x + Math.cos(a) * 6, z + Math.sin(a) * 6);
        detour = now + 1500;
        if (g.benchTarget) skipUntil.set(g.benchTarget, now + 15000);
      }
      (last = [x, z]), (stuckAt = now);
    }
    if (!last) (last = [x, z]), (stuckAt = now);
    if (now < detour) return;
    const s = g.state();
    if (s.ammo <= 0 && !(st === "boss" && s.boss?.stage === 3)) { // 보스 3단계는 무지개 붓이라 물감이 필요 없다
      const d = g.drops();
      if (d.length) lab.walk(...near(x, z, d));
      return;
    }
    if (st === "boss") {
      if (Math.hypot(x - ORB[0], z - 12) > 3) lab.walk(ORB[0], 12);
      return shootAt(...ORB);
    }
    const left = g.core.things.filter((t) => !t.done && !(skipUntil.get(t) > now));
    if (!left.length) return;
    const t = left.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a));
    g.benchTarget = t;
    const d = Math.hypot(t.x - x, t.z - z);
    if (d > 10) lab.walk(t.x + ((x - t.x) / d) * 8, t.z + ((z - t.z) / d) * 8);
    if (d < 14) shootAt(t.x, 0.8, t.z);
  }, 400);

  // 서버가 방을 닫으면(3장 보스전 뒤) 표를 띄운다
  window.benchEnd = () => {
    clearInterval(drain);
    clearInterval(play);
    note(null);
    const rows = [...buckets].map(([label, b]) => {
      const worst = [...b.dts].sort((p, q) => q - p);
      return {
        label: `${label} · ${b.players}명`,
        fps: +(1000 / mean(b.dts)).toFixed(1),
        low1: +(1000 / mean(worst.slice(0, Math.max(1, Math.ceil(worst.length / 100))))).toFixed(1),
        over100: b.dts.filter((d) => d > 100).length,
        cpuMs: +mean(b.cpu).toFixed(1),
        gpuMs: timer && b.dts.length ? +(b.gpu / b.dts.length).toFixed(1) : null,
        tiers: [...b.tiers].join(">"),
        buffer: `${gl.drawingBufferWidth}x${gl.drawingBufferHeight}`,
        secs: Math.round(b.dts.reduce((p, q) => p + q, 0) / 1000),
        players: b.players,
      };
    });
    show(rows, { mode: "room", players, minutes: +((performance.now() - started) / 60000).toFixed(1), when: new Date().toLocaleString("ko-KR"), ua: navigator.userAgent, gpu: lab.quality.gpu, cores: navigator.hardwareConcurrency, memoryGB: navigator.deviceMemory ?? null, screen: `${screen.width}x${screen.height}@${devicePixelRatio}`, timer });
  };
}
