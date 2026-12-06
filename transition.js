// 장 전환 연출의 사건들(PRD 13장): 컷신 재생기(cutplayer.js)가 시각에 맞춰 부른다. since = 사건 시각에서 지난 초(건너뛰면 Infinity).
// 삽화 찍기: 그 순간 화면을 종이 테두리 동화책 쪽으로 바꾸고 엔딩 동화책용으로 pages에 둔다(메모리만).
// shortcut: 「수채 후처리를 세게」는 CSS 필터로 흉내 낸다. 엔딩 동화책(M7)에서 실제 후처리 값으로 바꾼다.
import { uni } from "./art.js";

export const pages = []; // 장마다 찍은 삽화(data URL). 엔딩 동화책이 쓴다.
const smooth = (u) => u * u * (3 - 2 * u);

export function chapterTransition({ renderer, render, game, player, room, chapter, onEnd }) {
  let wash = null, // 지평선 물결이 시작된 뒤 지난 초
    rest = null, // 마무리 물결 {since: 지난 초, reach: 닿을 거리}
    book = null;
  const hud = game.hud;

  function page(cls, html) {
    let el = document.createElement("div");
    el.className = "storyPage " + cls;
    el.innerHTML = html;
    book.append(el);
    return el;
  }
  // 마무리 물결이 지나간 곳은 물체로 세지 않는 표면까지 색을 되찾는다(3초, 그 뒤로는 격자 안 전부)
  const spread = () => {
    const u = Math.min(1, rest.since / 3);
    uni.restWave.value = u < 1 ? (rest.reach + 6) * (1 - (1 - u) ** 3) : 1e4;
    if (u >= 1) rest = null;
  };
  const handlers = {
    begin() {
      game.release(); // 붓을 든 채면 마우스 잠금을 푼다
      game.block(true);
      hud.quiet();
      hud.state("cutscene");
    },
    // 남은 색이 큰 나무에서 파동처럼 퍼진다(3초). 혼자 할 때는 남은 물체를 여기서 채운다(방에서는 서버가 이미 채웠다).
    bloomWave(e, since) {
      game.fillRest();
      rest = { since: Math.min(since, 9), reach: game.bloomWave(since < 3) };
      spread();
    },
    horizonWash(e, since) {
      wash = since;
    },
    wave(e) {
      player.material.uniforms.gesture.value = e.on ? 1 : 0;
      room?.wave?.(e.on);
    },
    snapPage(e, since) {
      // 끝난 뒤 다시 붙어 끝 상태만 맞출 때는 찍어 둔 삽화를 다시 쓴다(지금 장면으로 덮어쓰지 않게)
      let url = since === Infinity && pages[chapter - 1];
      if (!url) {
        render();
        url = pages[chapter - 1] = renderer.domElement.toDataURL("image/jpeg", 0.85);
      }
      book?.remove();
      book = document.createElement("div");
      book.id = "storyBook";
      document.body.append(book);
      let el = page("snap", "<img alt=''>");
      el.querySelector("img").src = url;
      if (since === Infinity) el.classList.add("instant");
    },
    // 책장이 넘어가며 다음 장의 색 잃은 삽화가 나타난다
    pageTurn(e, since) {
      if (!book) return;
      let next = page("next", "<b></b><small></small>");
      next.querySelector("b").textContent = e.next.title;
      if (e.next.illustration) {
        let img = document.createElement("img");
        img.src = e.next.illustration;
        img.alt = "";
        next.prepend(img);
        next.classList.add("illustrated");
      }
      let note = next.querySelector("small");
      if (e.next.note) note.textContent = e.next.note;
      else note.remove();
      book.prepend(next); // 넘어가는 쪽 아래에 깔린다
      let top = book.querySelector(".snap");
      if (since === Infinity) top.remove();
      else requestAnimationFrame(() => top.classList.add("turn"));
    },
    end() {
      onEnd?.();
    },
  };
  return {
    handlers,
    // 프레임마다: 지평선 물결(4초 동안 격자 밖 먼 배경·하늘이 물든다)
    update(dt) {
      if (rest) (rest.since += dt), spread();
      if (wash === null) return;
      wash += dt;
      uni.farFill.value = smooth(Math.min(1, wash / 4));
    },
    // 장을 바꿀 때: 다음 장 삽화(책)는 남겨 새 장이 다 지어질 때까지 가린다(stage.js가 걷는다)
    keepBook() {
      let b = book;
      book = null;
      return b;
    },
    dispose() {
      book?.remove();
      uni.farFill.value = 1;
    },
  };
}
