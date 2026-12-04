// 컷신 재생기(시스템 설계 6-2): 자료(cutscenes.js) 하나를 서버 시각으로 돈다. 재생 위치 = 지금 - 시작 시각.
// 늦게 들어오면 그 위치부터(지난 사건은 그만큼 지난 상태로), 남은 시간이 3초보다 짧으면 건너뛴다.
// 건너뛰기: 카메라를 끝 자리에 두고 남은 사건을 끝 상태로 적용한다(handlers가 since = Infinity를 받는다).
// shortcut: 준비 신호(cutscenePrepare/ready)는 없다. 서버가 0.5초 뒤 시각으로 보낸다. 불러올 것이 생기면(2장) 더한다.
import * as T from "three";
import { CUTS } from "./cutscenes.js";

const smooth = (u) => u * u * (3 - 2 * u);

export function cutPlayer({ camera, handlers }) {
  const layer = document.createElement("div");
  layer.id = "cutSub";
  layer.hidden = true;
  document.body.append(layer);
  let cur = null;
  const dir = new T.Vector3();

  function start(def) {
    camera.getWorldDirection(dir);
    let here = camera.position.clone(),
      ahead = here.clone().addScaledVector(dir, 10);
    const pick = (v, start) => (v === "start" ? start.clone() : new T.Vector3(...v));
    return {
      def,
      pos: new T.CatmullRomCurve3(def.camera.map((k) => pick(k.pos, here)), false, "centripetal"),
      look: new T.CatmullRomCurve3(def.camera.map((k) => pick(k.look, ahead)), false, "centripetal"),
      fired: 0,
      sub: -1,
    };
  }
  // 시각 t(초) → 곡선 위치(키 번호 기준). 처음·끝 구간만 천천히 출발·도착한다.
  function param(keys, t) {
    let n = keys.length,
      i = 0;
    while (i < n - 2 && t >= keys[i + 1].at) i++;
    let u = Math.max(0, Math.min(1, (t - keys[i].at) / Math.max(1e-6, keys[i + 1].at - keys[i].at)));
    if (i === 0 || i === n - 2 || keys[i + 1].at === keys[n - 1].at) u = smooth(u);
    return (i + u) / (n - 1);
  }
  function place(t) {
    let p = param(cur.def.camera, t);
    camera.position.copy(cur.pos.getPoint(p));
    camera.lookAt(cur.look.getPoint(p));
    camera.updateMatrixWorld();
  }
  function fire(t) {
    let ev = cur.def.events;
    while (cur.fired < ev.length && ev[cur.fired].at <= t) {
      let e = ev[cur.fired++];
      handlers[e.name]?.(e, t - e.at);
    }
  }
  function subtitle(t) {
    let i = cur.def.subs.findIndex((s) => t >= s.at && t < s.at + s.secs);
    if (i === cur.sub) return;
    cur.sub = i;
    layer.hidden = i < 0;
    if (i >= 0) layer.textContent = cur.def.subs[i].text; // 줄바꿈은 CSS white-space로
  }
  function finish() {
    layer.hidden = true;
    let done = cur;
    cur = null;
    handlers.end?.(done.def);
  }

  return {
    active: () => !!cur,
    dispose() {
      cur = null;
      layer.remove();
    },
    id: () => cur?.id,
    // at: 시작 시각(ms), now(): 같은 시계의 지금(방은 서버 시각, 혼자는 performance.now)
    play(id, at, now) {
      let def = CUTS[id];
      if (!def || cur?.id === id) return;
      cur = { ...start(def), id, at, now };
      handlers.begin?.(def);
      if (def.dur - (now() - at) / 1000 <= (def.minWatch ?? 3)) this.skip();
    },
    skip() {
      if (!cur) return;
      place(cur.def.dur);
      while (cur.fired < cur.def.events.length) {
        let e = cur.def.events[cur.fired++];
        handlers[e.name]?.(e, Infinity);
      }
      finish();
    },
    // 프레임마다(카메라를 컷신이 잡는다)
    update() {
      if (!cur) return;
      let t = (cur.now() - cur.at) / 1000;
      if (t < 0) return;
      place(Math.min(t, cur.def.dur));
      fire(t);
      handlers.frame?.(cur.def, t);
      subtitle(t);
      if (t >= cur.def.dur) finish();
    },
  };
}
