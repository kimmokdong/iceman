// 서버·브라우저 메시지 형식(시스템 설계 9-4). 서버(server/)와 브라우저(net.js), 봇(tools/bots.mjs)이 같이 쓴다.
// 자주 오가는 위치·칠하기·스냅숏은 바이너리(첫 바이트가 종류), 드문 것은 JSON 글자.
import { hash } from "./paintcore.js";

export const MOVE = 1, // 학생 → 서버: 내 위치 (초당 10번)
  PLAYERS = 2, // 서버 → 학생: 모든 학생 위치 (초당 10번)
  PAINT = 3, // 서버 → 학생: 칠하기 사건 묶음 (100ms마다)
  SNAP = 4; // 서버 → 학생: 격자 스냅숏 (입장·재접속 때, deflate)

export const LIMITS = {
  students: 30, // 방 하나 학생 수(명단 줄 수)
  rooms: 6, // 동시에 여는 방
  name: 20, // 명단 한 줄, 학급명 글자 수
  emptyMs: 10 * 60 * 1000, // 빈 방을 지우기까지
  carry: 30, // 물감 최대
  start: 15, // 장 시작 물감
  pick: 8, // 방울 하나(후하게: 아껴 쏘면 가끔만 주우러 가도 되게)
  cooldown: 0.2, // 연사 간격(초)
  range: 32, // 사거리(m). 서버는 카메라 뒤 거리와 지연을 생각해 여유를 둔다
};
// 꾸미기 고를 수 있는 것(PRD 6-1). shortcut: 모자 3, 표정 3, 소품 4가 지금 있는 모양이다. 모양이 늘면 수만 바꾼다.
export const LOOKS = {
  colors: ["#c32c45", "#36867e", "#d39348", "#72629d", "#467da0", "#bf7189", "#5f8f3e", "#3d4a6b"],
  hats: 3,
  faces: 3,
  props: 4,
};
// 꾸미기 값 검사: 범위 밖이면 무작위
export function cleanLook(look, random = Math.random) {
  if (!look || typeof look !== "object") look = {};
  const pick = (v, n) => (Number.isInteger(v) && v >= 0 && v < n ? v : Math.floor(random() * n));
  return { color: pick(look.color, LOOKS.colors.length), hat: pick(look.hat, LOOKS.hats), face: pick(look.face, LOOKS.faces), prop: pick(look.prop, LOOKS.props) };
}
// crowd.js figure()의 custom 값으로
export const figureLook = (look) => ({ color: LOOKS.colors[look.color], hat: look.hat, face: look.face, accessory: look.prop });

// 발 하나의 번짐 씨앗 = hash(방 씨앗, 학생 번호, 발 번호)(설계 3-3, 9-5). 서버가 같은 값을 다시 계산하므로 학생이 씨앗을 보내지 않는다.
// 터진 웅덩이(x, z)의 방울 두 자리: 지도 가운데에서 본 옆쪽 1.3m씩(서버와 혼자 놀기가 같은 곳에 둔다)
export function puddleDrops([x, z]) {
  let a = Math.atan2(x, z) + Math.PI / 2;
  return [-1.3, 1.3].map((r) => [x + Math.sin(a) * r, z + Math.cos(a) * r]);
}
// 함께 쏘기(PRD 7-6, 설계 9-5): 1초 안에 서로 3m 안쪽 맞힘이 3명 이상이면 그 자리에 반지름 4m 번짐.
// 칠하기 묶음에는 학생 번호 대신 id 255로 실어 보낸다(봇 재생·늦게 들어온 학생 스냅숏이 같은 그림이 되게).
// 터진 웅덩이(1장)·정화된 몬스터(2장)가 떨어뜨리는 방울 칸: 방울 목록 끝, 번호 × 2 + 0·1(서버와 화면이 같은 칸을 쓴다)
export const BONUS = 24;
// 색을 되찾은 정령이 고맙다며 뿌리는 방울: 정령마다 셋, 한 장에 한 번씩만. 칸은 위 보너스 칸 뒤, 정령 번호 × 3 + 0·1·2
export const SPIRIT = { max: 16, drops: 3 };
export const SPIRIT_SLOTS = SPIRIT.max * SPIRIT.drops;
// 정령 [x, z, 몸 반지름] 둘레의 빈자리 셋(지도 가운데 쪽부터 고르게. 서버와 혼자 놀기가 같은 곳을 고른다).
// free(x, z): 지도 안이고 물체에 막히지 않은 자리인가. 빈자리가 모자라면 정령 발치에 둔다.
export function spiritDrops([x, z, r], free) {
  let out = [],
    a0 = Math.atan2(-x, -z);
  for (let d of [r + 1.2, r + 2])
    for (let turn of [0, 2.094, -2.094, 1.047, -1.047, Math.PI]) {
      let at = [x + Math.sin(a0 + turn) * d, z + Math.cos(a0 + turn) * d];
      if (out.length < SPIRIT.drops && free(...at) && out.every(([ox, oz]) => Math.hypot(ox - at[0], oz - at[1]) > 1)) out.push(at);
    }
  while (out.length < SPIRIT.drops) out.push([x, z]);
  return out;
}
export const COMBO = { id: 255, reach: 4, spread: 1.6, window: 1000, near: 3, need: 3, rest: 5, apart: 6 }; // rest초 동안 apart m 안에서는 다시 안 터진다(무지개가 흔해지지 않게)
export const shotSeed = (room, id, no) => (hash(room, id, no, 77) * 4294967296) >>> 0;
// 자유 축제(PRD 15장). 감정은 위치의 동작 번호 2~5로 실어 보낸다(0 대기, 1 이동). 숫자 1~4가 이 차례다.
export const EMOTES = ["점프", "춤", "손 흔들기", "환호"];
// 눈싸움: window ms 안에 hits번 맞으면 shield ms 동안 방패. 맞은 눈사람은 react초 놀란다.
export const SNOW = { hits: 3, window: 3000, shield: 2000, react: 0.4 };
// 아무도 안 맞은 눈덩이가 떨어지는 거리: 땅(y 0)에 닿는 곳, 사거리까지(서버와 화면이 같은 값)
export const snowEnd = ([, y, , , dy]) => Math.min(LIMITS.range, dy < 0 ? -y / dy : LIMITS.range);

// ── 위치 ── x·z는 cm(i16), 방향은 0~65535(u16), 조준 높이는 0.01 라디안(i8), 동작 번호(u8)
const TAU = Math.PI * 2,
  yawOut = (a) => Math.round(((((a % TAU) + TAU) % TAU) / TAU) * 65535),
  yawIn = (v) => (v / 65535) * TAU,
  cm = (v) => Math.max(-32768, Math.min(32767, Math.round(v * 100)));
function putPose(d, o, p) {
  d.setInt16(o, cm(p.x), true);
  d.setInt16(o + 2, cm(p.z), true);
  d.setUint16(o + 4, yawOut(p.yaw), true);
  d.setInt8(o + 6, Math.max(-128, Math.min(127, Math.round(p.pitch * 100))));
  d.setUint8(o + 7, p.act & 255);
}
const getPose = (d, o) => ({ x: d.getInt16(o, true) / 100, z: d.getInt16(o + 2, true) / 100, yaw: yawIn(d.getUint16(o + 4, true)), pitch: d.getInt8(o + 6) / 100, act: d.getUint8(o + 7) });
const view = (b) => (b instanceof ArrayBuffer ? new DataView(b) : new DataView(b.buffer, b.byteOffset, b.byteLength));

export function encodeMove(p) {
  const b = new ArrayBuffer(9),
    d = new DataView(b);
  d.setUint8(0, MOVE);
  putPose(d, 1, p);
  return b;
}
export const decodeMove = (buf) => {
  const d = view(buf);
  return d.byteLength === 9 ? getPose(d, 1) : null;
};
// list: [{id, x, z, yaw, pitch, act}]
export function encodePlayers(list) {
  const b = new ArrayBuffer(2 + list.length * 9),
    d = new DataView(b);
  d.setUint8(0, PLAYERS);
  d.setUint8(1, list.length);
  list.forEach((p, i) => {
    d.setUint8(2 + i * 9, p.id);
    putPose(d, 3 + i * 9, p);
  });
  return b;
}
export function decodePlayers(buf) {
  const d = view(buf),
    n = d.getUint8(1),
    out = [];
  for (let i = 0; i < n && 2 + i * 9 + 9 <= d.byteLength; i++) out.push({ id: d.getUint8(2 + i * 9), ...getPose(d, 3 + i * 9) });
  return out;
}

// ── 칠하기 사건 묶음 ── 머리: 보낸 서버 시각(f64 ms). 사건마다 학생 번호(u8), 칸(u32), 씨앗(u32), 보내기 전 지난 ms(u16)
export function encodePaint(sent, events) {
  const b = new ArrayBuffer(9 + events.length * 11),
    d = new DataView(b);
  d.setUint8(0, PAINT);
  d.setFloat64(1, sent, true);
  events.forEach((e, i) => {
    let o = 9 + i * 11;
    d.setUint8(o, e.id);
    d.setUint32(o + 1, e.cell, true);
    d.setUint32(o + 5, e.seed, true);
    d.setUint16(o + 9, Math.max(0, Math.min(65535, Math.round(sent - e.t))), true);
  });
  return b;
}
export function decodePaint(buf) {
  const d = view(buf),
    sent = d.getFloat64(1, true),
    out = [];
  for (let o = 9; o + 11 <= d.byteLength; o += 11) out.push({ id: d.getUint8(o), cell: d.getUint32(o + 1, true), seed: d.getUint32(o + 5, true), ago: d.getUint16(o + 9, true) });
  return { sent, events: out };
}

// ── 스냅숏 ── 펼친 내용: JSON 길이(u32) + JSON(완성 물체, 채움 횟수, 배경 겹, 최근 발) + 표면 칸 값
export function packSnapshot(snap, recent) {
  const json = new TextEncoder().encode(JSON.stringify({ done: snap.done, drained: snap.drained, fills: snap.fills, filling: snap.filling, fading: snap.fading, backdrop: snap.backdrop, recent })),
    out = new Uint8Array(4 + json.length + snap.values.length);
  new DataView(out.buffer).setUint32(0, json.length, true);
  out.set(json, 4);
  out.set(snap.values, 4 + json.length);
  return out;
}
export function unpackSnapshot(u8) {
  const len = new DataView(u8.buffer, u8.byteOffset).getUint32(0, true),
    meta = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + len)));
  return { ...meta, values: u8.subarray(4 + len) };
}
