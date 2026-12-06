// 게임 속 글(컷신 자막, 요정·정령의 말, 안내, 장 제목)을 「대사.md」에서 읽는다. 브라우저 전용(서버는 글을 쓰지 않는다).
// 대사.md의 표에서 「번호」와 「대사」 칸을 읽어, 코드에 적힌 기본 문구를 그 번호의 대사로 바꾼다.
// - 대사 칸이 비었거나 번호가 없으면 코드의 기본 문구를 쓴다.
// - " / "는 줄바꿈, {이름} 꼴은 게임이 채우는 자리다.
// - 컷신 자막은 「보이는 시간(초)」 칸에 숫자를 적으면 그 시간만큼 보인다.
// 개발 화면(Vite)에서는 대사.md를 저장하면 화면이 새로 고쳐지며 바로 반영된다. 배포본은 `npm run build`를 다시 해야 한다.
// 번호가 맞는지 보려면 `node tools/lines.mjs`.
import raw from "./대사.md?raw";
import { CUTS } from "./cutscenes.js";
import { parseLines } from "./lines-parse.js";


const table = parseLines(raw);

// 번호의 대사(없으면 기본 문구). vars: {곳: "분수 정원"} → 대사 안의 {곳}을 바꾼다.
export function L(id, fallback, vars) {
  let text = table.get(id)?.text || fallback;
  if (vars) for (const k in vars) text = text.replaceAll(`{${k}}`, vars[k]);
  return text;
}
// HTML 문자열에 끼워 넣을 때
export const Lh = (id, fallback) => L(id, fallback).replace(/&/g, "&amp;").replace(/</g, "&lt;");

// 컷신 자막·책장 카드: cutscenes.js(서버도 읽는 자료)에는 번호만 적혀 있고, 여기서 대사를 덮어쓴다.
for (const cut of Object.values(CUTS)) {
  for (const s of cut.subs) {
    if (!s.id) continue;
    s.text = L(s.id, s.text);
    const secs = table.get(s.id)?.secs;
    if (secs) s.secs = secs;
    if (s.tip) for (const [k, x] of [["pc", "a"], ["pad", "b"], ["touch", "c"]]) s.tip[k] = L(s.id + x, s.tip[k]);
  }
  for (const e of cut.events) {
    if (!e.id || !e.next) continue;
    e.next.title = L(e.id, e.next.title);
    if (e.next.note) e.next.note = L(e.id + "밑", e.next.note);
  }
}
