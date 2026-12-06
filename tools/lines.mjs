// 대사.md와 코드의 기본 문구를 견준다: node tools/lines.mjs
// - 「대사.md에 없는 번호」: 코드에는 있는데 대사.md에 줄이 없다(게임은 코드의 기본 문구를 쓴다).
// - 「게임이 쓰지 않는 번호」: 대사.md에만 있다(번호를 잘못 고쳤을 수 있다).
// - 「고친 대사」: 기본 문구와 달라진 줄(고친 것이 맞는지 볼 때).
import fs from "node:fs";
import { CUTS } from "../cutscenes.js";
import { parseLines } from "../lines-parse.js";

const root = new URL("../", import.meta.url);
// 코드에 적힌 기본 문구: 번호 → { text, secs, at, cut }
export function defaults() {
  const out = new Map();
  for (const [name, cut] of Object.entries(CUTS)) {
    for (const s of cut.subs) {
      if (!s.id) continue;
      out.set(s.id, { text: s.text, secs: s.secs, at: s.at, cut: name });
      if (s.tip) for (const [k, x] of [["pc", "a"], ["pad", "b"], ["touch", "c"]]) out.set(s.id + x, { text: s.tip[k], cut: name });
    }
    for (const e of cut.events) {
      if (!e.id || !e.next) continue;
      out.set(e.id, { text: e.next.title, at: e.at, cut: name });
      if (e.next.note) out.set(e.id + "밑", { text: e.next.note, cut: name });
    }
  }
  for (const file of fs.readdirSync(root).filter((f) => f.endsWith(".js") && !f.startsWith("lines"))) {
    const src = fs.readFileSync(new URL(file, root), "utf8");
    for (const m of src.matchAll(/\bLh?\(\s*"([^"]+)"\s*,\s*("(?:[^"\\]|\\.)*")/g)) out.set(m[1], { text: JSON.parse(m[2]), file });
  }
  return out;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop())) {
  const code = defaults(),
    md = parseLines(fs.readFileSync(new URL("대사.md", root), "utf8"));
  const missing = [...code.keys()].filter((id) => !md.has(id)),
    unused = [...md.keys()].filter((id) => !code.has(id)),
    empty = [...md].filter(([id, v]) => code.has(id) && !v.text).map(([id]) => id),
    changed = [...md].filter(([id, v]) => code.has(id) && v.text && v.text !== code.get(id).text);
  console.log(`코드의 글 ${code.size}줄, 대사.md ${md.size}줄`);
  console.log(`대사.md에 없는 번호 ${missing.length}개${missing.length ? ": " + missing.join(", ") : ""}`);
  console.log(`게임이 쓰지 않는 번호 ${unused.length}개${unused.length ? ": " + unused.join(", ") : ""}`);
  console.log(`대사 칸이 빈 번호 ${empty.length}개${empty.length ? ": " + empty.join(", ") : ""} (기본 문구를 쓴다)`);
  console.log(`고친 대사 ${changed.length}줄`);
  for (const [id, v] of changed) console.log(`  ${id}: ${code.get(id).text.replace(/\n/g, " / ")}  →  ${v.text.replace(/\n/g, " / ")}`);
  process.exitCode = unused.length ? 1 : 0;
}
