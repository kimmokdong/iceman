// 교사 비밀번호 정하기: node server/setpass.mjs <비밀번호>  → server/secret.json(소스·배포 묶음에 넣지 않는다)
import { writeFileSync } from "node:fs";
import { randomBytes, scryptSync } from "node:crypto";

const pass = process.argv[2];
if (!pass) {
  console.error("사용법: node server/setpass.mjs <비밀번호>");
  process.exit(1);
}
const salt = randomBytes(16);
writeFileSync(new URL("./secret.json", import.meta.url), JSON.stringify({ salt: salt.toString("hex"), hash: scryptSync(pass, salt, 32).toString("hex") }));
console.log("server/secret.json에 저장했습니다.");
