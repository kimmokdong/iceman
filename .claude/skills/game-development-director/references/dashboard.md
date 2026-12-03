# 대시보드와 위키 구성

대시보드는 파일 하나로 열리는 HTML이다. 서버와 데이터베이스가 필요 없다. 게임마다 바뀌는 것은 데이터뿐이고 화면 코드는 공통이다.

## 파일

```
director/
  project.json   게임 개요, 에셋 폴더, 링크, 시험 규칙 (손으로 씀, git 포함)
  state.json     단계, 상태, 근거, 우선순위 (판단, git 포함)
  collect.mjs    게임 파일을 화면 항목으로 바꾸는 어댑터 (git 포함)
  glossary.json  이 게임 용어 설명 (git 포함)
  checks.jsonl   검증 기록, 한 줄에 하나 (git 포함, 줄 단위 합치기 권장)
  out/           만들어지는 결과. 스스로 git 제외 (dashboard.html, thumbs/, logs/)
```

`.gitattributes`에 `director/checks.jsonl merge=union`을 더하면 여러 작업 줄기가 기록을 남겨도 충돌하지 않는다.

`build`는 `director/out/`에만 쓰므로 파일 감시나 훅이 다시 불릴 일이 없다. 훅이나 감시를 일부러 달지 않는다. 작업 끝에 한 번 부르면 충분하다.

## project.json

```json
{
  "game": { "title": "", "genre": "", "concept": "", "goal": "", "audience": "", "fun": ["핵심 재미"], "status": "", "banner": "director/banner.jpg" },
  "build": { "checks": [{ "key": "checks.jsonl의 key", "label": "화면에 보일 이름" }] },
  "assets": {
    "roots": ["public/assets"],
    "scan": ["src", "index.html"],
    "exclude": ["정규식"],
    "modelViewer": "3D로 보는 페이지 주소(선택)",
    "limits": { "sizeKB": { "model": 2048 }, "triangles": 50000 }
  },
  "links": [{ "label": "게임 열기", "href": "https://…" }],
  "testing": {
    "note": "검사 전에 준비할 것(suggest가 함께 출력)",
    "env": { "검사에_넘길": "환경 변수(run이 적용)" },
    "budgets": { "defaultSec": 300, "sameFailureLimit": 3, "logKB": 256, "tailLines": 30 },
    "always": [{ "cmd": "npx tsc --noEmit", "why": "타입 확인" }],
    "rules": [{ "when": ["^src/game/cave"], "kind": "browser", "cmd": "node tools/check/cave.mjs", "budgetSec": 300, "why": "동굴 왕복" }]
  }
}
```

- `game.banner`: 첫 화면 배너 그림. 600KB 이하만 파일 안에 넣는다. 게임 화면을 잘라 쓰고, 없으면 배너 없이 나온다.
- `build.checks`: 첫 화면 '빌드와 검증' 칸에 보일 확인 항목. 없으면 최근 확인 기록을 대신 보여 준다.

에셋 쓰임은 `scan` 폴더의 코드와 데이터에서 파일 이름 낱말을 찾아 판단한다. 이름을 조립하는 코드(`` `icons/${id}.png` ``)는 '쓰일 가능성'으로 나눈다. 어느 쪽도 아니면 '근거 없음'이지 '안 쓰임'이 아니다. 파일 이름이 흔한 낱말(`hit`, `open`)이면 다른 코드에 걸려 쓰임으로 잡힐 수 있으니 '확인됨'이 아니라 '근거 있음'으로 읽는다.

## checks.jsonl

한 줄에 JSON 하나. 손으로 쓰지 말고 `director.mjs record`를 쓴다.

```json
{"key":"같은 대상은 같은 이름","what":"소유자가 읽을 말","kind":"unit|browser|visual|perf|device|user|record","result":"pass|fail|partial","date":"2026-11-05","commit":"4ec3baf","area":"분야","paths":["관련 파일"],"issues":"나온 문제","notChecked":"안 본 것","source":"옮겨 적은 문서"}
```

옛 문서의 결과를 옮길 때는 `record --kind record --source 문서 --date 그날 --commit 그때커밋`으로 시점을 맞춘다. 안 그러면 오늘 확인한 것처럼 보인다. `paths`의 파일이 아직 커밋 전이면 `record`가 `"uncommitted":true`를 저절로 넣는다.

## collect.mjs

```js
export default async function collect(ctx, { project, state }) {
  return { metrics, sections, decisions, problems, attention, quality, checks, stageTasks, trend, game };
}
```

`ctx`: `read(path)`, `readJson(path, fallback)`, `exists(path)`, `list(dir, regex)`, `lastChanged(path)`, `fileHref(path)`, `assets`, `assetsByStem(stem)`, `git.run(...args)`.

원칙:

- **게임 데이터를 복사해 적지 않는다.** 파일에서 읽는다. 데이터를 옮겨 적는 순간 어긋나기 시작한다.
- 기존 위키, 도감, 점검 도구가 있으면 다시 만들지 않고 링크로 잇는다.
- 코드에서 뽑기 어려운 글(지역 의도, 남은 일)만 `state.json`의 프로젝트별 키에 두고 어댑터가 읽는다.
- 일부 파일이 없어도 죽지 않게 한다.
- 빠뜨림을 잡는 `attention`을 넣는다. 예: 게임 데이터에 새 지역이 생겼는데 지도 자리를 모름.

게임 데이터가 TypeScript 파일이면: 타입 표기만 있는 파일은 최근 Node에서 `await import(pathToFileURL(join(ctx.root, 'src/x.ts')).href)`로 바로 읽힌다. 다른 파일을 불러오거나 Node가 오래되면 실패하므로 `try`로 감싸고, 그때는 `ctx.read`와 정규식으로 뽑거나 `attention`으로 알린다. 게임 코드를 대시보드에 맞추려고 고치지 않는다.

### stageTasks: 자동 작업

`{ '단계 id': [{ id, name, status, after, to, note, who }] }`. 지역, 시스템처럼 게임 데이터에 이미 목록이 있는 것을 단계의 작업으로 넣는다. 그 데이터가 바뀌면 연결도와 보드가 저절로 바뀐다. 데이터에 없는 순서(`after`)는 어댑터 맨 위에 짧은 표로 두어도 된다. 그것은 판단이므로 그렇게 표시한다.

### trend: 추이 차트(선택)

`{ title, names: ['구현됨', '전체'], points: [{ date, done, total }], basis }`. 데이터의 옛 판을 `ctx.git.run('show', `${hash}:경로`)`로 읽어 센다. `basis`에 무엇을 셌고 무엇이 아닌지 쓴다. 지어낸 값이나 추정 %를 넣지 않는다. 없으면 차트가 안 나온다. 주간 커밋 차트는 엔진이 git에서 저절로 만든다.

### sections: 위키 분류

```js
{ id: 'world', title: '세계', summary: '', blocks: [...], items: [
  { id: 'cave', title: '동굴', status: 'done', meta: '3장', summary: '한 줄', group: '묶음 이름',
    blocks: [...], items: [...], assets: ['public/assets/env/x.glb'] }
] }
```

항목은 끝없이 내려갈 수 있다. 주소는 `#/s/world/cave/…`이고 현재 위치가 자동으로 표시된다. 8개가 넘으면 찾기와 상태 거르기가 생긴다.

항목 상태: `plan` 계획, `wip` 구현 중, `done` 구현됨(코드 있음, 검증은 별개), `verified`, `unknown` 미확인.

### 블록

| type | 필드 |
|---|---|
| `text` | `paragraphs` |
| `facts` | `rows: [[이름, 값]]`, 값은 글 또는 `{label,to}` |
| `list` | `items`: 글 또는 `{label,to,href,status,note}`, `empty` |
| `statusList` | `items: [{label,to,status,note}]` |
| `table` | `columns`, `rows`, 칸은 글 또는 `{status}`, `{label,to}`, `note` |
| `links` | `items: [{label,to,href}]` |
| `assets` | `ids` |
| `map` | `box:[x0,z0,x1,z1]`, `shapes:[[[x,z]…]]`, `lines`, `spots:[{label,x,z,rx,rz,angle,status,to}]`, `note` |
| `checks` | `keys` 또는 `area`, `empty` |
| `graph` | `nodes: [{id,name,status,after,to,who}]`. 이어지는 순서를 노드와 선으로 그린다. 이야기 흐름, 지역 연결, 시스템 관계에 쓴다 |

어느 블록이든 `title`(제목)과 `note`(아래 작은 글)를 함께 줄 수 있다. 항목의 필드가 아니라 블록의 필드다. 모든 글은 용어 설명이 자동으로 붙는다. 프로젝트 파일 링크는 `ctx.fileHref(path)`를 쓴다.

### 장르별 분류 예

공통 화면(개요, 로드맵, 작업 보드, 이슈·결정, 품질·빌드, 에셋, 용어)은 엔진이 만든다. `sections`만 게임에 맞게 고른다. 분류는 네 개 안팎으로 둔다.

| 게임 | sections 예 |
|---|---|
| 3D 탐험·생존 | 이야기, 세계(지도→지역→에셋), 시스템(제작→레시피, 건설→시설), 문서 |
| 덱빌딩 | 카드 도감(속성·등급별→카드→효과·그림·구현 상태), 전투 규칙, 적과 보상, 학습 내용, 밸런스 결과 |
| 멀티플레이 | 게임 모드, 방과 입장 흐름, 동기화 대상, 네트워크 측정, 서버 |

### metrics

`{ 'area:지역': { done, total, label, basis } }`. `state.json`의 단계·분야가 `metric`으로 가리킨다. 셀 수 있는 것만 준다.

### quality

`{ notChecked: ['아직 못 본 것'], blocks: [...] }`. 검사 도구 목록, 성능 측정표 같은 것을 블록으로 넣는다. 시험 파일 수 자랑보다 '무엇을 알 수 있나'를 쓴다. 전후 비교는 측정값이 있을 때만 쓴다.

## 쉬운 말

- 화면에는 쉬운 말을 먼저 쓰고 전문 용어는 뒤에 둔다: 성능 원인 분석(프로파일링), 기존 기능 확인(회귀 테스트).
- 사전적 정의로 끝내지 말고 `here`에 이 게임에서의 뜻을 쓴다: `"LOD": { "plain": "거리별 단순화", "text": "…", "here": "먼 나무를 줄기와 잎 카드 몇 장으로 그려요.", "also": ["다른 표기"] }`. 프로젝트 `glossary.json`이 공통 설명을 덮어쓴다.
- 파일 경로, 함수 이름, 커밋 번호는 근거로만 보이게 한다. 본문의 주어가 되지 않게 한다.

## 화면과 주소

| 주소 | 화면 |
|---|---|
| `#/` | 개요: 배너, 핵심 지표 4칸, 전체 폭 로드맵(단계 카드와 ☐ 체크포인트 카드), 작업 보드 요약, 분야별 막대, 시험과 문제, 내가 확인할 것, 주간 커밋, 구현 추이, 빌드, 최근 업데이트, 이슈, 결정 |
| `#/roadmap` | 맨 위에 할 순서 목록(`focus`의 `now`, `next`), 그 아래 단계 연결도. ▸로 단계 안 작업을 펼친다. 연결도는 관계이지 할 순서가 아니다 |
| `#/roadmap/<단계>` | 이 단계에서 확인할 것, 작업 연결도, 완료 기준, 근거 |
| `#/roadmap/<단계>/<작업>` | 작업 상세: 지금 가능 여부, 확인 순서, 통과 기준, 먼저 끝나야 하는 일, 앞뒤 연결, 기록 |
| `#/board` | 작업 보드(할 일, 진행 중, 검토 필요, 끝남). 단계와 사람 일로 거른다 |
| `#/focus`, `#/focus/<종류>/<번호>` | 이슈·결정 목록과 상세 |
| `#/quality`, `#/assets`, `#/glossary` | 품질·빌드, 에셋, 용어 |
| `#/s/<분류>/…` | 게임별 위키 |

카드를 누르면 언제나 그 상세로 간다. 상태를 바꾸는 기능은 화면에 두지 않는다. 판단은 파일에 있고 에이전트가 근거와 함께 고치기 때문이다. 첫 화면에 항목을 더하고 싶으면 먼저 분류나 상세 안에 넣을 수 없는지 본다.

차트는 센 값만 그린다. 축은 하나, 값은 `표로 보기`로도 볼 수 있게 한다.

## 에셋 미리보기

이미지와 소리는 파일을 바로 보여 준다. 3D 모델은 `director/out/thumbs/<프로젝트 기준 경로의 sha1 앞 12자>.jpg`(또는 `.webp`, `.png`)가 있으면 쓰고, 없으면 어댑터가 `asset.icon`으로 대체 그림을 지정할 수 있다. `assets.modelViewer`를 주면 상세에 3D 보기 단추가 생긴다.

파일 주소가 `file://`이어서 브라우저가 GLB를 직접 읽지 못하므로 대시보드 안에서 3D를 돌리지는 않는다. 게임에 이미 있는 뷰어로 잇는다. 게임에 갤러리 페이지가 있으면 그것을 찍어 미리보기를 만드는 작은 스크립트(`director/thumbs.mjs`)를 프로젝트에 두면 된다. 없어도 돌아가게 선택 사항으로 둔다.

어댑터는 `ctx.assets`의 항목을 직접 고칠 수 있다(`usage`, `flags`, `icon`). 게임에 실제 모델 표가 있으면 읽어서 쓰임 판정을 좁힌다. 이름 찾기만으로는 가능성까지밖에 모른다.
