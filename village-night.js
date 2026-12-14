import * as T from "three";
import { material, merge, part, shape, star, uni } from "./art.js";
import { WAIT_CAMERA, clockText, countdown, plazaSeat } from "./ceremony.js";
import { friendDistance } from "./bossfight.js";
import { figure } from "./crowd.js";
import { paintFairy } from "./fairy.js";
import { effects } from "./festival.js";
import { createHud } from "./hud.js";
import { nightSky } from "./landmarks.js";
import { pose } from "./motion.js";
import { bough, buildVillage } from "./stage2.js";
import { snowFx } from "./snowball.js";
import { snowEnd } from "./protocol.js";
import { sound } from "./sound.js";
import { L } from "./lines.js"; // 게임 속 글은 대사.md에서 읽는다

const STAR_Y = 12, PLACE_STAR = 6, GLOW_SPEED = 8.5;
const FULL_PAINT = uni.paint.value;
const fairyPath = new T.CatmullRomCurve3([[11, 4.5, 9], [7.5, 6.6, 5.2], [4.5, 10.5, 2.6], [0, STAR_Y - .65, 0], [-1.5, 10.9, 1], [-3, 9, 1.1]].map((p) => new T.Vector3(...p)));

export async function buildNightVillage(scene) {
  const world = await buildVillage(scene, true);
  nightSky(scene, true); // 별은 하늘 셰이더가 그린다
  lineUpSpirits(world);
  world.holes = undefined;
  world.light = { shadow: "#3a3570", lamp: "#dde5ff" };
  return world;
}

// 정령 주민을 트리 광장 남쪽 길 양옆에 줄 세운다(밤 마을 귀환·점등식, 프롤로그 별빛 왕국)
export function lineUpSpirits(world) {
  const row = { cookie: 0, gift: 0, lantern: 0 };
  world.obstacles = world.obstacles.filter(([x, z]) => !world.spirits.some((s) => s.x === x && s.z === z));
  for (const s of world.spirits) {
    const i = row[s.kind]++, side = i % 2 ? -1 : 1;
    s.x = side * (s.kind === "lantern" ? 3.1 : 2.8);
    s.z = { cookie: 15, gift: 11.9, lantern: 17 }[s.kind] + Math.floor(i / 2) * 3.6;
    s.root.position.set(s.x, 0, s.z);
    s.root.rotation.y = Math.atan2(-s.x, 2);
    s.root.scale.setScalar(1.25);
    world.obstacles.push([s.x, s.z, s.r * 1.25, s.h * 1.25]);
  }
}

// 복원된 밤 마을은 칠하기 격자 없이 그린다. 귀환·점등식은 둘러보기만, 축제는 눈싸움(PRD 15장).
// 축제 조준: 칠하기와 같은 어깨 너머 카메라(조준점은 화면 가운데). PC는 화면을 눌러 마우스를 잠그고 누르면 던진다, 터치는 발사 버튼.
// 방에서는 던지는 순간 서버로 보내고(net.snow) 내 화면은 바로 날린다. 맞음·방패는 서버 답(snow)으로 모든 화면이 같이 그린다.
export function nightWalk({ scene, camera, controls, player, canvas, net, onSettings }) {
  const hud = createHud({ onSettings, watch: !player });
  hud.aim("restore");
  const fx = snowFx(scene),
    aim = { yaw: 0, pitch: 0 },
    forward = new T.Vector3(), right = new T.Vector3(), pivot = new T.Vector3(), hand = new T.Vector3(),
    mine = new Map(), // 서버 답을 기다리는 내 눈덩이: 번호 → 공
    off = new AbortController(),
    sig = { signal: off.signal },
    noop = () => {};
  let firing = false, once = false, cooldown = 0, aiming = false, no = 0;
  uni.paint.value = FULL_PAINT;
  uni.farFill.value = 1;
  uni.nightVillage.value = 1;
  const festival = () => !!player && hud.state() === "festival" && !hud.settingsOpen() && !hud.root.classList.contains("paused"),
    locked = () => document.pointerLockElement === canvas,
    handOf = (mesh) => mesh.localToWorld(hand.set(0.6, 0.85, 0.15)).clone();
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || !festival()) return;
    if (!locked()) canvas.requestPointerLock()?.catch?.(() => {});
    else firing = once = true;
  }, sig);
  addEventListener("pointerup", (e) => e.pointerType === "mouse" && (firing = false), sig);
  document.addEventListener("mousemove", (e) => locked() && game.turn(-e.movementX * .0026 * hud.settings().mouse, -e.movementY * .0026 * hud.settings().mouse), sig);
  const point = (ray, d) => new T.Vector3(ray[0] + ray[3] * d, ray[1] + ray[4] * d, ray[2] + ray[5] * d);
  // dir이 없으면 조준점(화면 가운데)으로, 있으면 그쪽으로(터치 C 방식)
  function throwBall(dir) {
    if (!festival()) return;
    if (dir) forward.copy(dir).normalize();
    else camera.getWorldDirection(forward);
    const ray = [...camera.position.toArray(), ...forward.toArray()],
      start = Math.max(0.5, hand.copy(player.position).sub(camera.position).dot(forward));
    let d = snowEnd(ray);
    for (const p of game.targets?.() ?? []) d = Math.min(d, friendDistance(ray.slice(0, 3), ray.slice(3), { x: p.x, y: 0.9, z: p.z }, start));
    player.rotation.y = Math.atan2(forward.x, forward.z);
    player.updateMatrixWorld(true);
    const to = point(ray, d),
      b = fx.fly(handOf(player), to, net ? null : () => sound.play("snow_hit", { volume: 0.6, at: [to.x, to.z] })); // 혼자: 닿는 소리만
    sound.play("snow_throw");
    if (!net) return;
    mine.set(++no, b);
    if (mine.size > 20) mine.delete(mine.keys().next().value);
    net.snow(no, ray);
  }
  // 조준 카메라: 어깨(눈사람 오른쪽 위)를 축으로 돈다(paintgame과 같은 모양)
  function place() {
    forward.set(Math.sin(aim.yaw) * Math.cos(aim.pitch), Math.sin(aim.pitch), Math.cos(aim.yaw) * Math.cos(aim.pitch));
    right.set(-Math.cos(aim.yaw), 0, Math.sin(aim.yaw));
    pivot.set(player.position.x, 1.5, player.position.z).addScaledVector(right, 0.7);
    camera.position.copy(pivot).addScaledVector(forward, -3.4);
    camera.position.y = Math.max(0.6, camera.position.y);
    camera.lookAt(hand.copy(camera.position).add(forward));
    controls.target.copy(pivot);
  }
  const game = {
    hud,
    targets: null, // 방: 다른 학생 자리 목록(내 화면에서 먼저 맞을 곳을 짐작한다)
    paused: () => hud.settingsOpen(),
    update(dt) {
      hud.tick(dt);
      const on = festival();
      if (on && !aiming) {
        camera.getWorldDirection(forward);
        aim.yaw = Math.atan2(forward.x, forward.z);
        aim.pitch = 0.05;
      }
      aiming = on;
      if (!on) {
        firing = once = false;
        if (player && locked() && hud.state() !== "festival") document.exitPointerLock();
      } else {
        place();
        cooldown -= dt;
        if ((firing || once) && cooldown <= 0) (once = false), (cooldown = 0.3), throwBall();
      }
      fx.update(dt);
    },
    // 서버 답(online.js): 누가 던졌고 누가 맞았는지. meshOf(번호)는 그 학생 눈사람(나 포함)
    snow(m, meshOf) {
      const target = m.hit >= 0 && meshOf(m.hit), to = point(m.ray, m.d), dir = new T.Vector3(...m.ray.slice(3));
      const land = () => {
        if (!target) return;
        const mine = m.mine || target === player ? { cat: "self" } : { at: [to.x, to.z] }; // 내가 던졌거나 내가 맞으면 또렷하게
        if (m.blocked) return sound.play("snow_shield", mine), fx.bounce(to, dir);
        sound.play("snow_hit", mine);
        fx.hit(target);
        fx.shield(target, m.shieldSecs);
      };
      if (m.mine) {
        const b = mine.get(m.no);
        mine.delete(m.no);
        if (!b) return land();
        b.to.copy(to);
        b.land = land;
        return;
      }
      const thrower = meshOf(m.by);
      fx.fly(thrower?.visible ? handOf(thrower) : point(m.ray, 0.5), to, land);
    },
    shield: (mesh, secs) => fx.shield(mesh, secs),
    surprised: fx.surprised,
    aiming: () => aiming,
    settings: () => hud.settings(),
    dispose() {
      off.abort();
      if (locked()) document.exitPointerLock();
      fx.dispose();
      hud.remove();
      uni.nightVillage.value = 0;
      uni.plazaDim.value = 0;
      uni.goldenReach.value = -8;
    },
    release: () => locked() && document.exitPointerLock(),
    hold: noop, claimTouch: noop, assist: noop, quality: noop,
    fire: (v) => (firing = v) && (once = true),
    shoot: (dir) => throwBall(dir),
    turn(yaw, pitch) {
      if (!festival()) return;
      aim.yaw += yaw;
      aim.pitch = Math.max(-0.5, Math.min(0.9, aim.pitch + pitch));
    },
    view: () => ({ pitch: aim.pitch }),
  };
  return game;
}

export function villageCeremony(scene, hud, preview) {
  const bulbs = [];
  // 전구 수는 그대로 두고 작은 구의 면을 줄여 가지마다 늘어진 줄을 따라 배치한다.
  for (const [k, count] of [24, 22, 20, 18, 16, 12].entries()) {
    for (let i = 0; i < count; i++) {
      const a = i * 2 * Math.PI / count + k * .36;
      const { radius, base, drop } = bough(k, a);
      const r = radius * (1 - drop / 2.8) + .09;
      part(bulbs, shape.low, i % 5 ? "#ffcd54" : "#ff9784", r * Math.sin(a), base + drop, r * Math.cos(a), .127);
    }
  }
  const lights = new T.Mesh(merge(bulbs), material({ TREE_LIGHT: 1 }));
  scene.add(lights);
  const stem = [];
  part(stem, shape.pole, "#8b7191", 0, 11.27, 0, .075, .90, .075);
  scene.add(new T.Mesh(merge(stem), material()));
  const parts = [], starGeo = star();
  starGeo.translate(0, 0, -.13);
  part(parts, starGeo, "#ffd27a", 0, 0, 0, .78);
  starGeo.dispose();
  const topper = new T.Mesh(merge(parts), material({ TREE_STAR: 1 }));
  scene.add(topper);
  const fairy = paintFairy(scene), weather = effects(scene, true);
  const others = Array.from({ length: preview ? 11 : 0 }, (_, i) => {
    const seat = plazaSeat(i + 1, 12);
    const mesh = new T.Mesh(figure(i % 6, 0, { color: ["#c32c45", "#286782", "#45976c", "#874b93"][i % 4] }), material({ FIGURE: 1 }));
    mesh.position.set(seat.x, 0, seat.z);
    mesh.rotation.y = seat.yaw;
    scene.add(mesh);
    return mesh;
  });
  const digits = document.createElement("div");
  digits.className = "lightCount";
  digits.setAttribute("role", "timer");
  digits.hidden = true;
  const clock = document.createElement("div");
  clock.className = "festivalClock";
  clock.setAttribute("role", "timer");
  clock.hidden = true;
  hud.root.append(digits, clock);
  let phase, cut, countAt, festivalEnd, waiting = false, cheer = false;
  const path = (t, target) => fairyPath.getPoint(T.MathUtils.clamp(t / 10, 0, 1), target);
  return {
    sync(state, ribbon = false) {
      if (state.phase === "festival" && phase === "lighting") hud.ribbon(L("H-20", "축제가 시작돼요!"));
      ({ phase, cut, countAt, festivalEnd } = state);
      const ready = phase === "lighting" && !cut && countAt == null;
      if (ready && !waiting && ribbon) hud.ribbon(L("H-21", "점등식을 시작해요!"));
      waiting = ready;
    },
    draw(now) {
      const t = cut ? Math.max(0, (now - cut.at) / 1000) : 0;
      const prep = cut?.id === "lightingPrep", up = cut?.id === "lightUp", lit = phase === "festival" || phase === "ending" || phase === "ended"; // 엔딩도 불 켜진 트리 앞
      const reveal = prep ? t : phase === "lighting" || lit ? 10 : 0;
      const f = up ? Math.min(t / 1.6, 1) : 0;
      uni.plazaDim.value = lit ? 0 : up ? 1 - f : T.MathUtils.smoothstep(reveal, PLACE_STAR, 9);
      uni.goldenReach.value = lit ? 85 : up ? 5 + t * GLOW_SPEED : -8;
      topper.visible = prep || phase === "lighting" || lit;
      const placed = reveal >= PLACE_STAR;
      fairy.update(reveal, path, phase === "lighting" && !up);
      fairy.root.rotation.y = .45;
      fairy.root.scale.setScalar(1.15);
      if (placed) topper.position.set(0, STAR_Y, 0);
      else {
        topper.position.copy(fairy.root.position);
        topper.position.y += .66;
      }
      topper.rotation.y = placed ? .52 : t * 1.15;
      lights.visible = up || lit;
      weather(performance.now() / 1000, up ? t : -1);
      cheer = up && t >= 8 && t < 17;
      for (const [i, mesh] of others.entries()) {
        const p = pose({ x: mesh.position.x, z: mesh.position.z, phase: i, angle: mesh.rotation.y }, now / 1000, cheer ? "환호" : "대기");
        mesh.position.y = p.y;
        mesh.rotation.z = p.tilt;
        mesh.scale.setScalar(.82);
      }
      const text = phase === "lighting" && !cut ? countdown(countAt, now) : "";
      if (digits.textContent !== text) (digits.textContent = text) && sound.play("tick"); // 소리: 카운트다운 숫자가 바뀔 때마다
      digits.hidden = !text;
      const left = phase === "festival" && festivalEnd ? clockText(festivalEnd - now) : "";
      if (clock.textContent !== left) clock.textContent = left;
      clock.hidden = !left;
    },
    cheer: () => cheer,
    waiting: () => waiting,
    others, // 혼자 놀기 시험 친구(엔딩 단체사진 자리로 옮긴다)
    star: () => topper.visible ? topper.position.toArray() : null,
  };
}

export function plazaView(camera, controls) {
  camera.position.set(...WAIT_CAMERA.pos);
  controls.target.set(...WAIT_CAMERA.look);
  camera.lookAt(controls.target);
}
