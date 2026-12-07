// 크롬북 성능 시험(M8): stage.html?bench&ch=1 로 열면 1~3장을 차례로 혼자 걸으며 장마다 25초씩 재고 결과 표를 띄운다.
// 품질은 그 기기가 스스로 고르는 대로 둔다(학생이 실제로 보는 단계). 결과는 화면의 「복사」로 가져간다.
const WARM = 5000, SPAN = 25000;
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

export async function run(lab) {
  const R = lab.renderer, gl = R.getContext(), ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  // GPU 시간: 렌더 호출마다 질의를 걸고 프레임(rAF 시각)별로 합친다. 확장이 없는 기기(일부 크롬북)는 비워 둔다.
  let gpu = [], pend = [];
  if (ext) {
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
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) gpu.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(q);
        return false;
      });
      requestAnimationFrame(poll);
    })();
  }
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
  ${rows.map((r) => `<tr>${[r.ch + "장", r.fps, r.low1, r.over100 + "번", r.cpuMs, r.gpuMs ?? "못 잼", r.tiers.split(">").map((t) => TIER[t]).join("→"), r.buffer].map((v) => `<td style="border-bottom:1px solid #ddd;padding:4px 8px">${v}</td>`).join("")}</tr>`).join("")}
  </table>
  <p style="margin:0 0 8px">아래 「복사」를 눌러 결과를 Claude에게 붙여 주세요.</p>
  <textarea readonly aria-label="결과 원문" style="width:100%;height:120px;font:12px monospace">${JSON.stringify({ info, rows })}</textarea>
  <p><button type="button" style="font:600 18px system-ui;padding:10px 20px;min-height:48px">복사</button> <a href="?bench&ch=1" style="margin-left:12px">다시 재기</a></p>`;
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
