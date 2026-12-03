// Node에서 칠하기 결정성 확인: node tools/paintcheck.mjs → 해시를 출력한다. 브라우저 결과와 같아야 한다.
import { readFileSync } from "node:fs";
import { parseBake } from "../paintcore.js";
import { runCheck } from "./paintcheck.js";

const buf = readFileSync(new URL("../public/chapters/ch1.bake.bin", import.meta.url));
const t0 = performance.now(),
  r = runCheck(parseBake(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)));
console.log(JSON.stringify({ ...r, ms: Math.round(performance.now() - t0) }));
