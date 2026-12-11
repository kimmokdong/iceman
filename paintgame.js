import * as T from "three";
import { uni } from "./art.js";
import { floorY } from "./world.js";
import { pageCard } from "./pagecard.js";
import { paintCore, CELL, brushFor } from "./paintcore.js";
import { progressStrip } from "./strip.js";
import { createHud } from "./hud.js";
import { puddleField } from "./puddles.js";
import { monsterField } from "./monsters.js";
import { mobSim, MOB } from "./mobsim.js";
import { puddleDrops, spiritDrops, COMBO, BONUS, SPIRIT, SPIRIT_SLOTS } from "./protocol.js";
import { cheerFx } from "./cheer.js";
import { chapterFlow } from "./flow.js";
import { BOSS as BOSS_AT, SEAL_AT, SEALS, SPRINGS, SPRING_REST, sealActive, springAt, wakeSeals, zoneShare } from "./stage3map.js";
import { guideFx } from "./guide.js";
import { advanceBoss, beginBoss, BOSS_RULE, freezeInZone, friendDistance, ORB, orbDistance, purifyHit, rainSpots, sealHelp, shieldDistance, startBossAction, thaw } from "./bossfight.js";
import { iceFigure } from "./bossart.js";
import { sound } from "./sound.js";
import { L } from "./lines.js"; // 게임 속 글은 대사.md에서 읽는다

// 색 되찾기 M1(혼자 하는 로컬 버전): 붓을 들고 조준점으로 물감 방울을 쏘면 맞은 자리부터 원래 색이 번져 돌아온다.
// 물감 방울은 소모품이라 쏠 때마다 줄고, 마을에 흩어진 방울을 주워 채운다.
const RANGE = 32, // 조준 사거리(m)
  COOLDOWN = 0.2, // 연사 간격(초)
  DROPS = 30, // 혼자 할 때 지도에 늘 깔려 있는 물감 방울 수
  MAX_DROPS = 90, // 방에서는 서버가 수를 정한다(인원 × 장마다 다른 비율, server/room.mjs와 같은 상한)
  PICK = 8, // 한 번 주우면 얻는 물감(PRD 7-4, protocol.js LIMITS.pick과 같은 값)
  CARRY = 30, // 최대로 들고 다닐 수 있는 물감
  START = 15; // 장 시작 때 물감

const sameBake = (a, b) => JSON.stringify([a.min, a.cells, a.triangles, a.things]) === JSON.stringify([b.min, b.cells, b.triangles, b.things]);

// 장면 삼각형이 지나가는 칸을 표시한다(표면 격자). 조준 광선과 번짐이 이 칸만 따라간다.
// 군중과 내 눈사람, 스스로 빛나는 단색(MeshBasic) 장식, 하늘처럼 안쪽 면은 넣지 않는다.
// shortcut: 인스턴싱한 메시는 빠진다(설계 4-1). 인스턴스 나무를 칠할 수 있게 할 때 행렬마다 넣는다.
export function sceneSurface(scene, skip, min, [NX, NY, NZ], countOnly = false) {
  const occ = new Uint8Array(NX * NY * NZ),
    cell = (x, y, z) => {
      let i = Math.floor((x - min[0]) / CELL),
        j = Math.floor((y - min[1]) / CELL),
        k = Math.floor((z - min[2]) / CELL);
      return i < 0 || j < 0 || k < 0 || i >= NX || j >= NY || k >= NZ ? -1 : i + NX * (j + NY * k);
    };
  scene.updateMatrixWorld(true);
  const seen = new Set(),
    a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    p = new T.Vector3();
  const skipped = (o) => {
    for (; o; o = o.parent) if (skip.includes(o)) return true;
    return false;
  };
  let triangles = 0;
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes.position) return;
    let m = Array.isArray(o.material) ? o.material[0] : o.material;
    if (m?.isMeshBasicMaterial || m?.side === T.BackSide || skipped(o)) return;
    let key = o.geometry.uuid + o.matrixWorld.elements.join();
    if (seen.has(key)) return; // 외곽선 메시는 바탕과 같은 모양을 공유한다
    seen.add(key);
    let pos = o.geometry.attributes.position,
      index = o.geometry.index,
      count = index ? index.count : pos.count;
    triangles += count / 3;
    if (countOnly) return; // 구운 파일이 지금 지도와 같은지 볼 때는 삼각형 수만 센다
    for (let t = 0; t < count; t += 3) {
      let ia = index ? index.getX(t) : t,
        ib = index ? index.getX(t + 1) : t + 1,
        ic = index ? index.getX(t + 2) : t + 2;
      a.fromBufferAttribute(pos, ia).applyMatrix4(o.matrixWorld);
      b.fromBufferAttribute(pos, ib).applyMatrix4(o.matrixWorld);
      c.fromBufferAttribute(pos, ic).applyMatrix4(o.matrixWorld);
      // 삼각형을 0.3m보다 촘촘한 점으로 나눠 지나가는 칸을 모두 표시한다.
      let n = Math.max(1, Math.ceil(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) / 0.3));
      for (let u = 0; u <= n; u++)
        for (let v = 0; u + v <= n; v++) {
          let w = n - u - v;
          p.set(0, 0, 0).addScaledVector(a, u / n).addScaledVector(b, v / n).addScaledVector(c, w / n);
          let q = cell(p.x, p.y, p.z);
          if (q >= 0) occ[q] = 1;
        }
    }
  });
  return { occ, triangles };
}

// world.stage가 있으면 그 장의 격자 범위·칠할 물체·방울 자리를 쓰고, 없으면 별빛 광장(마을) 기본값을 쓴다.
// onSettings: 설정 창 값이 바뀌면 그대로 넘긴다(감도·품질은 장 화면이 받는다. 마우스 감도는 여기서 쓴다).
// net(방에 들어갔을 때, online.js): { seed(no) 내 발 씨앗, shot(no, cell, mob) 서버로 보내기 }.
//   있으면 완성 판정·물감 양·방울 줍기는 서버가 정하고(serverEvent, setAmmo, setDrops), 남의 발은 remoteShot으로 받는다.
export function paintGame({ scene, camera, controls, renderer, world, player, skip, isWalk, isBook, inputActive = () => true, onSettings, onSettingsOpen, net = null, watch = false, hasClassmates = () => !!net }) {
  const stage = world.stage,
    min = stage?.min ?? [-48, -1, -48],
    cells = stage?.cells ?? [192, 44, 192], // 마을: 높이 21m, 성 꼭대기까지
    [NX, NY, NZ] = cells,
    MIN = new T.Vector3(...min),
    clock = () => performance.now();
  // 표면 격자: 미리 구운 것이 있으면 쓰고(설계 4-1), 없으면 지금 장면에서 만든다.
  const baked = world.bake && sameBake(world.bake, { min, cells, triangles: sceneSurface(scene, skip, min, cells, true).triangles, things: stage?.things });
  if (world.bake && !baked) console.warn("구운 표면 격자가 지금 지도와 달라 새로 만듭니다. tools/bake.mjs로 다시 구워 주세요.");
  // 방에서는 서버와 같은 격자여야 같은 그림이 된다: 구운 것만 쓴다(설계 3-3)
  if (net && !baked) throw new Error("구운 표면 격자가 없거나 지도와 달라 방에 들어갈 수 없습니다.");
  const surf = baked ? world.bake : sceneSurface(scene, skip, min, cells);
  const core = paintCore({
    min,
    cells,
    occ: surf.occ,
    floorY: (x, z) => floorY(Math.hypot(x, z)),
    things: stage?.things ?? [...world.obstacles, [10, -31, 9, 18]],
    backdrop: stage?.backdrop ?? [],
    zones: stage?.zones ?? [-Infinity],
  });
  if (!net) core.setBrush(brushFor(1)); // 혼자 놀기: 1명 기준 붓 범위(방에서는 서버가 정해 알려 준다)
  const data = core.value,
    occ = core.occ,
    cell = core.cell,
    centre = core.centre,
    things = core.things,
    backdrop = core.backdrop;
  const grid = new T.Data3DTexture(data, NX, NY, NZ);
  grid.format = T.RedFormat;
  grid.minFilter = grid.magFilter = T.LinearFilter;
  grid.unpackAlignment = 1;

  // 트리 광장 바닥만 처음부터 색이 있다. 바닥 칸과 그 바로 위 빈칸만 칠해, 바닥에 놓인 선물·가로등은 회색으로 남긴다.
  if (!stage)
    for (let k = 0; k < NZ; k++)
      for (let i = 0; i < NX; i++) {
        let x = MIN.x + (i + 0.5) * CELL,
          z = MIN.z + (k + 0.5) * CELL,
          r = Math.hypot(x, z);
        if (r >= 14.5) continue;
        let top = floorY(r);
        for (let j = 0; j < NY; j++) {
          let y = MIN.y + (j + 0.5) * CELL;
          let n = i + NX * (j + NY * k);
          data[n] = y < top + 0.3 || (y < top + 0.8 && !occ[n]) ? 255 : 0;
        }
      }
  grid.needsUpdate = true;
  uni.paint.value = grid;
  uni.paintMin.value.copy(MIN);
  uni.paintSize.value.set(NX * CELL, NY * CELL, NZ * CELL);
  uni.farFill.value = 0;
  uni.restWave.value = -1e4;

  // 바뀐 z 단면만 올린다. 처음 한 번(아직 GPU 텍스처가 없을 때)은 three가 통째로 올린다.
  const dirty = core.dirty;
  function upload() {
    let p = renderer.properties.get(grid);
    if (!p.__webglTexture || p.__version !== grid.version) return dirty.fill(0); // 다음 그리기에서 three가 지금 data를 통째로 올린다
    const gl = renderer.getContext();
    renderer.state.bindTexture(gl.TEXTURE_3D, p.__webglTexture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    for (let k = 0; k < NZ; k++) {
      if (!dirty[k]) continue;
      let e = k;
      while (e + 1 < NZ && dirty[e + 1]) e++;
      gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, k, NX, NY, e - k + 1, gl.RED, gl.UNSIGNED_BYTE, data, k * NX * NY);
      dirty.fill(0, k, e + 1);
      k = e;
    }
  }

  // 시험용 시간 기록(M0 멈춤 원인 분리): 한 프레임 안에서 부분별로 걸린 ms
  const prof = { shot: 0, core: 0, upload: 0 };
  // 씨앗: 혼자 할 때는 1부터 세고, 방에서는 hash(방 씨앗, 학생 번호, 발 번호)(설계 3-3, net.seed).
  let seeds = 1,
    shotNo = 0; // 내 발 번호(방에서 서버가 순서를 확인한다)
  function bloom(n, seed = seeds++, age = 0, big = false) {
    let t0 = clock();
    const spread = big ? core.hit(n, seed, COMBO.reach, COMBO.spread, age) : core.hit(n, seed, undefined, undefined, age);
    prof.shot += clock() - t0;
    return spread;
  }

  // 색을 되찾은 정령이 고맙다며 둘레에 방울 셋을 뿌린다(정령마다 한 번. 방에서는 서버가 방울 목록을 보낸다)
  const givers = (world.spirits ?? []).filter((s) => s.kind !== "tree").slice(0, SPIRIT.max),
    given = new Set();
  let toldGift = false;
  function spiritGift(t) {
    let k = givers.findIndex((s) => Math.abs(s.x - t.x) < 0.01 && Math.abs(s.z - t.z) < 0.01);
    if (k < 0 || given.has(k)) return;
    given.add(k);
    sound.play("gift", { at: [t.x, t.z], delay: 0.35 });
    if (!net) {
      let s = givers[k],
        free = (x, z) => world.inside(x, z) && world.obstacles.every(([ox, oz, r]) => Math.hypot(x - ox, z - oz) > r + 0.5);
      spiritDrops([s.x, s.z, s.r], free).forEach(([x, z], j) => Object.assign(drops[MAX_DROPS + BONUS + k * SPIRIT.drops + j], { x, z, on: true, wait: 0 }));
    }
    if (!toldGift) (toldGift = true), hud.say(L("H-11", "정령이 고맙다며 물감 방울을 나눠 줬어요!"), { kind: "praise", face: "cheer" });
  }

  // 완성·되돌림·배경 사건을 화면에 보인다.
  const shownDone = new Set(); // 진행 표시에 켜 둔 물체(스냅숏 복원 뒤 맞추기용)
  function judged(events) {
    for (let e of events) {
      let t = e.thing;
      if (e.type === "backdrop") card.wash(backdrop[e.tier].list);
      else if (e.type === "done") {
        if (shownDone.has(t.index)) continue;
        shownDone.add(t.index);
        burst(new T.Vector3(t.x, t.h * 0.6, t.z), 1 + t.r * 0.4);
        flash(L("H-1", "색을 되찾았어요!"), { kind: "praise" });
        sound.play("done", { at: [t.x, t.z] });
        spiritGift(t);
        // 그 물체가 화면에 보이면 거기서 빛 방울이 진행 표시로 날아간다.
        let sp = new T.Vector3(t.x, t.h * 0.5, t.z).project(camera),
          seen = sp.z < 1 && Math.abs(sp.x) < 1 && Math.abs(sp.y) < 1;
        const zonesBefore = shows.A.zones();
        card.restore(t.x, t.h * 0.5, t.z, t.r, seen && [((sp.x + 1) / 2) * innerWidth, ((1 - sp.y) / 2) * innerHeight]);
        if (core.progress() === 1) card.full();
        else if (shows.A.zones().some((f, k) => f === 1 && zonesBefore[k] < 1)) sound.play("combo", { cat: "big", rate: 0.9, delay: 0.5 }); // 소리: 구역 하나를 다 되찾았다
      } else if (e.type === "undone") {
        if (!shownDone.delete(t.index)) continue;
        card.fade(t.x, t.h * 0.5, t.z, t.r);
        flash(L("H-2", "색을 빼앗겼어요! 다시 칠해 줘요"), { face: "worry" });
        sound.play("undone", { at: [t.x, t.z] });
      }
    }
  }

  // ── 조준: 카메라에서 시선 방향으로 표면 격자를 따라가 처음 닿는 표면을 찾는다(군중은 통과) ──
  const ray = new T.Vector3();
  // 카메라와 눈사람 사이(카메라가 나무 속에 있을 때 등 뒤)는 건너뛴다. 바닥이 지나는 칸은 칸 단위로 막으면
  // 비스듬히 겨눌 때 3~5m 앞에 맞으므로 실제 바닥 높이로만 맞힌다(검수 1·2).
  function trace(origin, dir, start = 0.5) {
    for (let t = start; t <= RANGE; t += 0.2) {
      ray.copy(origin).addScaledVector(dir, t);
      let fy = floorY(Math.hypot(ray.x, ray.z));
      if (ray.y < fy) return { point: ray.clone().setY(fy), cell: cell(ray.x, fy + 0.05, ray.z), ground: true };
      let n = cell(ray.x, ray.y, ray.z);
      const ground = Math.floor((ray.y - MIN.y) / CELL) === Math.floor((fy - MIN.y) / CELL);
      if (n >= 0 && occ[n] && (!ground || ray.y < fy + 0.15))
        return { point: ray.clone(), cell: n, ground };
    }
    return null;
  }

  // ── 물감 방울(소모품) ──
  const dropGeo = new T.SphereGeometry(0.2, 14, 10);
  dropGeo.translate(0, 0.2, 0);
  dropGeo.scale(1, 1.35, 1);
  // 웅덩이가 터지거나 몬스터가 정화될 때 나오는 방울은 목록 끝 칸(번호마다 둘, 서버와 같은 칸). 주우면 다시 안 생긴다.
  const dropMesh = new T.InstancedMesh(dropGeo, new T.MeshBasicMaterial(), MAX_DROPS + BONUS + SPIRIT_SLOTS),
    hues = [0.0, 0.08, 0.14, 0.33, 0.55, 0.62, 0.78, 0.9],
    drops = [],
    tmp = new T.Object3D(),
    col = new T.Color();
  dropMesh.frustumCulled = false;
  scene.add(dropMesh);
  const open = (x, z) =>
    [...world.obstacles, ...(stage ? [] : [[10, -31, 6, 10]])].every(([ox, oz, r]) => Math.hypot(x - ox, z - oz) > r + 0.6);
  function place(d) {
    for (let tries = 0; tries < 50; tries++) {
      if (stage) [d.x, d.z] = stage.spot();
      else {
        let a = Math.random() * Math.PI * 2,
          r = 6 + Math.sqrt(Math.random()) * 25;
        d.x = Math.sin(a) * r;
        d.z = Math.cos(a) * r;
      }
      if (open(d.x, d.z)) break;
    }
    d.wait = 0;
    d.on = true;
    dropMesh.setColorAt(drops.indexOf(d), col.setHSL(hues[(Math.random() * hues.length) | 0], 0.75, 0.6));
    dropMesh.instanceColor.needsUpdate = true;
  }
  for (let i = 0; i < MAX_DROPS + BONUS + SPIRIT_SLOTS; i++) {
    drops.push({ x: 0, z: 0, wait: 0, phase: i * 1.7, on: false, bonus: i >= MAX_DROPS });
    dropMesh.setColorAt(i, col.setHSL(hues[i % hues.length], 0.75, 0.6));
  }
  if (!net) drops.slice(0, stage?.drops ?? DROPS).forEach(place);

  // ── 잠든 잉크 웅덩이(1장): 혼자 할 때는 여기서 세고, 방에서는 서버 답을 따른다 ──
  const puddles = world.puddles && puddleField({ scene, list: world.puddles, floorY: (x, z) => floorY(Math.hypot(x, z)), local: !net });
  // ── 잉크 몬스터(2장): 방에서는 서버가 움직이고, 혼자 할 때는 mobsim을 여기서 돌린다 ──
  const monsters = world.holes && monsterField({ scene, holes: world.holes, floorY: (x, z) => floorY(Math.hypot(x, z)) }),
    sim = monsters && !net ? mobSim({ core, holes: world.holes, inside: world.inside, obstacles: world.obstacles, settleOnClose: !world.palace, ease: !world.palace }) : null,
    mobs = puddles || monsters; // 쏘아 맞히는 것(1장 웅덩이, 2장 몬스터)
  let toldPuddle = false,
    toldTree = false,
    toldMob = false,
    toldSeal = false, // 3장: 봉인석과 보호막 설명
    shieldSaid = -Infinity, // 3장: 보호막을 쏘았을 때 안내(6초에 한 번)
    sealClock = 0,
    told = new Set(); // 보스 패턴·방패병·2페이즈 첫 안내를 한 번씩만
  const fx = cheerFx({ scene, camera });
  // 터진 자리 양옆에 방울 둘(혼자 놀기. 방에서는 서버가 방울 목록을 보낸다)
  const bonusDrops = (i, at) =>
    puddleDrops(at).forEach(([x, z], k) => Object.assign(drops[MAX_DROPS + i * 2 + k], world.inside(x, z) ? { x, z } : { x: at[0], z: at[1] }, { on: true, wait: 0 }));
  puddles?.onBurst((i, at) => {
    burst(at, 1.6);
    sound.play("mob_pop", { at: [at.x, at.z] });
    if (!net) bonusDrops(i, world.puddles[i]);
  });
  monsters?.onBurst((i, at, paint) => {
    burst(at, 1.8);
    sound.play("mob_pop", { at: [at.x, at.z] });
    fx.ring(at, 1.6, { dur: 0.8 });
    if (!net) bonusDrops(i, [at.x, at.z]), hud.say(L("H-12", "정화했어요! 물감 방울이 나왔어요!"), { kind: "praise", face: "cheer", now: true });
  });

  // ── 붓(내 눈사람 오른쪽에 든 마법 붓) ──
  const brush = player && new T.Group(),
    tipMat = brush && new T.MeshBasicMaterial({ color: "#ffd77a" }),
    tip = brush && new T.Mesh(new T.ConeGeometry(0.09, 0.26, 10), tipMat);
  if (brush) {
    brush.add(new T.Mesh(new T.CylinderGeometry(0.035, 0.045, 0.75, 8), new T.MeshBasicMaterial({ color: "#8a5a3c" })));
    tip.position.y = 0.5;
    brush.add(tip);
    brush.position.set(0.52, 0.78, 0.12);
    brush.rotation.set(0.5, 0, -0.35);
    brush.visible = false;
    player.add(brush);
  }

  // ── 날아가는 물감 방울과 튀는 반짝이 ──
  const shots = [],
    shotGeo = new T.SphereGeometry(0.11, 10, 8),
    landed = new Map(); // 방에서 번진 내 발 씨앗 → { cell, n: 그때까지 받은 빼앗기 수, t }
  const shotColors = [], vertices = shotGeo.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    col.setHSL((vertices.getY(i) + .11) / .22 * .86, .86, .64);
    shotColors.push(col.r, col.g, col.b);
  }
  shotGeo.setAttribute("color", new T.Float32BufferAttribute(shotColors, 3));
  // 방울과 반짝이는 묶음 셋(보통 방울, 무지개 방울, 반짝이)으로 한 번씩만 그린다(설계 8장 풀링).
  // 30명이 함께 쏴도 그리기 호출과 새로 만드는 물체가 늘지 않는다. 자리가 차면 방울은 날지 않고 바로 번지고, 반짝이는 건너뛴다.
  const SHOT_CAP = 192,
    SPARK_CAP = 1024,
    SPARK = 11, // 반짝이 하나: 자리 3, 빠르기 3, 남은 시간, 크기, 색 3
    spark = new Float32Array(SPARK_CAP * SPARK),
    cast = new T.Matrix4(),
    flyAt = new T.Vector3();
  function pool(cap, vertexColors) {
    let m = new T.InstancedMesh(shotGeo, new T.MeshBasicMaterial({ vertexColors }), cap);
    m.count = 0;
    m.frustumCulled = false; // 자리가 프레임마다 바뀐다
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    if (!vertexColors) m.setColorAt(0, col.set("#ffffff")), m.instanceColor.setUsage(T.DynamicDrawUsage);
    scene.add(m);
    return m;
  }
  const plainShots = pool(SHOT_CAP, false),
    rainbowShots = pool(SHOT_CAP, true),
    sparkMesh = pool(SPARK_CAP, false);
  let sparkN = 0;
  // 방울 색: 무지개 마법이면 도형의 무지개 색, 아니면 무작위 한 색
  const shotLook = (rainbow) => ({ rainbow, color: rainbow ? null : new T.Color().setHSL(Math.random(), .85, .65) });
  let drainNo = 0; // 받은 빼앗기 수 + 스냅숏 복원 수(내 화면 그림이 서버 차례로 덮였다)
  const mobNos = new Set(); // 몬스터에 닿은 내 발 번호
  function burst(p, size) {
    for (let i = 0; i < Math.max(2, Math.round(10 * particles)) && sparkN < SPARK_CAP; i++) {
      let o = sparkN++ * SPARK,
        speed = 4 * size;
      col.setHSL(Math.random(), 0.8, 0.7);
      spark[o] = p.x;
      spark[o + 1] = p.y;
      spark[o + 2] = p.z;
      spark[o + 3] = (Math.random() - 0.5) * speed;
      spark[o + 4] = (Math.random() * 0.8 + 0.2) * speed;
      spark[o + 5] = (Math.random() - 0.5) * speed;
      spark[o + 6] = 0.6;
      spark[o + 7] = 0.5 + Math.random() * 0.6 * size;
      spark[o + 8] = col.r;
      spark[o + 9] = col.g;
      spark[o + 10] = col.b;
    }
  }
  // 프레임마다: 살아 있는 방울과 반짝이를 묶음에 옮겨 적는다. 반짝이는 흐려지는 대신 작아지며 사라진다(투명 정렬 없이).
  function drawShots(dt) {
    let np = 0,
      nr = 0;
    for (let s of shots) {
      let p = Math.min(1, s.t / s.dur);
      flyAt.lerpVectors(s.from, s.to, p).y += Math.sin(p * Math.PI) * 0.6;
      if (s.rainbow && nr < SHOT_CAP) rainbowShots.setMatrixAt(nr++, cast.makeRotationZ(p * 9).setPosition(flyAt));
      else if (!s.rainbow && np < SHOT_CAP) {
        plainShots.setMatrixAt(np, cast.makeTranslation(flyAt.x, flyAt.y, flyAt.z));
        plainShots.setColorAt(np++, s.color);
      }
    }
    for (let i = sparkN - 1; i >= 0; i--) {
      let o = i * SPARK;
      spark[o + 6] -= dt;
      if (spark[o + 6] <= 0) {
        if (i !== --sparkN) spark.copyWithin(o, sparkN * SPARK, (sparkN + 1) * SPARK); // 맨 끝 것을 빈자리로
        continue;
      }
      spark[o + 4] -= 9 * dt;
      spark[o] += spark[o + 3] * dt;
      spark[o + 1] += spark[o + 4] * dt;
      spark[o + 2] += spark[o + 5] * dt;
    }
    for (let i = 0; i < sparkN; i++) {
      let o = i * SPARK,
        k = spark[o + 7] * Math.sqrt(spark[o + 6] / 0.6);
      sparkMesh.setMatrixAt(i, cast.makeScale(k, k, k).setPosition(spark[o], spark[o + 1], spark[o + 2]));
      sparkMesh.setColorAt(i, col.setRGB(spark[o + 8], spark[o + 9], spark[o + 10]));
    }
    for (let [m, n] of [[plainShots, np], [rainbowShots, nr], [sparkMesh, sparkN]]) {
      if (!n && !m.count) continue;
      m.count = n;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  // ── 화면 표시(hud.js). 장이 아니면(별빛 광장) 장 배너 없이 ──
  const chromebook = /CrOS/.test(navigator.userAgent),
    off = new AbortController(), // 장을 지울 때 리스너를 한꺼번에 뗀다
    sig = { signal: off.signal };
  let budget = 3, // 품질 단계: 프레임마다 번짐 계산에 쓰는 ms
    particles = 1, // 품질 단계: 반짝이 수 배율
    releasing = false; // 코드가 일부러 잠금을 푸는 중(설정 창을 열지 않는다)
  const hud = createHud({
    watch,
    title: stage?.title,
    goal: stage?.goal,
    max: CARRY,
    defaults: { mouse: chromebook ? 1.3 : 1 }, // 터치패드는 마우스보다 움직임이 작다(UI 5-2)
    onSettings: (v) => onSettings?.(v),
    onSettingsOpen() {
      firing = once = false;
      onSettingsOpen?.();
    },
    // 「계속하기」: PC는 다시 붓을 든다. 브라우저가 거절하면(Esc 직후) 다음 클릭을 기다린다.
    onContinue: () => inputActive() && isWalk() && isBook() && !held && canvas.requestPointerLock()?.catch?.(() => {}),
  });
  // 진행 표시 후보 두 개(UI 9-3): A 원화 띠(기본, 2026-12-04 결정), B 그림 조각 카드(?progress=B·시험 패널).
  // B는 장면을 두 번 더 그리고 번질 때마다 캔버스를 다시 칠하므로, 고를 때에만 만든다(그전에 되찾은 조각은 B에 안 보인다).
  const label = stage?.label ?? "마을의 색",
    shows = { A: progressStrip({ things, zones: stage?.zones ?? [-Infinity], label, art: stage?.strip }) };
  let shown = new URLSearchParams(location.search).get("progress") === "B" ? "B" : "A";
  const card = {
    restore: (x, y, z, r, screen) => Object.entries(shows).forEach(([k, s]) => s.restore(x, y, z, r, k === shown && screen)),
    fade: (x, y, z, r) => Object.values(shows).forEach((s) => s.fade(x, y, z, r)),
    wash: (list) => Object.values(shows).forEach((s) => s.wash(list)),
    full: () => Object.values(shows).forEach((s) => s.full()),
    tick: (dt) => Object.values(shows).forEach((s) => s.tick(dt)),
    show(k) {
      if (k === "B" && !shows.B) {
        shows.B = pageCard({ renderer, scene, view: stage?.view ?? { pos: [4, 26, 44], target: [0, 3, 0] }, label, hide: player ? [dropMesh, player] : [dropMesh] });
        hud.progressSlot.append(shows.B.el);
      }
      shown = k;
      for (let [key, s] of Object.entries(shows)) s.el.hidden = key !== k;
    },
  };
  hud.progressSlot.append(shows.A.el);
  card.show(shown);
  const flash = (text, o = {}) => hud.say(text, { kind: "hint", secs: 2.4, ...o });

  // 장 진행 흐름: 혼자 할 때는 여기서 단계를 정하고, 방에서는 서버 사건(flowEvent)을 따른다. 마무리 큰 나무는 그때까지 못 칠한다.
  const finale = stage?.finale ? things.findIndex((t) => Math.hypot(t.x - stage.finale[0], t.z - stage.finale[1]) < 0.5) : -1,
    flow = chapterFlow({ core, finale: finale >= 0 ? finale : null, finishOnPaint: !world.palace }),
    guide = guideFx({ scene, camera, hud, things, zones: stage?.zones ?? [], finale: flow.finale });
  const seals = world.palace && SEALS.map(() => false),
    springReady = world.palace && !net && SPRINGS.map(() => 0);
  let onClear = null, onBossReady = null, onPurified = null, boss = null, introStarted = false;
  // 3장 1단계: 장 목표 줄에 켜진 봉인석 수를 늘 보인다(「봉인석 깨우기 ●●○○ 2/4」). 작아진 배너에도 다 들어가게 짧게. 초3이 할 일을 놓치지 않게.
  const sealGoal = () => {
    if (!seals) return;
    const n = seals.filter(Boolean).length;
    hud.goal(`${L("H-36", "봉인석 깨우기")} ${"●".repeat(n)}${"○".repeat(seals.length - n)} ${n}/${seals.length}`);
  };
  sealGoal();
  const solo = {}, friends = new Map(), showIce = world.palace && player && iceFigure(player);
  let frozen = false, toldIce = false, rainClock = 0, bossAction = null;
  // 방패병이 보스를 지키는 중인가(보스전의 몬스터는 모두 방패병이다)
  const guarded = () => !!boss && hud.state() === "boss" && (sim ? sim.guards() > 0 : monsters?.spots().length > 0);
  const showBoss = () => hud.boss({ ...boss, guarded: guarded() });
  // 보스전 첫 안내(한 번씩): 패턴 셋, 방패병, 2페이즈
  const BOSS_TIPS = {
    drop: () => L("H-37", "발밑에 원이 생겼어요!\n원 밖으로 피해요!"),
    wave: () => L("H-38", "잉크 파도가 퍼져요!\n정령에게서 멀리 물러나요!"),
    safe: () => L("H-39", "광장이 잉크로 덮여요!\n빛나는 원 안으로 뛰어요!"),
    guard: () => L("H-40", "방패병이 정령을 지켜요!\n방패병을 먼저 쏴요!"),
    rage: () => L("H-41", "잉크 정령이 화가 났어요!\n공격이 더 빨라져요!"),
  };
  const bossTip = (k, face = "surprise") => !watch && !told.has(k) && (told.add(k), hud.say(BOSS_TIPS[k](), { kind: "goal", face, now: true, secs: 4 }));
  function setFrozen(on) {
    if (frozen === on) return;
    frozen = on;
    showIce?.(on);
    hud.root.classList.toggle("frozen", on);
    if (!on) return;
    sound.play("freeze");
    firing = once = false;
    kick = 0;
    if (!toldIce) {
      toldIce = true;
      hud.quiet();
      hud.say(hasClassmates() ? L("H-13", "친구가 물감을 쏴 주면 풀려요!") : L("H-14", "곧 풀려요. 조금만 기다려요"), { kind: "goal", face: "surprise", now: true });
    }
  }
  function setBoss(state) {
    if (!state || !world.palace) return;
    const rage = boss && boss.stage !== 3 && state.stage === 3 && state.points < state.goal;
    if (!boss) guide.disable();
    // 봉인석 안내: 보스가 처음 내려왔을 때, 켜진 봉인석이 꺼지거나 다시 켜질 때, 몬스터가 정원으로 갈 때
    if (!watch && state.points < state.goal) {
      const zone = (i) => ({ 구역: stage.zones[i] });
      if (!boss) {
        hud.say(L("H-31", "정령의 몸에 물감을 쏴서\n색을 되찾아요!"), { kind: "goal", face: "joy", secs: 5 });
        hud.say(L("H-32", "켜진 봉인석이 빛줄기로 도와줘요."), { kind: "goal", face: "cheer", secs: 4 });
      } else if (boss.seals && state.seals) state.seals.forEach((on, i) => {
        if (boss.seals[i] && !on) hud.say(L("H-33", "{구역} 봉인석이 꺼졌어요!\n정원을 다시 칠해요", zone(i)), { kind: "goal", face: "surprise", now: true });
        else if (!boss.seals[i] && on) hud.say(L("H-34", "{구역} 봉인석이 다시 도와줘요!", zone(i)), { kind: "praise", face: "cheer" });
      });
    }
    // 소리: 다른 학생이 맞힘(교실 화면), 패턴 예고, 2페이즈
    if (watch && boss && state.points > boss.points) sound.play("boss_hit", { cat: "crowd", volume: 1.4 });
    if (state.action !== bossAction && (bossAction = state.action)) sound.play("boss_rain");
    if (rage) sound.play("boss_phase");
    boss = state;
    rainClock = boss.actionClock ?? 0;
    world.palace.bossState(boss);
    showBoss();
    if (rage) hud.quiet(), bossTip("rage");
    if (state.action) bossTip(state.action);
  }
  function wakeBoss() {
    if (introStarted || !seals.every(Boolean)) return;
    introStarted = true;
    sim.clear();
    monsters.setList([]);
    onBossReady?.();
  }
  function setSeal(i, lit, animate = false) {
    if (!seals || seals[i] === lit) return;
    seals[i] = lit;
    world.palace.seal(i, lit, animate);
    sealGoal();
    if (animate && lit) sound.play("seal");
    if (animate) hud.say(L("H-16", "{구역} 봉인석이 빛나요!", { 구역: stage.zones[i] }), { kind: "goal", face: "cheer" });
  }
  function flowEvent(e) {
    if (e.t === "finale") flow.set(Math.max(flow.step(), 90));
    guide.event(e);
    if (e.t === "clear") sound.play("clear"), onClear?.();
  }

  // ── 입력: 산책 중 화면을 클릭하면 붓을 들고(마우스 잠금), 마우스로 시점을 돌리며 누르고 있으면 계속 쏜다 ──
  let ammo = watch ? 0 : START,
    firing = false,
    once = false,
    cooldown = 0,
    kick = 0,
    aimed = false;
  const canvas = renderer.domElement,
    aim = { yaw: 0, pitch: 0 };
  // 붓을 들면 전망 카메라(수평선 아래 금지)를 끄고 조준 전용 카메라로 바꾼다: 어깨 너머에서 위아래를 자유롭게 본다.
  function setAim(v) {
    if (watch) return;
    if (v && !aimed) {
      camera.getWorldDirection(forward);
      aim.yaw = Math.atan2(forward.x, forward.z);
      aim.pitch = Math.max(-0.6, Math.min(1.2, Math.asin(forward.y)));
    }
    if (!v && aimed) {
      // 내려놓을 때 전망 카메라가 받아들일 수 있는 자리(눈사람 뒤 위)로 옮겨 화면이 튀지 않게 한다.
      let ground = floorY(Math.hypot(player.position.x, player.position.z));
      controls.target.set(player.position.x, ground + 1.05, player.position.z);
      camera.position.set(player.position.x - Math.sin(aim.yaw) * 3.4, ground + 2.3, player.position.z - Math.cos(aim.yaw) * 3.4);
      camera.lookAt(controls.target);
    }
    aimed = v;
    controls.enabled = !v;
    if (!v) firing = once = false;
  }
  // 붓은 마우스 잠금(locked)이나 터치(held, touch.js) 둘 중 하나라도 있으면 든다.
  // touch.js가 붙은 화면(claimTouch)에서는 터치·펜을 touch.js에 맡기고 마우스만 여기서 다룬다.
  let held = false,
    touchClaimed = false;
  const locked = () => document.pointerLockElement === canvas;
  if (!watch) {
    canvas.addEventListener("pointerdown", (e) => {
      if ((touchClaimed && e.pointerType !== "mouse") || e.button !== 0 || !inputActive() || !isWalk() || !isBook() || hud.settingsOpen()) return;
      if (document.pointerLockElement !== canvas) canvas.requestPointerLock()?.catch?.(() => {});
      else firing = once = true; // 터치패드 톡 누르기는 누름·뗌이 한 프레임에 들어오므로 한 발은 꼭 쏜다
    }, sig);
    addEventListener("pointerup", (e) => e.pointerType === "mouse" && (firing = false), sig);
    // Esc나 다른 창으로 잠금이 풀리면 발사를 멈추고 설정 창을 연다(설계 5-3).
    let wasLocked = false;
    document.addEventListener("pointerlockchange", () => {
      if (wasLocked && !locked() && !releasing) hud.openSettings();
      wasLocked = locked();
      releasing = false;
      setAim(locked() || held);
    }, sig);
    document.addEventListener("pointerlockerror", () => flash(L("H-3", "화면을 눌러 계속해요")), sig);
    // 잠금 전(또는 터치 화면)에는 Esc가 설정 창을 여닫는다.
    addEventListener("keydown", (e) => e.code === "Escape" && !locked() && inputActive() && isWalk() && isBook() && (hud.settingsOpen() ? hud.closeSettings() : hud.openSettings()), sig);
    document.addEventListener("mousemove", (e) => {
      if (!aimed || !locked() || !inputActive() || hud.settingsOpen()) return;
      let k = 0.0026 * hud.settings().mouse;
      aim.yaw -= e.movementX * k;
      aim.pitch = Math.max(-0.6, Math.min(1.2, aim.pitch - e.movementY * k));
    }, sig);
  }

  const forward = new T.Vector3(),
    right = new T.Vector3(),
    desired = new T.Vector3(),
    pivot = new T.Vector3(),
    from = new T.Vector3();
  // dir이 없으면 조준점(화면 가운데)으로, 있으면 그 방향으로 쏜다(터치 C 방식: 누른 곳).
  function shoot(dir) {
    if (watch || blocked || frozen || !inputActive() || hud.settingsOpen()) return;
    if (ammo <= 0) return sound.play("empty"), hud.shake(), flash(L("H-4", "반짝이는 물감 방울을 주워요!"), { kind: "ammo", face: "worry" });
    if (dir) forward.copy(dir).normalize();
    else camera.getWorldDirection(forward);
    let start = Math.max(0.5, desired.copy(player.position).sub(camera.position).dot(forward)),
      hit = trace(camera.position, forward, start),
      mob = mobs?.ray(camera.position, forward, start, hit ? camera.position.distanceTo(hit.point) : RANGE);
    if (mob) hit = { point: mob.point, cell: -1, mob: mob.i };
    const orb = aimOrb(forward, hit, start);
    if (orb !== null) hit = { point: camera.position.clone().addScaledVector(forward, orb), cell: -1, orb: true };
    const rescue = aimFriend(forward, hit, start);
    if (rescue !== null) hit = { point: camera.position.clone().addScaledVector(forward, rescue), cell: -1, rescue: true };
    // 3장 1단계: 보호막은 물감이 튕긴다(물감은 쓰지 않는다). 봉인석을 깨워야 한다고 알려 준다.
    const shield = world.palace && !introStarted && !boss
      ? shieldDistance(camera.position.toArray(), forward.toArray(), BOSS_AT, hit ? camera.position.distanceTo(hit.point) : RANGE * 2) : Infinity;
    if (Number.isFinite(shield)) {
      tip.getWorldPosition(from);
      const to = camera.position.clone().addScaledVector(forward, shield);
      shots.push({ ...shotLook(false), from: from.clone(), to, cell: -1, mob: -1, orb: false, impact: false, t: 0, dur: Math.max(0.12, from.distanceTo(to) / 38) });
      sound.play("empty");
      hud.shake();
      if (clock() - shieldSaid > 6000) (shieldSaid = clock()), flash(L("H-30", "방패가 단단해요!\n정원을 칠해 봉인석을 깨워요"), { face: "worry", secs: 4 });
      // 아직 안 켜진 봉인석 가운데 가장 덜 칠한 구역 쪽을 화면 가장자리 화살표로 5초 가리킨다
      const next = SEALS.filter(([, , i]) => !seals[i]).sort((a, b) => zoneShare(things, a[2]) - zoneShare(things, b[2]))[0];
      if (next) guide.nudge(next[0], next[1], 5);
      return;
    }
    if (!hit) return flash(L("H-5", "너무 멀어요. 조금 더 다가가 봐요!"), { face: "surprise" });
    if (net && !core.occ[hit.cell]) hit.cell = -1;
    if (hit.cell >= 0 && flow.held(hit.cell)) {
      hit.cell = -1; // 큰 나무는 마무리 때 다 같이 깨운다(서버도 받지 않는다)
      if (!toldTree) toldTree = flash(L("H-6", "큰 나무는 마지막에 다 같이 깨워요!"), { face: "joy", secs: 3 });
    } // 서버는 표면 칸만 받는다: 그 밖은 방울만 날리고 칠하지 않는다
    // 서버로 보내지 않는 발(방에서 표면 밖·잠든 큰 나무)은 물감을 쓰지 않는다: 서버 물감과 어긋나 쏘기가 막히지 않게
    if (!net || hit.cell >= 0 || hit.mob !== undefined || hit.orb || hit.rescue) ammo--;
    count.fired++;
    if (hit.point.y > 2.4) count.high++; // 조작 익히기 4단계: 위로 조준해 높은 곳을 맞힘
    hud.slosh();
    sound.play("shot");
    kick = 1;
    player.rotation.y = Math.atan2(forward.x, forward.z);
    player.updateMatrixWorld(true);
    tip.getWorldPosition(from);
    // 방에서는 쏘는 순간 서버로 보낸다(서버가 먼저 번짐을 시작해 남에게 일찍 보인다). 내 화면은 방울이 닿을 때 바로 그린다(설계 9-5).
    let seed, no;
    if (net && hit.orb) net.shot((no = ++shotNo), -1, undefined, [...camera.position, ...forward]);
    else if (net && hit.rescue) net.shot((no = ++shotNo), -1, undefined, undefined, [...camera.position, ...forward]);
    else if (net && hit.mob !== undefined) net.shot((no = ++shotNo), -1, hit.mob);
    else if (net && hit.cell >= 0) {
      seed = net.seed((no = ++shotNo));
      net.shot(no, hit.cell);
    }
    const openOrb = hit.orb && !guarded(); // 방패병이 있으면 물감이 튕긴다
    if (hit.orb && !openOrb && clock() - shieldSaid > 4000) (shieldSaid = clock()), flash(L("H-42", "방패병이 막고 있어요!\n방패병을 먼저 쏴요!"), { face: "worry", secs: 3 });
    const impact = openOrb || hit.rescue || hit.mob !== undefined || (!hit.ground && hit.cell >= 0 && occ[hit.cell]);
    shots.push({ ...shotLook(false), no, from: from.clone(), to: hit.point, cell: hit.cell, mob: hit.mob ?? -1, orb: hit.orb || hit.rescue, impact, seed, t: 0, dur: Math.max(0.12, from.distanceTo(hit.point) / 38) });
    if (!net && openOrb) {
      const next = { ...boss };
      purifyHit(next);
      soloPoints(next);
    }
  }
  // 혼자 놀기: 정화량이 바뀐 보스 상태를 받고, 다 찼으면 3장 끝으로
  function soloPoints(next) {
    setBoss(next);
    if (next.points !== next.goal) return;
    sim.clear();
    monsters.setList([]);
    onPurified?.();
  }
  let blocked = false;

  function aimOrb(dir, hit, start) {
    if (!boss || boss.points >= boss.goal) return null;
    const reach = hit ? camera.position.distanceTo(hit.point) : RANGE;
    const t = orbDistance(camera.position.toArray(), dir.toArray(), boss, reach);
    return !Number.isFinite(t) || (t < start && t > 0) ? null : t;
  }

  function aimFriend(dir, hit, start, reach = hit ? camera.position.distanceTo(hit.point) : RANGE) {
    const from = camera.position.toArray(), ray = dir.toArray();
    let nearest = reach;
    for (const friend of friends.values()) {
      const t = friendDistance(from, ray, { ...friend, y: .9 }, start);
      if (t >= start && t < nearest) nearest = t;
    }
    return nearest < reach ? nearest : null;
  }

  const turn = (dyaw, dpitch) => {
    aim.yaw += dyaw;
    aim.pitch = Math.max(-0.6, Math.min(1.2, aim.pitch + dpitch));
  };
  // 조준 보정(UI 5-5): 조준점 둘레 radius px 안에서 아직 안 칠한 물체 표면 중 가장 가까운 곳으로 시선을 조금 끈다.
  // strength 0~1, maxStep은 한 프레임 최대 회전(라디안). 바닥과 이미 칠한 곳으로는 끌지 않는다.
  const sp = new T.Vector3(),
    near = [];
  function assist(strength, radius, maxStep, dt) {
    if (!aimed || strength <= 0) return;
    let r2 = radius * radius,
      pick = -1,
      hw = innerWidth / 2,
      hh = innerHeight / 2;
    near.length = 0;
    for (let t of things) {
      if (t.done || Math.hypot(t.x - camera.position.x, t.z - camera.position.z) > RANGE + t.r) continue;
      for (let n of t.samples) {
        if (data[n] >= 128) continue;
        centre(n, sp).project(camera);
        if (sp.z > 1) continue;
        let d = (sp.x * hw) ** 2 + (sp.y * hh) ** 2;
        if (d < r2) near.push([d, n]);
      }
    }
    // 가까운 순으로 셋까지, 쏘면 정말 그 자리에 맞는지(물체 뒷면이나 다른 물체 뒤가 아닌지) 조준 광선으로 본다.
    near.sort((a, b) => a[0] - b[0]);
    for (let q = 0; q < Math.min(3, near.length) && pick < 0; q++) {
      let n = near[q][1];
      centre(n, sp).sub(camera.position).normalize();
      let hit = trace(camera.position, sp, Math.max(0.5, desired.copy(player.position).sub(camera.position).dot(sp)));
      if (hit && hit.point.distanceTo(centre(n, desired)) < 1) pick = n;
    }
    if (pick < 0) return;
    centre(pick, sp).sub(camera.position).normalize();
    let k = Math.min(1, strength * dt * 8),
      step = (a) => Math.max(-maxStep, Math.min(maxStep, a * k));
    turn(step(Math.atan2(Math.sin(Math.atan2(sp.x, sp.z) - aim.yaw), Math.cos(Math.atan2(sp.x, sp.z) - aim.yaw))), step(Math.asin(sp.y) - aim.pitch));
  }

  let wasWalk = false;
  function update(dt) {
    let walk = isWalk(),
      book = isBook();
    // 색 되찾기는 수채 동화 그림체의 산책 놀이다. 다른 그림체·전망에서는 화면 표시를 감춘다.
    hud.root.hidden = !book;
    hud.root.classList.toggle("away", !walk);
    if (brush) brush.visible = walk && book;
    hud.aimVisible(aimed);
    dropMesh.visible = walk && book; // 다른 그림체·전망에서는 방울이 안 보이고 안 주워진다(검수 5)
    if (aimed && (!walk || !book)) {
      release();
      setAim(false); // 붓을 든 채 전망·그림체가 바뀌면 내려놓는다(검수 7)
    }
    wasWalk = walk;
    if (!watch && walk && book && !aimed) flash(chromebook ? L("H-7", "터치패드를 눌러 붓을 들어요") : L("H-8", "화면을 눌러 붓을 들어요"), { still: () => !aimed }); // UI 8장

    let { x: px = 0, z: pz = 0 } = player?.position ?? {},
      ground = floorY(Math.hypot(px, pz));
    if (walk && aimed) {
      // 조준 카메라: 어깨(눈사람 오른쪽 위)를 축으로 돈다. 올려다볼수록 가까이 붙어 군중 속으로 파고들지 않는다.
      forward.set(Math.sin(aim.yaw) * Math.cos(aim.pitch), Math.sin(aim.pitch), Math.cos(aim.yaw) * Math.cos(aim.pitch));
      right.set(-Math.cos(aim.yaw), 0, Math.sin(aim.yaw));
      pivot.set(player.position.x, ground + 1.15, player.position.z).addScaledVector(right, 0.7);
      desired.copy(pivot).addScaledVector(forward, -(3.1 - 1.2 * Math.max(0, aim.pitch)));
      desired.y = Math.max(ground + 0.6, desired.y);
      camera.position.lerp(desired, Math.min(1, dt * 14));
      camera.lookAt(desired.copy(camera.position).add(forward));
      controls.target.copy(pivot);
      player.rotation.y = aim.yaw; // 붓을 든 동안은 조준 방향을 본다
    } else if (player && walk) {
      desired.set(player.position.x, ground + 1.05, player.position.z);
      desired.sub(controls.target).multiplyScalar(Math.min(1, dt * 10));
      controls.target.add(desired);
      camera.position.add(desired);
    }
    cooldown -= dt;
    if (hud.settingsOpen()) firing = once = false;
    if (aimed && (firing || once) && cooldown <= 0) {
      once = false;
      cooldown = COOLDOWN;
      shoot();
    }
    kick = Math.max(0, kick - dt * 5);
    if (brush) {
      brush.rotation.x = 0.5 - kick * 0.9;
      player.rotation.x = -0.12 * kick;
      tipMat.color.setHSL((performance.now() / 2000) % 1, 0.8, 0.7);
    }

    // 날아가는 방울이 닿으면 그 자리부터 번진다.
    for (let i = shots.length - 1; i >= 0; i--) {
      let s = shots[i];
      s.t += dt;
      if (s.t >= s.dur) {
        shots.splice(i, 1);
        if (s.cell >= 0) {
          const spread = bloom(s.cell, s.seed, s.age);
          if (s.impact) s.impact = spread?.cells.some((n) => data[n] < 255);
          if (net && !s.remote && !s.echoed) landed.set(s.seed, { cell: s.cell, n: drainNo, t: clock() }); // 서버 답을 기다리는 내 발
        }
        if (s.mob >= 0) {
          if (net) mobNos.add(s.no), mobNos.size > 64 && mobNos.delete(mobNos.values().next().value); // 거절돼도 칠한 것이 없다
          let r = sim?.hit(s.mob);
          if (r) monsters.set(s.mob, r.hp, [r.x, r.z]);
          else {
            if (!net && (sim || !puddles?.hp(s.mob))) s.impact = false;
            mobs.poke(s.mob);
          }
        }
        if (s.orb && net && !s.remote) mobNos.add(s.no), mobNos.size > 64 && mobNos.delete(mobNos.values().next().value);
        burst(s.to, !s.remote && !s.impact ? 0.22 : 0.5);
        if (s.remote) sound.play("hit", { cat: "crowd", volume: 0.6 }); // 교실 화면에서만 들린다
        else sound.play(s.orb && s.impact ? "boss_hit" : "hit", { volume: s.impact ? 1 : 0.45 });
        if (!s.remote && s.impact) hud.hit();
      }
    }
    drawShots(dt);
    let t0 = clock();
    core.step(dt, budget);
    if (!net) {
      // 방에서는 서버 판정(serverEvent)·흐름(flowEvent)만 따른다
      if (solo.frozenUntil && clock() >= solo.frozenUntil) {
        thaw(solo, clock());
        setFrozen(false);
      }
      if (boss && boss.points < boss.goal && !blocked && !hud.settingsOpen() && hud.state() === "boss") {
        const next = { ...boss };
        if (sealHelp(next, dt * 1000, sealActive(things))) soloPoints(next);
        else boss.sealClock = next.sealClock; // 바뀐 것이 없어도 봉인석 시계는 흐른다
      }
      if (boss && boss.points < boss.goal && !blocked && !hud.settingsOpen() && hud.state() === "boss") {
        Object.assign(solo, { x: px, z: pz });
        const event = advanceBoss(boss, dt * 1000, 1, watch ? [] : [solo], sim.guards());
        if (event?.guards) sim.guard(event.guards, BOSS_RULE.guardRing, BOSS_RULE.guardHp);
        if (event?.zone) {
          if (event.zone.kind === "drop") core.drainRain(event.zone.spots.map(([x, z]) => [x, z]), BOSS_RULE.rainRadius);
          if (!watch && freezeInZone(solo, event.zone, clock())) setFrozen(true);
        }
        if (event) setBoss(boss);
      }
      let ev = core.judge(6);
      if (walk && book && !blocked && !boss) ev.push(...flow.update(dt));
      judged(ev.filter((e) => !e.t));
      ev.filter((e) => e.t).forEach(flowEvent);
      if (seals && walk && book && !blocked && !introStarted) {
        // 깨어날 자리를 찾고 온라인 판정과 같은 화면 효과를 쓴다.
        let lit = seals.slice();
        for (let i of wakeSeals(things, lit)) setSeal(i, true, true);
        wakeBoss();
      }
    }
    if (world.palace) {
      if (!blocked) rainClock += dt * 1000;
      // 봉인석: 1단계에는 구역 진행만큼 밝아지고, 보스전에는 켜진 것이 보스에게 빛줄기를 쏜다
      if ((sealClock -= dt) <= 0) {
        sealClock = 0.5;
        world.palace.charge(SEALS.map(([, , i]) => Math.min(1, zoneShare(things, i) / SEAL_AT)));
        world.palace.support(boss && boss.points < boss.goal && hud.state() === "boss" ? boss.seals ?? sealActive(things) : null);
      }
      if (!toldSeal && !watch && aimed && walk && book && !blocked && !introStarted) {
        toldSeal = true;
        hud.say(L("H-28", "잉크 정령이 방패 속에 숨었어요!\n네 정원을 칠하면 봉인석이 켜져요"), { kind: "goal", face: "surprise", secs: 6 });
        hud.say(L("H-29", "봉인석 넷이 다 켜지면\n방패가 깨져요!"), { kind: "goal", face: "joy", secs: 4 });
      }
      const zone = hud.state() === "boss" && boss?.points < boss?.goal && boss.zone;
      world.palace.rain(zone, zone ? Math.min(1, ((net ? rainClock : boss.actionClock) - boss.actionAt) / (boss.actionEnd - boss.actionAt)) : 0);
    }
    guide.update(dt, !watch && walk && book && !blocked, player?.position);
    let t1 = clock();
    upload();
    prof.core += t1 - t0;
    prof.upload += clock() - t1;

    // 물감 방울: 둥실거리다 가까이 가면 줍는다. 주운 자리는 잠시 뒤 다른 곳에 다시 생긴다.
    let now = performance.now() / 1000;
    drops.forEach((d, i) => {
      if (!d.on) tmp.scale.setScalar(0);
      else if (d.wait > 0) {
        d.wait -= dt;
        if (d.wait <= 0) place(d);
        tmp.scale.setScalar(0);
      } else {
        if (!watch && !net && walk && book && Math.hypot(d.x - px, d.z - pz) < 1.3 && ammo < CARRY) {
          let before = ammo;
          count.picked++;
          sound.play("pickup");
          ammo = Math.min(CARRY, ammo + PICK);
          hud.ammo(ammo, ammo - before);
          d.wait = 6;
          if (d.bonus) d.on = false;
          burst(new T.Vector3(d.x, floorY(Math.hypot(d.x, d.z)) + 0.6, d.z), 0.4);
        }
        tmp.scale.setScalar(1 + 0.08 * Math.sin(now * 3 + d.phase));
      }
      tmp.position.set(d.x, floorY(Math.hypot(d.x, d.z)) + 0.35 + 0.15 * Math.sin(now * 2 + d.phase), d.z);
      tmp.rotation.y = now + d.phase;
      tmp.updateMatrix();
      dropMesh.setMatrixAt(i, tmp.matrix);
    });
    dropMesh.instanceMatrix.needsUpdate = true;
    if (!watch && springReady && walk && book && !blocked && ammo < CARRY) {
      let ms = now * 1000, i = springAt(px, pz, springReady, ms);
      if (i >= 0) {
        hud.ammo(CARRY, CARRY - ammo);
        sound.play("spring");
        ammo = CARRY;
        springReady[i] = ms + SPRING_REST;
        world.palace.rest(i, SPRING_REST);
        let [x, z] = SPRINGS[i];
        burst(new T.Vector3(x, .6, z), .7);
      }
    }

    fx.update(dt);
    if (puddles) {
      puddles.update(dt, now);
      if (!toldPuddle && walk && book && puddles.near(px, pz, 7))
        toldPuddle = flash(L("H-9", "잠든 잉크 웅덩이예요. 세 번 맞히면 물감이 나와요!"), { face: "surprise", secs: 4 });
    }
    if (monsters) {
      if (sim && walk && book && !blocked && (!introStarted || boss && !hud.settingsOpen() && hud.state() === "boss")) {
        let r = sim.update(dt, 1, !introStarted);
        for (let d of r.drains) monsters.sip(centre(d.cell, new T.Vector3()));
        if (r.holes) monsters.setHoles(sim.open);
        monsters.setList(sim.slots.flatMap((m, i) => (m ? [[i, m.x, m.z, m.hp]] : [])));
      }
      monsters.update(dt, now);
      if (boss && hud.state() === "boss" && monsters.spots().length) bossTip("guard"), boss.guarded !== true && (boss.guarded = true, showBoss());
      if (!toldMob && walk && book && monsters.near(px, pz, 12))
        toldMob = flash(L("H-10", "잉크 몬스터가 색을 먹어요! 세 번 맞혀 정화해요!"), { face: "surprise", secs: 4, kind: "goal" });
    }
    if (book) card.tick(dt);
    // 교착 방지(PRD 7-4): 물감이 3 아래로 10초 넘게 지나면 요정이 6을 나눠 준다.
    starve = !watch && !net && ammo < 3 && walk && book && !blocked ? starve + dt : 0; // 방에서는 서버가 준다
    if (starve > 10) {
      starve = 0;
      ammo += 6;
      hud.ammo(ammo, 6);
      hud.say(L("H-17", "조금 나눠 줄게요!"), { kind: "ammo", face: "cheer" });
    }
    if (!watch && ammo !== shownAmmo) hud.ammo((shownAmmo = ammo));
    if (aimed) hud.aim(aimTarget());
    hud.tick(dt);
  }
  let starve = 0,
    shownAmmo = -1;
  const count = { fired: 0, high: 0, picked: 0 }; // 조작 익히기가 본다
  // 조준점 4상태(UI 4-4): 몬스터(1장 웅덩이·2장 잉크 몬스터)면 주황, 안 칠한 칠할 물체면 복원 가능, 다른 표면이면 이미 복원됨, 닿는 곳이 없으면 사거리 밖.
  const look = new T.Vector3();
  function aimTarget() {
    camera.getWorldDirection(look);
    let start = Math.max(0.5, desired.copy(player.position).sub(camera.position).dot(look));
    let hit = trace(camera.position, look, start);
    let mob = mobs?.ray(camera.position, look, start, hit ? camera.position.distanceTo(hit.point) : RANGE);
    const orb = aimOrb(look, mob ?? hit, start);
    if (aimFriend(look, mob ?? hit, start, orb ?? undefined) !== null) return "restore";
    if (orb !== null) return guarded() ? "far" : "monster";
    if (mob) return "monster";
    if (!hit) return "far";
    const t = things.find((t) => t.own.has(hit.cell));
    return !t ? "far" : t.done ? "done" : "restore"; // 칠할 물체가 아닌 곳(배경·땅)은 사거리 밖과 같은 회색 점선
  }

  // 장을 지울 때: 리스너·화면 표시·격자 텍스처를 걷는다. 장면 속 메시는 장 화면이 장면째 지운다.
  // 코드가 잠금을 풀 때는 이 길로만: 사용자 해제(Esc)와 구별해 설정 창을 열지 않는다.
  function release() {
    if (watch || !locked()) return;
    releasing = true;
    document.exitPointerLock();
  }
  function dispose() {
    off.abort();
    release();
    controls.enabled = true; // 붓을 든 채 지워도 다음 장에서 끌어 돌리기가 되게
    hud.remove();
    grid.dispose();
    for (let m of [plainShots, rainbowShots, sparkMesh]) scene.remove(m), m.material.dispose(), m.dispose(); // 방울·반짝이 묶음
    shotGeo.dispose();
    if (uni.paint.value === grid) uni.paint.value = null;
  }

  // ── 방(서버) 쪽에서 부르는 것 ──
  const at = new T.Vector3();
  const remote = {
    setSeal,
    setBoss,
    setFrozen,
    friends,
    setSeals: (list) => list?.forEach((lit, i) => setSeal(i, lit)),
    springRest: (i, ms) => world.palace?.rest(i, ms),
    // 서버 판정 사건 {type: done|undone|backdrop, i, tier}
    serverEvent(e) {
      let ev = core.apply(e);
      if (ev) judged([ev]);
    },
    // 서버 물감 양. 서버가 아직 못 받은 내 발(lastNo 뒤)만큼 빼서 보인다.
    setAmmo({ n, gained = 0, lastNo = shotNo, gift = false, at: spot }) {
      ammo = Math.max(0, n - Math.max(0, shotNo - lastNo));
      if (gained > 0) hud.ammo((shownAmmo = ammo), gained);
      if (spot) count.picked++, sound.play(SPRINGS.some(([x, z]) => x === spot[0] && z === spot[1]) ? "spring" : "pickup"); // 방: 서버가 알려 준 내 줍기·샘
      if (gift) hud.say(L("H-17", "조금 나눠 줄게요!"), { kind: "ammo", face: "cheer" });
      if (spot) burst(new T.Vector3(spot[0], floorY(Math.hypot(spot[0], spot[1])) + 0.6, spot[1]), 0.4);
    },
    // 발 번호를 서버가 아는 마지막 번호부터 잇는다(재접속)
    setShotNo: (n) => (shotNo = Math.max(shotNo, n)),
    // 서버 방울 목록 [[x, z] 또는 0]
    setDrops(list) {
      drops.forEach((d, i) => {
        let v = list[i];
        if (v && (!d.on || d.x !== v[0] || d.z !== v[1])) {
          d.x = v[0];
          d.z = v[1];
          d.on = true;
          d.wait = 0;
        } else if (!v) d.on = false;
      });
    },
    // 남의 발: from(쏜 학생 자리)에서 방울이 날아가 닿으면 번진다. 이미 오래된 발은 날지 않고 바로 번진다.
    setBrush: (r) => core.setBrush(r), // 방: 서버가 정한 이번 장의 붓 범위
    remoteShot({ cell, seed, age = 0, from, big = false }) {
      if (big) return bloom(cell, seed, age, true);
      centre(cell, at);
      // 탭이 가려져 있으면 프레임이 멈춰 방울이 쌓였다가 돌아올 때 한꺼번에 터진다: 날리지 않고 바로 번지게 한다(받은 차례 그대로).
      if (!from || age > 0.6 || document.hidden || shots.length >= SHOT_CAP) return bloom(cell, seed, age);
      let dur = Math.max(0.12, from.distanceTo(at) / 38);
      shots.push({ ...shotLook(false), from: from.clone(), to: at.clone(), cell, seed, age: age + dur, t: 0, dur, remote: true });
    },
    // 서버가 내 발을 받았다(칠하기 묶음에 내 번호로 돌아옴). 내 화면에 이미 번진 뒤 빼앗기가 끼어들었으면
    // 서버 차례(빼앗기 → 내 발)대로 다시 번지게 한다. 아직 날아가는 중이면 표시만 해 둔다(다음 빼앗기 전에 번지게).
    echo(seed) {
      let s = shots.find((s) => !s.remote && s.seed === seed);
      if (s) return void (s.echoed = true);
      let l = landed.get(seed);
      if (!l) return;
      landed.delete(seed);
      if (l.n < drainNo) bloom(l.cell, seed, 9);
    },
    // 서버의 빼앗기(몬스터): 서버에서 이보다 먼저 일어난 발(날아가는 남의 발, 서버가 받은 내 발)을 먼저 번지게 하고 뺀다.
    drain(cell, seed) {
      for (let s of shots)
        if (s.cell >= 0 && (s.remote || s.echoed)) {
          const spread = bloom(s.cell, s.seed, (s.age ?? 0) + s.dur - s.t);
          if (s.impact) s.impact = spread?.cells.some((n) => data[n] < 255);
          s.cell = -1; // 방울은 마저 날아가 터지기만 한다
        }
      drainNo++;
      const rain = rainSpots(cell, seed);
      if (rain) core.drainRain(rain, BOSS_RULE.rainRadius);
      else {
        core.drain(cell, MOB.radius, MOB.amount, seed);
        monsters?.sip(centre(cell, new T.Vector3()));
      }
      let old = clock() - 10000; // 거절돼 돌아오지 않을 발은 잊는다
      for (let [k, l] of landed) if (l.t < old) landed.delete(k);
    },
    // 서버 몬스터: 자리 목록, 맞음·정화(mine: 내가 정화했다), 맨홀 열림
    setMobs(list) {
      monsters?.setList(list);
      if (boss) showBoss(); // 방패병이 다 잡혔으면 목표 글을 바꾼다
    },
    mobHit(m, mine) {
      monsters?.set(m.i, m.hp, [m.x, m.z]);
      if (m.hp <= 0 && mine) hud.say(L("H-12", "정화했어요! 물감 방울이 나왔어요!"), { kind: "praise", face: "cheer", now: true });
    },
    setHoles: (open) => monsters?.setHoles(open),
    // 서버가 내 발을 거절했다: 아직 날아가는 중이면 칠하지 않는다. 이미 칠했으면 false(서버 그림을 다시 받아야 한다)
    rejected(no) {
      let s = shots.find((s) => s.no === no);
      if (s) (s.cell = -1), (s.mob = -1), (s.orb = false), (s.impact = false);
      return !!s || mobNos.delete(no);
    },
    // 스냅숏으로 덮어썼다: 착지했지만 아직 메아리가 없는 내 발(스냅숏에 없음)은 메아리가 오면 다시 번지게 하고, 진행 표시를 맞춘다
    restored() {
      if (watch) shots.length = 0;
      drainNo++;
      for (let t of things)
        if (t.done !== shownDone.has(t.index)) {
          if (t.done) shownDone.add(t.index), card.restore(t.x, t.h * 0.5, t.z, t.r, null);
          else shownDone.delete(t.index), card.fade(t.x, t.h * 0.5, t.z, t.r);
        }
      if (core.progress() === 1) card.full();
    },
    // 함께 쏘기가 터졌다: 무지개 고리, 참여한 학생 머리 위 별·하트. 내가 끼었으면 요정이 칭찬한다.
    combo(cell, heads, mine, orb = false) {
      if (orb && boss) hud.boss(boss, true);
      const where = orb ? new T.Vector3(...ORB) : centre(cell, new T.Vector3());
      fx.ring(where);
      sound.play("combo", mine ? { cat: "self" } : { at: [where.x, where.z] });
      heads.forEach((h) => fx.mark(h));
      if (mine) hud.say(L("H-18", "함께 쏘기! 무지개가 터졌어요!"), { kind: "praise", face: "cheer", now: true });
    },
    // 서버 흐름 사건 {t: guide|finale|auto|clear}과 입장 때 단계
    flowEvent,
    setFlow(s) {
      flow.set(s ?? 0);
      guide.set(s ?? 0);
    },
    flowStep: () => flow.step(),
    onClear: (f) => (onClear = f), // 장이 끝났다(컷신으로)
    onBossReady: (f) => (onBossReady = f),
    onPurified: (f) => (onPurified = f),
    soloBoss() { if (!net && !boss) setBoss(beginBoss(1)); },
    // 시험 패널(혼자 놀기): 보스 점수를 frac까지 한 번에 올린다(구슬 맞히기를 되풀이해 단계 바뀜도 같은 길로)
    bossPointsForLab(frac) {
      if (net || !boss || boss.points >= boss.goal) return;
      const next = { ...boss };
      while (next.points < Math.min(next.goal, Math.ceil(next.goal * frac))) purifyHit(next);
      setBoss(next);
      if (next.points === next.goal) {
        sim.clear();
        monsters.setList([]);
        onPurified?.();
      }
    },
    bossActionForLab(action) {
      if (net || !world.palace || !["drop", "wave", "safe", "guards"].includes(action)) return;
      if (!introStarted) {
        world.palace.descend(5);
        seals.forEach((_, i) => setSeal(i, true));
        introStarted = true;
        sim.clear();
      }
      if (!boss) setBoss(beginBoss(1));
      Object.assign(boss, { stage: 3, points: boss.goal / 2 });
      if (action === "guards") sim.guard(BOSS_RULE.guards[1], BOSS_RULE.guardRing, BOSS_RULE.guardHp);
      else startBossAction(boss, action, 1, watch ? [] : [player.position]);
      hud.state("boss");
      setBoss(boss);
    },
    wakeSealsForLab() {
      if (net || !seals || introStarted) return;
      seals.forEach((_, i) => setSeal(i, true, true));
      wakeBoss();
    },
    fillRest() {
      if (net) return;
      let ev = flow.fillRest();
      judged(ev.filter((e) => !e.t));
      ev.filter((e) => e.t).forEach(flowEvent);
    },
    // 장 마무리 번짐: 큰 나무(없으면 가운데)에서 땅 위로 무지개 파동이 지도 끝까지 3초에 퍼진다
    // 물결의 중심을 셰이더에 알리고 닿을 거리를 돌려준다(transition.js가 그 거리까지 남은 표면을 물들인다). show = 고리 그림도 띄운다
    bloomWave(show = true) {
      let [x, z] = stage?.finale ?? [0, 0],
        reach = Math.max(48, ...(stage?.things ?? []).map(([tx, tz, r]) => Math.hypot(tx - x, tz - z) + r + 2)); // 가장 먼 물체까지(지도 크기를 따른다)
      uni.restFrom.value.set(x, z);
      if (show) fx.ring(new T.Vector3(x, floorY(Math.hypot(x, z)) + 0.3, z), reach, { flat: true, dur: 3 });
      return reach;
    }, // 혼자 할 때 「남은 곳 채우기」(방에서는 선생님이 서버로)
    // 서버 웅덩이 남은 횟수: 하나(맞음·터짐·다시 참) 또는 전체(입장)
    setPuddle: (i, hp) => puddles?.set(i, hp),
    setPuddles: (list) => puddles?.setAll(list),
    // 대기·일시정지: 쏘기를 막는다
    block(v) {
      blocked = v;
      if (v) firing = once = false;
    },
  };

  return {
    update,
    dispose,
    ...remote,
    release,
    // 품질 단계(quality.js): 번짐 계산 예산과 반짝이 수
    quality(t) {
      budget = t.budget;
      particles = t.particles;
    },
    settings: () => hud.settings(),
    hud,
    paused: () => hud.settingsOpen(), // 설정 창이 열린 동안 내 눈사람만 멈춘다(UI 4-5)
    frozen: () => frozen,
    // 시험용: 마우스 잠금 없이 지금 조준점으로 한 발 쏜다.
    shoot,
    // 시험용: 지난 호출 뒤로 쌓인 부분별 ms를 돌려주고 0으로 되돌린다.
    prof: () => {
      let out = { ...prof };
      for (let k in prof) prof[k] = 0;
      return out;
    },
    grid,
    core,
    state: () => ({ ammo, done: things.filter((t) => t.done).length, total: things.length, blooms: core.busy(), shots: shots.length, ...count, aimed, boss: boss && { ...boss } }),
    give: (n) => (ammo = Math.min(CARRY, ammo + n)),
    drops: () => drops.filter((d) => d.on).map((d) => [d.x, d.z]), // 시험용
    puddles, // 시험용
    monsters,
    sim,
    aim: setAim, // 시험용: 마우스 잠금 없이 붓 들기
    // 터치가 붓을 쥐거나 놓는다. 놓아도 마우스 잠금 중이면 계속 든다.
    hold(v) {
      held = v;
      setAim(v || locked());
    },
    claimTouch: () => (touchClaimed = true),
    look: (yaw, pitch) => ((aim.yaw = yaw), (aim.pitch = pitch)), // 시험용: 조준 방향 지정
    turn, // 터치 둘러보기: 조준 방향을 조금씩 돌린다
    progressUi: (k) => (k ? card.show(k) : shown), // 진행 표시 후보 바꾸기(시험판)
    // 시험용: 물체를 섞은 순서로 되찾아 진행을 frac(0~1)까지 올린다
    complete(frac) {
      let need = Math.round(frac * things.length) - things.filter((t) => t.done || t.forced).length; // 물체끼리 칸이 겹쳐 조금 더 채워질 수 있다
      for (let i = 0; i < things.length && need > 0; i++) {
        let t = things[(i * 37) % things.length];
        if (t.done || t.forced || (t.index === flow.finale && frac < 1)) continue; // 큰 나무(마무리)는 1을 줄 때만
        t.forced = true;
        for (let n of t.cells) core.wet(n, 255);
        need--;
      }
    },
    assist,
    view: () => ({ ...aim }),
    aiming: () => aimed,
    fire(v) {
      if (v && !firing && !blocked && inputActive() && !hud.settingsOpen()) firing = once = true;
      if (!v) firing = false;
    },
    // 시험용: 그 자리에서 바로 번지게 하기, 표면 격자 통계와 물체별 표면 칸
    splash: (x, y, z) => {
      let n = cell(x, y, z);
      if (n >= 0) bloom(n);
    },
    debug: () => ({
      surface: occ.reduce((s, v) => s + v, 0),
      baked: !!baked,
      things: things.map((t) => ({ x: t.x, z: t.z, h: t.h, cells: t.cells.length, done: t.done, at: t.samples.map((n) => centre(n)) })),
      backdrop: backdrop.map((b) => ({ cells: b.cells.length, done: b.done, wet: b.cells.filter((n) => data[n] > 128).length })),
    }),
  };
}
