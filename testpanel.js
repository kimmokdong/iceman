// 시험 주소(?test)에서만 보이는 시험 패널(UI·UX 설계 9-1). 줄마다 버튼을 늘어놓고, 고른 것을 노랗게 표시한다.
const on = new URLSearchParams(location.search).has("test");
let panel = null;
const sync = () => panel.querySelectorAll("button").forEach((b) => b.sync());
// 장을 지울 때 그 장이 단 줄도 지운다.
export function clearTests() {
  panel?.remove();
  panel = null;
}
export function testRow(label, list, get, set) {
  if (!on) return;
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "touchTest";
    document.body.append(panel);
  }
  let p = document.createElement("p");
  p.append(label);
  for (let [text, v] of list) {
    let b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    b.onclick = () => {
      set(v);
      sync();
    };
    b.sync = () => b.classList.toggle("on", get() === v);
    p.append(b);
  }
  panel.append(p);
  sync();
}
