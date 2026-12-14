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
import { freeCamera } from "./freecam.js";
import { connect } from "./net.js";
import { testRow, clearTests } from "./testpanel.js";
import { qualityManager, TIERS } from "./quality.js";
import { onlineRoom } from "./online.js";
import { minimap } from "./minimap.js";
import { shotSeed, figureLook, EMOTES } from "./protocol.js";
import { spiritLife } from "./spirits.js";
import { tutorial } from "./tutorial.js";
import { cutPlayer } from "./cutplayer.js";
import { CUTS, END } from "./cutscenes.js";
import { chapterTransition, pages } from "./transition.js";
import { buildNightVillage, nightWalk, plazaView, villageCeremony } from "./village-night.js";
import { COUNT_MS, photoSeat, plazaSeat } from "./ceremony.js";
import { prologue } from "./prologue.js";
import { endingScene, shrink } from "./ending.js";
import { sound } from "./sound.js"; // 소리(M7)
import { L } from "./lines.js"; // 게임 속 글은 대사.md에서 읽는다

// 장 목록(설계 3장). 장마다 장면을 짓는 함수와 미리 구운 표면 격자 주소. 2장부터 여기에 더한다.
const CHAPTERS = {
  1: { build: buildForest, bake: "/chapters/ch1.bake.bin" },
  2: { build: buildVillage, bake: "/chapters/ch2.bake.bin" },
  3: { build: buildPalace, bake: "/chapters/ch3.bake.bin" },
  4: { build: buildNightVillage },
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
export async function start({ online = null, watch = false } = {}) {
  flatGround(true);
  syncArt();
  uni.village.value = 0;
  // 화면에는 후처리(watercolor) 판 한 장만 그린다. 장면은 그쪽 판에 그리므로 캔버스의 계단 지우기·투명·깊이는 쓰이지 않는다(끄면 낮은 품질 단계에서 그만큼 덜 든다).
  const renderer = new T.WebGLRenderer({ alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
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
  let enteringBook = false;
  if (watch) document.body.classList.add("watchStage");
  const cam = watch ? freeCamera({
    camera, canvas: renderer.domElement,
    active: () => !!ch && !enteringBook && !ch.cut.active() && !ch.game.hud.settingsOpen(),
    sensitivity: () => ch.game.settings().mouse,
    peers: () => ch?.room?.peers,
    onControl: () => ch?.leaveCover(),
  }) : null;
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
    if (ch.input) ch.input.opts.look = v.touch;
    if (v.quality !== quality.mode()) quality.setMode(v.quality);
  };

  let px = 0,
    pz = 0,
    time = 0,
    last = performance.now();
  const params = new URLSearchParams(location.search);
  const preview = !online && params.get("scene") === "return",
    endTest = !online && params.get("scene") === "ending"; // 시험 길: 밤 마을에서 바로 엔딩(반 친구 11명과)
  // 혼자 놀기: 1장으로 처음 시작하면 프롤로그를 보여 준다(?ch=번호 시험 주소와 ?prologue=0은 바로 장으로)
  let soloIntro = !online && !preview && !endTest && !params.has("ch") && params.get("prologue") !== "0";
  // 장 불러오기: 새 장면에 장을 짓고, 구운 격자를 받아 칠하기·입력을 붙인다.
  async function load(id) {
    const def = CHAPTERS[id],
      night = id === 4,
      scene = new T.Scene(),
      world = await def.build(scene),
      player = watch ? null : new T.Mesh(figure(0, 0, online ? figureLook(online.welcome.look) : { hat: 2, color: "#c32c45", accessory: 3 }), material({ FIGURE: 1 }));
    // 연출에서 손 흔들기와 보이기 상태를 다룬다. 관전 중에는 장면에 올리지 않는 빈 객체를 쓴다.
    const actor = player ?? new T.Object3D();
    if (player) {
      player.material.uniforms = { ...uni, gesture: { value: 0 } };
      scene.add(player);
    } else actor.material = { uniforms: { gesture: { value: 0 } } };
    const soloSeat = night && plazaSeat(0, preview || endTest ? 12 : 1);
    [px, pz] = online?.welcome.pos ?? (night ? [soloSeat.x, soloSeat.z] : world.spawn);
    // 출발 때 보는 방향(장마다, 기본은 -z). 카메라는 눈사람 뒤 3.8m, 오른쪽으로 1.2m
    const face = night ? online?.welcome.yaw ?? soloSeat.yaw : world.face ?? Math.PI;
    if (player) {
      player.rotation.y = face;
      let palace = world.palace, back = palace ? 6.8 : 3.8, side = palace ? .65 : 1.2;
      controls.target.set(px, palace ? 1.8 : 1.05, pz);
      camera.position.set(px - Math.sin(face) * back - Math.cos(face) * side, palace ? 3.05 : 2.4, pz - Math.cos(face) * back + Math.sin(face) * side);
      camera.lookAt(controls.target);
      player.position.set(px, 0, pz);
      player.scale.setScalar(0.82);
    } else {
      controls.enabled = false;
      cam.overview(world);
    }
    const home = cam?.home ?? { pos: camera.position.clone(), look: controls.target.clone() };
    // 미리 구운 표면 격자(설계 4-1). ?bake로 열면 굽기 도구가 쓰도록 굽지 않은 채로 시작한다.
    if (def.bake && !params.has("bake"))
      world.bake = await fetch(def.bake)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((b) => b && parseBake(b))
        .catch(() => null);
    const w = online?.welcome,
      net = online && !watch ? {
        seed: (no) => shotSeed(w.seed, w.id, no),
        shot: (no, cell, mob, orb, rescue) => online.net.send({ t: "shot", no, cell, mob, orb, rescue }),
        snow: (no, ray) => online.net.send({ t: "snow", no, ray }),
      } : online ? {} : null;
    const skip = [player, world.palace?.root].filter(Boolean);
    let input, room;
    const inputActive = () => !enteringBook && game.hud.state() !== "cutscene";
    const game = night ? nightWalk({ scene, camera, controls, player, canvas: renderer.domElement, net, onSettings: settings })
      : paintGame({ scene, camera, controls, renderer, world, player, skip, isWalk: () => true, isBook: () => true,
        inputActive, onSettings: settings, onSettingsOpen: () => input?.cancel(), net, watch,
        hasClassmates: () => room ? [...room.peers.values()].some((o) => o.mesh.visible)
          : w?.peers.some((p) => p.id !== w.id && p.online) });
    if (!watch) input = inputManager({ canvas: renderer.domElement, camera, paint: game, onEmote: setEmote, active: () => inputActive() && !game.paused() });
    if (!night) {
      testRow("진행 표시", [["A 띠", "A"], ["B 카드", "B"]], () => game.progressUi(), (k) => game.progressUi(k));
      let preset = 0;
      testRow("진행", [0, 0.1, 0.5, 0.8, 0.95, 1].map((v) => [Math.round(v * 100) + "%", v]), () => preset, (v) => game.complete((preset = v)));
      if (world.palace) testRow("보스", [["50%", 0.5], ["정화", 1]], () => null, (v) => game.bossPointsForLab(v));
    }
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
    room = online && onlineRoom({ net: online.net, welcome: w, scene, camera, game, hud: game.hud, setPos, player, watch });
    if (night && room) game.targets = () => [...room.peers.values()].filter((o) => o.mesh.visible).map((o) => o.mesh.position);
    // 장마다 빛 색(시간대, 아트 5장)과 정령
    syncArt();
    if (world.light) for (let [k, v] of Object.entries(world.light)) uni[k].value.set(v);
    const spirits = world.spirits && spiritLife(world.spirits, { camera, things: game.core?.things ?? [], awake: night });
    // 1장 조작 익히기: 입력 방식에 따라 문구가 바뀐다(UI 8장)
    const cros = /CrOS/.test(navigator.userAgent),
      device = () => (watch ? "watch" : input.isTouch() ? "touch" : cros ? "pad" : "pc"),
      learn = !watch && id === 1 && tutorial({ hud: game.hud, device, key: w?.code ?? "solo" });
    // 프롤로그(PRD 9장): 방은 시작 전(대기)이거나 프롤로그 중에 들어왔을 때, 혼자는 처음 1장일 때. 왕국은 지금부터 지어 둔다.
    const opening = id === 1 && (online ? w.phase === "wait" || w.cut?.id === "prologue" : soloIntro);
    let pro = opening ? prologue({ renderer, camera, scene, player: actor, room, solo: !online, onSkip: () => cut.skip(), dispose: disposeScene }) : null;
    const closePrologue = () => {
      pro?.end();
      pro = null;
    };
    soloIntro = false;
    // 장 전환 컷신(PRD 13장): 방에서는 서버가 시작 시각을 보내고(서버 시각), 혼자 할 때는 장이 끝나면 바로 튼다.
    // 혼자 할 때는 컷신이 끝나면 다음 장을 바로 불러온다(방에서는 서버가 다음 장 welcome을 보낸다)
    const tr = chapterTransition({ renderer, render: () => wash(scene, camera), game, player: actor, room, chapter: id, onEnd: () => !online && CHAPTERS[id + 1] && setTimeout(() => changeChapter(id + 1), 1500) }),
      serverNow = () => online.net.serverNow(),
      soloNow = () => performance.now(),
      bossCamera = new T.Vector3(),
      intro = (def) => def === CUTS.bossIntro,
      opening3 = (def) => def === CUTS.ch3intro; // 3장 시작 안내(봉인석 → 방패)
    const ceremony = night && villageCeremony(scene, game.hud, preview || endTest),
      now = room ? serverNow : soloNow;
    let nightState, bossShown = false, theEnd = null, festSince = 0, endButton = null, coverCamera, nightLook;
    // 엔딩 쪽 그림(점등식 3, 축제 4): 지금 장면을 그려 작은 캔버스로(메모리만)
    const grab = (k) => {
      wash(scene, camera);
      pages[k] = shrink(renderer.domElement);
    };
    // 엔딩(PRD 16장): 단체사진에 나올 눈사람(나, 반 친구, 혼자 놀기 시험 친구)과 학급명
    const figures = () => [
      ...(player ? [{ key: "me", mesh: player, name: w?.name ?? "나" }] : []),
      ...(room ? [...room.peers].map(([id, o]) => ({ key: id, mesh: o.mesh, name: o.label.textContent })) : []),
      ...(ceremony?.others ?? []).map((mesh, i) => ({ key: "o" + i, mesh, name: `친구 ${i + 1}` })),
    ];
    function startEnding() {
      if (theEnd) return;
      if (watch) nightLook = [uni.nightVillage.value, uni.shadow.value.clone(), uni.lamp.value.clone(), uni.pools.value];
      if (!room) {
        // 혼자: 서버 대신 같은 규칙(명단 순서 반원 3줄)으로 자리를 잡는다
        const n = Number(!!player) + ceremony.others.length;
        if (player) {
          const seat = photoSeat(0, n);
          setPos(seat.x, seat.z);
          player.rotation.y = seat.yaw;
        }
        ceremony.others.forEach((m, i) => {
          const s = photoSeat(i + Number(!!player), n);
          m.position.set(s.x, 0, s.z);
          m.rotation.y = s.yaw;
        });
      }
      endButton?.remove();
      theEnd = endingScene({ scene, camera, canvas: renderer.domElement, render: wash, figures, cls: () => nightState.cls ?? params.get("cls")?.slice(0, 20) ?? "우리 반", onSkip: room ? null : () => cut.skip() });
    }
    function leaveCover() {
      if (!coverCamera) return;
      coverCamera = null;
      uni.nightVillage.value = nightLook[0];
      uni.shadow.value.copy(nightLook[1]);
      uni.lamp.value.copy(nightLook[2]);
      uni.pools.value = nightLook[3];
      theEnd.dispose();
    }
    function walkView() {
      controls.target.set(px, 1.05, pz);
      const yaw = player.rotation.y;
      camera.position.set(px - Math.sin(yaw) * 4.2, 2.7, pz - Math.cos(yaw) * 4.2);
      camera.lookAt(controls.target);
      controls.update();
    }
    function syncNight(patch, ribbon = false) {
      const was = nightState?.phase;
      nightState = { ...nightState, ...patch };
      const { phase, cut: playing } = nightState;
      ceremony.sync(nightState, ribbon);
      game.hud.state(phase === "return" ? "cutscene" : phase === "ended" ? "ending" : phase);
      controls.enabled = !watch && phase === "festival";
      if (phase === "festival" && was !== "festival") festSince = performance.now();
      if (playing) cut.play(playing.id, playing.at, now);
      else {
        if (cut.active()) cut.skip();
        if (phase === "ended") theEnd || cut.play("ending", now() - CUTS.ending.dur * 1000, now); // 표지 뒤에 들어옴: 끝 상태로 바로
        else if (!watch && phase !== "festival") plazaView(camera, controls);
        else if (!watch && was !== "festival") walkView(); // 축제 시간 같은 소식에는 카메라를 그대로 둔다
      }
    }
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
      if (input?.isTouch()) game.hold(true);
      if (banner) game.hud.ribbon(L("H-19", "보스가 내려왔어요!"));
    };
    const handlers = night ? {
      begin(def) {
        if (def === CUTS.ending) startEnding();
      },
      frame(def, t) {
        if (def !== CUTS.ending) return;
        theEnd.frame(t);
        if (t >= END.back - 0.8 && t < END.back) document.getElementById("endingStill").style.opacity = "1";
      },
      snapPage(e, since) {
        if (since < 1 && !pages[e.page]) grab(e.page); // 점등식 쪽: 제때 본 화면만
      },
      end(def) {
        if (def === CUTS.ending) {
          theEnd.frame(def.dur);
          if (watch) coverCamera = camera.clone();
          if (!room) syncNight({ phase: "ended", cut: null });
          return;
        }
        if (room) return;
        if (def === CUTS.return) syncNight({ phase: "lighting", cut: { id: "lightingPrep", at: now() + 250 } });
        else if (def === CUTS.lightingPrep) syncNight({ cut: null }, true);
        else syncNight({ phase: "festival", cut: null });
      },
    } : world.palace ? {
      ...tr.handlers,
      begin(def) {
        input?.cancel();
        if (intro(def) || opening3(def)) game.aim(false);
        tr.handlers.begin();
        if (intro(def)) bossCamera.copy(camera.position);
        else if (!opening3(def)) world.palace.descend(5);
      },
      // 시범: 봉인석을 잠깐 켜서(하나 또는 all 넷) 빛줄기와 방패가 벗겨지는 모습을 보이고, 끝나면 되돌린다(건너뛰면 켜지 않는다)
      sealDemo(e, since) {
        for (const i of e.all ? [0, 1, 2, 3] : [1]) world.palace.seal(i, e.on && since < 2, true);
      },
      frame(def, t) {
        if (opening3(def)) return;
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
        if (opening3(def)) {
          if (!watch) controls.update();
          if (!room) game.block(false), game.hud.state("play");
          return;
        }
        if (!intro(def)) {
          world.palace.purify(def.dur);
          return tr.handlers.end();
        }
        camera.position.copy(bossCamera);
        camera.lookAt(controls.target);
        if (!watch) controls.update();
        showBoss(true);
      },
    } : pro ? {
      ...tr.handlers,
      frame: (def, t) => def === CUTS.prologue && pro?.frame(t),
      end(def) {
        if (def !== CUTS.prologue) return tr.handlers.end();
        closePrologue();
        if (!room) {
          game.block(false);
          game.hud.state("play");
        } // 방에서는 서버의 phase "play"가 연다
        game.hud.goal(world.stage.goal); // 「제1장 · 색을 잃어버린 겨울 숲」 제목이 다시 크게 뜨고 조작이 시작된다
      },
    } : tr.handlers;
    const cut = cutPlayer({ camera, handlers: watch ? {
      ...handlers,
      begin(def) {
        cam.suspend();
        handlers.begin?.(def);
      },
      end(def) {
        handlers.end?.(def);
        if (!cut.active()) cam.overview();
      },
    } : handlers, home: () => home, device });
    if (night) {
      player?.position.set(px, 0, pz);
      if (room) {
        if (watch) room.update(0);
        room.onNight = (m) => {
          if (m.t === "countdown") syncNight({ countAt: m.at });
          if (m.t === "festivalTime") syncNight({ festivalEnd: m.end });
          if (m.t === "cls") nightState.cls = m.cls; // 선생님이 학급명을 바꿈(표지)
          if (m.t === "phase") syncNight({ phase: m.phase, cut: null }, m.phase === "lighting" && nightState.cut?.id === "lightingPrep");
          if (m.t === "welcome") {
            if (player) {
              setPos(...m.pos);
              player.rotation.y = m.yaw;
            }
            syncNight(m);
          }
        };
        room.onCut = (m) => {
          if (m.t === "cutsceneSkip") cut.skip();
          else syncNight({ cut: { id: m.id, at: m.at } });
        };
      }
      syncNight(w ?? (endTest ? { phase: "ending", cut: { id: "ending", at: now() + 500 }, countAt: null } : { phase: "return", cut: { id: "return", at: now() + 500 }, countAt: null }));
      if (!room && !endTest) {
        // 혼자 놀기 축제 → 엔딩(방에서는 선생님이 누른다)
        endButton = document.createElement("button");
        endButton.className = "soloLights";
        endButton.textContent = "엔딩 보기";
        endButton.hidden = true;
        endButton.onclick = () => syncNight({ phase: "ending", cut: { id: "ending", at: now() + 500 } });
        game.hud.root.append(endButton);
      }
      if (!room && !preview && !endTest) {
        const button = document.createElement("button");
        button.className = "soloLights";
        button.textContent = "카운트다운 시작";
        button.hidden = true;
        button.onclick = startCountdown;
        game.hud.root.append(button);
        ceremony.button = button;
      }
    } else if (room) {
      room.onCut = (m) => {
        if (!m) {
          if (cut.active()) cut.skip();
          else closePrologue();
          return;
        }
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
      if (!watch && !preview) cut.play("ch3intro", soloNow() + 1800, soloNow); // 책장 속으로 들어가는 1.6초 뒤
      game.onBossReady(() => cut.play("bossIntro", soloNow() + 500, soloNow));
      game.onPurified(() => cut.play("ch3end", soloNow() + 500, soloNow));
    }
    else game.onClear(() => cut.play(`ch${id}end`, soloNow() + 500, soloNow));
    if (pro && !room) cut.play("prologue", soloNow() + 300, soloNow);
    function startCountdown() {
      if (!room && ceremony?.waiting()) syncNight({ countAt: now() + 500 });
    }
    function nightFrame() {
      if (!room && !nightState.cut && nightState.phase === "lighting" && nightState.countAt != null && now() >= nightState.countAt + COUNT_MS)
        syncNight({ cut: { id: "lightUp", at: nightState.countAt + COUNT_MS } });
      ceremony.draw(now());
      if (ceremony.button) ceremony.button.hidden = !ceremony.waiting();
      if (room) room.cheer = ceremony.cheer();
      if (theEnd && !cut.active() && (!watch || coverCamera)) theEnd.frame(CUTS.ending.dur); // 표지에서 멈춘 뒤에도 그린다
      if (endButton) endButton.hidden = nightState.phase !== "festival";
      if (nightState.phase === "festival" && !pages[4] && performance.now() - festSince > 10000) grab(4); // 축제 쪽: 10초 즐긴 뒤
    }
    const enterState = game.hud.state(), orbitEnabled = controls.enabled;
    if (enteringBook) {
      game.hud.state("cutscene");
      controls.enabled = false;
    }
    const mini = !watch && player && game.core ? minimap({ id, world, game, room, camera, player }) : null; // 1~3장(지도가 있는 장)
    ch = { id, scene, world, player, game, input, free, room, spirits, learn, cut, tr, skip, ceremony, nightFrame, pro, closePrologue, leaveCover, mini,
      openBook() {
        game.hud.state(enterState);
        game.hud.goal();
        controls.enabled = orbitEnabled;
      },
      view: () => theEnd?.view(), cover: () => coverCamera, endingDispose: () => theEnd?.dispose() };
    game.quality(TIERS[quality.tier()]);
    settings(game.settings());
    Object.assign(window.lab, { chId: id, paint: game, input, world, room, learn: ch.learn, cut, countdown: night && startCountdown, ending: () => theEnd && { ...theEnd.info(), t: cut.time(), view: theEnd.view() ? "desk" : "village" }, ceremony: night && (() => ({ ...nightState, now: now(), star: ceremony.star(), reach: uni.goldenReach.value })) });
    last = performance.now();
    quality.reset();
  }
  // 장 지우기: 칠하기·입력의 리스너와 화면 표시를 걷고 장면을 GPU에서 내린다.
  function unload() {
    if (!ch) return;
    quality.chapterEnd();
    ch.room?.dispose();
    ch.mini?.dispose();
    ch.tr.dispose();
    ch.cut.dispose();
    ch.closePrologue();
    ch.endingDispose();
    ch.spirits?.dispose();
    ch.game.dispose();
    if (ch.input) ch.input.dispose();
    clearTests();
    disposeScene(ch.scene);
    ch = null;
  }
  const axis = new T.Vector3(),
    side = new T.Vector3(),
    cameraRay = new T.Vector3(),
    cameraPoint = new T.Vector3(),
    orbitView = camera.clone();

  // 어깨에서 카메라까지 가장 먼저 만나는 표면 앞에 카메라를 둔다.
  function clearCamera(world, core, aimed) {
    const shoulder = controls.target;
    cameraRay.subVectors(camera.position, shoulder);
    const length = cameraRay.length();
    if (length < .2) return camera;
    cameraRay.divideScalar(length);
    const { x, y, z } = cameraRay, flat = x * x + z * z;
    let reach = length;
    if (flat > 1e-6) for (const [ox, oz, r, top] of world.obstacles) {
      const dx = shoulder.x - ox, dz = shoulder.z - oz;
      const along = -(dx * x + dz * z) / flat;
      if (along <= 0) continue;
      const radius = r + .2, offset2 = dx * dx + dz * dz - along * along * flat;
      if (offset2 >= radius * radius) continue;
      const half = Math.sqrt((radius * radius - offset2) / flat);
      let near = Math.max(0, along - half);
      const height = top + .2;
      if (y < 0) near = Math.max(near, (height - shoulder.y) / y);
      if (near <= along + half && shoulder.y + near * y <= height + 1e-6) reach = Math.min(reach, near);
    }
    // 줄기 바깥으로 나온 가지는 구운 표면에서도 찾는다.
    if (core) for (let t = .4; t <= reach; t += .2) {
      cameraPoint.copy(shoulder).addScaledVector(cameraRay, t);
      const { x, y, z } = cameraPoint;
      if (y > floorY(Math.hypot(x, z)) + .25 && core.occ[core.cell(x, y, z)]) {
        reach = t;
        break;
      }
    }
    if (reach >= length) return camera;
    // 전망 카메라의 회전 반경은 보관해 가린 곳을 벗어나면 원래 거리로 돌아간다.
    const view = aimed ? camera : orbitView.copy(camera, false);
    view.position.copy(shoulder).addScaledVector(cameraRay, Math.max(.18, reach - .14));
    return view;
  }
  // 감정 표현(UI 5장): 축제·대기 때 숫자 1~4나 감정 바퀴. 3초 동안 그 동작을 하고 동작 번호 2~5로 보낸다. 걸으면 멈춘다.
  let emote = null; // { act, until }
  function setEmote(k) {
    const state = ch?.game.hud.state();
    if (k && (!["festival", "wait"].includes(state) || ch.game.paused())) return;
    emote = k ? { act: k + 1, until: time + 3 } : null;
    ch.player.material.uniforms.gesture.value = emote?.act === 4 || emote?.act === 5 ? 1 : 0; // 손 흔들기·환호는 팔을 흔든다
  }

  // 소리(M7): 화면 종류에 맞는 기본값으로 켜고, 장면 음악·컷신 소리가 따라갈 게임 상태를 알려 준다(sound.js)
  sound.init(watch ? "watch" : online ? "student" : "solo");
  sound.follow(() => ch && { chapter: ch.id, state: ch.game.hud.state(), paused: ch.game.hud.root.classList.contains("paused"), cut: ch.cut.id(), t: ch.cut.time(), progress: ch.game.core?.progress(), at: [px, pz] });
  let frameId;
  function frame(now) {
    frameId = requestAnimationFrame(frame);
    let raw = now - last,
      dt = Math.min(0.1, raw / 1000);
    last = now;
    time += dt;
    if (!ch) return;
    const { scene, world, player, game, input, free } = ch;
    uni.foot.value.set(1e4, 1e4);
    quality.frame(raw, now);
    if (enteringBook) {
      wash(ch.view() ?? scene, camera);
      return;
    }
    ch.tr.update(dt);
    world.palace?.update(dt);
    if (watch) {
      if (ch.ceremony) ch.nightFrame();
      game.update(dt);
      ch.spirits?.update(dt, null, ch.ceremony && ch.ceremony.cheer());
      uni.clock.value = time;
      const cutting = ch.cut.active();
      if (cutting) {
        ch.room?.update(dt);
        ch.cut.update();
      } else {
        cam.update(dt);
        ch.room?.update(dt);
      }
      const cover = ch.cover();
      if (cover && cover.aspect !== camera.aspect) {
        cover.aspect = camera.aspect;
        cover.updateProjectionMatrix();
      }
      wash((cutting || cover ? ch.view() : null) ?? ch.pro?.view() ?? scene, cover ?? camera);
      return;
    }
    if (ch.ceremony) {
      ch.nightFrame();
      if (ch.cut.active() || game.hud.state() !== "festival") {
        const t = time, p = pose({ x: px, z: pz, phase: 0, angle: 0 }, t, ch.ceremony.cheer() ? "환호" : "대기");
        player.position.set(px, p.y, pz);
        player.rotation.z = p.tilt;
        player.scale.setScalar(.82);
        game.update(dt);
        ch.spirits.update(dt, null, ch.ceremony.cheer());
        ch.room?.update(dt, { x: px, z: pz, yaw: player.rotation.y, pitch: 0, act: 0 });
        uni.clock.value = time;
        ch.cut.update();
        wash(ch.view() ?? scene, camera); // 엔딩 찰칵 뒤에는 책상 장면
        return;
      }
    }
    // 컷신 중에는 카메라를 재생기가 잡고, 걷기·조준·카메라 끌기는 쉰다(칠하기 번짐·정령·다른 학생은 계속 돈다)
    if (ch.cut.active() || game.hud.state() === "cutscene") {
      const c0 = performance.now();
      game.update(dt);
      ch.spirits?.update(dt, { x: px, z: pz, quiet: true }); // 컷신 중에는 정령이 새로 말을 걸지 않는다(자막만)
      ch.room?.update(dt, { x: px, z: pz, yaw: player.rotation.y, pitch: 0, act: 0 });
      uni.clock.value = time;
      ch.cut.update();
      wash(ch.pro?.view() ?? scene, camera); // 프롤로그는 책상·왕국 장면을 따로 그린다
      if (window.lab?.rec) lab.rec.push({ dt: raw, update: performance.now() - c0, render: 0 }); // 성능 시험: 컷신도 잰다(CPU는 합쳐서)
      return;
    }
    // 키보드는 걷기 3, Shift 달리기 5. 조이스틱은 민 만큼 0~4(첫 값, M0 시험에서 정함).
    input.update(dt);
    let still = game.paused() || (ch.ceremony && ch.room?.paused()) || game.frozen?.() || (ch.id === 3 && game.hud.state() === "cutscene"),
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
    if (emote && (time > emote.until || dx || dz || !["festival", "wait"].includes(game.hud.state()))) setEmote(0);
    const jolt = game.surprised?.(player); // 눈덩이에 맞아 놀람(0.4초 흔들림)
    let p = pose({ x: px, z: pz, phase: 0, angle: 0 }, time, jolt ? "놀라기" : emote ? EMOTES[emote.act - 2] : dx || dz ? "이동" : "대기");
    player.position.set(px, game.frozen?.() ? floorY(Math.hypot(px, pz)) : p.y, pz);
    player.rotation.z = game.frozen?.() ? 0 : p.tilt + (jolt ? Math.sin(time * 45) * 0.15 : 0);
    player.scale.set(1 / p.stretch, p.stretch, 1).multiplyScalar(0.82);
    if (game.frozen?.()) player.scale.setScalar(.82);
    if (dx || dz) player.rotation.y = Math.atan2(side.x, side.z);
    ch.room?.update(dt, { x: px, z: pz, yaw: player.rotation.y, pitch: game.view().pitch, act: dx || dz ? 1 : emote?.act ?? 0 });
    let t0 = performance.now();
    game.update(dt);
    ch.spirits?.update(dt, { x: px, z: pz }); // 밤 마을 축제에서도 다가가면 돌아보고 인사한다
    if (ch.learn) ch.learn.update(dt, { x: px, z: pz }, game.state(), game.hud.state() === "play" && !game.hud.root.classList.contains("paused"));
    let t1 = performance.now();
    uni.clock.value = time;
    const aimed = game.aiming?.();
    if (!aimed) controls.update();
    const view = clearCamera(world, game.core, aimed);
    view.updateMatrixWorld();
    let t2 = performance.now();
    // 좁은 곳에 끼어 카메라가 내 눈사람 몸 안까지 당겨지면 이 화면에서만 내 눈사람을 숨긴다(1인칭처럼 보인다)
    const inside = Math.hypot(view.position.x - player.position.x, view.position.y - player.position.y - .9, view.position.z - player.position.z) < .85;
    if (inside) player.visible = false;
    if (player.visible) uni.foot.value.set(px, pz);
    wash(scene, view);
    if (inside) player.visible = true;
    // 시험용(M0): lab.rec가 배열이면 프레임마다 부분별 ms를 쌓는다. render에는 격자 GPU 업로드가 들어 있다.
    if (window.lab?.rec) lab.rec.push({ dt: raw, update: t1 - t0, render: performance.now() - t2, ...game.prof() });
  }
  document.addEventListener("visibilitychange", () => quality.reset());
  let loading = Promise.resolve(),
    autoTo = null;
  window.lab = {
    ...(watch ? { cam: cam.lab } : {}),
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
      return Array.from(packBake({ min: st.min, cells: st.cells, triangles, things: st.things, backdrop: st.backdrop, zones: st.zones, obstacles: ch.world.obstacles, spirits: (ch.world.spirits ?? []).filter((s) => s.kind !== "tree").map((s) => [s.x, s.z, s.r]) }, occ));
    },
    controls,
    sound, // 시험·검수용: lab.sound.state()
    // 시험용: 플레이어를 옮기고 카메라를 뒤에 붙인다
    go(x, z, look = Math.PI) {
      px = x;
      pz = z;
      controls.target.set(x, 1.05, z);
      camera.position.set(x - Math.sin(look) * 3.8, 2.4, z - Math.cos(look) * 3.8);
    },
  };
  // 처음 장: 방은 서버가 정한 장(welcome.chapter), 혼자는 ?ch=번호(시험용)
  await (loading = load(online?.welcome.chapter ?? (preview || endTest ? 4 : +params.get("ch") || 1)));
  frameId = requestAnimationFrame(frame);
  if (cam) cam.showHelp();
  if (params.has("bench") && !watch) import("./bench.js").then((m) => (online ? m.runRoom : m.run)(window.lab)); // 크롬북 성능 시험(M8): 혼자 / 봇 29명 방

  // 장 넘어가기(PRD 13장 8~9): 다음 장 삽화(책)를 띄운 채 지금 장을 지우고 새 장을 지은 뒤, 책장 속으로 들어가며 삽화가 걷힌다.
  // 방에서는 서버가 새 장 welcome을 보내면(장 번호가 다르면) 바꾸고, 그동안 온 메시지(스냅숏 등)는 모았다가 새 장에 넘긴다.
  let queue = null;
  async function changeChapter(n, w = null) {
    queue = [];
    if (w) online.welcome = w;
    let book = ch?.tr.keepBook();
    enteringBook = !!book;
    if (book) {
      autoTo = null;
      ch.input?.cancel();
      cam?.suspend();
      ch.game.release();
    }
    try {
      await (loading = loading.then(() => (unload(), load(n))));
      if (book) {
        book.classList.add("enter");
        sound.play("dive", { volume: 0.8 }); // 소리(M7): 책장 속으로 들어간다
        await new Promise((resolve) => setTimeout(resolve, 1600));
        book.remove();
        ch?.openBook();
      }
    } catch (e) {
      // 다음 장 파일을 못 받았다(교실 30대가 한꺼번에 받는 순간 등): 잠시 뒤 새로고침하면 재접속 표로 같은 자리·새 장으로 돌아온다
      console.error(e);
      queue = null;
      setTimeout(() => location.reload(), 2000);
      return;
    } finally {
      if (enteringBook) book?.remove();
      enteringBook = false;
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
  return {
    message: (m) => route(0, m), binary: (b) => route(1, b),
    dispose() {
      cancelAnimationFrame(frameId);
      cam?.dispose();
      loading.then(() => {
        unload();
        controls.dispose();
        renderer.dispose();
        renderer.domElement.remove();
        removeEventListener("resize", resize);
        delete window.lab;
      });
    },
  };
}

function watchRoom() {
  const status = Object.assign(document.createElement("div"), { id: "watchStatus", className: "watchChip", role: "status" });
  document.body.append(status);
  const missing = "선생님 화면에서 방을 먼저 열어 주세요";
  let session;
  try { session = JSON.parse(localStorage.getItem("iceman.teacher")); } catch {}
  if (!session?.code || !session?.token) {
    status.textContent = missing;
    return;
  }
  let game, loading = false, stopped = false;
  const queue = [];
  function stop(text) {
    stopped = true;
    net.close();
    game?.dispose();
    status.hidden = false;
    status.textContent = text;
  }
  status.textContent = "교실 화면을 연결하는 중…";
  const net = connect({
    onOpen: (n) => n.send({ t: "watch", code: session.code, token: session.token }),
    onState(state) {
      if (stopped || state !== "lost") return;
      status.hidden = false;
      status.textContent = "서버와 다시 연결하는 중…";
    },
    async onMessage(m) {
      if (stopped) return;
      if (m.t === "replaced") return stop("다른 창에서 교실 화면을 열었어요");
      if (m.t === "closed" || (m.t === "error" && m.why === "nocode")) return stop(missing);
      if (m.t === "welcome") status.hidden = true;
      if (game) return game.message(m);
      if (loading) return void queue.push(m);
      if (m.t !== "welcome") return;
      loading = true;
      try {
        game = await start({ online: { net, welcome: m }, watch: true });
        if (stopped) return game.dispose();
        for (const item of queue) item instanceof ArrayBuffer ? game.binary(item) : game.message(item);
      } catch (e) {
        console.error(e);
        stop("교실 화면을 불러오지 못했어요. 새로고침해 주세요");
      } finally {
        queue.length = 0;
      }
    },
    onBinary(b) {
      if (stopped) return;
      if (game) game.binary(b);
      else if (loading) queue.push(b);
    },
  });
}

if (document.body.dataset.page !== "play") {
  const watch = new URLSearchParams(location.search).get("watch");
  if (watch === "room") watchRoom();
  else start({ watch: watch === "1" });
}
