# AWS 배포 절차 (우리가 되찾은 크리스마스)

주소: https://iceman.43-200-53-244.nip.io/ (맨 앞 주소 = 선생님 시작 메뉴 `/teacher.html`, 학생 `/play.html`, 예전 연구 화면 `/plaza.html`, 크롬북 성능 시험: 혼자 `/stage.html?bench&ch=1`. 30명 방 `/play.html?bench`는 지금 꺼 둠)
서버: AWS 서울 Lightsail `camp-jelly-2gb`(43.200.53.244)의 `/opt/iceman`. 캠프젤리·캠프 페인트·호수·도서와 함께 쓴다.

- 컨테이너 하나(`iceman`, 메모리 220MB·CPU 0.6 상한)가 화면 파일과 방 서버(5179, 웹소켓 `/ws`)를 함께 맡는다.
- 공유 프록시(`camp-jelly-proxy-1`)가 `camp-jelly_default` 망에서 `iceman:5179`로 넘겨 준다(`encode zstd gzip`).
- 30명 성능 시험(compose의 `BENCH`): 지금은 `BENCH=0`(꺼 둠). 켜려면 `BENCH=1`, `BENCH_LAP=150`, `mem_limit: 400m`으로 바꿔 다시 배포한다. 켜 두면 수업 방이 없을 때만, 한 번에 하나, 20분 상한.
- 선생님 비밀번호 해시는 `/opt/iceman/private/secret.json`(컨테이너 `/private`, 읽기 전용). 없으면 방을 만들 수 없고 혼자 놀기·성능 시험만 된다.

## 1. 패키지 만들기

```bash
bash deploy/pack.sh
```

커밋된 HEAD만 LF로 풀어 빌드하고 칠하기 결정성(lateSame)을 확인한 뒤 `output/iceman-<커밋>.tar.gz`와 sha256을 낸다(약 20MB).
Claude in Chrome의 파일 올리기는 한 번에 10MB까지라 `split -b 7000000 -d -a 1 iceman-<커밋>.tar.gz iceman-<커밋>.part`로 나눠 올리고 CloudShell에서 `cat`으로 합친다.

## 2. CloudShell에서 배포

1. 작업 → 파일 업로드로 조각들과 `deploy/cloudshell-deploy.sh`를 **한 번에 하나씩** 올린다. 스크립트는 다른 프로젝트와 이름이 겹치지 않게 `iceman-deploy.sh`로 올린다.
2. `sha256sum`으로 합친 패키지와 스크립트 해시를 로컬과 맞춘다.
3. 실행한다.

```bash
bash iceman-deploy.sh <커밋> <sha256> 2>&1 | tee iceman-<커밋>.log; echo EXIT=${PIPESTATUS[0]}
# 선생님 비밀번호를 정하거나 바꿀 때: --setpass (CloudShell에서 사용자가 직접 입력한다. 해시만 서버로 간다)
```

스크립트가 하는 일: 22번 포트를 CloudShell IP에만 잠깐 열기 → 메모리 확인(처음이면 남은 메모리 220MB, 스왑 포함 500MB) → 게임 접속이 있으면 멈춤(EXIT=8) → 백업 뒤 교체, 빌드, 건강 확인(실패하면 되돌림) → 프록시에 주소가 없으면 `--gateway`일 때만, 프록시를 지나는 접속이 0일 때만 한 블록 더해 검증·reload(EXIT=9면 접속이 있어 멈춘 것, `--force`로 무시) → 새 주소와 다른 사이트 응답 확인 → 포트 원래대로(`ACCESS_RESTORED`).

## 기록

- 2026-12-07 첫 배포 `5e259ce`. 첫 시도는 프록시 접속 6개로 EXIT=9(컨테이너만 올라감). 사용자 지시로 `--gateway --force` 재실행 → `DEPLOYED=5e259ce`, `ACCESS_RESTORED`, `EXIT=0`. 배포 뒤 camp-jelly·camp-paint·nature·book 200, book-preview 302. 새 주소에서 웹소켓 응답과 성능 시험 페이지 완주 확인. 선생님 비밀번호는 아직 없다.
- 2026-12-07 30명 방 성능 시험 배포 `d64a891`(`BENCH=1`, 메모리 상한 400MB). `DEPLOYED=d64a891`, `ACCESS_RESTORED`, `EXIT=0`. 배포 뒤 book·camp-jelly·camp-paint·nature·iceman 200. 실제 주소 `/play.html?bench`에서 「함께 30명」 확인.
- 2026-12-07 「최저」 단계 없앤 판 배포 `c124da5`. 업로드 중 조각 하나가 Too Many Requests로 실패해 다시 올림. `DEPLOYED=c124da5`, `ACCESS_RESTORED`, `EXIT=0`. 배포 뒤 book·camp-jelly·camp-paint·nature·iceman 200, book-preview 302.
- 2026-12-07 실제 운영 배포 `ca7d375`(선생님 시험 모드, 30명 성능 시험 끔 `BENCH=0`, 메모리 220MB) + `--setpass`로 선생님 비밀번호를 정함(사용자가 CloudShell에서 직접 입력, `SECRET_SET`). 첫 시도는 두 번 입력이 달라 서버 접속 전에 EXIT=2. `DEPLOYED=ca7d375`, `ACCESS_RESTORED`, `EXIT=0`. 배포 뒤 book·camp-jelly·camp-paint·nature·iceman 200, book-preview 302. `/play.html?bench`는 「할 수 없어요」 안내, 선생님 화면에 시험 모드 체크 상자 확인.
- 2026-12-07 대기방 개편(시작 메뉴·닉네임 입장·QR·링크 복사·내보내기) + 미니맵 `50b7433`. 업로드 중 조각 하나가 Too Many Requests로 실패해 다시 올림. 첫 실행은 게임 접속 1개로 EXIT=8(교체 전 멈춤, 포트 복원). 사용자가 탭을 닫은 뒤 재실행 → `DEPLOYED=50b7433`, `ACCESS_RESTORED`, `EXIT=0`. 배포 뒤 book·camp-jelly·camp-paint·nature·iceman 200, book-preview 302. 실제 주소 선생님 화면에 「수업 방 만들기」·「혼자 해 보기」·「링크 복사」, 화면 묶음에 미니맵 확인.
- 2026-12-07 맨 앞 주소를 시작 메뉴로 `79ef513`(별빛 광장 연구 화면은 `/plaza.html`). 조각 하나가 다시 실패해 다시 올림. `DEPLOYED=79ef513`, `ACCESS_RESTORED`, `EXIT=0`. 배포 뒤 book·camp-jelly·camp-paint·nature·iceman 200, book-preview 302. 실제 주소 `/`는 선생님 화면, `/plaza.html`은 별빛 광장, `/play.html` 200.
- 2026-12-08 보스전 개선(봉인석 빛줄기·보호막 튕김·정원 습격)·미니맵 색 + 선생님·교실 화면 합치기·대기방 게임 UI + 시작 메뉴 「학생 참여하기」 + 입장 화면 단추 폭 `84b2ab7`(`c8a5ff5`·`de17b25`·`bc1d06e` 포함). 조각 하나가 Too Many Requests로 실패해 다시 올림. `DEPLOYED=84b2ab7`, `ACCESS_RESTORED`, `EXIT=0`. 배포 뒤 book·camp-jelly·camp-paint·nature·iceman 200, book-preview 302. 실제 주소 시작 메뉴에 「학생 참여하기」, 선생님 화면에 「선생님 메뉴 접기」 확인.
- 2026-12-10 소인원 방 버프(몬스터 수 인원 비례·막힘 방지, 방울 최소 30개, 2장 몬스터 느리게, 붓 범위 넓히기) `0ea05bc`. 조각 하나가 올라가지 않아 다시 올림. `DEPLOYED=0ea05bc`, `ACCESS_RESTORED`(22번 포트는 `lightsail-connect`만). 배포 뒤 book·camp-jelly·camp-paint·nature·iceman 200, book-preview 302. 실제 주소 `/stage.html` 혼자 놀기가 열리고 화면 묶음에 붓 범위 코드가 들어 있음을 확인. 방에 들어간 학생 화면에서의 붓 범위는 사람이 확인하지 않았다(봇으로 서버와 같은 그림인지만 확인).
- 2026-12-10 미니맵(지도 모양 그대로·세 가지 색) + 학생 입장 화면 「← 처음으로」 + 시작 메뉴 「혼자 해 보기」 삭제 `4ce3d28`. 조각 하나가 올라가지 않아 다시 올림. 첫 실행은 게임 접속 1개로 EXIT=8(교체 전 멈춤, 포트 복원). 사용자 지시로 `--force` 재실행 → `DEPLOYED=4ce3d28`, `ACCESS_RESTORED`, `EXIT=0`. 배포 뒤 book·camp-jelly·camp-paint·nature·iceman 200, book-preview 302. 실제 주소 시작 메뉴는 「학생 참여하기」「수업 방 만들기」 둘, `/play.html`에 「← 처음으로」 확인.
- 2026-12-10 서버 여유 표시·인원 기준 방 만들기 허가(캠프젤리 장부 연동) `e7226f7`. 접속자 0명, `DEPLOYED=e7226f7`, `ACCESS_RESTORED`, `EXIT=0`. 배포 뒤 book·camp-jelly·camp-paint·nature·iceman 200, book-preview 302. 이어서 캠프젤리 `93a7edd`(iceman 접속자를 장부에 더함)도 배포. 서버 안에서 iceman 컨테이너가 `http://camp-jelly-game-1:3000/healthz`를, 젤리 컨테이너가 `http://iceman:5179/status`를 읽는 것을 확인. 실제 주소 시작 메뉴에 「여유 · 지금 약 180명 더 들어올 수 있어요」. 실제 서버에 방을 열어 숫자가 줄어드는 것은 확인하지 않았다(로컬에서 확인).
- 2026-12-11 초3 수업 반영(1장 숲 줄이기·연결길, 2장 물체 307개, 진행 띠 색, 3장 시작 안내 컷신·봉인석 표시) + 3장 보스전 재설계(패턴 셋·방패병·2페이즈) `d203ca3`(`13190e7` 포함). 첫 실행은 게임 접속 1개로 EXIT=8(교체 전 멈춤, 포트 복원). 사용자 지시로 `--force` 재실행 → `DEPLOYED=d203ca3`, `ACCESS_RESTORED`(22번 포트는 `lightsail-connect`만), `EXIT=0`. 배포 뒤 book·camp-jelly·camp-paint·nature·iceman 200, book-preview 302. 실제 주소 화면 묶음에 `ch3intro`·「봉인석 깨우기」가 들어 있음을 확인. 실제 서버에서 3장을 끝까지 해 보지는 않았다(로컬 24명 봇으로 확인).

## 서버 부하 측정 (2026-12-10, 실제 서버)

`deploy/cloudshell-loadtest.sh`를 CloudShell에 `iceman-loadtest.sh`로, `tools/bots.mjs`를 `bots.mjs`로 올려 `bash iceman-loadtest.sh [단계 ...]`로 잰다(단계 = `<direct|proxy>:<방 수>[:장]`). 운영 컨테이너와 공유 프록시는 건드리지 않는다. 운영 이미지로 임시 서버(운영과 같은 0.6코어·220MB), 임시 HTTPS 프록시, 봇 컨테이너를 따로 만든 망에 띄우고 끝나면 지운다. 세 게임에 접속자가 있으면 시작하지 않는다. 결과를 화면에서 걸러 볼 때는 `| grep`을 붙이지 말고 파일로 받은 뒤 본다(파이프가 끊기면 스크립트가 중간에 죽는다).

방 하나는 봇 30명, 사람 빠르기, 60초 가운데 35초를 쟀다. CPU는 코어 하나를 100%로 본 값이다.

| 단계 | 인원 | 서버 CPU | 묶인 시간 | 프록시 CPU | 묶음 간격 p95 / p99 / 최대 | 틱 평균 / 최대 | 서버 메모리 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2장 직접 | 30 | 8.9% | 31ms | | 105 / 115 / 157ms | 2.93 / 13.3ms | 123MB |
| 2장 프록시 | 30 | 9.4% | 0ms | 3.8% | 105 / 113 / 143ms | 3.20 / 17.3ms | 124MB |
| 2장 직접 | 90 | 23.2% | 949ms | | 110 / 212 / 2046ms | 7.62 / 207ms | 132MB |
| 2장 프록시 | 90 | 21.9% | 259ms | 10.2% | 110 / 141 / 2201ms | 3.26 / 46.3ms | 129MB |
| 2장 직접 | 180 | 33.7% | 1319ms | | 130 / 332 / 1995ms | 2.16 / 47.1ms | 130MB |
| 2장 프록시 | 180 | 36.4% | 748ms | 18.0% | 132 / 287 / 3207ms | 2.81 / 65.4ms | 136MB |
| 3장 직접 | 180 | 32.3% | 957ms | | 118 / 345 / 2183ms | 2.35 / 50.4ms | 142MB |
| 3장 프록시 | 180 | 35.1% | 640ms | 17.7% | 124 / 271 / 2725ms | 2.76 / 62.6ms | 144MB |

- 서버와 프록시를 합치면 30명 13%, 90명 32%, 180명 54%. 캠프젤리 장부의 단위(젤리 1명 ≈ 코어의 0.64%: 페인트 30명 = 37~40%, 페인트 1명 = 젤리 2명)로는 1명이 0.5~0.7명분이다. 올림해 1로 둔다(`server/capacity.mjs`, 캠프젤리 `ICEMAN_WEIGHT`).
- 위치 묶음 간격(정상 100ms)은 180명에서도 p95 132ms였다. 캠프젤리가 쓴 기준(정상의 1.5배)인 150ms 안이다. 180명을 이 게임의 허가선으로, 120명을 여유선으로 둔다. 그 위는 재지 않았다.
- 간격 최대 2~3초와 묶인 시간은 방 3~6개가 같은 순간에 장을 넘길 때(봇이 그렇게 한다) 0.6코어 한도에 걸린 것이다. 방 하나일 때는 최대 157ms였다. 실제 수업은 반마다 넘기는 때가 다르지만, 여러 반이 함께 쓸 때 끊김이 보이면 `cpus`를 올리는 것을 먼저 본다.
- 봇이 다시 칠한 그림과 서버 그림의 해시가 90명 프록시와 180명 단계 다섯 중 넷에서 달랐다(30명과 90명 직접은 같았다). 서버 판정은 선생님 봇 연결로, 사건은 학생 봇 연결로 받아 비교하므로 지연이 클 때 비교가 어긋난 것일 수 있다. 원인은 확인하지 않았다.
- 측정 뒤 임시 컨테이너 0개, 22번 포트 `lightsail-connect`만, 여섯 사이트 응답은 이전과 같았다.

