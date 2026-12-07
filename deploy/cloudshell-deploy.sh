#!/usr/bin/env bash
set -Eeuo pipefail
# AWS CloudShell(서울)에서 실행하는 「우리가 되찾은 크리스마스」 배포 스크립트. 절차는 deploy/DEPLOY_AWS.md.
# 호수 게임(nature/deploy/cloudshell-deploy.sh, 2026-11-26 첫 배포)의 방식을 그대로 따랐다.
# 사용법: bash iceman-deploy.sh <커밋> <패키지 sha256> [--gateway] [--setpass] [--force]
#   --gateway  공유 프록시에 iceman 주소를 더한다(처음 한 번). 없으면 프록시는 건드리지 않는다.
#   --setpass  선생님 비밀번호를 이 CloudShell 화면에서 입력받아 해시만 서버에 둔다(비밀번호 자체는 어디에도 남지 않는다).
#   --force    접속자가 있어도 계속한다.
# 같은 폴더에 deploy/pack.sh 가 만든 iceman-<커밋>.tar.gz 가 있어야 한다. 22번 포트는 끝나면 항상 원래대로 되돌린다.
TAG=${1:-}; SHA=${2:-}; GATEWAY=0; SETPASS=0; FORCE=0
for a in "${@:3}"; do
  case "$a" in
    --gateway) GATEWAY=1 ;;
    --setpass) SETPASS=1 ;;
    --force) FORCE=1 ;;
    *) echo "모르는 인자: $a" >&2; exit 2 ;;
  esac
done
if [[ ! "$TAG" =~ ^[0-9a-f]{7,40}$ || ! "$SHA" =~ ^[0-9a-f]{64}$ ]]; then echo '사용법: bash iceman-deploy.sh <커밋> <sha256> [--gateway] [--setpass] [--force]' >&2; exit 2; fi
PKG=iceman-$TAG.tar.gz
test -f "$PKG"
printf '%s  %s\n' "$SHA" "$PKG" | sha256sum -c -
SECRET_B64=''
if [[ "$SETPASS" == 1 ]]; then
  read -r -s -p '선생님 비밀번호(화면에 보이지 않아요): ' PW1; echo
  read -r -s -p '한 번 더: ' PW2; echo
  [[ "$PW1" == "$PW2" && ${#PW1} -ge 4 ]] || { echo '두 번이 다르거나 4자보다 짧습니다.' >&2; exit 2; }
  # server/setpass.mjs 와 같은 scrypt(N=16384, r=8, p=1, 32바이트)
  SECRET_B64=$(PW="$PW1" python3 -c 'import os,json,hashlib,base64;s=os.urandom(16);h=hashlib.scrypt(os.environ["PW"].encode(),salt=s,n=16384,r=8,p=1,dklen=32);print(base64.b64encode(json.dumps({"salt":s.hex(),"hash":h.hex()}).encode()).decode())')
  unset PW1 PW2
fi
export AWS_PAGER=''
IP=43.200.53.244
DEPLOY_TMP=$(mktemp -d /tmp/iceman-deploy.XXXXXX)
aws lightsail get-instance-port-states --region ap-northeast-2 --instance-name camp-jelly-2gb --output json > "$DEPLOY_TMP/ports.json"
python3 - "$DEPLOY_TMP" <<'PY'
import json,sys
from pathlib import Path
p=Path(sys.argv[1]); data=json.loads((p/'ports.json').read_text())
ports=[{k:v for k,v in x.items() if k in ('fromPort','toPort','protocol','cidrs','ipv6Cidrs','cidrListAliases')} for x in data['portStates'] if x['state']=='open']
(p/'restore.json').write_text(json.dumps(ports))
PY
cleanup() {
  rc=$?
  trap - EXIT
  if aws lightsail put-instance-public-ports --region ap-northeast-2 --instance-name camp-jelly-2gb --port-infos "file://$DEPLOY_TMP/restore.json" >/dev/null; then echo ACCESS_RESTORED; else echo ACCESS_RESTORE_FAILED; rc=1; fi
  rm -f "$DEPLOY_TMP/key.pem"
  aws lightsail get-instance-port-states --region ap-northeast-2 --instance-name camp-jelly-2gb --query 'portStates[?fromPort==`22`].{cidrs:cidrs,aliases:cidrListAliases}' --output json
  exit "$rc"
}
trap cleanup EXIT
aws lightsail download-default-key-pair --region ap-northeast-2 --query privateKeyBase64 --output text > "$DEPLOY_TMP/key.pem"
chmod 600 "$DEPLOY_TMP/key.pem"
ssh-keygen -y -f "$DEPLOY_TMP/key.pem" >/dev/null
DEPLOY_IP=$(curl -4fsS https://checkip.amazonaws.com | tr -d '\n')
[[ "$DEPLOY_IP" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]
aws lightsail open-instance-public-ports --region ap-northeast-2 --instance-name camp-jelly-2gb --port-info "{\"fromPort\":22,\"toPort\":22,\"protocol\":\"tcp\",\"cidrs\":[\"$DEPLOY_IP/32\"],\"cidrListAliases\":[\"lightsail-connect\"]}" >/dev/null
SSH=(-i "$DEPLOY_TMP/key.pem" -o StrictHostKeyChecking=accept-new -o BatchMode=yes -o ConnectTimeout=15)
for n in {1..10}; do ssh "${SSH[@]}" ubuntu@$IP true 2>/dev/null && break; sleep 3; done
scp "${SSH[@]}" "$PKG" "ubuntu@$IP:/tmp/$PKG"
ssh "${SSH[@]}" ubuntu@$IP "sudo env TAG=$TAG SHA=$SHA GATEWAY=$GATEWAY FORCE=$FORCE SECRET_B64=$SECRET_B64 bash -s" <<'REMOTE_SCRIPT'
set -Eeuo pipefail
LIVE=/opt/iceman
PKG=/tmp/iceman-$TAG.tar.gz
STAMP=$(date -u +%Y%m%dT%H%M%S)
STAGE=/tmp/iceman-stage-$STAMP
HOST=iceman.43-200-53-244.nip.io
PROXY=camp-jelly-proxy-1
printf '%s  %s\n' "$SHA" "$PKG" | sha256sum -c -

echo '== 서버 여유'
free -m
docker stats --no-stream --format '{{.Name}} {{.MemUsage}} {{.CPUPerc}}'
swapon --show
AVAIL=$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)
SWAPFREE=$(awk '/SwapFree/{print int($2/1024)}' /proc/meminfo)
echo "MEM_AVAILABLE_MB=$AVAIL SWAP_FREE_MB=$SWAPFREE"
# 처음 배포면 새 컨테이너(상한 220MB)가 더해진다
if [[ ! -f "$LIVE/compose.yaml" ]]; then
  (( AVAIL >= 220 && AVAIL + SWAPFREE >= 500 )) || { echo '메모리가 모자라 멈춥니다(새 컨테이너에 남은 메모리 220MB, 스왑 포함 500MB 필요).' >&2; exit 7; }
fi
echo "GATEWAY_NET: $(docker network inspect camp-jelly_default --format '{{range .Containers}}{{.Name}} {{end}}')"

mkdir -p "$LIVE/backups" "$LIVE/private"
cd "$LIVE"
if [[ -f compose.yaml ]] && docker compose ps -q iceman | grep -q .; then
  # 게임 서버(5179 = 0x143B)에 붙어 있는 연결 수
  ON=$(docker compose exec -T iceman cat /proc/net/tcp /proc/net/tcp6 </dev/null 2>/dev/null | awk '$4=="01" && $2 ~ /:143B$/' | wc -l)
  echo "ICEMAN_CONNECTIONS=$ON"
  if [[ "$ON" != 0 && "$FORCE" != 1 ]]; then echo '게임에 접속해 있는 사람이 있어 멈춥니다.' >&2; exit 8; fi
fi
if [[ -n "$SECRET_B64" ]]; then
  [[ -f private/secret.json ]] && cp private/secret.json "backups/secret-$STAMP.json"
  base64 -d <<<"$SECRET_B64" > private/secret.json
  chmod 644 private/secret.json   # 해시만 들어 있다. 컨테이너의 node 사용자가 읽는다
  echo SECRET_SET
fi
[[ -f private/secret.json ]] && echo 'SECRET=있음' || echo 'SECRET=없음(방 만들기 불가, 혼자 놀기·성능 시험만)'

mkdir "$STAGE"
tar -xzf "$PKG" -C "$STAGE"
BACKUP=''
if [[ -f compose.yaml ]]; then
  BACKUP=backups/pre-$TAG-$STAMP.tar.gz
  tar --exclude=./backups --exclude=./private -czf "$BACKUP" .
  docker tag iceman-iceman "iceman-iceman:rollback-$STAMP" 2>/dev/null || true
fi
rollback() {
  rc=$?; trap - ERR; set +e
  cd "$LIVE"
  if [[ -n "$BACKUP" ]]; then rm -rf app; tar -xzf "$BACKUP" -C "$LIVE"; docker compose up -d --build iceman; echo ROLLED_BACK; else docker compose down; rm -rf app Dockerfile compose.yaml; echo REMOVED_NEW; fi
  exit "$rc"
}
trap rollback ERR
rm -rf app
cp -a "$STAGE/." "$LIVE/"
docker compose config --quiet
docker compose build iceman
docker compose up -d --wait --wait-timeout 90 iceman
trap - ERR
rm -rf "$STAGE"
docker compose ps

echo '== 공유 프록시'
hosts() { python3 -c '
import json,sys
def w(x):
    if isinstance(x,dict):
        for k,v in x.items():
            if k=="host" and isinstance(v,list): yield from v
            else: yield from w(v)
    elif isinstance(x,list):
        for v in x: yield from w(v)
print("\n".join(sorted(set(w(json.load(sys.stdin))))))'; }
running() { for u in http://127.0.0.1:2019 http://[::1]:2019 http://localhost:2019; do docker exec "$PROXY" wget -qO- "$u/config/" 2>/dev/null && return; done; echo '프록시 설정 창구(2019)에 닿지 못해 멈춥니다. 프록시는 건드리지 않았습니다.' >&2; return 6; }
CONF=$(running)
RUNNING=$(hosts <<<"$CONF")
echo "RUNNING_HOSTS: $(echo $RUNNING)"
if grep -qx "$HOST" <<<"$RUNNING"; then
  echo GATEWAY_ALREADY
elif [[ "$GATEWAY" != 1 ]]; then
  echo '프록시에 아직 iceman 주소가 없습니다. 허락을 받은 뒤 --gateway 를 붙여 다시 실행합니다.' >&2; exit 4
else
  # reload 하면 다른 게임의 실시간 연결이 끊길 수 있어, 프록시를 지나는 연결이 없을 때만 한다
  CONN=$(docker exec "$PROXY" cat /proc/net/tcp /proc/net/tcp6 2>/dev/null | awk '$4=="01" && $2 ~ /:01BB$/' | wc -l)
  echo "PROXY_ESTABLISHED_443=$CONN"
  if [[ "$CONN" != 0 && "$FORCE" != 1 ]]; then echo '프록시를 지나는 접속이 있어 멈춥니다. 접속이 없을 때 다시 하거나 --force.' >&2; exit 9; fi
  GW=$(docker inspect "$PROXY" --format '{{range .Mounts}}{{if eq .Destination "/etc/caddy/Caddyfile"}}{{.Source}}{{end}}{{end}}')
  [[ -f "$GW" ]] || { echo '프록시 설정 파일을 찾지 못했습니다.' >&2; exit 6; }
  # 호스트의 설정 파일이 지금 도는 설정보다 낡았을 수 있어(2026-11-26 호수 배포 기록), 지금 도는 주소를 모두 가진 파일을 바탕으로 쓴다
  BASE=''
  for f in $(docker exec "$PROXY" sh -c 'ls /etc/caddy/Caddyfile /tmp/Caddyfile* 2>/dev/null'); do
    [[ "$f" == /tmp/Caddyfile.iceman ]] && continue
    HAVE=$(docker exec "$PROXY" caddy adapt --config "$f" --adapter caddyfile 2>/dev/null | hosts) || continue
    if [[ -z "$(comm -23 <(echo "$RUNNING") <(echo "$HAVE"))" ]]; then BASE=$f; break; fi
  done
  [[ -n "$BASE" ]] || { echo '지금 도는 주소를 모두 가진 설정 파일을 찾지 못해 멈춥니다. 프록시는 건드리지 않았습니다.' >&2; exit 6; }
  echo "GATEWAY_BASE=$BASE"
  BLOCK=$(printf '\n%s {\n    encode zstd gzip\n    reverse_proxy iceman:5179\n}\n' "$HOST")
  CAND=/tmp/Caddyfile.iceman-$STAMP
  { docker exec "$PROXY" cat "$BASE"; printf '%s\n' "$BLOCK"; } > "$CAND"
  docker cp "$CAND" "$PROXY:/tmp/Caddyfile.iceman"
  docker exec "$PROXY" caddy validate --config /tmp/Caddyfile.iceman --adapter caddyfile
  NEW=$(docker exec "$PROXY" caddy adapt --config /tmp/Caddyfile.iceman --adapter caddyfile 2>/dev/null | hosts)
  MISSING=$(comm -23 <(echo "$RUNNING") <(echo "$NEW"))
  [[ -z "$MISSING" ]] || { echo "지금 돌고 있는 주소가 새 설정에 빠져 멈춥니다: $MISSING" >&2; exit 6; }
  cp -a "$GW" "$GW.bak-iceman-$STAMP"
  docker exec "$PROXY" caddy reload --config /tmp/Caddyfile.iceman --adapter caddyfile
  # 프록시가 다시 켜질 때 쓰는 파일에는 우리 블록만 덧붙인다
  grep -q "^$HOST " "$GW" || printf '%s\n' "$BLOCK" >> "$GW"
  echo "GATEWAY_ADDED (백업 $GW.bak-iceman-$STAMP)"
fi

echo '== 확인'
OK=0
for n in {1..30}; do if curl -fsS -o /dev/null "https://$HOST/stage.html"; then OK=1; break; fi; sleep 3; done
[[ "$OK" == 1 ]] || { echo '새 주소가 응답하지 않습니다.' >&2; exit 5; }
for h in $(running | hosts); do curl -s -o /dev/null -m 15 -w "HTTP %{http_code} $h\n" "https://$h/"; done
docker stats --no-stream --format '{{.Name}} {{.MemUsage}} {{.CPUPerc}}'
echo "DEPLOYED=$TAG URL=https://$HOST/"
REMOTE_SCRIPT
