import * as T from "three";
import { curveParam } from "./cutplayer.js";
import { watchInput } from "./input.js";
import { floorY } from "./world.js";

const HELP = "W A S D 이동 · 마우스로 보는 쪽으로 날아가요 · Shift 빠르게 · Tab 친구 따라가기 · H 글자 숨기기";
const PITCH = Math.PI / 2 - .02;
const { clamp } = T.MathUtils;
const margin = Array.from({ length: 8 }, (_, i) => [2.5 * Math.cos(i * Math.PI / 4), 2.5 * Math.sin(i * Math.PI / 4)]);

export function freeCamera({ camera, canvas, active, sensitivity, peers, onControl }) {
  const pos = camera.position, velocity = new T.Vector3(), target = new T.Vector3();
  const direction = new T.Vector3(), aim = new T.Vector3();
  const help = Object.assign(document.createElement("div"), { id: "watchHelp", className: "watchChip", textContent: HELP, hidden: true });
  document.body.append(help);
  let world, yaw = 0, pitch = 0, wantYaw = 0, wantPitch = 0;
  let following = null, flight = null, scroll = 0, helpTimer, shown = true, names = true;
  const live = () => [...(peers()?.values() ?? [])].filter((o) => o.mesh.visible);
  const inside = (x, z) => world.inside(x, z) || margin.some(([dx, dz]) => world.inside(x + dx, z + dz));

  function limit() {
    if (!inside(pos.x, pos.z)) {
      const radius = Math.hypot(pos.x, pos.z), x = pos.x / radius, z = pos.z / radius;
      let lo = 0, hi = Math.min(radius, 110);
      for (let i = 0; i < 16; i++) {
        const r = (lo + hi) / 2;
        if (inside(x * r, z * r)) lo = r;
        else hi = r;
      }
      pos.x = x * lo;
      pos.z = z * lo;
    }
    const floor = floorY(Math.hypot(pos.x, pos.z));
    pos.y = clamp(pos.y, floor + 1.5, floor + 45);
  }
  function place() {
    aim.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).add(pos);
    camera.lookAt(aim);
    camera.updateMatrixWorld();
  }
  function lookAt(point) {
    direction.subVectors(point, pos);
    if (direction.lengthSq() < 1e-8) return;
    yaw = wantYaw = Math.atan2(direction.x, direction.z);
    pitch = wantPitch = clamp(Math.atan2(direction.y, Math.hypot(direction.x, direction.z)), -PITCH, PITCH);
    place();
  }
  function stopFlight(done = false) {
    const previous = flight;
    flight = null;
    previous?.resolve(done);
  }
  function free() {
    if (following) wantYaw = yaw, wantPitch = pitch;
    following = null;
    stopFlight();
  }
  function takeControl() {
    onControl();
    free();
  }
  function follow(i) {
    if (!active()) return;
    const list = live();
    const next = list[i ?? ((list.indexOf(following) + 1) % list.length)];
    if (!next) return;
    takeControl();
    following = next;
    velocity.set(0, 0, 0);
    scroll = 0;
  }
  function showHelp() {
    help.hidden = false;
    clearTimeout(helpTimer);
    helpTimer = setTimeout(() => (help.hidden = true), 8000);
  }
  function ui(show) {
    shown = !!show;
    document.body.classList.toggle("watchClean", !shown);
  }
  const input = watchInput({
    canvas, active, sensitivity,
    move: takeControl,
    turn(dx, dy) {
      takeControl();
      wantYaw += dx;
      wantPitch = clamp(wantPitch + dy, -PITCH, PITCH);
    },
    wheel(d) {
      takeControl();
      scroll += d;
    },
    hotkey(code) {
      if (code === "Tab") follow();
      if (code === "KeyH") ui(!shown);
      if (code === "KeyN") document.body.classList.toggle("watchNoNames", !(names = !names));
      if (code === "F1") showHelp();
    },
  });

  function resetMotion() {
    free();
    input.clear();
    velocity.set(0, 0, 0);
    scroll = 0;
  }
  const overview = (map = world) => {
    world = map;
    resetMotion();
    pos.set(0, 24, 28);
    limit();
    lookAt(target.set(0, 2, 0));
  };
  return {
    overview,
    home: { pos: new T.Vector3(0, 24, 28), look: new T.Vector3(0, 2, 0) },
    showHelp,
    suspend() {
      resetMotion();
      input.unlock();
    },
    dispose() {
      resetMotion();
      input.dispose();
      clearTimeout(helpTimer);
      help.remove();
    },
    update(dt) {
      if (flight) {
        const t = (performance.now() - flight.start) / 1000, p = curveParam(flight.keys, t);
        flight.pos.getPoint(p, pos);
        limit();
        lookAt(flight.look.getPoint(p, target));
        if (t >= flight.keys.at(-1).at) stopFlight(true);
        return;
      }
      const easing = 1 - Math.exp(-dt / .075);
      if (following && !following.mesh.visible) free();
      if (following) {
        const { x, z, yaw: heading, mesh } = following;
        target.set(x - 8 * Math.sin(heading), mesh.position.y + 4.4, z - 8 * Math.cos(heading));
        pos.lerp(target, 1 - Math.exp(-dt / .18));
        limit();
        direction.set(x, mesh.position.y + 1.1, z).sub(pos);
        const angle = Math.atan2(direction.x, direction.z) - yaw;
        yaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * easing;
        pitch += (Math.atan2(direction.y, Math.hypot(direction.x, direction.z)) - pitch) * easing;
      } else {
        const [x, y, z, boost] = input.axes(), sin = Math.sin(yaw), cos = Math.cos(yaw);
        yaw += (wantYaw - yaw) * easing;
        pitch += (wantPitch - pitch) * easing;
        // W·S는 카메라가 보는 쪽으로(위를 보고 W를 누르면 올라간다), A·D는 옆으로. 높이만 바꾸는 키는 따로 없다
        const flat = Math.cos(pitch);
        target.set(-x * cos + z * sin * flat, y + z * Math.sin(pitch), x * sin + z * cos * flat).normalize().multiplyScalar(6 * boost);
        velocity.lerp(target, easing);
        const step = scroll * easing;
        scroll -= step;
        pos.addScaledVector(velocity, dt).addScaledVector(direction.set(sin * Math.cos(pitch), Math.sin(pitch), cos * Math.cos(pitch)), step);
        limit();
      }
      pitch = clamp(pitch, -PITCH, PITCH);
      place();
    },
    lab: {
      pose: () => ({ x: pos.x, y: pos.y, z: pos.z, yaw, pitch, mode: following ? "follow" : "free" }),
      set(x, y, z, heading, tilt) {
        if (!active()) return;
        if (![x, y, z, heading, tilt].every(Number.isFinite)) throw new TypeError("카메라 위치와 각도에 숫자를 넣어 주세요.");
        onControl();
        resetMotion();
        pos.set(x, y, z);
        limit();
        yaw = wantYaw = heading;
        pitch = wantPitch = clamp(tilt, -PITCH, PITCH);
        place();
      },
      fly(keys) {
        if (!active()) return Promise.resolve(false);
        const point = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
        if (!Array.isArray(keys) || keys.length < 2 || !keys.every((k, i) => k && Number.isFinite(k.at) && k.at >= 0 && (!i || k.at > keys[i - 1].at) && point(k.pos) && point(k.look)))
          throw new TypeError("시각이 늘어나는 카메라 키를 두 개 이상 넣어 주세요.");
        onControl();
        resetMotion();
        const curve = (field) => new T.CatmullRomCurve3(keys.map((k) => new T.Vector3(...k[field])), false, "centripetal");
        return new Promise((resolve) => {
          flight = { keys: keys.map(({ at }) => ({ at })), pos: curve("pos"), look: curve("look"), start: performance.now(), resolve };
        });
      },
      follow, free, ui,
    },
  };
}
