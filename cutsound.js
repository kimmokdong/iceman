// 컷신 소리 표(M7): 컷신마다 「몇 초에 어떤 소리」를 적는다. 재생은 sound.js가 컷신 재생 위치 t만 보고 한다
// (늦게 들어오면 그 위치의 음악부터, 건너뛰면 남은 소리를 걷는다). 자막 글은 여기 넣지 않는다(낭독 없음).
// 항목: { at 초, sfx 효과음 이름, vol 크기 배율, rate 높낮이 } 또는 { at, music 곡 이름(null이면 끈다), vol, fade 바뀌는 시간(초) }
// 시각은 cutscenes.js의 박자(BEAT, END)와 사건(events)을 그대로 따라가므로 연출 시각을 바꾸면 소리도 같이 옮겨진다.
import { BEAT, END, CUTS } from "./cutscenes.js";

// 장 전환 컷신(ch1end·ch2end·ch3end)의 사건에 붙는 소리
const EVENT_SFX = {
  bloomWave: { sfx: "bloom" }, // 남은 색이 파동처럼 퍼진다
  horizonWash: { sfx: "bloom", vol: 0.5, rate: 0.75 }, // 먼 배경까지 물든다(낮고 길게)
  snapPage: { sfx: "shutter" }, // 동화책 삽화로 찍힌다
  pageTurn: { sfx: "page" }, // 책장이 넘어간다
};
// 프롤로그 시범 세 발(prologue.js SHOTS·SHOT_GAP·FLY와 같은 값): 쏘는 소리와 0.35초 뒤 맞는 소리
const DEMO_SHOTS = [0, 1, 2].flatMap((k) => [
  { at: BEAT.shoot + k * 0.7, sfx: "shot" },
  { at: BEAT.shoot + k * 0.7 + 0.35, sfx: "hit" },
]);
// 엔딩 동화책 다섯 쪽(ending.js TITLES와 같은 수): 앞 쪽으로 되감기(0.25초 간격) → 한 쪽씩 넘기기(END.gap)
const BOOK_PAGES = [0, 1, 2, 3, 4].flatMap((k) => [
  { at: END.rewind + k * 0.25, sfx: "page", vol: 0.5, rate: 1.25 },
  { at: END.turn + k * END.gap, sfx: "page" },
]);

const EXTRA = {
  // 책상 위 동화책 → 별빛 왕국(축제 준비) → 잉크 그림자가 별을 빼앗음 → 색이 빠짐 → 요정 → 1장 숲 시범
  prologue: [
    { at: 0, music: "bgm_book", vol: 0.8, fade: 0.6 },
    { at: BEAT.open, sfx: "book_open" },
    { at: BEAT.pop, sfx: "popup" },
    { at: BEAT.dive - 0.3, sfx: "dive" },
    { at: BEAT.kingdom, music: "bgm_festival", vol: 0.75, fade: 1.2 },
    { at: BEAT.ink - 1.2, music: null, fade: 1.5 },
    { at: BEAT.ink, sfx: "shadow" },
    { at: BEAT.ink + 2, music: "bgm_palace", vol: 0.7, fade: 2 },
    { at: BEAT.grab, sfx: "steal" },
    { at: BEAT.drain, sfx: "drain" },
    { at: BEAT.fairy, sfx: "fairy", vol: 1.6 },
    { at: BEAT.forest - 0.8, sfx: "dive", vol: 0.7 },
    { at: BEAT.forest, music: "bgm_forest", vol: 0.8, fade: 1.5 },
    { at: BEAT.hero, sfx: "spirit", vol: 0.7 },
    { at: BEAT.pick, sfx: "pickup" },
    ...DEMO_SHOTS,
    { at: BEAT.shoot + 0.7, sfx: "bloom", vol: 0.8 }, // 하얀 나무에 색이 번진다
    { at: BEAT.shoot + 3.4, sfx: "done" },
  ],
  ch1end: [
    { at: 0, music: "bgm_bloom", fade: 1.2 },
    { at: 14, sfx: "spirit", vol: 0.8 }, // 큰 나무 정령 앞
  ],
  ch2end: [
    { at: 0, music: "bgm_bloom", fade: 1.2 },
    { at: 13.6, sfx: "tick" }, // 시계탑 바늘이 째깍
    { at: 14.4, sfx: "tick", rate: 0.84 },
    { at: 26.5, music: "bgm_palace", vol: 0.75, fade: 2.5 }, // 북쪽 멀리 검은 구름의 왕궁
  ],
  bossIntro: [
    { at: 0, music: "bgm_boss", fade: 0.8 },
    { at: 0.15, sfx: "seal" },
    { at: 1.4, sfx: "boss_down" },
  ],
  ch3end: [
    { at: 0, music: null, fade: 0.8 },
    { at: 0, sfx: "purify" },
    { at: 2.4, music: "bgm_bloom", fade: 2 },
    { at: 8, sfx: "fairy", vol: 1.6 },
  ],
  return: [{ at: 0, music: "bgm_night", fade: 2 }],
  lightingPrep: [
    { at: 0, music: "bgm_night", fade: 1.5 },
    { at: 6, sfx: "done" }, // 요정이 트리 꼭대기에 별을 단다(village-night.js PLACE_STAR)
  ],
  lightUp: [
    { at: 0, sfx: "light_up" },
    { at: 0.3, music: "bgm_bloom", fade: 3 },
  ],
  // 밤 마을 트리 앞 → 찰칵 → 책상 위 동화책 → 쪽 넘김 → 책이 덮인다
  ending: [
    { at: 0, music: "bgm_night", vol: 0.85, fade: 1.5 },
    { at: END.call, sfx: "fairy", vol: 1.6 },
    { at: END.snap - 0.05, sfx: "shutter" },
    { at: END.snap + 0.4, music: "bgm_book", vol: 0.9, fade: 2.5 },
    ...BOOK_PAGES,
    { at: END.close + 1.5, sfx: "book_close" }, // 덮이는 데 1.8초: 다 덮일 때 쿵
  ],
};

// 그 컷신의 소리 목록(시각 순)
export function cutCues(id) {
  const def = CUTS[id];
  if (!def) return [];
  const fromEvents = /^ch\dend$/.test(id) ? def.events.filter((e) => EVENT_SFX[e.name]).map((e) => ({ at: e.at, ...EVENT_SFX[e.name] })) : [];
  return [...(EXTRA[id] ?? []), ...fromEvents].sort((a, b) => a.at - b.at);
}
