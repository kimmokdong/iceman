# 패키지(deploy/pack.sh)에 빌드된 화면(dist)과 서버·공유 모듈이 들어 있다. 여기서는 실행 의존성만 설치한다.
FROM node:24-alpine
WORKDIR /app
COPY app/package.json app/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY app/ ./
ENV NODE_ENV=production PORT=5179 SECRET_FILE=/private/secret.json
USER node
CMD ["node", "--max-old-space-size=128", "server/index.mjs"]
