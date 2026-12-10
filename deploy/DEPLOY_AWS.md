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
