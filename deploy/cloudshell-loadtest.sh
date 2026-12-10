#!/usr/bin/env bash
set -Eeuo pipefail
# AWS CloudShell(서울)에서 실행하는 「우리가 되찾은 크리스마스」 서버 부하 측정.
# 운영 컨테이너와 공유 프록시는 건드리지 않는다. 운영 이미지(iceman-iceman)로 임시 서버(운영과 같은 0.6코어·220MB)와
# 임시 프록시(자체 서명 HTTPS), 봇 컨테이너를 따로 만든 망(iceman-load)에 띄워 재고, 끝나면 모두 지운다.
# 세 게임(iceman·캠프젤리·캠프 페인트)에 접속자가 있으면 시작하지 않는다. 22번 포트는 끝나면 항상 원래대로 되돌린다.
# 사용법: bash iceman-loadtest.sh [단계 ...]    단계 = <direct|proxy>:<방 수>[:장]. 방 하나는 봇 30명, 사람 빠르기, 60초
# 같은 폴더에 tools/bots.mjs 를 bots.mjs 로 올려 둔다(위치 묶음 도착 간격을 재는 판).
STAGES="${*:-direct:1 direct:3 direct:6 proxy:3 proxy:6 direct:6:3}"
for s in $STAGES; do [[ "$s" =~ ^(direct|proxy):[1-6](:[1-3])?$ ]] || { echo "모르는 단계: $s" >&2; exit 2; }; done
test -f bots.mjs
export AWS_PAGER=''
IP=43.200.53.244
TMP=$(mktemp -d /tmp/iceman-load.XXXXXX)
aws lightsail get-instance-port-states --region ap-northeast-2 --instance-name camp-jelly-2gb --output json > "$TMP/ports.json"
python3 - "$TMP" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1]); data=json.loads((p/'ports.json').read_text())
ports=[{k:v for k,v in x.items() if k in ('fromPort','toPort','protocol','cidrs','ipv6Cidrs','cidrListAliases')} for x in data['portStates'] if x['state']=='open']
(p/'restore.json').write_text(json.dumps(ports))
PY
cleanup() {
  rc=$?
  trap - EXIT
  if aws lightsail put-instance-public-ports --region ap-northeast-2 --instance-name camp-jelly-2gb --port-infos "file://$TMP/restore.json" >/dev/null; then echo ACCESS_RESTORED; else echo ACCESS_RESTORE_FAILED; rc=1; fi
  rm -f "$TMP/key.pem"
  aws lightsail get-instance-port-states --region ap-northeast-2 --instance-name camp-jelly-2gb --query 'portStates[?fromPort==`22`].{cidrs:cidrs,aliases:cidrListAliases}' --output json
  exit "$rc"
}
trap cleanup EXIT
aws lightsail download-default-key-pair --region ap-northeast-2 --query privateKeyBase64 --output text > "$TMP/key.pem"
chmod 600 "$TMP/key.pem"
ssh-keygen -y -f "$TMP/key.pem" >/dev/null
MY_IP=$(curl -4fsS https://checkip.amazonaws.com | tr -d '\n')
[[ "$MY_IP" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]
aws lightsail open-instance-public-ports --region ap-northeast-2 --instance-name camp-jelly-2gb --port-info "{\"fromPort\":22,\"toPort\":22,\"protocol\":\"tcp\",\"cidrs\":[\"$MY_IP/32\"],\"cidrListAliases\":[\"lightsail-connect\"]}" >/dev/null
SSH=(-i "$TMP/key.pem" -o StrictHostKeyChecking=accept-new -o BatchMode=yes -o ConnectTimeout=15 -o ServerAliveInterval=15)
for n in {1..10}; do ssh "${SSH[@]}" ubuntu@$IP true 2>/dev/null && break; sleep 3; done
scp "${SSH[@]}" bots.mjs "ubuntu@$IP:/tmp/iceman-load-bots.mjs"
ssh "${SSH[@]}" ubuntu@$IP "sudo env STAGES='$STAGES' bash -s" <<'REMOTE_SCRIPT'
set -Eeuo pipefail
W=/tmp/iceman-load
NET=iceman-load
cleanup() {
  rc=$?; trap - EXIT; set +e
  docker rm -f iceman-load-bots iceman-load-proxy iceman-load >/dev/null 2>&1
  docker network rm $NET >/dev/null 2>&1
  rm -rf $W /tmp/iceman-load-bots.mjs
  echo "LOAD_CLEANED left=$(docker ps -a --format '{{.Names}}' | grep -c '^iceman-load' || true)"
  exit $rc
}
trap cleanup EXIT

echo '== 시작 전 확인'
ON=$(cd /opt/iceman && docker compose exec -T iceman cat /proc/net/tcp /proc/net/tcp6 </dev/null 2>/dev/null | awk '$4=="01" && $2 ~ /:143B$/' | wc -l)
conns() { curl -fsS -m 5 "$1" | python3 -c 'import json,sys;print(json.load(sys.stdin)["connections"])'; }
JELLY=$(conns https://camp-jelly.43-200-53-244.nip.io/healthz)
PAINT=$(conns https://camp-paint.43-200-53-244.nip.io/health)
AVAIL=$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)
echo "CONNECTIONS iceman=$ON jelly=$JELLY paint=$PAINT MEM_AVAILABLE_MB=$AVAIL CORES=$(nproc)"
[[ "$ON" == 0 && "$JELLY" == 0 && "$PAINT" == 0 ]] || { echo '접속자가 있어 재지 않습니다.' >&2; exit 8; }
(( AVAIL >= 750 )) || { echo '남은 메모리가 750MB보다 적어 재지 않습니다.' >&2; exit 7; }

mkdir -p $W
mv /tmp/iceman-load-bots.mjs $W/bots.mjs
chmod 644 $W/bots.mjs
printf '{\n\tadmin off\n\tauto_https disable_redirects\n}\nhttps://iceman-load-proxy {\n\ttls internal\n\treverse_proxy iceman-load:5179\n}\n' > $W/Caddyfile
docker rm -f iceman-load-bots iceman-load-proxy iceman-load >/dev/null 2>&1 || true   # 앞 실행이 남긴 것
docker network rm $NET >/dev/null 2>&1 || true
docker network create $NET >/dev/null
# 비밀번호 파일 없이 개발 모드로: 이 임시 서버만 시험용 비밀번호를 받는다(밖에서는 닿지 않는 망)
docker run -d --name iceman-load --network $NET --cpus 0.6 --memory 220m --read-only --cap-drop ALL --security-opt no-new-privileges:true -e NODE_ENV=development -e SECRET_FILE=/none iceman-iceman >/dev/null </dev/null
docker run -d --name iceman-load-proxy --network $NET --cpus 1 --memory 128m -v $W/Caddyfile:/etc/caddy/Caddyfile:ro "$(docker inspect camp-jelly-proxy-1 --format '{{.Config.Image}}')" >/dev/null </dev/null

ready() { for n in {1..20}; do docker exec iceman-load node -e "fetch('http://127.0.0.1:5179/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" </dev/null 2>/dev/null && return; sleep 1; done; echo '임시 서버가 뜨지 않았습니다.' >&2; docker logs iceman-load 2>&1 | tail -5; exit 9; }
# 컨테이너가 쓴 CPU(마이크로초)·묶인 시간(마이크로초)
stat() { docker exec "$1" sh -c 'cat /sys/fs/cgroup/cpu.stat 2>/dev/null || echo usage_usec $(( $(cat /sys/fs/cgroup/cpuacct/cpuacct.usage) / 1000 ))' </dev/null 2>/dev/null | awk '$1=="usage_usec"{u=$2} $1=="throttled_usec"{t=$2} END{print u+0, t+0}'; }
host() { awk 'NR==1{print $2+$3+$4+$7+$8, $9, $2+$3+$4+$5+$6+$7+$8+$9}' /proc/stat; }
snap() { echo "$(date +%s.%N) $(stat iceman-load) $(stat iceman-load-proxy) $(stat iceman-load-bots) $(host)"; }

for S in $STAGES; do
  IFS=: read -r MODE ROOMS CH <<<"$S"; CH=${CH:-2}
  URL=ws://iceman-load:5179/ws; EXTRA=''
  if [[ $MODE == proxy ]]; then URL=wss://iceman-load-proxy/ws; EXTRA=--insecure; fi
  docker restart -t 2 iceman-load >/dev/null </dev/null   # 앞 단계의 빈 방을 비운다(방은 6개까지)
  ready
  docker run -d --name iceman-load-bots --network $NET --cpus 1 --memory 700m -v $W/bots.mjs:/app/tools/bots.mjs:ro iceman-iceman node --max-old-space-size=512 tools/bots.mjs --rooms $ROOMS --per 30 --human --only $CH --secs 60 --url $URL $EXTRA >/dev/null </dev/null
  sleep 25; A=$(snap); sleep 35; B=$(snap)
  timeout 90 docker wait iceman-load-bots >/dev/null </dev/null || echo "BOTS_TIMEOUT $S"
  docker logs iceman-load-bots > $W/out.json 2> $W/out.err </dev/null || true
  docker logs iceman-load > $W/srv.log 2>&1 </dev/null || true
  docker rm -f iceman-load-bots >/dev/null 2>&1 </dev/null
  python3 - "$S" "$A" "$B" $W <<'PY'
import json,re,sys
s,a,b,w=sys.argv[1:5]
a=[float(x) for x in a.split()]; b=[float(x) for x in b.split()]
dt=b[0]-a[0]
pct=lambda i:(b[i]-a[i])/dt/1e4   # 마이크로초 → 코어 하나의 %
thr=lambda i:(b[i]-a[i])/1e3      # 묶인 시간 ms
tot=b[9]-a[9]
mode,rooms,*ch=s.split(':'); ch=int(ch[0]) if ch else 2
line=f"RESULT {s} players={int(rooms)*30} window={dt:.0f}s server={pct(1):.1f}% throttled={thr(2):.0f}ms proxy={pct(3):.1f}% bots={pct(5):.1f}% host_busy={(b[7]-a[7])/tot*100:.0f}% steal={(b[8]-a[8])/tot*100:.1f}%"
try:
    r=json.load(open(w+'/out.json'))
    cs=[c for o in r['rooms'] for c in o['chapters'] if c['n']==ch]
    g=[c['gap'] for c in cs if 'gap' in c]
    line+=f" gap_p50={max(x['p50'] for x in g)} gap_p95={max(x['p95'] for x in g)} gap_p99={max(x['p99'] for x in g)} gap_max={max(x['max'] for x in g)} same={all(c.get('same') for c in cs)} joined={sum(o['joined'] for o in r['rooms'])} bot_rss={r.get('botRssMB')}MB"
except Exception as e:
    line+=f" BOTS_FAILED {e!r} "+open(w+'/out.err').read()[-300:].replace('\n',' | ')
log=open(w+'/srv.log',encoding='utf-8',errors='replace').read()
ticks=[(float(x),float(y)) for x,y in re.findall(r'틱 평균 ([\d.]+)ms 최대 ([\d.]+)ms',log)][-3*int(rooms):]
mem=re.findall(r'메모리 (\d+)MB \(힙 (\d+)MB\)',log)
if ticks: line+=f" tick_avg={max(t[0] for t in ticks):.2f}ms tick_max={max(t[1] for t in ticks):.1f}ms"
if mem: line+=f" server_rss={max(int(m[0]) for m in mem[-4:])}MB heap={max(int(m[1]) for m in mem[-4:])}MB"
print(line,flush=True)
PY
done
echo LOAD_DONE
REMOTE_SCRIPT
