#!/usr/bin/env bash
# 커밋된 HEAD만으로 배포 패키지를 만든다(커밋 안 된 파일은 들어가지 않는다).
# 사용법(Git Bash): bash deploy/pack.sh  →  output/iceman-<커밋>.tar.gz 와 sha256
set -Eeuo pipefail
ROOT=$(git rev-parse --show-toplevel)
TAG=$(git -C "$ROOT" rev-parse --short=7 HEAD)
WORK=$(mktemp -d); OUTDIR=$(mktemp -d)
trap 'rm -rf "$WORK" "$OUTDIR"' EXIT
mkdir -p "$ROOT/output"
OUT="$ROOT/output/iceman-$TAG.tar.gz"
# 리눅스 서버에서 쓰므로 줄바꿈을 LF로 고정한다. 영상·문서처럼 서버에 필요 없는 큰 폴더는 풀지 않는다
git -C "$ROOT" -c core.autocrlf=false -c core.eol=lf archive --format=tar HEAD -- . ':!trailer' ':!docs' ':!references' ':!director' ':!*.blend' | tar -x -C "$WORK"
cd "$WORK"
if grep -rlI $'\r' deploy server package.json >/dev/null; then echo 'CRLF 줄바꿈이 섞여 있어 멈춥니다.' >&2; exit 1; fi
npm ci --no-audit --no-fund
npm run build
node tools/paintcheck.mjs | tee /dev/stderr | grep -q '"lateSame":true'
cp deploy/Dockerfile deploy/compose.yaml "$OUTDIR/"
mkdir -p "$OUTDIR/app/public"
# 서버가 쓰는 것: server/, 공유 모듈(루트 *.js), 칠하기 격자(public/chapters), 화면 묶음(dist)
cp package.json package-lock.json ./*.js "$OUTDIR/app/"
cp -r server dist "$OUTDIR/app/"
cp -r public/chapters "$OUTDIR/app/public/"
mkdir -p "$OUTDIR/app/tools" && cp tools/bots.mjs "$OUTDIR/app/tools/" # 30명 성능 시험 봇(서버 BENCH=1)
rm -f "$OUTDIR/app/server/secret.json"
tar --force-local -czf "$OUT" -C "$OUTDIR" .
cd "$ROOT/output"
echo "PACKAGE=output/iceman-$TAG.tar.gz"
sha256sum "iceman-$TAG.tar.gz"
