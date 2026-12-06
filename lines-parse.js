// 대사.md 읽기
// 표 읽기(lines.js와 tools/lines.mjs가 같이 쓴다. Node에서도 읽을 수 있게 다른 것을 import하지 않는다): 머리 줄의 「번호」「대사」「보이는 시간」 칸 자리를 찾고, 번호 꼴(글자-글자)인 줄만 읽는다.
export function parseLines(text) {
  const table = new Map();
  let cols = null;
  for (const row of text.split(/\r?\n/)) {
    const line = row.trim();
    if (!line.startsWith("|")) {
      cols = null;
      continue;
    }
    const cells = line.replace(/\|$/, "").slice(1).split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
    if (cells[0] === "번호") {
      cols = { text: cells.indexOf("대사"), secs: cells.findIndex((c) => c.startsWith("보이는 시간")) };
      continue;
    }
    if (!cols || cols.text < 0 || !/^[\w가-힣]+-[\w가-힣]+$/.test(cells[0])) continue;
    const secs = parseFloat(cells[cols.secs]);
    table.set(cells[0], { text: (cells[cols.text] ?? "").replace(/\s+\/\s+/g, "\n"), secs: secs > 0 ? secs : null });
  }
  return table;
}
