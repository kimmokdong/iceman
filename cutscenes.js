// 컷신 타임라인 자료(시스템 설계 6-2). Three.js 없음: 서버는 길이(dur)만 쓰고, 재생은 cutplayer.js가 한다.
// 트랙: camera {at, pos, look}(키 사이는 부드러운 곡선), subs {at, text, secs}(두 줄 이하), events {at, name, ...}.
// 소리 트랙은 선생님 화면만 재생하므로(PRD 2장) 소리가 생기면 여기에 sounds를 더한다.
export const CUTS = {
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
      { at: 28.5, pos: [0, 58, 62], look: [0, 0, 0] }, // 멀어지며 장 전체(stage.view와 같은 자리)
      { at: 38, pos: [0, 58, 62], look: [0, 0, 0] },
    ],
    subs: [
      { at: 5, text: "숲이 다시 깨어났어요.\n솔방울 정령도, 랜턴 정령도 반짝반짝 웃어요.", secs: 5.5 },
      { at: 13, text: "큰 나무 정령이 고마워하며\n숲 너머로 가는 길을 열어 주었어요.", secs: 5.5 },
      { at: 21, text: "이제 색을 잃은 마을로 가 볼까요?", secs: 5 },
    ],
    events: [
      { at: 0, name: "bloomWave" }, // 남은 색이 파동처럼 퍼진다(3초)
      { at: 0.5, name: "wave", on: true }, // 눈사람들이 제자리에서 손을 흔든다
      { at: 3, name: "horizonWash" }, // 먼 배경까지 지평선 물결(4초)
      { at: 28, name: "wave", on: false },
      { at: 30, name: "snapPage" }, // 동화책 삽화로 바뀌며 엔딩용으로 찍는다
      { at: 33.5, name: "pageTurn", next: { title: "제2장 · 시간이 멈춘 마을", note: "다음 이야기가 곧 이어져요" } },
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
      { at: 33.5, pos: [0, 62, 66], look: [0, 0, 0] }, // 마을 전체(stage.view와 같은 자리)
      { at: 42, pos: [0, 62, 66], look: [0, 0, 0] },
    ],
    subs: [
      { at: 5, text: "마을에 다시 시간이 흐르기 시작했어요.\n쿠키 인형도, 선물 상자도 신이 나서 춤을 춰요.", secs: 5.5 },
      { at: 13, text: "멈춰 있던 시계탑 바늘이\n째깍, 하고 다시 움직였어요.", secs: 5 },
      { at: 21, text: "「왕궁의 별을 되찾아야\n트리에 불을 켤 수 있어요!」", secs: 5 },
      { at: 27, text: "검은 구름에 덮인 왕궁으로 가 볼까요?", secs: 4.5 },
    ],
    events: [
      { at: 0, name: "bloomWave" },
      { at: 0.5, name: "wave", on: true },
      { at: 3, name: "horizonWash" },
      { at: 32, name: "wave", on: false },
      { at: 35, name: "snapPage" },
      { at: 38, name: "pageTurn", next: { title: "제3장 · 검은 잉크에 잠긴 왕궁", note: "다음 이야기가 곧 이어져요" } },
    ],
  },
  bossIntro: {
    dur: 5,
    minWatch: 0, // 늦게 입장해도 남은 시간만큼 광장으로 내려오는 모습을 본다
    camera: [
      { at: 0, pos: "start", look: "start" },
      { at: 1.05, pos: [8, 7, -16], look: [0, 4.6, -29] },
      { at: 2.35, pos: [13, 8.2, -10], look: [0, 5, -23] },
      { at: 3.65, pos: [12, 6.8, 3], look: [0, 3.2, -6] },
      { at: 5, pos: [5, 5.5, 14], look: [0, 2, 0] },
    ],
    subs: [{ at: .15, text: "네 봉인석이 모두 빛나요!", secs: 2 }, { at: 2.3, text: "잉크 정령이 광장으로 내려와요!", secs: 2.5 }],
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
      { at: 30, pos: [0, 56, 49], look: [0, 1, -7] },
      { at: 38, pos: [0, 56, 49], look: [0, 1, -7] },
    ],
    subs: [
      { at: 2.4, text: "잉크 정령 안에 숨어 있던 색이\n왕궁 곳곳으로 퍼져요.", secs: 4.4 },
      { at: 8, text: "「내 별빛을 되찾아 줘서 고마워요!」", secs: 3.5 },
      { at: 12, text: "작은 그림자는 수줍게 몸을 숨겼어요.", secs: 3.6 },
      { at: 20, text: "별이 다시 빛나요.\n이제 마을로 돌아갈 시간이에요.", secs: 5.5 },
    ],
    events: [
      { at: 2.1, name: "bloomWave" },
      { at: 3.2, name: "horizonWash" },
      { at: 5, name: "wave", on: true },
      { at: 27, name: "wave", on: false },
      { at: 30, name: "snapPage" },
      { at: 33.5, name: "pageTurn", next: { title: "마을로 돌아가요", illustration: "/assets/village-illustration.webp" } },
    ],
  },
};
