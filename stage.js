import * as T from "three";
import { plazaCamera } from "./camera.js";
import { settings as s, material, syncArt, uni } from "./art.js";
import { flatGround, floorY } from "./world.js";
import { figure } from "./crowd.js";
import { pose } from "./motion.js";
import { watercolor } from "./watercolor.js";
import { paintGame, sceneSurface } from "./paintgame.js";
import { packBake, parseBake } from "./paintcore.js";
import { buildForest } from "./stage1.js";
import { buildVillage } from "./stage2.js";
import { buildPalace } from "./stage3.js";
import { inputManager } from "./input.js";
import { testRow, clearTests } from "./testpanel.js";
import { qualityManager, TIERS } from "./quality.js";
import { onlineRoom } from "./online.js";
import { shotSeed, figureLook } from "./protocol.js";
import { spiritLife } from "./spirits.js";
import { tutorial } from "./tutorial.js";
import { cutPlayer } from "./cutplayer.js";
import { CUTS } from "./cutscenes.js";
import { chapterTransition } from "./transition.js";

// 장 목록(설계 3장). 장마다 장면을 짓는 함수와 미리 구운 표면 격자 주소. 2장부터 여기에 더한다.
const CHAPTERS = {
  1: { build: buildForest, bake: "/chapters/ch1.bake.bin" },
  2: { build: buildVillage, bake: "/chapters/ch2.bake.bin" },
  3: { build: buildPalace, bake: "/chapters/ch3.bake.bin" },
};

// 장면 하나를 통째로 지운다: 메시의 도형·재질·재질 속 텍스처를 GPU에서 내린다.
// 재질·텍스처를 다른 장이 다시 쓰더라도 three가 다음에 쓸 때 다시 올리므로 안전하다.
function disposeScene(scene) {
  const done = new Set(),
    drop = (o) => o && !done.has(o) && (done.add(o), o.dispose?.());
  scene.traverse((o) => {
    if (o.isInstancedMesh) o.dispose(); // 인스턴스 버퍼(물감 방울 등)
    drop(o.geometry);
    for (let m of [o.material].flat())
      if (m) {
        for (let v of Object.values(m)) if (v?.isTexture) drop(v);
        drop(m);
      }
  });
  drop(scene.background?.isTexture && scene.background);
  scene.clear();
}

// 장 화면: 별빛 광장(main.js) 없이 한 장을 띄운다. stage.html은 혼자(시험용), play.html은 방에 들어간 학생(entry.js가 부른다).
// online: { net, welcome } 이 있으면 서버 방에 붙어 다른 학생과 같은 장을 칠한다. 돌려주는 것: 서버 메시지 받는 곳.
export async function start({ online = null } = {}) {
  flatGround(true);
  syncArt();
  uni.village.value = 0;
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
  document.getElementById("world").append(renderer.domElement);
  const wash = watercolor(renderer),
    { camera, controls } = plazaCamera(renderer, s);
  controls.maxDistance = 12;
  camera.far = 320; // 하늘 구(반지름 135)의 먼 쪽이 잘리지 않게
  let res = 1; // 품질 단계 해상도 배율
  const resize = () => {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * s.resolution * res);
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener("resize", resize);

  // 품질 단계(설계 7장): 처음 단계는 기기로 짐작하고, 느리면 자동으로 내린다.
  let ch = null; // 지금 장: { id, scene, world, player, game, input, free }
  const quality = qualityManager({
    gl: renderer.getContext(),
    apply(t) {
      res = t.res;
      resize();
      wash.setQuality(t);
      ch?.game.quality(t);
    },
  });
  const settings = (v) => {
    if (!ch) return;
    ch.input.opts.look = v.touch;
    if (v.quality !== quality.mode()) quality.setMode(v.quality);
  };

  let px = 0,
    pz = 0,
    time = 0,
    last = performance.now();
  // 장 불러오기: 새 장면에 장을 짓고, 구운 격자를 받아 칠하기·입력을 붙인다.
  async function load(id) {
    const def = CHAPTERS[id],
      scene = new T.Scene(),
      world = await def.build(scene),
      player = new T.Mesh(figure(0, 0, online ? figureLook(online.welcome.look) : { hat: 2, color: "#c32c45", accessory: 3 }), material({ FIGURE: 1 }));
    player.material.uniforms = { ...uni, gesture: { value: 0 } };
    scene.add(player);
    [px, pz] = online ? online.welcome.pos : world.spawn;
    // 출발 때 보는 방향(장마다, 기본은 -z). 카메라는 눈사람 뒤 3.8m, 오른쪽으로 1.2m
    const face = world.face ?? Math.PI;
    player.rotation.y = face;
    let palace = world.palace, back = palace ? 6.8 : 3.8, side = palace ? .65 : 1.2;
    controls.target.set(px, palace ? 1.8 : 1.05, pz);
    camera.position.set(px - Math.sin(face) * back - Math.cos(face) * side, palace ? 3.05 : 2.4, pz - Math.cos(face) * back + Math.sin(face) * side);
    // 미리 구운 표면 격자(설계 4-1). ?bake로 열면 굽기 도구가 쓰도록 굽지 않은 채로 시작한다.
    if (!new URLSearchParams(location.search).has("bake"))
      world.bake = await fetch(def.bake)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((b) => b && parseBake(b))
        .catch(() => null);
    const w = online?.welcome,
      net = online && {
        seed: (no) => shotSeed(w.seed, w.id, no),
        shot: (no, cell, mob, orb, rescue) => online.net.send({ t: "shot", no, cell, mob, orb, rescue }),
      };
    const skip = world.palace ? [player, world.palace.root] : [player];
    const game = paintGame({ scene, camera, controls, renderer, world, player, skip, isWalk: () => true, isBook: () => true, onSettings: settings, net });
    const input = inputManager({ canvas: renderer.domElement, camera, paint: game });
    testRow("진행 표시", [["A 띠", "A"], ["B 카드", "B"]], () => game.progressUi(), (k) => game.progressUi(k));
    let preset = 0;
    testRow("진행", [0, 0.1, 0.5, 0.8, 0.95, 1].map((v) => [Math.round(v * 100) + "%", v]), () => preset, (v) => game.complete((preset = v)));
    const free = (x, z) => world.inside(x, z) && world.obstacles.every(([ox, oz, r]) => Math.hypot(x - ox, z - oz) > r);
    // 서버가 자리를 고치면(너무 빠름·지도 밖) 카메라째 옮긴다
    const setPos = (x, z) => {
      camera.position.x += x - px;
      camera.position.z += z - pz;
      controls.target.x += x - px;
      controls.target.z += z - pz;
      px = x;
      pz = z;
    };
    const room = online && onlineRoom({ net: online.net, welcome: w, scene, camera, game, hud: game.hud, setPos, player });
    // 장마다 빛 색(시간대, 아트 5장)과 정령
    syncArt();
    if (world.light) for (let [k, v] of Object.entries(world.light)) uni[k].value.set(v);
    const spirits = world.spirits && spiritLife(world.spirits, { camera, things: game.core.things });
    // 1장 조작 익히기: 입력 방식에 따라 문구가 바뀐다(UI 8장)
    const cros = /CrOS/.test(navigator.userAgent),
      learn = id === 1 && tutorial({ hud: game.hud, device: () => (input.isTouch() ? "touch" : cros ? "pad" : "pc"), key: w?.code ?? "solo" });
    // 장 전환 컷신(PRD 13장): 방에서는 서버가 시작 시각을 보내고(서버 시각), 혼자 할 때는 장이 끝나면 바로 튼다.
    // 혼자 할 때는 컷신이 끝나면 다음 장을 바로 불러온다(방에서는 서버가 다음 장 welcome을 보낸다)
    const tr = chapterTransition({ renderer, render: () => wash(scene, camera), game, player, room, chapter: id, onEnd: () => !online && CHAPTERS[id + 1] && setTimeout(() => changeChapter(id + 1), 1500) }),
      serverNow = () => online.net.serverNow(),
      soloNow = () => performance.now(),
      bossCamera = new T.Vector3(),
      intro = (def) => def === CUTS.bossIntro;
    let bossShown = false;
    const showBoss = (banner) => {
      if (bossShown) return;
      bossShown = true;
      world.palace.descend(5);
      uni.farFill.value = 1;
      if (!room) {
        game.soloBoss();
        game.block(false);
      }
      game.hud.state("boss");
      if (banner) game.hud.ribbon("보스가 내려왔어요!");
    };
    const cut = cutPlayer({ camera, handlers: world.palace ? {
      ...tr.handlers,
      begin(def) {
        if (intro(def)) game.aim(false);
        tr.handlers.begin();
        if (intro(def)) bossCamera.copy(camera.position);
        else world.palace.descend(5);
      },
      frame(def, t) {
        if (!intro(def)) return world.palace.purify(t);
        world.palace.descend(t);
        uni.farFill.value = T.MathUtils.smoothstep(t, .5, 4.8);
      },
      snapPage(e, since) {
        world.palace.purify(e.at);
        uni.farFill.value = 1;
        tr.handlers.snapPage(e, since);
      },
      end(def) {
        if (!intro(def)) {
          world.palace.purify(def.dur);
          return tr.handlers.end();
        }
        camera.position.copy(bossCamera);
        camera.lookAt(controls.target);
        controls.update();
        showBoss(true);
      },
    } : tr.handlers });
    if (room) {
      room.onCut = (m) => {
        if (m.t !== "cutsceneSkip") cut.play(m.id, m.at, serverNow);
        if (m.t === "cutsceneSkip" || m.skipped) cut.skip();
      };
      if (world.palace) {
        room.onBoss = (banner = true) => {
          if (cut.id() === "bossIntro") cut.skip();
          else showBoss(banner);
        };
        if (w.phase === "boss") showBoss(false);
      }
      if (w.cut) room.onCut({ t: "cutscene", ...w.cut });
    } else if (world.palace) {
      game.onBossReady(() => cut.play("bossIntro", soloNow() + 500, soloNow));
      game.onPurified(() => cut.play("ch3end", soloNow() + 500, soloNow));
    }
    else game.onClear(() => cut.play(`ch${id}end`, soloNow() + 500, soloNow));
    ch = { id, scene, world, player, game, input, free, room, spirits, learn, cut, tr, skip };
    game.quality(TIERS[quality.tier()]);
    settings(game.settings());
    Object.assign(window.lab, { paint: game, input, world, room, learn: ch.learn, cut });
    last = performance.now();
    quality.reset();
  }
  // 장 지우기: 칠하기·입력의 리스너와 화면 표시를 걷고 장면을 GPU에서 내린다.
  function unload() {
    if (!ch) return;
    quality.chapterEnd();
    ch.room?.dispose();
    ch.tr.dispose();
    ch.cut.dispose();
    ch.spirits?.dispose();
    ch.game.dispose();
    ch.input.dispose();
    clearTests();
    disposeScene(ch.scene);
    ch = null;
  }
  const axis = new T.Vector3(),
    side = new T.Vector3();

  function frame(now) {
    requestAnimationFrame(frame);
    let raw = now - last,
      dt = Math.min(0.1, raw / 1000);
    last = now;
    time += dt;
    if (!ch) return;
    const { scene, world, player, game, input, free } = ch;
    quality.frame(raw, now);
    ch.tr.update(dt);
    world.palace?.update(dt);
    // 컷신 중에는 카메라를 재생기가 잡고, 걷기·조준·카메라 끌기는 쉰다(칠하기 번짐·정령·다른 학생은 계속 돈다)
    if (ch.cut.active()) {
      game.update(dt);
      ch.spirits?.update(dt, { x: px, z: pz });
      ch.room?.update(dt, { x: px, z: pz, yaw: player.rotation.y, pitch: 0, act: 0 });
      uni.clock.value = time;
      ch.cut.update();
      wash(scene, camera);
      return;
    }
    // 키보드는 걷기 3, Shift 달리기 5. 조이스틱은 민 만큼 0~4(첫 값, M0 시험에서 정함).
    input.update(dt);
    let still = game.paused() || game.frozen() || (ch.id === 3 && game.hud.state() === "cutscene"),
      dx = still ? 0 : input.move.x,
      dz = still ? 0 : input.move.y,
      push = Math.hypot(dx, dz),
      speed = input.isTouch() ? 4 * push : input.run() ? 5 : 3;
    camera.getWorldDirection(axis);
    axis.y = 0;
    axis.normalize();
    side.crossVectors(axis, camera.up).multiplyScalar(dx).addScaledVector(axis, dz).normalize().multiplyScalar(dt * speed);
    // 시험용(lab.walk): 그 자리까지 걷기 3m/s로 간다. 방에서는 순간 이동을 서버가 되돌리므로 걸어서 옮긴다.
    if (autoTo && !still) {
      side.set(autoTo[0] - px, 0, autoTo[1] - pz);
      let d = side.length();
      if (d < 0.05) (autoTo = null), side.set(0, 0, 0);
      else side.multiplyScalar(Math.min(d, dt * 3) / d), (dx = side.x || 1e-6);
    }
    // 막히면 한 축씩만 움직여 벽을 따라 미끄러지게 한다.
    let nx = px + side.x,
      nz = pz + side.z;
    if (!free(nx, nz)) {
      if (free(nx, pz)) (nz = pz), side.setZ(0);
      else if (free(px, nz)) (nx = px), side.setX(0);
      else side.set(0, 0, 0);
    }
    if (side.lengthSq() > 0) {
      camera.position.add(side);
      controls.target.add(side);
      px = nx;
      pz = nz;
    }
    let p = pose({ x: px, z: pz, phase: 0, angle: 0 }, time, dx || dz ? "이동" : "대기");
    player.position.set(px, game.frozen() ? floorY(Math.hypot(px, pz)) : p.y, pz);
    player.rotation.z = game.frozen() ? 0 : p.tilt;
    player.scale.set(1 / p.stretch, p.stretch, 1).multiplyScalar(0.82);
    if (game.frozen()) player.scale.setScalar(.82);
    if (dx || dz) player.rotation.y = Math.atan2(side.x, side.z);
    ch.room?.update(dt, { x: px, z: pz, yaw: player.rotation.y, pitch: game.view().pitch, act: dx || dz ? 1 : 0 });
    let t0 = performance.now();
    game.update(dt);
    ch.spirits?.update(dt, { x: px, z: pz });
    if (ch.learn) ch.learn.update(dt, { x: px, z: pz }, game.state(), game.hud.state() === "play" && !game.hud.root.classList.contains("paused"));
    let t1 = performance.now();
    uni.clock.value = time;
    if (!game.aiming()) controls.update();
    // 카메라가 나무·집 속으로 들어가면 바라보는 지점 쪽으로 당긴다.
    for (let k = 0; k < 20; k++) {
      let { x, z } = camera.position;
      if (camera.position.distanceTo(controls.target) < 2.6) break;
      if (world.obstacles.every(([ox, oz, r, top]) => camera.position.y > top + 0.3 || Math.hypot(x - ox, z - oz) > r + 0.4)) break;
      camera.position.lerp(controls.target, 0.12);
    }
    camera.updateMatrixWorld();
    let t2 = performance.now();
    wash(scene, camera);
    // 시험용(M0): lab.rec가 배열이면 프레임마다 부분별 ms를 쌓는다. render에는 격자 GPU 업로드가 들어 있다.
    if (window.lab?.rec) lab.rec.push({ dt: raw, update: t1 - t0, render: performance.now() - t2, ...game.prof() });
  }
  document.addEventListener("visibilitychange", () => quality.reset());
  let loading = Promise.resolve(),
    autoTo = null;
  window.lab = {
    camera,
    quality,
    renderer,
    walk: (x, z) => (autoTo = [x, z]),
    walking: () => !!autoTo,
    pos: () => [px, pz],
    // 시험용: 장을 지우고 다시 불러온다(누수 확인)
    reload(id = ch?.id ?? 1) {
      return (loading = loading.then(() => (unload(), load(id)))); // 겹쳐 불러도 차례로
    },
    // 굽기(tools/bake.mjs): 지금 장면의 표면 격자와 물체 목록을 파일 내용으로
    bake() {
      let st = ch.world.stage,
        { occ, triangles } = sceneSurface(ch.scene, ch.skip, st.min, st.cells);
      return Array.from(packBake({ min: st.min, cells: st.cells, triangles, things: st.things, backdrop: st.backdrop, zones: st.zones, obstacles: ch.world.obstacles }, occ));
    },
    controls,
    // 시험용: 플레이어를 옮기고 카메라를 뒤에 붙인다
    go(x, z, look = Math.PI) {
      px = x;
      pz = z;
      controls.target.set(x, 1.05, z);
      camera.position.set(x - Math.sin(look) * 3.8, 2.4, z - Math.cos(look) * 3.8);
    },
  };
  // 처음 장: 방은 서버가 정한 장(welcome.chapter), 혼자는 ?ch=번호(시험용)
  await (loading = load(online?.welcome.chapter ?? (+new URLSearchParams(location.search).get("ch") || 1)));
  requestAnimationFrame(frame);

  // 장 넘어가기(PRD 13장 8~9): 다음 장 삽화(책)를 띄운 채 지금 장을 지우고 새 장을 지은 뒤, 책장 속으로 들어가며 삽화가 걷힌다.
  // 방에서는 서버가 새 장 welcome을 보내면(장 번호가 다르면) 바꾸고, 그동안 온 메시지(스냅숏 등)는 모았다가 새 장에 넘긴다.
  let queue = null;
  async function changeChapter(n, w = null) {
    queue = [];
    if (w) online.welcome = w;
    let book = ch?.tr.keepBook();
    try {
      await (loading = loading.then(() => (unload(), load(n))));
    } catch (e) {
      // 다음 장 파일을 못 받았다(교실 30대가 한꺼번에 받는 순간 등): 잠시 뒤 새로고침하면 재접속 표로 같은 자리·새 장으로 돌아온다
      console.error(e);
      queue = null;
      setTimeout(() => location.reload(), 2000);
      return;
    } finally {
      if (book) {
        book.classList.add("enter");
        setTimeout(() => book.remove(), 1600);
      }
      let q = queue;
      queue = null;
      for (let [bin, m] of q ?? []) route(bin, m);
    }
  }
  function route(bin, m) {
    if (queue) return void queue.push([bin, m]);
    if (!bin && m.t === "welcome" && ch && m.chapter && m.chapter !== ch.id && CHAPTERS[m.chapter]) return void changeChapter(m.chapter, m);
    bin ? ch?.room?.binary(m) : ch?.room?.message(m);
  }
  window.lab.chapter = (n) => changeChapter(n); // 시험용(혼자): 다음 장으로
  return { message: (m) => route(0, m), binary: (b) => route(1, b) };
}
if (document.body.dataset.page !== "play") start();
