import * as T from "three";
import { plazaCamera } from "./camera.js";
import { settings as s,
  looks, material, syncArt, rng, uni } from "./art.js";
import { buildWorld, floorY } from "./world.js";
import { Crowd, figure } from "./crowd.js";
import { pose } from "./motion.js";
import { effects } from "./festival.js";
import { Meter } from "./meter.js";
import { watercolor } from "./watercolor.js";
import { paintGame } from "./paintgame.js";
const $ = (id) => document.getElementById(id),
  styles = ["일반 로우폴리", "동화책 카툰", "애니메이션 카툰", "혼합형 NPR", "수채 동화"];
async function start() {
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  $("world").append(renderer.domElement);
  const wash = watercolor(renderer),
    draw = () => (s.style === 4 ? wash(scene, camera) : renderer.render(scene, camera));
  const scene = new T.Scene(),
    { camera, controls } = plazaCamera(renderer, s);
  const meter = new Meter(renderer),
    world = await buildWorld(scene),
    crowd = new Crowd(scene),
    fx = effects(scene);
  const player = new T.Mesh(
    figure(2, 0, { color: "#c32c45", accessory: 3 }),
    material({ FIGURE: 1 }),
  );
  scene.add(player);
  player.rotation.y = Math.PI;
  let playerX = 1.6,
    playerZ = 9.5,
    custom = { hat: 2, color: "#c32c45", accessory: 3 },
    playerAction = "대기",
    mode = "자유 활동",
    quantity = 300,
    instanced = true,
    epoch = 0,
    time = 0,
    frozen = false,
    walk = false,
    festivalStart = null,
    bookStart = null,
    last = performance.now(),
    gatherUntil = null;
  let avatarInk = new T.Mesh(player.geometry, material({ INK: 1, FIGURE: 1 }));
  let playerGesture = { value: 0 };
  player.material.uniforms = { ...uni, gesture: playerGesture };
  avatarInk.material.uniforms = { ...uni, gesture: playerGesture };
  player.add(avatarInk);
  const game = paintGame({ scene, camera, controls, renderer, world, player, skip: [player, crowd.group], isWalk: () => walk, isBook: () => s.style === 4 });
  const keys = new Set();
  const shadowGeo = new T.CircleGeometry(1, 24);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadows = new T.InstancedMesh(
    shadowGeo,
    new T.MeshBasicMaterial({
      color: "#645779",
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    }),
    1001,
  );
  shadows.frustumCulled = false;
  scene.add(shadows);
  const blob = new T.Object3D();
  let canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  let ctx = canvas.getContext("2d"),
    grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,238,171,.8)");
  grad.addColorStop(0.32, "rgba(254,198,113,.3)");
  grad.addColorStop(1, "rgba(255,194,98,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  let glowMat = new T.SpriteMaterial({
    map: new T.CanvasTexture(canvas),
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  });
  for (let i = 1; i < 15; i++) {
    let a = (i * Math.PI) / 7,
      obj = new T.Sprite(glowMat);
    obj.position.set(
      i === 14 ? 0 : 15.8 * Math.sin(a),
      i === 14 ? 11.65 : 2.65,
      i === 14 ? 0 : 15.8 * Math.cos(a),
    );
    obj.scale.setScalar(i === 14 ? 4 : 1.5);
    scene.add(obj);
  }
  let random = rng(972),
    starPos = new Float32Array(240 * 3);
  for (let i = 0; i < 240; i++) {
    let a = random() * 6.28,
      h = random() * 1.35;
    starPos.set(
      [
        85 * Math.cos(a) * Math.cos(h),
        80 * Math.sin(h) + 5,
        85 * Math.sin(a) * Math.cos(h),
      ],
      i * 3,
    );
  }
  let skyGeo = new T.BufferGeometry();
  skyGeo.setAttribute("position", new T.BufferAttribute(starPos, 3));
  scene.add(
    new T.Points(
      skyGeo,
      new T.PointsMaterial({ color: "#fff4db", size: 0.15 }),
    ),
  );
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5) * s.resolution);
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = s.fov;
    camera.updateProjectionMatrix();
  }
  resize();
  addEventListener("resize", resize);
  function buttons(id, values, initial, callback) {
    let container = $(id);
    values.forEach((v, i) => {
      let b = document.createElement("button");
      b.textContent = v;
      b.classList.toggle("active", i === initial);
      b.onclick = () => {
        for (let c of container.children) {
          c.classList.toggle("active", c === b);
          c.setAttribute("aria-pressed", c === b);
        }
        callback(i);
      };
      container.append(b);
    });
  }
  function field(id, title, options, value, fn) {
    let row = document.createElement("label");
    row.append(title);
    let el = document.createElement(
      Array.isArray(options) ? "select" : "input",
    );
    if (Array.isArray(options))
      options.forEach((v, i) => el.add(new Option(v, i)));
    else Object.assign(el, options);
    el.setAttribute("aria-label",title);
    if (el.type === "checkbox") el.checked = value;
    else el.value = value;
    el.oninput = () =>
      fn(
        el.type === "checkbox"
          ? el.checked
          : el.type === "color"
            ? el.value
            : Number(el.value),
      );
    row.append(el);
    $(id).append(row);
    return el;
  }
  function showPanel(show) {
    $("panel").hidden = !show;
    $("panelToggle").setAttribute("aria-expanded", show);
  }
  $("panelToggle").onclick = () => showPanel($("panel").hidden);
  $("close").onclick = () => showPanel(false);
  function setStyle(i) {
    s.style = i;
    Object.assign(s, looks[i] || looks.base);
    for (let [k, el] of Object.entries(fields))
      if (el.type !== "checkbox") el.value = s[k];
    syncArt();
  }
  buttons("styles", styles, s.style, setStyle);
  const counts = [0, 25, 50, 100, 200, 300, 500, 1000];
  buttons(
    "counts",
    counts.map((n) => n + "명"),
    5,
    (i) => {
      quantity = counts[i];
      crowd.set(quantity, instanced);
    },
  );
  let actions = ["정지", "이동", "집결", "자유 활동", "점프", "춤", "축제"];
  let actionSelect = field(
    "populationControls",
    "군중 행동",
    actions,
    3,
    (i) => {
      gatherUntil = null;
      mode = actions[i];
      crowd.set(quantity, instanced);
      epoch = time;
      if (mode === "축제") festival();
      else festivalStart = null;
    },
  );
  field(
    "populationControls",
    "렌더링 경로",
    ["인스턴싱", "개별 메시"],
    0,
    (i) => {
      instanced = i === 0;
      crowd.set(quantity, instanced);
    },
  );
  function rebuild() {
    let old = player.geometry;
    player.geometry = avatarInk.geometry = figure(0, 0, custom);
    old.dispose();
  }
  for (let [name, key, opts] of [
    ["모자", "hat", ["실크햇", "방울모자", "산타모자"]],
    ["표정", "face", ["동그란 눈", "웃는 눈", "작은 눈"]],
    ["소품", "accessory", ["없음", "안경", "귀마개", "가방"]],
  ])
    field("avatar", name, opts, custom[key] ?? 0, (i) => {
      custom[key] = i;
      rebuild();
    });
  field("avatar", "목도리 색", { type: "color" }, custom.color, (v) => {
    custom.color = v;
    rebuild();
  });
  field("avatar", "당근 색", { type: "color" }, "#e79a55", (v) => {
    custom.nose = v;
    rebuild();
  });
  field(
    "avatar",
    "몸통 너비",
    { type: "range", min: 0.8, max: 1.25, step: 0.05 },
    1,
    (v) => {
      custom.body = v;
      rebuild();
    },
  );
  const moves = [
    "대기",
    "이동",
    "달리기",
    "점프",
    "미끄러지기",
    "손 흔들기",
    "춤",
    "환호",
    "놀라기",
    "넘어지기",
  ];
  field("avatar", "동작", moves, 0, (i) => {
    playerAction = moves[i];
  });
  const fields = {};
  field("rendering", "품질", ["낮음", "중간", "높음"], 1, (i) => {
    Object.assign(s, {
      snow: [120, 340, 800][i],
      resolution: [0.68, 1, 1.25][i],
      range: [9, 16, 24][i],
      bloom: [0.18, 0.58, 0.82][i],
      shade: i,
    });
    for (let [k, el] of Object.entries(fields))
      if (el.type !== "checkbox") el.value = s[k];
    resize();
  });
  for (let [key, label, min, max, step] of [
    ["width", "선 두께", 0, 0.08, 0.002],
    ["steps", "명암 단계", 2, 7, 1],
    ["softness", "경계 부드러움", 0.01, 0.45, 0.01],
    ["saturation", "채도", 0.3, 1.8, 0.05],
    ["light", "광원 세기", 0.4, 1.8, 0.05],
    ["rim", "가장자리 빛", 0, 1, 0.02],
    ["ao", "접촉 음영", 0, 0.9, 0.02],
    ["baked", "주택 베이크 광량", 0, 1, 0.05],
    ["matcap", "뷰 공간 하이라이트", 0, 0.6, 0.02],
    ["emission", "발광", 0, 2, 0.05],
    ["bloom", "빛 번짐", 0, 1, 0.02],
    ["snow", "눈송이", 0, 1600, 20],
    ["shade", "접지 그림자 품질", 0, 2, 1],
    ["resolution", "렌더링 배율", 0.45, 1.5, 0.05],
    ["fov", "시야각", 30, 75, 1],
    ["range", "LOD 기준 거리", 5, 45, 1],
  ])
    fields[key] = field(
      "rendering",
      label,
      { type: "range", min, max, step },
      s[key],
      (v) => {
        s[key] = v;
        syncArt();
        if (key === "resolution" || key === "fov") resize();
      },
    );
  for (let [key, label] of [
    ["outline", "색상 외곽선"],
    ["lod", "거리별 LOD"],
  ])
    fields[key] = field(
      "rendering",
      label,
      { type: "checkbox" },
      s[key],
      (v) => {
        s[key] = v;
      },
    );
  for (let [key, label] of [
    ["ink", "외곽선 색"],
    ["shadow", "그림자 색"],
    ["lightColor", "광원 색"],
  ])
    fields[key] = field("rendering", label, { type: "color" }, s[key], (v) => {
      s[key] = v;
      syncArt();
    });
  function festival() {
    gatherUntil = null;
    festivalStart = time;
    epoch = time;
    mode = "축제";
    actionSelect.value = 6;
    walk = false;
    $("cameraBtn").textContent = "⌖　산책하기";
    $("caption").textContent = "별이 켜지면 다 함께 환호해요.";
  }
  $("festival").onclick = () => {
    festival();
    chimes();
  };
  $("gather").onclick = () => {
    festivalStart = null;
    mode = "집결";
    actionSelect.value = 2;
    epoch = time;
    gatherUntil = time + 5;
    $("caption").textContent = "눈사람들이 모여 함께 춤을 춰요.";
  };
  $("bookBtn").onclick = () => {
    draw();
    $("pageArt").style.backgroundImage =
      "linear-gradient(#eacfa92a,#c0a77b44),url(" +
      renderer.domElement.toDataURL() +
      ")";
    bookStart = time;
    walk = false;
    $("book").hidden = false;
    controls.target.set(0, 3, 0);
    camera.position.set(4, 23, 40);
  };
  $("cameraBtn").onclick = () => {
    walk = !walk;
    festivalStart = null;
    if (walk) {
      controls.target.set(playerX, 1.05, playerZ);
      camera.position.set(playerX + 1.2, 2.4, playerZ + 3.8);
    } else {
      controls.target.set(0, 4.8, 0);
      camera.position.set(1.8, 5.4, 23.8);
    }
    $("cameraBtn").textContent = walk ? "⌖　전망으로" : "⌖　산책하기";
  };
  addEventListener("keydown", (e) => {
    if (["INPUT", "SELECT"].includes(e.target.tagName)) return;
    if (
      ["KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "Space"].includes(e.code)
    ) {
      e.preventDefault();
      keys.add(e.code);
    }
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  addEventListener("blur", () => keys.clear());
  function chimes() {
    try {
      let audio = new AudioContext();
      [523.25, 659.25, 783.99, 1046.5, 987.77, 783.99, 1046.5].forEach(
        (hz, i) => {
          let oscillator = audio.createOscillator(),
            volume = audio.createGain(),
            at = audio.currentTime + 3 + i * 0.42;
          oscillator.type = "sine";
          oscillator.frequency.value = hz;
          volume.gain.setValueAtTime(0.001, at);
          volume.gain.exponentialRampToValueAtTime(0.07, at + 0.025);
          volume.gain.exponentialRampToValueAtTime(0.001, at + 1.2);
          oscillator.connect(volume).connect(audio.destination);
          oscillator.start(at);
          oscillator.stop(at + 1.22);
        },
      );
      setTimeout(() => audio.close(), 8500);
    } catch {}
  }
  const condition = () => ({
    camera: camera.position.toArray(),
    target: controls.target.toArray(),
    objects: scene
      .getObjectsByProperty("visible", true)
      .filter((o) => o.material).length,
    materials: new Set(
      scene
        .getObjectsByProperty("visible", true)
        .map((o) => o.material)
        .filter(Boolean),
    ).size,
    style: styles[s.style],
    quantity,
    instanced,
    mode,
    settings: { ...s },
    viewport: [innerWidth, innerHeight],
    renderer: renderer
      .getContext()
      .getParameter(renderer.getContext().RENDERER),
  });
  $("record").onclick = async () => {
    let b = $("record");
    b.disabled = true;
    b.textContent = "측정 중…";
    try {
      let setup = condition(),
        result = await meter.sample(30000),
        url = URL.createObjectURL(
          new Blob(
            [
              JSON.stringify(
                { setup, finalSetup: condition(), result },
                null,
                2,
              ),
            ],
            {
              type: "application/json",
            },
          ),
        );
      let link = document.createElement("a");
      link.href = url;
      link.download = "white-christmas.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      b.disabled = false;
      b.textContent = "30초 측정 · JSON 저장";
    }
  };
  syncArt();
  let ticks = 0,
    axis = new T.Vector3(),
    side = new T.Vector3();
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!frozen) time += dt;
    meter.begin(now);
    let elapsed = festivalStart === null ? -1 : time - festivalStart;
    if (gatherUntil !== null && time > gatherUntil) {
      gatherUntil = null;
      if (mode === "집결") {
        for (let actor of crowd.data) {
          let placed = pose(actor, time - epoch, "집결");
          actor.x = placed.x;
          actor.z = placed.z;
        }
        mode = "춤";
        actionSelect.value = 5;
      }
    }
    if (bookStart !== null) {
      let p = time - bookStart;
      $("book").style.opacity = Math.min(1, Math.max(0, 2.7 - p));
      if (p > 1.6) {
        camera.position.lerp(new T.Vector3(8, 8, 20), 1 - Math.exp(-dt * 1.5));
      }
      if (p > 4) {
        bookStart = null;
        $("book").hidden = true;
        $("book").style.opacity = "";
      }
    }
    if (elapsed > 5 && elapsed < 14) {
      controls.target.lerp(new T.Vector3(0, 5, 0), dt);
      camera.position.lerp(new T.Vector3(5.5, 11.3, 32), dt * 0.45);
    }
    let still = game.paused(), // 설정 창이 열린 동안 내 눈사람만 멈춘다(UI 4-5)
      dx = still ? 0 : Number(keys.has("KeyD")) - Number(keys.has("KeyA")),
      dz = still ? 0 : Number(keys.has("KeyW")) - Number(keys.has("KeyS"));
    camera.getWorldDirection(axis);
    axis.y = 0;
    axis.normalize();
    side.crossVectors(axis, camera.up);
    let speed = keys.has("ShiftLeft") ? 5 : 3;
    side
      .multiplyScalar(dx)
      .addScaledVector(axis, dz)
      .normalize()
      .multiplyScalar(dt * speed);
    // 막히면 한 축씩만 움직여 벽을 따라 미끄러지게 한다.
    const free = (x, z) =>
      Math.hypot(x, z) < 33 &&
      world.obstacles.every(([ox, oz, r]) => Math.hypot(x - ox, z - oz) > r);
    let nx = playerX + side.x,
      nz = playerZ + side.z;
    if (!free(nx, nz)) {
      if (free(nx, playerZ)) (nz = playerZ), side.setZ(0);
      else if (free(playerX, nz)) (nx = playerX), side.setX(0);
      else side.set(0, 0, 0);
    }
    if (side.lengthSq() > 0) {
      if (walk) {
        camera.position.add(side);
        controls.target.add(side);
      }
      playerX = nx;
      playerZ = nz;
    }
    let playerPose = pose(
      { x: playerX, z: playerZ, phase: 0, angle: 0 },
      time,
      keys.has("Space") ? "점프" : dx || dz ? "이동" : playerAction,
    );
    player.position.set(playerX, playerPose.y, playerZ);
    player.rotation.z = playerPose.tilt;
    player.scale
      .set(1 / playerPose.stretch, playerPose.stretch, 1)
      .multiplyScalar(0.82); // 주인공은 군중 눈사람과 비슷한 크기로(예전 1.22)
    if (dx || dz) player.rotation.y = Math.atan2(side.x, side.z);
    game.update(dt);
    uni.clock.value = time;
    uni.gesture.value = ["축제", "춤", "환호"].includes(mode) ? 1 : 0;
    playerGesture.value = ["손 흔들기", "춤", "환호", "놀라기"].includes(
      playerAction,
    )
      ? 1
      : 0;
    if (!game.aiming()) controls.update(); // 붓을 든 동안은 조준 카메라가 직접 움직인다
    // 카메라가 나무·집 속으로 들어가면 바라보는 지점 쪽으로 당긴다(너무 붙지는 않게).
    for (let k = 0; k < 20; k++) {
      let { x, z } = camera.position;
      if (camera.position.distanceTo(controls.target) < 2.6) break;
      if (world.obstacles.every(([ox, oz, r, top]) => camera.position.y > top + 0.3 || Math.hypot(x - ox, z - oz) > r + 0.4)) break;
      camera.position.lerp(controls.target, 0.12);
    }
    camera.updateMatrixWorld();
    crowd.update(time - epoch, mode, camera);
    world.outline.visible = avatarInk.visible = s.outline && s.style !== 0 && s.style !== 4; // 수채는 후처리가 연필 선을 긋는다
    shadows.visible = s.shade > 0;
    if (shadows.visible) {
      let count = 0;
      for (let a of crowd.data) {
        let m = pose(a, time - epoch, mode);
        if (
          s.shade === 1 &&
          camera.position.distanceToSquared(blob.position.set(m.x, m.y, m.z)) >
            650
        )
          continue;
        blob.position.set(m.x, floorY(Math.hypot(m.x, m.z)) + 0.012, m.z);
        blob.scale.set(0.52 * a.size, 1, 0.39 * a.size);
        blob.updateMatrix();
        shadows.setMatrixAt(count++, blob.matrix);
      }
      shadows.count = count;
      shadows.instanceMatrix.needsUpdate = true;
    }
    $("countdown").textContent = fx(time, elapsed);
    world.halos.uniforms.spread.value = s.bloom;
    glowMat.opacity =
      s.bloom *
      (elapsed < 0 ? 1 : Math.max(0.05, Math.min(1, (elapsed - 3) / 5)));
    draw();
    meter.end();
    if (ticks++ % 15 === 0) {
      let m = meter.read();
      $("quick").textContent =
        "가상 눈사람 " + quantity + "명　·　" + m.fps.toFixed(0) + " FPS";
      let objects = 0,
        mats = new Set();
      scene.traverseVisible((o) => {
        if (o.material) {
          objects++;
          mats.add(o.material);
        }
      });
      $("stats").textContent =
        "평균 " +
        m.fps.toFixed(1) +
        " FPS　하위 1% " +
        m.low1.toFixed(1) +
        " FPS\n프레임 " +
        m.ms.toFixed(1) +
        " ms　CPU " +
        m.cpuMs.toFixed(1) +
        " ms\nGPU " +
        (m.gpuMs?.toFixed(1) ?? "미지원") +
        " ms　그리기 " +
        m.drawCalls +
        "회\n삼각형 " +
        m.triangles.toLocaleString() +
        "　객체 " +
        objects +
        "\n재질 " +
        mats.size +
        "　텍스처 " +
        m.textures +
        "　힙 " +
        (m.heapMB?.toFixed(0) ?? "미지원") +
        " MB\n첫 화면 " +
        (m.loadMs / 1000).toFixed(2) +
        "초　GLB " +
        (m.assetBytes / 1024).toFixed(0) +
        " KiB";
    }
  }
  frame(performance.now());
  meter.load = performance.now();
  window.lab = {
    meter,
    condition,
    configure(n, i, style, action = "자유 활동") {
      quantity = n;
      instanced = i;
      mode = action;
      epoch = time;
      crowd.set(n, i);
      setStyle(style);
    },
    player: () => [playerX, playerZ],
    freeze(v) {
      frozen = v;
      if (v) {
        time = 0;
        epoch = 0;
      }
    },
    setOrbit(enabled) {
      controls.autoRotate = enabled;
      controls.autoRotateSpeed = 2.5;
    },
    setLOD(enabled) {
      s.lod = enabled;
    },
    scene,
    camera,
    renderer,
    paint: game,
  };
}
start().catch((e) => {
  $("quick").textContent = "광장을 열 수 없습니다 · " + e.message;
  console.error(e);
});
