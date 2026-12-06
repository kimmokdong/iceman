// 1장 조작 익히기(PRD 10장, UI 8장): 학생마다 자기 속도로 넘어가고, 못 해도 40초가 지나면 다음 안내로.
// 요정 문구는 그대로 두고 기기별 문구(키보드·마우스 / 크롬북 터치패드 / 터치)를 아래 작은 줄로 붙인다.
// 이 기기에서 이 방의 어느 단계까지 했는지 sessionStorage에 둔다(탭을 다시 열어도 처음부터 하지 않게).
import { L } from "./lines.js"; // 게임 속 글은 대사.md에서 읽는다

const STEPS = [
  {
    say: L("T-1", "랜턴 정령에게 가 볼까요?"),
    sub: { pc: L("T-1a", "W A S D로 걸어요"), pad: L("T-1b", "W A S D로 걸어요"), touch: L("T-1c", "왼쪽 동그라미를 밀어 걸어요") },
    done: (s) => s.walked > 6,
  },
  {
    say: L("T-2", "하얀 나무를 조준해서 쏴 보세요!"),
    sub: { pc: L("T-2a", "왼쪽 클릭으로 물감을 쏴요"), pad: L("T-2b", "터치패드를 눌러 물감을 쏴요"), touch: L("T-2c", "붓 버튼을 눌러 물감을 쏴요") },
    done: (s) => s.fired > 0,
  },
  {
    say: L("T-3", "반짝이는 물감 방울을 주워요!"),
    sub: { pc: L("T-3a", "반짝이는 물감 방울로 걸어가요"), pad: L("T-3b", "반짝이는 물감 방울로 걸어가요"), touch: L("T-3c", "반짝이는 물감 방울로 걸어가요") },
    ready: (s) => s.ammo <= 10 || s.picked > 0, // 물감이 줄면
    done: (s) => s.picked > 0,
  },
  {
    say: L("T-4", "나무 꼭대기 새집도 칠해 볼까요?"),
    sub: { pc: L("T-4a", "마우스를 올려 나무 꼭대기를 노려요"), pad: L("T-4b", "위로 쓸어 나무 꼭대기를 노려요"), touch: L("T-4c", "붓 버튼을 누른 채 위로 끌어요") },
    done: (s) => s.high > 0,
  },
];
const LIMIT = 40, // 한 단계 최대(초)
  AGAIN = 12; // 아직 못 했으면 이만큼마다 다시 말한다

export function tutorial({ hud, device, key = "solo" }) {
  const KEY = "iceman.tutorial." + key;
  let step = +(sessionStorage.getItem(KEY) ?? 0) || 0,
    t = 0,
    since = AGAIN,
    walked = 0,
    last = null,
    base = null; // 단계 시작 때 횟수(그 단계 안에서 한 것만 센다)
  const next = () => {
    step++;
    t = 0;
    since = AGAIN;
    base = null;
    try {
      sessionStorage.setItem(KEY, step);
    } catch {}
  };
  return {
    step: () => step,
    done: () => step >= STEPS.length,
    // pos: 내 자리, st: paintGame.state(), active: 플레이 중(대기·일시정지·컷신이 아님)
    update(dt, pos, st, active) {
      if (step >= STEPS.length || !active) return;
      if (last) walked += Math.hypot(pos.x - last.x, pos.z - last.z);
      last = { ...pos };
      let s = STEPS[step];
      base ??= { fired: st.fired, high: st.high, picked: st.picked, walked };
      let now = { ammo: st.ammo, fired: st.fired - base.fired, high: st.high - base.high, picked: st.picked - base.picked, walked: walked - base.walked };
      if (s.ready && !s.ready(now)) return;
      t += dt;
      if (s.done(now)) {
        hud.say([L("T-칭찬1", "잘했어요!"), L("T-칭찬2", "멋져요!"), L("T-칭찬3", "바로 그거예요!"), L("T-칭찬4", "최고예요!")][step], { kind: "praise", face: "cheer", secs: 1.6, now: true });
        next();
        since = AGAIN - 1.7; // 칭찬이 끝난 뒤 다음 안내
        return;
      }
      if (t > LIMIT) return next();
      if ((since += dt) >= AGAIN && hud.say(s.say, { kind: "tutorial", sub: s.sub[device()], secs: 4.5 })) since = 0;
    },
  };
}
