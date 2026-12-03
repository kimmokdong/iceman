// 표면 격자 미리 굽기(시스템 설계 4-1). 개발 서버가 떠 있을 때: node tools/bake.mjs [장 번호] [주소]
// 장 화면을 굽지 않은 채로(?bake) 띄워 장면 삼각형으로 표면 격자를 만들고 public/chapters/ch<번호>.bake.bin에 쓴다.
// 서버와 브라우저가 이 파일을 같이 읽어 똑같은 표면 격자를 쓴다. 지도를 고치면 다시 굽는다.
import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ch = +(process.argv[2] ?? 1),
  base = process.argv[3] ?? "http://127.0.0.1:5178",
  out = fileURLToPath(new URL(`../public/chapters/ch${ch}.bake.bin`, import.meta.url));
const browser = await chromium.launch({ channel: "msedge", args: ["--ignore-gpu-blocklist"] });
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("페이지 오류:", e.message));
  await page.goto(base + `/stage.html?bake&ch=${ch}`);
  await page.waitForFunction(() => !!window.lab?.paint, null, { timeout: 120000 });
  const bytes = Uint8Array.from(await page.evaluate(() => lab.bake()));
  writeFileSync(out, bytes);
  console.log(`구웠습니다: ${out} (${(bytes.length / 1024).toFixed(0)}KB)`);
} finally {
  await browser.close();
}
