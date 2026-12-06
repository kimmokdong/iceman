// 서버 연결(시스템 설계 2장 net.js): 연결·끊기면 다시 붙기, 서버 시각 맞추기, JSON·바이너리 보내고 받기.
// 개발(Vite 5178)에서는 같은 호스트의 5179 서버로, 배포에서는 같은 주소의 /ws로 붙는다.
export function serverUrl() {
  if (location.port === "5178") return `ws://${location.hostname}:5179/ws`;
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
}

/**
 * onOpen(net): 연결될 때마다(처음·다시 붙음). 여기서 입장 메시지를 보낸다.
 * onMessage(json), onBinary(ArrayBuffer), onState("open"|"lost")
 */
export function connect({ onOpen, onMessage, onBinary, onState }) {
  let ws = null,
    closed = false,
    retry = 0,
    offset = 0, // 서버 시각 - 내 시각
    bestRtt = Infinity,
    pings = 0,
    pongAt = 0,
    timer = null;
  const net = {
    send(o) {
      if (ws?.readyState === 1) ws.send(JSON.stringify(o));
    },
    sendBin(b) {
      if (ws?.readyState === 1) ws.send(b);
    },
    // 서버 시각(ms). 가장 빠른 왕복에서 잰 차이를 쓴다(왕복이 짧을수록 정확).
    serverNow: () => Date.now() + offset,
    rtt: () => bestRtt,
    open: () => ws?.readyState === 1,
    close() {
      closed = true;
      clearInterval(timer);
      ws?.close();
    },
  };
  function ping() {
    // 25초 넘게 답이 없으면 말없이 끊긴 연결(와이파이): 기다리지 않고 버리고 새로 붙는다
    if (ws?.readyState === 1 && Date.now() - pongAt > 25000) {
      let dead = ws;
      dead.onclose = dead.onmessage = null;
      dead.close();
      return lost();
    }
    net.send({ t: "ping", c: Date.now() });
  }
  function lost() {
    onState?.("lost");
    if (closed) return;
    setTimeout(open, Math.min(5000, 300 * 2 ** retry++)); // 끊기면 0.3, 0.6, 1.2 … 5초 간격으로 다시 붙는다
  }
  function open() {
    if (closed) return;
    ws = new WebSocket(serverUrl());
    ws.binaryType = "arraybuffer";
    ws.onopen = () => {
      retry = 0;
      pings = 0;
      pongAt = Date.now();
      onState?.("open");
      onOpen?.(net);
      ping();
    };
    ws.onmessage = (e) => {
      if (typeof e.data !== "string") return onBinary?.(e.data);
      let m = JSON.parse(e.data);
      if (m.t === "pong") {
        pongAt = Date.now();
        let now = Date.now(),
          rtt = now - m.c;
        // 왕복이 지금까지보다 짧으면(또는 오래돼서 다시 잴 때) 차이를 고친다
        if (rtt <= bestRtt * 1.2 || pings < 3) {
          bestRtt = Math.min(bestRtt, rtt);
          offset = m.s - (m.c + rtt / 2);
        }
        if (++pings < 5) setTimeout(ping, 200); // 처음에는 몇 번 빨리 잰다
        return;
      }
      if (m.t === "replaced") closed = true; // 다른 탭이 같은 자리를 가져갔다: 다시 붙지 않는다(방이 끝난 것은 받는 쪽이 net.close로 정한다)
      onMessage?.(m);
    };
    ws.onclose = lost;
  }
  open();
  timer = setInterval(ping, 10000);
  return net;
}
