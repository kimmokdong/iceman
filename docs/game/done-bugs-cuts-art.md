# 완료 검증: 버그 B1~B13 · 컷신 모아 보기 · UI 그림 자산 (2026-12-05 밤)
판정: PASS WITH NOTES
기준/변경 범위: [codex-brief-bugs-b1-b13.md](codex-brief-bugs-b1-b13.md), [codex-brief-cutscene-viewer.md](codex-brief-cutscene-viewer.md), [codex-brief-ui-art.md](codex-brief-ui-art.md). Codex 보고서: [bugfix-report.md](bugfix-report.md), [cutscene-viewer-report.md](cutscene-viewer-report.md), [ui-art-report.md](ui-art-report.md). 작업 전 사본과 비교함.
환경: http://localhost:5178 (Vite), Edge 헤드리스 1366×768 · 1024×768

Codex가 세 작업 모두 기준별로 확인해 보고했다. 아래는 그중 Claude가 따로 다시 실행해 본 것이다.

| 항목 | 직접 한 일 | 본 결과 | 판정 | 증거 |
|---|---|---|---|---|
| B2 책장 넘김 | 1장을 끝내고 컷신을 그대로 두어 넘김을 0.1초마다 읽음 | 넘기는 71프레임 동안 변환 값이 18가지로 바뀜 | PASS | screenshot (viewed): `evidence/verify/b2-turn.jpg` 기울어 넘어가는 책장 |
| B3 넘김 중 입력 | 책이 남아 있는 동안 W를 누름 | HUD는 컷신 상태, 위치는 새 장 출발 자리에서 그대로 | PASS | 측정값 |
| B5 밤 마을 | `?scene=return` | 뒤에 검은 구름 왕궁 없음(산만 보임) | PASS | screenshot (viewed): `evidence/verify/b5-night.jpg` |
| B6·B10 보스전 | 봉인석을 깨워 보스 3단계까지 | 안내 문구 없음, 물감병에 「무지개」 | PASS | screenshot (viewed): `evidence/verify/b6-boss.jpg` |
| B7 설정과 발사 | 쏘는 중에 설정 열기 → 닫기 | 30 → 25발에서 멈춤, 닫은 뒤에도 25발 | PASS | 측정값 |
| 컷신 모아 보기 | `cuts.html` 목록 → 「2장 끝」 → 끝 카드 → Esc | 여덟 항목과 길이, 0.8초 만에 처음부터 재생, 끝 카드, 목록 복귀 | PASS | screenshot (viewed): `evidence/verify/cuts-playing.jpg`, `cuts-end.jpg` |
| 보스 표시 | 3장 보스전 1366·1024 | 어두운 막대 대신 종이 명패, 그린 초상, 붓자국 게이지. 인원·톱니와 안 겹침 | PASS | screenshot (viewed): `evidence/verify/art-boss-1366.jpg`, `art-boss-1024.jpg` |
| 설정 창 | 열어서 찍음 | 종이 카드, 그린 슬라이더·선택 상자, 금색 단추 | PASS | screenshot (viewed): `evidence/verify/art-settings-1366.jpg` |
| 엔딩 이름표 | `?scene=ending` 11.5초 | 작은 종이 알약 이름표 | PASS | screenshot (viewed): `evidence/verify/art-ending.jpg` |
| 회귀 | `npx vite build`, `npm run paintcheck` | 빌드 통과(`dist/cuts.html` 포함), `c6d44806` · `861dfa91` · `lateSame true` | PASS | 명령 출력 |

콘솔/네트워크: 내가 돌린 흐름에서 쪽 오류 0.
범위 밖 변경: 없음(바뀐 파일은 세 지시문의 목록 안).
마지막 game-smoke: 따로 돌리지 않았다. 위 흐름 확인과 Codex의 회귀 확인(혼자 놀기·관전·학생 입장·봇 8명 2장까지)으로 갈음했다.
주의/차단 요인:
- B1·B4·B8·B9·B11·B12·B13은 Codex 보고(측정값·캡처 있음)만 있고 내가 다시 실행하지는 않았다.
- 터치는 Edge 에뮬레이션이다. 실제 태블릿·크롬북은 못 봤다.
- 엔딩 단체 사진에서 가운데 줄 이름표가 뒷줄 눈사람 얼굴에 조금 걸친다(이름표끼리는 안 겹친다).
- 새로 만든 그림은 보스 초상·구슬·팔 세 장(`public/assets/ui/hud/`). 나머지는 있던 그림을 다시 썼다.
- 보스 등장 리본이 보스 머리를 가로지르는 것(T7)은 이번 범위가 아니라 그대로다.
다음 행동: 실제 기기에서 한 번 플레이.
