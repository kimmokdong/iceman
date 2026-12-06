# 아트 명세: 교사 홈·대기방 UI 그림

대상/소비 코드: 교사 홈(책 표지) → 책 속 차례(방 만들기) → 대기방 세 화면. 지금은 시안(Design 캔버스)에서 `<img>`와 CSS 배경으로 쓰고, 구현 때는 DOM(HTML/CSS) UI로 쓴다. 3D 텍스처로는 쓰지 않는다. 기준 그림은 `public/assets/ui/style-sheet.png`와 같은 폴더의 `icon-*.png`, 규칙은 [아트 디렉션](../아트%20디렉션.md) 2장(수채 동화 원칙).

팔레트: 종이 `#fbf2df` · 연필 선 `#5d4b55` · 글자 `#3b3145` · 표지 빨강 `#c8463d`(어두운 곳 `#9c2f3c`) · 금색 `#e8b84a`(어두운 곳 `#d9a93a`) · 그늘 연보라 `#b8b0e0` · 확인 초록 `#3f6b4f` · 하늘색 `#9fd0ea`

형태/선: 둥글고 통통한 형태. 검은 테두리 없이 세피아 연필 선(가늘고 조금 끊어짐). 면은 수채 물감이 고르지 않게 번진 느낌 + 종이 결. 벡터처럼 매끈한 면, 광택 그러데이션, 3D 렌더 느낌 금지.

시점/빛: 정면(직교)에서 본 모습. 빛은 왼쪽 위, 그림자는 연보라로 아주 옅게 오른쪽 아래. 바닥 그림자를 크게 깔지 않는다.

해상도/표시: 원본은 표시 크기의 2배 안팎. 배경은 진짜 투명(알파) PNG. 대상은 캔버스 가운데, 사방 여백 3~5%. 글자·숫자·로고는 그림에 넣지 않는다(글자는 화면에서 얹는다).

UI: 글자는 화면에서 얹는다(제목 Gowun Batang, 본문 Noto Sans KR, 글자색 `#3b3145`). 버튼은 그림 판 위에 글자, 눌림은 2px 내려앉기 + 밝기 변화. 글자 대비 4.5:1 이상.

| id | filename | px size | transparency | format | English generation prompt | status |
|---|---|---|---|---|---|---|
| book-closed | public/assets/ui/home/book-closed.png | 1200 × 900 | transparent | PNG | A closed children's storybook seen from the front, very slightly angled so the cream page edges show along the right side and bottom. Thick red cloth cover (#c8463d, darker spine on the left #9c2f3c), a thin hand-painted gold border line (#e8b84a) near the cover edge, one small gold star at the top centre, and one large BLANK cream paper title plate (#fbf2df) with a pencil outline in the middle of the cover (about 62% of the cover width and 40% of its height). A gold ribbon bookmark peeks out at the bottom. No text, letters or numbers anywhere. | verified |
| book-open | public/assets/ui/home/book-open.png | 2200 × 1300 | transparent | PNG | An open children's storybook seen straight from above, perfectly flat and left-right symmetric, filling the canvas. Two large completely BLANK cream paper pages (#fbf2df) with faint paper grain, a soft lavender-brown shade along the centre gutter, thin stacked page edges visible at the left, right and bottom, and a red cloth cover (#c8463d) showing as an even border around the pages. A gold ribbon bookmark hangs over the top edge of the right page near the gutter. No text, drawings, lines or decorations on the pages. | verified |
| btn-gold | public/assets/ui/home/btn-gold.png | 900 × 220 | transparent | PNG | A wide rounded-rectangle button plate painted in warm golden-yellow watercolour (#e8b84a) with a slightly darker lower edge (#d9a93a) that gives it thickness, soft lighter wash at the top, sepia pencil outline. Completely blank, no text or icon. | verified |
| btn-round | public/assets/ui/home/btn-round.png | 256 × 256 | transparent | PNG | A round button: cream paper disc (#fbf2df) with a sepia pencil outline and a slightly darker lower rim that gives it thickness. Completely blank, no symbol. | verified |
| card-paper | public/assets/ui/home/card-paper.png | 720 × 480 | transparent | PNG | A blank cream paper card (#fbf2df) like a small library card, rounded corners, sepia pencil outline, faint watercolour paper grain, very soft lavender shade under the lower right edge. Completely blank, no text, no lines, no decorations. | verified |
| card-empty | public/assets/ui/home/card-empty.png | 720 × 480 | transparent | PNG | The same small card shape as a pencil sketch only: an uncoloured, almost transparent paper-white card drawn with a dashed sepia pencil outline, rounded corners, no colour wash, no shade. Completely blank inside. | verified |
| toc-highlight | public/assets/ui/home/toc-highlight.png | 1100 × 130 | transparent | PNG | One single horizontal watercolour brush stroke in pale warm yellow (#f3e0a8), uneven soft edges, slightly darker pooled pigment at both ends, no outline, nothing else. | verified |
| panel-page | public/assets/ui/home/panel-page.png | 880 × 1700 | transparent | PNG | A tall blank storybook page used as a side panel: cream paper (#fbf2df) with faint grain, a red cloth spine strip (#c8463d) running down the full left edge (about 5% of the width), slightly rounded right corners, sepia pencil outline, very soft lavender shade on the right and bottom. Completely blank, no text or decorations. | verified |
| plaque | public/assets/ui/home/plaque.png | 1600 × 220 | transparent | PNG | A wide blank cream paper label (#fbf2df), rounded rectangle with generous corner radius, sepia pencil outline, faint paper grain, a slightly darker lower edge and a very soft lavender shade beneath. Completely blank. | verified |
| field | public/assets/ui/home/field.png | 1000 × 140 | transparent | PNG | A blank text-entry box: off-white paper (#fffdf6) rounded rectangle drawn with a sepia pencil outline, a faint lavender inner shade along the top edge so it looks slightly sunken. Completely blank. | verified |
| qr-frame | public/assets/ui/home/qr-frame.png | 800 × 800 | transparent | PNG | A square picture frame: a ring of small watercolour holly leaves (#3f6b4f) with red berries (#c8463d) and a few tiny gold stars around a blank off-white square centre (#fffdf6). The decorated border is thin (each side about 10% of the width); the blank centre square fills the middle 78% and has a sepia pencil outline. Nothing inside the centre. | verified |
| icon-hourglass | public/assets/ui/home/icon-hourglass.png | 256 × 256 | transparent | PNG | A small wooden hourglass with golden sand falling, chubby rounded shape, watercolour with sepia pencil outline, same icon style as the reference icons. | verified |
| icon-check | public/assets/ui/home/icon-check.png | 256 × 256 | transparent | PNG | A round stamp painted in deep green watercolour (#3f6b4f) with a cream-white check mark in the middle, slightly uneven stamped edge, sepia pencil outline. | verified |
| icon-back | public/assets/ui/home/icon-back.png | 256 × 256 | transparent | PNG | A chubby left-pointing arrow painted in warm brown watercolour (#8a5a3b) with a sepia pencil outline, rounded ends. | verified |
| seat-sketch | public/assets/ui/home/seat-sketch.png | 256 × 256 | transparent | PNG | The snowman from the reference icon `icon-snowman.png` (same pose, top hat and scarf) drawn as an uncoloured pencil sketch: sepia pencil outline only on paper-white fill, no colour at all, slightly faint. | verified |

## Claude 검증
| id | 파일 존재 | 실측 크기·형식 | 알파 실측 | 육안 결과·증거 | 판정 |
|---|---|---|---|---|---|
| book-closed | 있음 | 1200×900 RGBA | 모서리 0, 투명 22.0% | 표지·빈 제목판(248..953 × 245..592) 정상 | verified |
| book-open | 있음 | 2200×1300 RGBA | 모서리 0, 투명 21.1% | 빈 쪽 좌 233..1074, 우 1108..1965. 책갈피가 오른쪽 쪽 위(x 1108..1390, y < 390)를 가림: 그 자리엔 글을 두지 않는다 | verified |
| btn-gold | 있음 | 900×220 RGBA | 모서리 0, 투명 18.9% | 정상. 가로세로 비 4:1 안팎으로만 쓴다(더 늘이면 끝이 길어짐) | verified |
| btn-round | 있음 | 256×256 RGBA | 모서리 0, 투명 33.4% | 정상 | verified |
| card-paper | 있음 | 720×480 RGBA | 모서리 0, 투명 17.1% | 정상 | verified |
| card-empty | 있음 | 720×480 RGBA | 모서리 0, 불투명 0.6% | 점선 테두리만, 안쪽은 투명(의도대로) | verified |
| toc-highlight | 있음 | 1100×130 RGBA | 모서리 0, 투명 30.7% | 정상. 가로로 늘여도 어색하지 않음 | verified |
| panel-page | 있음 | 880×1700 RGBA | 모서리 0, 투명 15.8% | 종이 면 92..832 × 77..1622 정상 | verified |
| plaque | 있음 | 1600×220 RGBA | 모서리 0, 투명 19.2% | 정상(알약 모양). 가로세로 비 6:1 이상에서 쓴다 | verified |
| field | 있음 | 1000×140 RGBA | 모서리 0, 투명 19.4% | 정상 | verified |
| qr-frame | 있음 | 800×800 RGBA | 모서리 0, 투명 25.2% | 빈 가운데 111..685 × 117..688 정상 | verified |
| icon-hourglass | 있음 | 256×256 RGBA | 모서리 0, 투명 28.3% | 정상 | verified |
| icon-check | 있음 | 256×256 RGBA | 모서리 0, 투명 34.4% | 정상 | verified |
| icon-back | 있음 | 256×256 RGBA | 모서리 0, 투명 49.6% | 정상 | verified |
| seat-sketch | 있음 | 256×256 RGBA | 모서리 0, 투명 62.7% | 연필 밑그림 눈사람. 좌우 여백 약 20%(세로로 긴 모양) | verified |

생성 브리프: [home-ui-brief.md](home-ui-brief.md)
검증 방법: Pillow로 크기·형식·알파를 재고, 밝은 바탕(#fbf2df)과 어두운 바탕(#28243a)에 모아 놓고 눈으로 확인(2026-12-05). 세 화면에 얹어 렌더링한 모습도 확인.
남은 문제: 없음. 다만 지금은 시안에만 쓰였고 게임 화면에는 아직 연결하지 않았다.

## 인게임 대사창·자막 그림 (`public/assets/ui/talk/`)

대상/소비 코드: 플레이 화면의 요정 말풍선·정령 말풍선·목표 꼬리표·안내 알약, 장면 전환의 자막 띠와 알림 리본. 2026-12-05에 게임에 연결했다: `style.css`의 `#hud .banner`(꼬리표), `#hud .fairy p`(말풍선+꼬리), `#spiritBubbles span`·`#hud .people`·`#hud .bottle`(작은 말풍선), `#progressStrip span`·`#hud .festivalClock`(알약), `#hud .eventRibbon`(리본), `#cutSub`(종이 띠). 건너뛰기·사진 내려받기 단추(`.skipCut`)는 `home/btn-gold.png`, 톱니는 `home/btn-round.png`를 쓴다. 모두 CSS `border-image`로 가운데만 늘여 쓴다. 스타일 규칙은 위와 같다.

| id | filename | px size | transparency | format | English generation prompt | status |
|---|---|---|---|---|---|---|
| bubble | public/assets/ui/talk/bubble.png | 720 × 300 | transparent | PNG | A blank speech-bubble body WITHOUT a tail: cream paper rounded rectangle, generous corner radius (corners inside the outer 80 px), even sepia pencil outline, faint paper grain, slightly darker lower edge. Plain even interior. | verified |
| bubble-tail | public/assets/ui/talk/bubble-tail.png | 120 × 120 | transparent | PNG | A small speech-bubble tail pointing straight down: a rounded cream paper triangle with the sepia pencil outline on its two lower sides only; the top edge is open so it merges with the bubble. | verified |
| bubble-small | public/assets/ui/talk/bubble-small.png | 480 × 200 | transparent | PNG | A smaller, lighter speech-bubble body WITHOUT a tail for little forest spirits: off-white paper (#fffdf6), pill-like (ends inside the outer 100 px), thinner sepia pencil outline. Plain even interior. | verified |
| caption | public/assets/ui/talk/caption.png | 1600 × 240 | transparent | PNG | A wide strip of cream storybook paper used as a picture-book caption band: soft deckled top and bottom edges, both short ends torn irregularly (inside the outer 140 px), no hard outline, faint sepia edge, soft lavender shade below. Plain even middle. | verified |
| ribbon | public/assets/ui/talk/ribbon.png | 1400 × 240 | transparent | PNG | A festive red watercolour ribbon banner (#c8463d) seen from the front: straight flat middle with a thin gold line near its top and bottom edges, folded swallow-tail ends (each inside the outer 230 px, darker red #9c2f3c on the folds). Sepia pencil outline. Blank middle. | verified |
| tag-goal | public/assets/ui/talk/tag-goal.png | 900 × 260 | transparent | PNG | A blank cream paper bookmark/tag lying horizontally: rounded right end, punched hole with a short red string tied through it at the left (inside the outer 170 px), sepia pencil outline, soft shade. Plain even middle. | verified |
| chip | public/assets/ui/talk/chip.png | 600 × 160 | transparent | PNG | A small blank hint label: pale warm-yellow watercolour wash (#f3e0a8) pill shape with a soft uneven painted edge and a faint sepia outline (ends inside the outer 80 px). Plain even middle. | verified |

### Claude 검증
| id | 파일 존재 | 실측 크기·형식 | 알파 실측 | 육안 결과·증거 | 판정 |
|---|---|---|---|---|---|
| bubble | 있음 | 720×300 RGBA | 모서리 0, 투명 14.3% | 꼬리 없는 말풍선 몸통. `border-image` 자르기 90px(9칸)로 늘여 씀, 두 줄까지 확인 | verified |
| bubble-tail | 있음 | 120×120 RGBA | 모서리 0, 투명 51.2% | 아래로 향한 꼬리, 위쪽은 열려 있어 몸통 선을 덮으며 붙는다. 90도 돌려 옆 꼬리로도 씀 | verified |
| bubble-small | 있음 | 480×200 RGBA | 모서리 0, 투명 19.8% | 정령용 알약 말풍선. 좌우 125px만 자르고 가운데를 늘인다(110px로 자르면 이음매가 보임) | verified |
| caption | 있음 | 1600×240 RGBA | 모서리 0, 투명 18.7% | 찢은 종이 띠. 좌우 150px 자르기, 높이 62~98px(한두 줄)에서 확인 | verified |
| ribbon | 있음 | 1400×240 RGBA | 모서리 0, 투명 24.2% | 빨간 리본. 좌우 240px 자르기. 글자는 띠 가운데보다 4~6px 위에 놓아야 금색 줄 사이에 든다 | verified |
| tag-goal | 있음 | 900×260 RGBA | 모서리 0, 투명 17.5% | 끈 달린 꼬리표. 왼쪽 180px(끈·구멍), 오른쪽 100px 자르기 | verified |
| chip | 있음 | 600×160 RGBA | 모서리 0, 투명 14.2% | 연노랑 알약. 좌우 115px 자르기(90px로 자르면 이음매가 보임) | verified |

생성 브리프: [ingame-ui-brief.md](ingame-ui-brief.md)
검증 방법: Pillow로 크기·형식·알파를 재고, 초록 바탕에 모아 눈으로 확인. 실제 플레이 화면(1366×768)과 장면 전환 화면 위에 글자를 얹어 렌더링하고 글자 상자가 그림 안쪽에 드는지 수치로 확인(2026-12-05).
글씨체: 이야기·제목·숫자는 고운바탕 Bold(`--story`), 대사·안내는 고운돋움(`--talk`). 글꼴 파일은 `public/assets/fonts/GowunBatang-Bold.woff2`(167KB), `GowunDodum-Regular.woff2`(151KB)이며 github.com/google/fonts 원본(SIL OFL, 사용권 글 같이 둠)에서 KS X 1001 한글 2,350자 + 게임 소스에 나오는 글자 + 기본 라틴·문장부호만 남겨 fonttools로 줄였다(2,477자). 새 대사에 여기 없는 글자를 쓰면 그 글자만 기기 기본 글꼴로 보이니 글꼴을 다시 줄여야 한다. 학생 이름표(`#peerNames`, `#endingNames`)는 어떤 글자든 나와야 해서 기기 기본 글꼴 그대로 둔다.
교차 점검: [talk-ui-qa-report.md](talk-ui-qa-report.md)(Codex, 1024·1280·1366·1920). 적용 뒤 화면은 `docs/game/evidence/talk-ui-after/`.
남은 문제: 보스 표시(`.bossDisplay`)와 설정 창, 엔딩 이름표는 아직 코드로 그린 모양이다. 보스 등장 리본이 보스 머리 위를 가로지르는 문제(quality-review T7)는 띄우는 시점을 바꿔야 해서 남겼다.

## 보스 표시·설정 창·엔딩 이름표 추가 적용

보스 표시에는 `home/plaque.png` 종이 명패와 `home/field.png` 홈을 쓰고, `home/toc-highlight.png`의 수채 붓자국을 진행 폭만큼 보인다. 단계 표식은 `icon-star.png`다. 설정은 `home/card-paper.png`를 9칸으로 나눠 늘이고, 선택 상자와 슬라이더 홈에는 `home/field.png`, 손잡이에는 `home/btn-round.png`, 계속하기에는 `home/btn-gold.png`를 쓴다. 엔딩 화면의 이름표는 `talk/chip.png`에 고운돋움(`--talk`)을 얹고 폭 56px에서 말줄임한다. 재사용한 그림의 자르기 값과 화면 증거는 [인게임 UI 수채화 적용 보고서](ui-art-report.md)에 기록했다.

| id | filename | px size | transparency | format | 사용 | status |
|---|---|---|---|---|---|---|
| boss-portrait | public/assets/ui/hud/boss-portrait.png | 256 × 210 | RGBA, 완전 투명 24,926px | PNG | 왕관과 눈을 포함한 보스 초상. 자르기 없이 비율 유지 | generated |
| boss-orb | public/assets/ui/hud/boss-orb.png | 96 × 96 | RGBA, 완전 투명 3,494px | PNG | 구슬. 자르기 없이 18 × 18px에 표시하고 도움 상태에서 2배 확대 | generated |
| boss-arm | public/assets/ui/hud/boss-arm.png | 144 × 68 | RGBA, 완전 투명 4,103px | PNG | 구슬을 가리는 팔. 자르기 없이 49 × 22px 안에 비율 유지 | generated |
