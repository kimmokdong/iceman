# 완료 검증: 교사용 관전 카메라
판정: PASS WITH NOTES
기준/변경 범위: [codex-brief-teacher-camera.md](codex-brief-teacher-camera.md) AC-01~AC-10. 구현은 Codex([teacher-camera-report.md](teacher-camera-report.md)), 기준은 작업 전 복사본과 비교. 바뀐 파일: `freecam.js`(새 파일), `stage.js`, `paintgame.js`, `input.js`, `online.js`, `net.js`, `hud.js`, `cutplayer.js`, `village-night.js`, `teacher.js`, `teacher.html`, `style.css`, `server/index.mjs`, `server/room.mjs`.
환경: 2026-12-05, http://localhost:5178 (Vite) + 직접 띄운 방 서버(5179, 개발용 암호), Edge 1366×768, 봇 8명(`tools/bots.mjs --join`).

검증 뒤 사용자 요청으로 조작을 바꿨다: Q·E(높이만 바꾸기)를 없애고, W·S가 카메라가 보는 쪽으로 날아간다(위를 보고 W를 누르면 올라간다). 아래 표는 바꾼 뒤 기준이다.

| ID | 수락 기준 | 실행한 행동/검사 | 관찰 결과 | 판정 | 증거 |
|---|---|---|---|---|---|
| AC-01 | 혼자 보기 화면 | `stage.html?watch=1&prologue=0` 열기 | 물감병·조준점 숨김, 꼬리표·진행 띠 있음, 도움말 「W A S D 이동 · 마우스로 보는 쪽으로 날아가요 · Shift 빠르게 · Tab 친구 따라가기 · H 글자 숨기기」, 오류 0 | PASS | 계측값 |
| AC-02 | 이동과 한계 | W 1초, Shift+W 1초, 아래로·뒤로 계속 | W 1초 6.1m, Shift 18.3m(3배). 위(0.6rad)를 보고 W: 높이 10→13.4m. 아래를 보고 W: 20→16.6m. 바닥 1.5m, 경계 z=36에서 멈춤 | PASS | 계측값 |
| AC-03 | H·N·F1 | 키 누르기 | H: HUD 숨김, N: 이름표 숨김, F1: 도움말 다시 | PASS | 계측값 |
| AC-04 | 방 관전 | 선생님 화면에서 방 만들기 → 봇 8명 → 「교실 화면 열기」 | 눈사람과 이름표가 보이고 인원 8, 선생님 화면 「접속 8명」 유지 | PASS | screenshot (viewed): `evidence/teacher-cam/09-claude-room-8bots.jpg` |
| AC-05 | 따라가기 | Tab, 5초 뒤 W | 5초 내내 `follow`, W로 `free` | PASS | screenshot (viewed): `evidence/teacher-cam/10-claude-follow.jpg` |
| AC-06 | 장 전환 | 선생님 「다음 장으로」 | 자막 「숲이 다시 깨어났어요. …」가 보이고, 끝난 뒤 2장 전망 자리 (0, 24, 28)에서 `free` | PASS | 계측값 |
| AC-07 | 일시정지 | 선생님 「잠깐 멈춤」 | 관전 화면에 「잠깐 멈춤」 칩, 가림막 없음, 멈춘 동안에도 카메라가 움직임 | PASS | 계측값. 학생 쪽 가림막은 이번에 다시 보지 않음(Codex 보고) |
| AC-08 | 인증 | 틀린 토큰으로 `watch` | `error`/`nocode` 한 건만 받음. 서버 코드에서 관전 연결은 `ping`·`watch`·`resync`만 받는 것을 확인 | PASS | 코드 읽기 + 계측값. 탭 다시 열기는 다시 보지 않음(Codex 보고) |
| AC-09 | 되돌림 없음 | `npm run build`, `npm run paintcheck`, 학생 화면에서 걷기·쏘기 | 빌드 통과, `c6d44806`·`861dfa91`·`lateSame true`, 학생 화면에 관전 요소 0개, 걷고 쏘면 물감이 줄어듦 | PASS | 명령 출력. 봇 30명 60초 검사는 다시 돌리지 않음(Codex 보고) |
| AC-10 | 촬영용 길 | `lab.cam.fly` 세 지점 | 3.01초 뒤 마지막 지점 (0, 6, 8)에 도착 | PASS | 계측값 |

마우스 둘러보기: 화면을 눌러 마우스를 잡은 뒤 오른쪽·위로 움직이면 시선이 오른쪽·위로 돈다(계측).
콘솔/네트워크: 페이지 오류 0.
범위 밖 변경: 없음(`paintcore.js`, 장 데이터, 그림 자산 그대로).
마지막 game-smoke: 돌리지 않음. 대신 빌드, 물감 해시, 학생 화면 걷기·쏘기만 확인했다.
주의/차단 요인: 실제 교실 TV와 학생 30명 동시 접속에서는 확인하지 않았다. 따라가기 중 봇이 장을 마치고 나가면 인원이 0으로 보인다(봇이 나간 것이지 관전 문제는 아님).
다음 행동: 트레일러 5·7·8번 장면을 이 카메라로 촬영.
