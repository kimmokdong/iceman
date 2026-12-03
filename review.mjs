import { readFile, writeFile } from "node:fs/promises";
const dir = "output/playwright/";
const { gl, browser, rows, errors } = JSON.parse(
  await readFile(dir + "performance.json", "utf8"),
);
const styles = [
  "일반 로우폴리",
  "동화책 카툰",
  "애니메이션 카툰",
  "혼합형 NPR",
];
const md = [
  "# 별빛 광장 성능 측정",
  "",
  gl,
  "",
  "Edge " +
    browser +
    " · 1200 × 800 · 중간 품질 · 렌더링 배율 1.0. 생성 시드와 초기 카메라를 고정했다. 각 조건에서 약 1.4초 준비 후 일반 장면 10초, 점등식 18초, 점등 후 연속 장면 60초를 수집했다. 시점 회전은 줌아웃 후 지속 회전 상태로 측정했다.",
  "",
  "| 장면 | 표본 프레임 | 평균 FPS | 하위 1% FPS | 프레임 ms | CPU ms | GPU ms¹ | 드로 콜² | 삼각형² |",
  "|---|---:|---:|---:|---:|---:|---:|---:|---:|",
];
for (const { label, metrics: m } of rows)
  md.push(
    "| " +
      [
        label,
        m.frames,
        m.fps.toFixed(1),
        m.low1.toFixed(1),
        m.ms.toFixed(2),
        m.cpuMs.toFixed(2),
        m.gpuMeanMs?.toFixed(2) ?? "미지원",
        m.drawCalls,
        m.triangles.toLocaleString("ko-KR"),
      ].join(" | ") +
      " |",
  );
const optimized = rows.find((r) => r.label === "자유 활동 300").metrics;
const plain = rows.find((r) => r.label === "개별 메시 300").metrics;
md.push(
  "",
  "동일한 300명과 LOD 조건에서 인스턴싱을 켰을 때 마지막 프레임의 드로 콜이 " +
    plain.drawCalls +
    "회에서 " +
    optimized.drawCalls +
    "회로 줄었다. 평균 FPS는 화면 갱신 상한의 영향을 받으므로 CPU·GPU 구간과 하위 1%도 함께 읽는다.",
  "",
  "¹ GPU는 타이머 확장의 최근 유효 표본을 프레임별로 수집한 평균이다. ² 그리기 통계는 구간 마지막 프레임의 값이다. 프레임 수는 실제 수집 개수다. 한 번씩 순차 측정했으므로 장치 전체를 대표하는 신뢰구간은 제공하지 않는다.",
  "",
  "첫 화면 CPU 제출까지 " +
    (optimized.loadMs / 1000).toFixed(2) +
    "초, GLB 응답 본문 합 " +
    (optimized.assetBytes / 1024).toFixed(0) +
    " KiB. 초기 시간에는 페이지 탐색·모듈 로드·모델 구성 시간이 포함된다.",
  "",
  "브라우저 오류 " +
    errors.length +
    "건. 학교 크롬북과 수업 시간 길이의 안정성은 미검증.",
  "",
  "## 그림체 비교",
  "",
  "| 스타일 | 같은 시점에서 관찰할 차이 | 화면 |",
  "|---|---|---|",
  ...styles.map(
    (s, i) =>
      "| " +
      s +
      " | " +
      [
        "평면 법선에 따라 눈층과 얼굴에 다각형 명암이 남는다.",
        "완만한 색 단계와 재질색에 가까운 선이 지붕의 눈층을 이어 준다.",
        "강한 명암 단차와 굵은 윤곽으로 모자와 건물의 경계가 두드러진다.",
        "배경은 부드럽게 두고 캐릭터만 명암 단계를 단순화한다.",
      ][i] +
      " | [캡처](" +
      dir +
      "style-" +
      i +
      ".png) |",
  ),
);
await writeFile("성능 측정.md", md.join("\n") + "\n");
const cards = styles
  .map(
    (name, i) =>
      '<figure><a href="' +
      dir +
      "style-" +
      i +
      '.png"><img src="' +
      dir +
      "style-" +
      i +
      '.png" alt="' +
      name +
      ' 실제 렌더링"></a><figcaption>' +
      name +
      "</figcaption></figure>",
  )
  .join("");
await writeFile(
  "스타일 비교.html",
  '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>별빛 광장 · 스타일 비교</title><style>*{box-sizing:border-box}body{margin:0 auto;max-width:1500px;background:#f5efe1;color:#304849;padding:4vw;font:15px system-ui}h1{font:700 34px serif}main{display:grid;grid-template-columns:1fr 1fr;gap:18px}figure{margin:0;background:#fffaf1;border-radius:12px;overflow:hidden}img{display:block;width:100%}figcaption{padding:12px 16px;font-weight:bold}a{color:inherit}@media(max-width:720px){main{grid-template-columns:1fr}}</style><h1>별빛 광장 · 그림체 비교</h1><p>가상 눈사람 300명 · 동일 카메라 · 정지 장면. 사진을 누르면 원본 크기로 열립니다.</p><main>' +
    cards +
    `</main><h2>제공된 원본 시안</h2><main><figure><img src="references/storybook.png" alt="동화책 원본 시안"><figcaption>동화책 카툰</figcaption></figure><figure><img src="references/animation.png" alt="애니메이션 원본 시안"><figcaption>애니메이션 카툰</figcaption></figure></main></html>`,
);
