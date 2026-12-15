// 컷신 타임라인 자료(시스템 설계 6-2). Three.js 없음: 서버는 길이(dur)만 쓰고, 재생은 cutplayer.js가 한다.
// 트랙: camera {at, pos, look}(키 사이는 부드러운 곡선), subs {at, text, secs}(두 줄 이하), events {at, name, ...}.
// 자막·책장 카드의 id는 대사.md의 번호다. 여기 적힌 글은 기본 문구이고, 브라우저에서는 lines.js가 대사.md의 글로 덮어쓴다.
// 소리 트랙은 선생님 화면만 재생하므로(PRD 2장) 소리가 생기면 여기에 sounds를 더한다.
import { WAIT_CAMERA, PHOTO } from "./ceremony.js";

// 프롤로그 박자(초): 카메라 키와 prologue.js 연출이 같이 쓴다. 장면은 책상 → 별빛 왕국(2장 마을, 낮·모두 칠함) → 1장 숲.
export const BEAT = {
  open: 5.5, // 동화책 표지가 열리기 시작(2.5초)
  pop: 7.2, // 펼친 쪽에서 작은 트리가 솟는다
  dive: 9.6, // 책장 속으로 들어가며 종이 빛으로 덮인다
  kingdom: 10.5, // 별빛 왕국
  ink: 24, // 축제 등불 뒤에서 잉크 그림자가 나타난다
  grab: 29.5, // 트리 꼭대기 별을 빼앗는다
  drain: 33, // 트리에서 바깥으로 색이 빠진다(약 6초)
  fairy: 38.5, // 물감 요정이 책 바깥(화면)을 본다
  forest: 47, // 1장 숲으로
  hero: 52.2, // 대표 눈사람이 나타난다
  pick: 54.5, // 물감 방울을 줍는다
  shoot: 55.8, // 하얀 나무에 세 발(0.7초 간격)
  glide: 63.5, // 대표 눈사람 어깨 너머 → 각자 어깨 너머(1.5초)
};
// 1장 숲 시범 자리(빈터 서쪽, 학생 출발 카메라에 보이지 않는 쪽): 대표 눈사람 처음 자리, 물감 방울, 시범 나무
export const DEMO = { hero: [-4.2, 4.8], drop: [-5.7, 4.25], tree: [-8.6, 3.2] };
// 엔딩 박자(초): 카메라 키와 ending.js 연출이 같이 쓴다. 장면은 밤 마을 트리 앞 → (찰칵) → 책상 위 동화책.
export const END = {
  call: 2.5, // 요정이 트리 앞에서 부른다
  line: 9, // 최대 세 줄로 선 반 전체가 보인다(이름 표시, 손 흔들기)
  snap: 15.5, // 찰칵: 화면이 멈추고 수채 삽화가 된다
  back: 17, // 카메라가 멀어지며 책상 위 동화책 마지막 쪽이었음이 드러난다
  rewind: 22.5, // 앞 쪽으로 돌아간다(마지막 쪽 → 첫 쪽, 약 1.7초)
  turn: 25.5, // 첫 쪽(겨울 숲)부터 넘긴다
  gap: 3.4, // 쪽 사이
  close: 47.5, // 책이 덮인다(1.8초)
  dur: 56,
};
// 단체사진 카메라(찰칵 순간). 늦게 들어와 찰칵을 못 본 화면도 이 자리에서 사진을 찍는다.
export const PHOTO_CAMERA = { pos: [0, 14, PHOTO.eye], look: [0, 3, 0] };
// 책상 위 마지막 쪽 사진 칸(가운데·높이 m): 찰칵 다음 카메라가 이 칸을 화면 가득 본다(ending.js 쪽 그림과 같은 값)
export const PAGE_PIC = { x: 0.01, y: 1.0055, z: -0.323, h: 0.624 };
const near = PAGE_PIC.h / 2 / Math.tan((44 / 2) * (Math.PI / 180)); // 세로 시야 44°(art.js settings.fov)

export const CUTS = {
  // 프롤로그 「동화책 속으로」(PRD 9장): 선생님이 시작하면 방 전체가 같은 순간에 본다. 끝나면 각자 어깨 너머로 1.5초 옮겨 1장 조작이 시작된다.
  // cut: true 인 키에서 장면이 바뀐다(카메라 곡선을 끊는다). "home"은 내 눈사람 어깨 너머 카메라.
  prologue: {
    dur: BEAT.glide + 1.5,
    camera: [
      { at: 0, pos: [0.5, 2.7, 3.7], look: [0, 0.9, 0] }, // 책상 위 동화책
      { at: 4.5, pos: [0.1, 2.35, 2.2], look: [0, 0.95, 0] },
      { at: 8.4, pos: [0.25, 2.05, 1.25], look: [0.3, 1.05, 0] },
      { at: BEAT.kingdom, pos: [0.33, 1.4, 0.45], look: [0.33, 1.2, -0.2] }, // 펼친 쪽의 작은 트리 속으로
      { at: BEAT.kingdom, cut: true, pos: [0, 34, 52], look: [0, 4, 0] }, // 별빛 왕국 위에서
      { at: 16, pos: [9, 7.5, 31], look: [0, 3, 14] }, // 준비하는 정령 주민
      { at: 21, pos: [6.5, 4.6, 26], look: [0.5, 3.2, 11] },
      { at: BEAT.ink + 1.5, pos: [5.5, 4.2, 15], look: [1.5, 2.2, 7] }, // 등불 뒤 잉크
      { at: BEAT.grab, pos: [8.5, 8, 16], look: [0.5, 10.5, 1] }, // 별을 빼앗음
      { at: BEAT.drain, pos: [5, 13, 18], look: [-3, 16, -16] },
      { at: 37, pos: [0, 21, 42], look: [0, 3, 4] }, // 색이 빠진 왕국
      { at: BEAT.fairy + 2.5, pos: [0, 5.6, 24.5], look: [0, 4.7, 15] }, // 요정이 책 바깥을 본다
      { at: BEAT.forest, pos: [0, 5.1, 21.5], look: [0, 4.7, 15] },
      { at: BEAT.forest, cut: true, pos: [-2, 30, 44], look: [-4, 2, 4] }, // 1장 숲 위에서 빈터로
      { at: BEAT.hero - 0.7, pos: [0.5, 5.2, 13.5], look: [-5.2, 0.3, 3.8] },
      { at: BEAT.shoot - 0.8, pos: [-0.8, 4.6, 12], look: [-6.2, 0.8, 3.6] },
      { at: BEAT.shoot + 3.2, pos: [-1.2, 4.8, 11.5], look: [-7.4, 1.6, 3.2] }, // 나무에 색이 번짐
      { at: BEAT.glide - 1.5, pos: [-1.6, 2.4, 4.5], look: [-11.2, 1.4, 2.2] }, // 대표 눈사람 어깨 너머
      { at: BEAT.glide, pos: [-1.6, 2.4, 4.5], look: [-11.2, 1.4, 2.2] },
      { at: BEAT.glide + 1.5, pos: "home", look: "home" }, // 각자 자기 눈사람 어깨 너머
    ],
    // tip: 기기별 작은 줄(UI 8장 표). pc 키보드·마우스, pad 크롬북 터치패드, touch 터치
    subs: [
      { at: 1, id: "P-1", text: "크리스마스 동화책을 펼쳐 볼까요?", secs: 4.5 },
      { at: 12.5, id: "P-2", text: "색이 가득한 별빛 왕국에서\n정령 주민들이 크리스마스를 준비해요.", secs: 6.5 },
      { at: BEAT.ink + 0.5, id: "P-3", text: "그런데 축제 빛 뒤에서 작은 그림자가 나타나\n왕국의 별을 가져가 버렸어요!", secs: 7.5 },
      { at: BEAT.drain + 0.5, id: "P-4", text: "왕국의 색이 빠지고\n주민들도 멈춰 버렸어요.", secs: 5 },
      { at: BEAT.fairy + 1.5, id: "P-5", text: "「이 넓은 세상의 색을 혼자서는 되찾을 수 없어요.\n다행히 여러분은 혼자가 아니에요!」", secs: 6.5 },
      {
        at: BEAT.hero - 0.2,
        id: "P-6", text: "「물감 방울을 줍고\n하얀 나무에 쏴 보세요!」",
        secs: 9,
        tip: { pc: "W A S D로 걸어요 · 왼쪽 클릭으로 물감을 쏴요", pad: "W A S D로 걸어요 · 터치패드를 눌러 물감을 쏴요", touch: "왼쪽 동그라미를 밀어 걸어요 · 붓 버튼을 눌러 물감을 쏴요" },
      },
    ],
    events: [],
  },
  // 1장 → 2장 장 전환(PRD 13장): 마무리 번짐 3초 → 지평선 물결 → 약 25초 비행(큰 나무 앞에서 멈춤) → 삽화 찍기 → 책장 넘김 → 다음 장 삽화
  ch1end: {
    dur: 38,
    camera: [
      { at: 0, pos: "start", look: "start" }, // 컷신 시작 때 내 카메라에서
      { at: 3.5, pos: [0, 26, 34], look: [0, 3, 0] },
      { at: 9, pos: [34, 20, 12], look: [0, 3, 0] },
      { at: 14, pos: [11, 8, -15], look: [0, 7, -2] }, // 큰 나무 정령 앞에서 잠깐 멈춘다
      { at: 17.5, pos: [-9, 9, -15], look: [0, 8, -2] },
      { at: 23, pos: [-34, 20, 12], look: [0, 3, 0] },
      { at: 28.5, pos: [0, 111, 119], look: [0, 0, 13] }, // 멀어지며 장 전체(stage.view와 같은 자리)
      { at: 38, pos: [0, 111, 119], look: [0, 0, 13] },
    ],
    subs: [
      { at: 5, id: "1-1", text: "숲이 다시 깨어났어요.\n솔방울 정령도, 랜턴 정령도 반짝반짝 웃어요.", secs: 5.5 },
      { at: 13, id: "1-2", text: "큰 나무 정령이 고마워하며\n숲 너머로 가는 길을 열어 주었어요.", secs: 5.5 },
      { at: 21, id: "1-3", text: "이제 색을 잃은 마을로 가 볼까요?", secs: 5 },
    ],
    events: [
      { at: 0, name: "bloomWave" }, // 남은 색이 파동처럼 퍼진다(3초)
      { at: 0.5, name: "wave", on: true }, // 눈사람들이 제자리에서 손을 흔든다
      { at: 3, name: "horizonWash" }, // 먼 배경까지 지평선 물결(4초)
      { at: 28, name: "wave", on: false },
      { at: 30, name: "snapPage" }, // 동화책 삽화로 바뀌며 엔딩용으로 찍는다
      { at: 33.5, name: "pageTurn", id: "1-카드", next: { title: "제2장 · 시간이 멈춘 마을", note: "다음 이야기가 곧 이어져요" } },
    ],
  },
  // 2장 → 3장(PRD 11장 마무리, 13장): 마을 비행(시계탑 앞에서 멈춤) → 주민의 말 → 북쪽 멀리 검은 구름에 덮인 왕궁 → 마을 전체로 물러나 삽화
  ch2end: {
    dur: 42,
    camera: [
      { at: 0, pos: "start", look: "start" },
      { at: 3.5, pos: [0, 30, 42], look: [0, 3, 0] },
      { at: 9, pos: [36, 20, 8], look: [0, 3, -4] },
      { at: 13.5, pos: [20, 11, -14], look: [29, 9, -29] }, // 시계탑 앞에서 잠깐 멈춘다
      { at: 16.5, pos: [13, 10, -13], look: [29, 10, -29] },
      { at: 21.5, pos: [-30, 15, 16], look: [-10, 2, 20] }, // 시장
      { at: 26.5, pos: [0, 16, -26], look: [0, 30, -100] }, // 북쪽 멀리 왕궁
      { at: 30, pos: [0, 18, -32], look: [0, 32, -100] },
      { at: 33.5, pos: [0, 96, 99], look: [0, 0, 0] }, // 마을 전체(stage.view와 같은 자리)
      { at: 42, pos: [0, 96, 99], look: [0, 0, 0] },
    ],
    subs: [
      { at: 5, id: "2-1", text: "마을에 다시 시간이 흐르기 시작했어요.\n쿠키 인형도, 선물 상자도 신이 나서 춤을 춰요.", secs: 5.5 },
      { at: 13, id: "2-2", text: "멈춰 있던 시계탑 바늘이\n째깍, 하고 다시 움직였어요.", secs: 5 },
      { at: 21, id: "2-3", text: "「왕궁의 별을 되찾아야\n트리에 불을 켤 수 있어요!」", secs: 5 },
      { at: 27, id: "2-4", text: "검은 구름에 덮인 왕궁으로 가 볼까요?", secs: 4.5 },
    ],
    events: [
      { at: 0, name: "bloomWave" },
      { at: 0.5, name: "wave", on: true },
      { at: 3, name: "horizonWash" },
      { at: 32, name: "wave", on: false },
      { at: 35, name: "snapPage" },
      { at: 38, name: "pageTurn", id: "2-카드", next: { title: "제3장 · 검은 잉크에 잠긴 왕궁", note: "다음 이야기가 곧 이어져요" } },
    ],
  },
  // 3장 시작(2026-12-11): 할 일을 그림으로 먼저 보여 준다. 방패 속 보스 → 정원 봉인석 하나가 켜지며 방패 한 겹이 벗겨짐(시범, 끝나면 되돌림) → 왕궁 전체 → 내 어깨 너머.
  // 방에서는 서버가 장을 바꾼 뒤 이 컷신을 틀고(책장 속으로 들어가는 동안 기다리게 5초 뒤 시각), 끝나면 1단계 플레이.
  ch3intro: {
    dur: 15,
    minWatch: 0,
    camera: [
      { at: 0, pos: "start", look: "start" },
      { at: 2, pos: [0, 8, -10], look: [0, 5, -29] }, // 방패 속 잉크 정령
      { at: 5, pos: [0, 7.5, -14], look: [0, 5, -29] },
      { at: 6.5, pos: [-14, 4.5, -21], look: [-19, 1.2, -32] }, // 분수 정원 봉인석
      { at: 8.2, pos: [-10, 13, -7], look: [-9.5, 2.5, -30.5] }, // 봉인석과 방패를 같이: 빛줄기가 날아가 한 겹이 벗겨진다
      { at: 10, pos: [-9.5, 13.5, -6], look: [-9.5, 2.5, -30.5] },
      { at: 11.5, pos: [0, 100, 56], look: [0, 0, 6] }, // 왕궁 뜰 전체: 봉인석 넷이 한꺼번에 켜지며 빛줄기가 보스로 모인다(시범)
      { at: 13.5, pos: [0, 98, 55], look: [0, 0, 6] },
      { at: 15, pos: "home", look: "home" },
    ],
    subs: [
      { at: 0.3, id: "S3-1", text: "잉크 정령이 방패 속에 숨었어요!\n물감을 쏴도 튕겨 나가요.", secs: 4.7 },
      { at: 5.5, id: "S3-2", text: "정원을 칠하면 그 정원의 봉인석이 켜지고\n방패가 한 겹 벗겨져요.", secs: 4.5 },
      { at: 10.3, id: "S3-3", text: "네 정원의 봉인석을 모두 켜면\n방패가 깨지고 정령이 내려와요!", secs: 4.5 },
    ],
    events: [
      { at: 8.3, name: "sealDemo", on: true },
      { at: 10.8, name: "sealDemo", on: false },
      { at: 12, name: "sealDemo", on: true, all: true },
      { at: 14.9, name: "sealDemo", on: false, all: true },
    ],
  },
  bossIntro: {
    dur: 12,
    minWatch: 0, // 늦게 입장해도 남은 시간만큼 광장으로 내려오는 모습을 본다
    camera: [
      { at: 0, pos: "start", look: "start" },
      { at: 1.05, pos: [8, 7, -16], look: [0, 4.6, -29] },
      { at: 2.35, pos: [13, 8.2, -10], look: [0, 5, -23] },
      { at: 3.65, pos: [12, 6.8, 3], look: [0, 3.2, -6] },
      { at: 5, pos: [5, 5.5, 14], look: [0, 2, 0] },
      { at: 8.5, pos: [0, 16, 19], look: [0, 0, 2] }, // 광장 바닥을 내려다보며 피하기 설명
      { at: 12, pos: [4.6, 5.3, 13], look: [0, 2.2, 0] },
    ],
    subs: [
      { at: .15, id: "B-1", text: "네 봉인석이 모두 빛나요!", secs: 2 },
      { at: 2.3, id: "B-2", text: "잉크 정령이 광장으로 내려와요!", secs: 2.5 },
      { at: 5, id: "B-3", text: "정령의 몸에 물감을 쏴서 색을 되찾아요!", secs: 2.3 },
      { at: 7.4, id: "B-4", text: "바닥에 원이 보이면 피해요!\n맞으면 잠깐 얼어요.", secs: 2.3 },
      { at: 9.8, id: "B-5", text: "방패병이 막으면 먼저 쏴서 없애요!", secs: 2.1 },
    ],
    events: [],
  },
  ch3end: {
    dur: 38,
    camera: [
      { at: 0, pos: "start", look: "start" },
      { at: 1.4, pos: [5.4, 4.7, 10], look: [0, 1.9, 0] },
      { at: 2.6, pos: [4.5, 5.1, 11], look: [0, 2, 0] },
      { at: 6.7, pos: [10, 11, 19], look: [0, 2.5, 0] },
      { at: 9.5, pos: [4.5, 5.5, 11], look: [.7, 3.7, 0] },
      { at: 12.5, pos: [4, 3.7, 9], look: [1.3, 2.5, .4] },
      { at: 15, pos: [6, 5, 9.8], look: [1.7, 2, .6] },
      { at: 22, pos: [-27, 19, 19], look: [0, 4, -6] },
      { at: 30, pos: [0, 132, 82], look: [0, 0, 6] },
      { at: 38, pos: [0, 132, 82], look: [0, 0, 6] },
    ],
    subs: [
      { at: 2.4, id: "3-1", text: "잉크 정령 안에 숨어 있던 색이\n왕궁 곳곳으로 퍼져요.", secs: 4.4 },
      { at: 8, id: "3-2", text: "「내 별빛을 되찾아 줘서 고마워요!」", secs: 3.5 },
      { at: 12, id: "3-3", text: "작은 그림자는 수줍게 몸을 숨겼어요.", secs: 3.6 },
      { at: 20, id: "3-4", text: "별이 다시 빛나요.\n이제 마을로 돌아갈 시간이에요.", secs: 5.5 },
    ],
    events: [
      { at: 2.1, name: "bloomWave" },
      { at: 3.2, name: "horizonWash" },
      { at: 5, name: "wave", on: true },
      { at: 27, name: "wave", on: false },
      { at: 30, name: "snapPage" },
      { at: 33.5, name: "pageTurn", id: "3-카드", next: { title: "마을로 돌아가요", illustration: "/assets/village-illustration.webp" } },
    ],
  },
  return: {
    dur: 27,
    camera: [
      { at: 0, pos: [-32, 25, 49], look: [-6, 4, 12] },
      { at: 6, pos: [-9, 7, 35], look: [0, 2, 22] },
      { at: 12, pos: [1, 4.5, 23], look: [0, 1.5, 15] },
      { at: 18, pos: [6, 5, 15], look: [-1, 3, 4] },
      { at: 27, ...WAIT_CAMERA },
    ],
    subs: [
      { at: 2, id: "R-1", text: "별을 되찾아 밤이 내린 마을로 돌아왔어요.", secs: 5 },
      { at: 9, id: "R-2", text: "마을 사람들이 반갑게 맞아 주었어요.", secs: 6 },
      { at: 20, id: "R-3", text: "이제 트리 광장에 모여요.", secs: 5 },
    ],
    events: [],
  },
  lightingPrep: {
    dur: 10,
    camera: [
      { at: 0, ...WAIT_CAMERA },
      { at: 4.8, pos: [8.5, 11.5, 15], look: [0, 9.5, 0] },
      { at: 7, pos: [7, 12.4, 14], look: [0, 10, 0] },
      { at: 10, ...WAIT_CAMERA },
    ],
    subs: [{ at: 1, id: "L-1", text: "물감 요정이 트리 꼭대기에 별을 달아요.", secs: 5 }],
    events: [],
  },
  lightUp: {
    dur: 20,
    minWatch: 0,
    camera: [
      { at: 0, ...WAIT_CAMERA },
      { at: 3, pos: [10, 14, 24], look: [0, 6.2, 0] },
      { at: 8, pos: [29, 26, 28], look: [0, 5, 0] },
      { at: 13, pos: [12, 19, 33], look: [0, 6, 0] },
      { at: 20, pos: [0, 64, 73], look: [0, 0, 0] },
    ],
    subs: [
      { at: 2, id: "L-2", text: "트리의 별빛이 마을 끝까지 퍼져요.", secs: 5 },
      { at: 12, id: "L-3", text: "우리가 함께 마을의 빛을 되찾았어요!", secs: 5 },
    ],
    events: [{ at: 14, name: "snapPage", page: 3 }], // 엔딩 동화책의 점등식 쪽(제때 본 화면만 찍는다)
  },
  // 엔딩 「우리가 완성한 동화책」(PRD 16장 1~7): 요정이 부름 → 단체사진 → 찰칵 → 삽화 → 책상 위 마지막 쪽 → 쪽 넘김 → 내레이션 → 표지.
  // 연출은 ending.js(재생 위치 t의 함수). 끝나면 서버는 phase "ended"로 표지에서 멈춘다.
  ending: {
    dur: END.dur,
    camera: [
      { at: 0, pos: "start", look: "start" },
      { at: END.call, pos: [1.2, 5.2, 14.5], look: [0.6, 4.6, 3] }, // 트리 앞 요정
      { at: END.line - 1, pos: [1, 5.4, 15.5], look: [0.5, 4.5, 3] },
      { at: END.line + 3, ...PHOTO_CAMERA }, // 물러나며 반 전체
      { at: END.snap, ...PHOTO_CAMERA },
      { at: END.snap, cut: true, pos: [PAGE_PIC.x, PAGE_PIC.y + near, PAGE_PIC.z + 0.01], look: [PAGE_PIC.x, PAGE_PIC.y, PAGE_PIC.z] }, // 책상 위 마지막 쪽 사진 칸
      { at: END.back, pos: [PAGE_PIC.x, PAGE_PIC.y + near, PAGE_PIC.z + 0.01], look: [PAGE_PIC.x, PAGE_PIC.y, PAGE_PIC.z] },
      { at: END.back, cut: true, pos: [PAGE_PIC.x, PAGE_PIC.y + near, PAGE_PIC.z + 0.01], look: [PAGE_PIC.x, PAGE_PIC.y, PAGE_PIC.z] },
      { at: END.rewind - 0.5, pos: [0.1, 3.1, 2.7], look: [-0.5, 0.95, -0.1] }, // 책상과 펼친 동화책
      { at: END.turn, pos: [-0.62, 2.95, 1.3], look: [-0.65, 1.0, 0.05] }, // 펼친 두 쪽
      { at: END.close - 1, pos: [-0.64, 2.9, 1.2], look: [-0.65, 1.0, 0.05] },
      { at: END.close + 1.5, pos: [-0.25, 3.2, 1.3], look: [-0.2, 1.05, 0] },
      { at: END.close + 5, pos: [0, 3.55, 0.95], look: [0, 1.05, 0] }, // 덮인 표지
      { at: END.dur, pos: [0, 3.55, 0.95], look: [0, 1.05, 0] },
    ],
    subs: [
      { at: 1, id: "E-1", text: "「이제 여러분이 돌아갈 시간이 되었어요.」", secs: 4 },
      { at: 5.2, id: "E-2", text: "「하지만 여러분이 되찾아 준 색은\n이곳에 계속 남아 있을 거예요.」", secs: 4.5 },
      { at: 9.9, id: "E-3", text: "「모두 트리 앞에 모여요. 사진을 찍을게요!」", secs: 3.5 },
      { at: 13.6, id: "E-4", text: "하나, 둘, 셋!", secs: 1.8, top: true }, // 앞줄 얼굴을 가리지 않게 위에
      { at: END.turn + 1.5, id: "E-5", text: "그날, 작은 눈사람들은\n세상의 모든 색을 되찾았습니다.", secs: 6 },
      { at: END.turn + 8.5, id: "E-6", text: "혼자서는 완성할 수 없었던 이야기를\n모두가 함께 완성했습니다.", secs: 6 },
      { at: END.turn + 15.5, id: "E-7", text: "그리고 그해 크리스마스는\n왕국의 가장 아름다운 크리스마스로 기억되었답니다.", secs: 6.5 },
    ],
    events: [],
  },
};
