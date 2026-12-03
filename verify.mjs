import { chromium } from "playwright-core";
import { mkdir, writeFile } from "node:fs/promises";
const directory = "output/playwright";
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({
  channel: "msedge",
  headless: true,
  args: [
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--disable-background-timer-throttling",
  ],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 800 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e);
  });
  page.on("console", (m) => {
    if (m.type() === "error") {
      errors.push(m.text());
      console.error(m.text());
    }
  });
  await page.goto(process.env.WINTER_URL || "http://127.0.0.1:5178");
  await page.waitForFunction(() => !!window.lab, {}, { timeout: 90000 });
  await page.evaluate(() => lab.freeze(true));
  for (let i = 0; i < 4; i++) {
    await page.evaluate((i) => lab.configure(300, true, i, "정지"), i);
    await page.waitForTimeout(800);
    await page.screenshot({ path: directory + "/style-" + i + ".png" });
  }
  await page.getByRole("button", { name: "동화책 열기" }).click();
  await page.evaluate(() => lab.freeze(false));
  await page.waitForTimeout(1250);
  await page.screenshot({ path: directory + "/book.png" });
  await page.waitForTimeout(3200);
  await page.getByRole("button", { name: "연구 제어판" }).click();
  await page.getByRole("button", { name: "500명", exact: true }).click();
  await page.getByRole("button", { name: "제어판 닫기" }).click();
  await page.getByRole("button", { name: "산책하기" }).click();
  await page.screenshot({ path: directory + "/walk.png" });
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(450);
  await page.keyboard.up("KeyW");
  await page.getByRole("button", { name: "전망으로" }).click();
  await page.evaluate(() => lab.freeze(false));
  let rows = [];
  const gl = await page.evaluate(() => {
    let g = lab.renderer.getContext(),
      e = g.getExtension("WEBGL_debug_renderer_info");
    return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : "미지원";
  });
  async function measure(label, ms) {
    await page.waitForTimeout(1400);
    let row = await page.evaluate(
      async (ms) => ({
        condition: lab.condition(),
        metrics: await lab.meter.sample(ms),
      }),
      ms,
    );
    rows.push({ label, ...row });
    await writeFile(
      directory + "/performance.json",
      JSON.stringify({ browser: browser.version(), gl, rows, errors }, null, 2),
    );
    console.log(label, Math.round(row.metrics.fps), row.metrics.drawCalls);
  }
  for (let n of [0, 100, 300, 500, 1000]) {
    await page.evaluate((n) => lab.configure(n, true, 3), n);
    await measure("자유 활동 " + n, 10000);
  }
  for (let style of [0, 1, 2]) {
    await page.evaluate((i) => lab.configure(300, true, i), style);
    await measure("스타일 " + style, 10000);
  }
  await page.evaluate(() => lab.configure(300, false, 3));
  await measure("개별 메시 300", 10000);
  await page.evaluate(() => {
    lab.setLOD(false);
    lab.configure(300, false, 3);
  });
  await measure("개별 메시 300 · LOD 해제", 10000);
  await page.evaluate(() => lab.configure(300, true, 3));
  await measure("인스턴싱 300 · LOD 해제", 10000);
  await page.evaluate(() => lab.setLOD(true));
  for (let action of ["집결", "춤"]) {
    await page.evaluate((a) => lab.configure(500, true, 3, a), action);
    await measure(action, 10000);
  }
  await page.mouse.move(650, 350);
  await page.mouse.down();
  await page.mouse.move(840, 420, { steps: 8 });
  await page.mouse.up();
  await page.mouse.wheel(0, 300);
  await page.evaluate(() => lab.setOrbit(true));
  await measure("시점 회전과 줌아웃", 10000);
  await page.evaluate(() => lab.setOrbit(false));
  await page.getByRole("button", { name: "트리 점등식" }).click();
  await measure("점등식", 18000);
  await page.screenshot({ path: directory + "/festival.png" });
  await measure("점등 후 연속 실행", 60000);
  if (errors.length) throw Error(errors.join("\n"));
} finally {
  await browser.close();
}
