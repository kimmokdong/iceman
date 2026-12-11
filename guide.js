// 남은 곳 안내(PRD 8-3, UI 4-9)와 큰 나무 마무리(PRD 10장)를 화면에 옮긴다. 흐름 단계는 flow.js(혼자) 또는 서버가 정한다.
// 80%: 요정이 가장 많이 남은 구역을 말하고, 그쪽이 화면 밖이면 화면 가장자리 화살표. 90%(1장): 가운데 큰 나무로 모이기.
// 95%: 남은 물체 위에 옅은 빛기둥(30초, 자동 채움까지). 자동 채움: 「마지막 색은 제가 도울게요!」. 화살표 방향은 학생마다 자기 화면에서 센다.
// shortcut: 진행 띠 조각 테두리 빛남·HUD 별 반짝임은 빠졌다. 진행 표시를 띠로 정하면(UI 4-2, 9장 비교) 그때 붙인다.
import * as T from "three";
import { L } from "./lines.js"; // 게임 속 글은 대사.md에서 읽는다

const SAY_EVERY = 20, // 같은 안내를 다시 말하는 간격(초, hud GAP guide와 같다)
  PILLAR_ON = 30; // 빛기둥 켜짐·꺼짐 각각(초). 자동 채움(flow.js AUTO_WAIT)까지 내내 켜져 있다

const pillarGeo = new T.CylinderGeometry(1, 1, 26, 24, 1, true).translate(0, 13, 0),
  pillarMat = new T.ShaderMaterial({
    uniforms: { opacity: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float opacity; varying float vY; void main(){ gl_FragColor = vec4(1.0, 0.8, 0.32, opacity * pow(1.0 - vY, 1.3) * 0.42); }`,
  });

export function guideFx({ scene, camera, hud, things, zones, finale }) {
  let step = 0,
    sayT = 0,
    pillarT = 0,
    pillars = [],
    nudge = null, // 잠깐 가리킬 곳 {x, z, t}(3장 1단계 방패를 쏘면 봉인석 쪽)
    enabled = true;
  const arrow = document.createElement("div");
  arrow.className = "edgeArrow";
  arrow.hidden = true;
  hud.root.append(arrow);
  const v = new T.Vector3(),
    goal = { x: 0, y: 0, z: 0 };

  const tree = finale != null ? things[finale] : null;
  // 지금 가리킬 곳: 마무리 중이면 큰 나무, 아니면 남은 물체가 가장 많은 구역(마무리 전 큰 나무는 뺀다)의 남은 물체 가운데
  function target() {
    if (tree && step >= 90 && !tree.done) return Object.assign(goal, { x: tree.x, y: 1.5, z: tree.z, zone: -1, near: tree.r + 6 });
    let count = new Map();
    for (let t of things) if (!t.done && t !== tree) count.set(t.zone, (count.get(t.zone) ?? 0) + 1);
    if (!count.size) return null;
    let zone = [...count].sort((a, b) => b[1] - a[1])[0][0],
      rest = things.filter((t) => !t.done && t !== tree && t.zone === zone);
    goal.x = rest.reduce((s, t) => s + t.x, 0) / rest.length;
    goal.z = rest.reduce((s, t) => s + t.z, 0) / rest.length;
    goal.y = 1.5;
    goal.zone = zone;
    goal.near = 0;
    return goal;
  }
  function speak(g) {
    if (!g) return;
    if (g.zone < 0) return hud.say(L("G-1", "모두 가운데 큰 나무로 모여 주세요!"), { kind: "goal", face: "cheer", secs: 4 });
    let name = zones[g.zone];
    if (typeof name !== "string") return;
    hud.say(name === "큰 나무" ? L("G-2", "가운데 빈터에 아직 색이 없어요!") : L("G-3", "{곳}에 아직 색이 없어요!", { 곳: name }), { kind: "guide", face: "surprise" });
  }
  function buildPillars() {
    for (let p of pillars) p.m.removeFromParent();
    pillars = things
      .filter((t) => !t.done)
      .map((t) => {
        let m = new T.Mesh(pillarGeo, pillarMat);
        m.position.set(t.x, 0, t.z);
        m.scale.set(Math.max(1, t.r * 0.8), 1, Math.max(1, t.r * 0.8));
        scene.add(m);
        return { m, t };
      });
    pillarT = 0;
  }

  return {
    disable() {
      enabled = false;
      hud.quiet("guide");
      arrow.hidden = true;
      for (let p of pillars) p.m.removeFromParent();
      pillars = [];
    },
    // 흐름 사건 {t: guide|finale|auto|clear}
    event(e) {
      if (!enabled) return;
      if (e.t === "guide") {
        step = Math.max(step, e.step);
        if (e.step >= 95) buildPillars();
        sayT = SAY_EVERY; // 바로 한 번 말한다
      } else if (e.t === "finale") {
        step = Math.max(step, 90);
        hud.goal("가운데 큰 나무로 모여요");
        sayT = SAY_EVERY;
      } else if (e.t === "auto") hud.say(L("G-4", "마지막 색은 제가 도울게요!"), { kind: "goal", face: "cheer", secs: 3.5 });
      else if (e.t === "clear") {
        step = 100;
        arrow.hidden = true;
        for (let p of pillars) p.m.removeFromParent();
        pillars = [];
      }
    },
    // 늦게 들어왔을 때: 서버 단계로 맞춘다(말은 하지 않는다)
    set(s) {
      if (!enabled) return;
      step = s;
      if (s >= 90 && s < 100 && tree && !tree.done) hud.goal("가운데 큰 나무로 모여요");
      if (s >= 95 && s < 100) buildPillars();
    },
    step: () => step,
    // (x, z)를 secs초 동안 화살표로 가리킨다(80% 안내 전이라도)
    nudge(x, z, secs) {
      nudge = { x, y: 1.5, z, zone: -2, near: 8, t: secs };
    },
    // me: 내 눈사람 자리(가리킬 곳에 다 왔으면 화살표를 숨긴다)
    update(dt, active, me) {
      if (nudge && (nudge.t -= dt) <= 0) nudge = null;
      if (!enabled || (!nudge && (step < 80 || step === 100))) return void (arrow.hidden = true);
      let g = nudge ?? target();
      if (!nudge && active && (sayT += dt) >= SAY_EVERY) (sayT = 0), speak(g);
      // 화면 가장자리 화살표: 가리킬 곳이 화면 안이면 숨긴다
      if (!g || !active || (me && Math.hypot(me.x - g.x, me.z - g.z) < g.near)) arrow.hidden = true;
      else {
        v.set(g.x, g.y, g.z).project(camera);
        let ahead = v.z < 1;
        if (ahead && Math.abs(v.x) < 0.85 && Math.abs(v.y) < 0.8) arrow.hidden = true;
        else {
          let dx = v.x,
            dy = v.y;
          if (!ahead) {
            // 뒤쪽: 돌아야 할 쪽(왼·오른쪽)을 가리킨다
            v.set(g.x, g.y, g.z).applyMatrix4(camera.matrixWorldInverse);
            dx = v.x < 0 ? -1 : 1;
            dy = 0;
          }
          // 화면 가운데에서 그 방향으로 가장자리(여백 56px)까지
          let px = dx * innerWidth,
            py = dy * innerHeight,
            w = innerWidth / 2 - 56,
            h = innerHeight / 2 - 56,
            k = Math.min(w / Math.max(1e-6, Math.abs(px)), h / Math.max(1e-6, Math.abs(py)));
          arrow.hidden = false;
          // 위쪽 가운데는 장 배너·진행 카드 자리라 그 아래(170px)까지만 올린다
          arrow.style.transform = `translate(${innerWidth / 2 + px * k - 28}px, ${Math.max(170, innerHeight / 2 - py * k) - 28}px) rotate(${Math.atan2(px, py)}rad)`;
        }
      }
      // 빛기둥: 30초 켜졌다 30초 꺼짐, 1초에 걸쳐 밝아지고 어두워진다. 완성된 물체 위의 기둥은 걷는다.
      if (pillars.length) {
        pillars = pillars.filter((p) => !p.t.done || (p.m.removeFromParent(), false));
        pillarT = (pillarT + dt) % (PILLAR_ON * 2);
        let on = pillarT < PILLAR_ON ? Math.min(1, pillarT, PILLAR_ON - pillarT) : 0;
        pillarMat.uniforms.opacity.value = on;
      }
    },
  };
}
