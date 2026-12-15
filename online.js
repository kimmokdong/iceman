// 방 안의 일(시스템 설계 9장): 내 위치 보내기(초당 10번), 다른 학생 눈사람·이름 그리기, 서버 메시지를 칠하기 게임에 넘기기.
// 다른 학생은 받은 자리로 부드럽게 따라간다(100ms마다 오므로 그 사이를 메운다).
import * as T from "three";
import { figure } from "./crowd.js";
import { material, uni } from "./art.js";
import { photoSeat } from "./ceremony.js";
import { pose } from "./motion.js";
import { floorY } from "./world.js";
import * as P from "./protocol.js";
import { MOB } from "./mobsim.js";
import { iceFigure } from "./bossart.js";

export function onlineRoom({ net, welcome, scene, camera, game, hud, setPos, player, watch = false }) {
  const me = welcome.id,
    night = welcome.chapter === 4,
    peers = new Map(), // 번호 → { mesh, label, x, z, yaw, tx, tz, tyaw, act, seen, look }
    names = document.createElement("div"),
    v = new T.Vector3();
  names.id = "peerNames";
  document.body.append(names);
  let phase = welcome.phase,
    paused = welcome.paused,
    sendT = 0,
    time = 0,
    people = -1,
    waving = false, // 장 전환 비행 중 손 흔들기
    started = false; // api를 만든 뒤(첫 입장 컷신은 stage가 재생기를 만든 뒤 직접 튼다)

  function blockState() {
    if (night) {
      hud.state(phase === "return" ? "cutscene" : phase === "ended" ? "ending" : phase);
      hud.pause(paused);
      return;
    }
    game.block((phase !== "play" && phase !== "boss") || paused);
    hud.state(phase === "play" || phase === "boss" ? phase : phase === "cut" || phase === "next" ? "cutscene" : "wait");
    hud.pause(paused);
  }
  // 학생 목록(이름·꾸미기)이 바뀌면 눈사람을 만들거나 지운다
  function setPeers(list) {
    let keep = new Set();
    for (let p of list) {
      if (p.id === me) continue;
      keep.add(p.id);
      let o = peers.get(p.id);
      if (o && JSON.stringify(o.look) === JSON.stringify(p.look)) {
        o.label.textContent = p.name;
        if (watch && !p.online) o.seen = -1;
        continue;
      }
      if (o) drop(p.id);
      let mesh = new T.Mesh(figure(0, 0, P.figureLook(p.look)), material({ FIGURE: 1 }));
      mesh.material.uniforms = { ...uni, gesture: { value: waving ? 1 : 0 } };
      mesh.visible = false;
      scene.add(mesh);
      let label = document.createElement("span");
      label.textContent = p.name; // 이름은 글자로만 넣는다(설계 10장)
      label.hidden = true;
      names.append(label);
      peers.set(p.id, { mesh, label, ice: welcome.chapter === 3 && iceFigure(mesh), look: p.look, x: 0, z: 0, yaw: 0, tx: 0, tz: 0, tyaw: 0, act: 0, seen: -1 });
    }
    for (let id of [...peers.keys()]) if (!keep.has(id)) drop(id);
    // 촬영 중에는 접속이 끊긴 친구도 서버 명단의 자기 자리에 세운다.
    if (night && (phase === "ending" || phase === "ended")) list.forEach((p, i) => {
      const o = peers.get(p.id);
      if (o) Object.assign(o, photoSeat(i, list.length), { seated: true });
    });
  }
  function positions(list, instant = false) {
    for (let p of list) {
      let o = peers.get(p.id);
      if (!o) continue;
      if (instant || o.seen < 0) Object.assign(o, { x: p.x, z: p.z, yaw: p.yaw });
      Object.assign(o, { tx: p.x, tz: p.z, tyaw: p.yaw, act: p.act, seen: time });
    }
  }
  function drop(id) {
    let o = peers.get(id);
    scene.remove(o.mesh);
    o.mesh.geometry.dispose();
    o.mesh.material.dispose();
    o.label.remove();
    peers.delete(id);
    game.friends?.delete(id);
  }
  const meshOf = (id) => (id === me ? player : peers.get(id)?.mesh);
  function freeze(m) {
    if (m.id === me) {
      if (m.on) setPos(m.x, m.z);
      return game.setFrozen(m.on);
    }
    if (m.on) game.friends.set(m.id, { x: m.x, z: m.z });
    else game.friends.delete(m.id);
  }

  function welcomeAgain(w) {
    game.setBrush?.(w.brush);
    phase = w.phase;
    paused = w.paused;
    setPeers(w.peers);
    if (watch) {
      positions(w.players, true);
      hud.people(w.players.length);
      people = w.players.length;
    }
    if (night) {
      for (const [id, until] of w.shields ?? []) game.shield?.(meshOf(id), (until - net.serverNow()) / 1000);
      blockState();
      if (watch && started) api.update(0);
      if (started) api.onNight?.(w);
      return;
    }
    if (!watch) {
      game.setShotNo(w.lastNo);
      game.setAmmo({ n: w.ammo, lastNo: w.lastNo });
    }
    game.setDrops(w.drops);
    game.setPuddles(w.puddles);
    game.setMobs(w.mobs ?? []);
    game.setHoles(w.holes);
    game.setSeals(w.seals);
    w.springs?.forEach((at, i) => game.springRest(i, at - net.serverNow()));
    game.setFlow(w.flow);
    if (started && (w.cut || watch && phase !== "wait")) api.onCut?.(w.cut ? { t: "cutscene", ...w.cut } : null); // 첫 입장 컷신은 장 화면에서 직접 재생한다
    game.friends.clear();
    game.setFrozen(false);
    w.frozen?.forEach(freeze);
    blockState();
    game.setBoss(w.boss);
    if (phase === "boss" && started) api.onBoss?.(false);
  }
  welcomeAgain(welcome);
  started = true;

  // 스냅숏을 펼치는 동안 온 메시지는 붙잡아 두었다가 복원 뒤에 차례로 적용한다(복원이 덮어써 사라지지 않게)
  let held = null;
  async function snapshot(buf) {
    // 스냅숏(deflate) 펼치기: 표면 칸 값과 최근 2초 발로 서버와 같은 그림에서 시작한다
    held = [];
    try {
      let stream = new Blob([new Uint8Array(buf, 1)]).stream().pipeThrough(new DecompressionStream("deflate")),
        snap = P.unpackSnapshot(new Uint8Array(await new Response(stream).arrayBuffer()));
      game.core.restore(snap);
      game.restored();
      for (let [cell, seed, ago, big] of snap.recent) game.remoteShot({ cell, seed, age: ago / 1000, big: !!big });
    } finally {
      let list = held;
      held = null;
      for (let [bin, m] of list) bin ? api.binary(m) : api.message(m);
    }
  }

  const api = {
    peers,
    onCut: null, // 컷신 시작·건너뛰기를 받을 곳(stage.js)
    onBoss: null,
    onNight: null,
    cheer: false,
    paused: () => paused,
    // 장 전환 비행 동안 다른 학생 눈사람도 손을 흔든다
    wave(v) {
      waving = v;
      for (let o of peers.values()) o.mesh.material.uniforms.gesture.value = v ? 1 : 0;
    },
    hide: false, // 시험용: 다른 학생 눈사람을 숨긴다(같은 자리에서 그림 비교)
    message(m) {
      if (held) return void held.push([0, m]);
      switch (m.t) {
        case "welcome":
          return welcomeAgain(m); // 다시 붙음
        case "brush":
          return game.setBrush?.(m.brush);
        case "peers":
          return setPeers(m.list);
        case "thing":
          return game.serverEvent({ type: m.done ? "done" : "undone", i: m.i });
        case "backdrop":
          return game.serverEvent({ type: "backdrop", tier: m.tier });
        case "ammo":
          return game.setAmmo(m);
        case "reject":
          // 이미 내 화면에 번졌으면 서버 그림을 다시 받아 맞춘다(서버가 3초에 한 번까지만 보낸다)
          if (!game.rejected(m.no)) net.send({ t: "resync" });
          return game.setAmmo({ n: m.ammo, lastNo: m.lastNo });
        case "drops":
          return game.setDrops?.(m.list);
        case "combo":
          return game.combo(m.cell, m.ids.map((id) => (id === me ? player : peers.get(id)?.mesh)), m.ids.includes(me), m.orb);
        case "boss":
          return game.setBoss(m);
        case "frozen":
          return freeze(m);
        case "cutscene":
        case "cutsceneSkip":
          return api.onCut?.(m);
        case "countdown":
        case "festivalTime":
        case "cls":
          return api.onNight?.(m);
        case "snow":
          return game.snow?.({ ...m, mine: m.by === me, shieldSecs: m.shield ? (m.shield - net.serverNow()) / 1000 : 0 }, meshOf);
        case "guide":
        case "finale":
        case "auto":
        case "clear":
          return game.flowEvent(m);
        case "puddle":
          return game.setPuddle(m.i, m.hp);
        case "mobs":
          return game.setMobs(m.l);
        case "mob":
          return game.mobHit(m, m.by === me);
        case "holes":
          return game.setHoles(m.open);
        case "seal":
          return game.setSeal(m.i, true, true);
        case "spring":
          return game.springRest(m.i, m.at - net.serverNow());
        case "fix":
          if (m.yaw !== undefined) player.rotation.y = m.yaw; // 엔딩 단체사진 자리를 다시 나눔
          return setPos(m.x, m.z);
        case "phase":
          phase = m.phase;
          blockState();
          if (night) return api.onNight?.(m);
          if (phase === "boss") api.onBoss?.();
          return;
        case "pause":
          paused = m.v;
          return blockState();
      }
    },
    binary(buf) {
      if (held) return void held.push([1, buf]);
      let kind = new Uint8Array(buf)[0];
      if (kind === P.PLAYERS) positions(P.decodePlayers(buf));
      else if (kind === P.PAINT) {
        let { sent, events } = P.decodePaint(buf),
          late = Math.max(0, net.serverNow() - sent);
        for (let e of events) {
          if (e.id === me) {
            game.echo(e.seed); // 내 발은 이미 그렸다(빼앗기가 끼어들었으면 다시 번지게)
            continue;
          }
          if (e.id === MOB.id) {
            game.drain(e.cell, e.seed);
            continue;
          }
          if (e.id === P.COMBO.id) {
            game.remoteShot({ cell: e.cell, seed: e.seed, age: (late + e.ago) / 1000, big: true });
            continue;
          }
          let o = peers.get(e.id),
            from = o?.mesh.visible ? new T.Vector3(o.x, o.mesh.position.y + 1.2, o.z) : null;
          game.remoteShot({ cell: e.cell, seed: e.seed, age: (late + e.ago) / 1000, from });
        }
      } else if (kind === P.SNAP && !night) snapshot(buf);
    },
    // 프레임마다: 내 위치 보내기, 다른 학생 따라가기, 이름표
    update(dt, mine) {
      time += dt;
      if (!watch && (sendT -= dt) <= 0 && net.open() && (!night || phase === "festival")) {
        sendT = 0.1;
        net.sendBin(P.encodeMove(mine));
      }
      let k = 1 - Math.exp(-dt * 12),
        count = watch ? 0 : 1; // 지금 접속한 학생만 센다
      for (let [id, o] of peers) {
        let live = o.seated || o.seen >= 0 && time - o.seen < 1.5; // 1.5초 넘게 소식이 없으면 숨긴다(끊김)
        o.mesh.visible = live && !api.hide;
        o.label.hidden = true;
        if (!live) continue;
        if (api.hide) {
          count++;
          continue;
        }
        count++;
        if (o.seated) {
          o.mesh.position.set(o.x, 0, o.z);
          o.mesh.rotation.set(0, o.yaw, 0);
          o.mesh.scale.setScalar(.82);
          continue;
        }
        o.x += (o.tx - o.x) * k;
        o.z += (o.tz - o.z) * k;
        o.yaw += Math.atan2(Math.sin(o.tyaw - o.yaw), Math.cos(o.tyaw - o.yaw)) * k;
        const ice = game.friends?.get(id);
        if (ice) (o.x = ice.x), (o.z = ice.z);
        o.ice && o.ice(!!ice);
        o.label.classList.toggle("frozen", !!ice);
        // 동작 번호 2~5는 감정(점프, 춤, 손 흔들기, 환호). 눈덩이에 맞으면 0.4초 놀라며 흔들린다.
        const jolt = game.surprised?.(o.mesh);
        let p = pose({ x: o.x, z: o.z, phase: night ? id : o.look.color, angle: 0 }, time, jolt ? "놀라기" : api.cheer ? "환호" : o.act >= 2 ? P.EMOTES[o.act - 2] ?? "대기" : o.act ? "이동" : "대기"),
          ground = floorY(Math.hypot(o.x, o.z));
        o.mesh.position.set(o.x, ice ? ground : p.y, o.z);
        o.mesh.rotation.set(0, o.yaw, ice ? 0 : p.tilt + (jolt ? Math.sin(time * 45) * 0.15 : 0));
        o.mesh.material.uniforms.gesture.value = waving || o.act === 4 || o.act === 5 ? 1 : 0;
        o.mesh.scale.set(1 / p.stretch, p.stretch, 1).multiplyScalar(0.82);
        if (ice) o.mesh.scale.setScalar(.82);
        if (night && (!watch || phase === "ending" || phase === "ended")) continue;
        // 이름표: 가까운 친구만(12m), 화면 안일 때
        let d = camera.position.distanceTo(o.mesh.position);
        if (d > (watch ? 45 : ice ? 24 : 12)) continue;
        v.set(o.x, ground + 1.75, o.z).project(camera);
        if (v.z > 1 || (watch && v.z < -1) || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
        o.label.hidden = false;
        o.label.style.transform = `translate(${((v.x + 1) / 2) * innerWidth}px, ${((1 - v.y) / 2) * innerHeight}px) translate(-50%, -100%)`;
        o.label.style.opacity = watch ? Math.min(1, (46 - d) / 5) : ice || d < 9 ? 1 : (12 - d) / 3;
      }
      if (count !== people) hud.people((people = count));
    },
    dispose() {
      people = 0;
      for (let id of [...peers.keys()]) drop(id);
      names.remove();
    },
  };
  return api;
}
