# Site ve arka plan süreci aynı görüntüyü kullanır. Gizli ayar görüntüye girmez; çalışırken dosyadan okunur.
FROM node:22-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 TZ=Europe/Istanbul
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# Derleme ayar biçimini denetler; buradaki değerler sahtedir ve yalnızca bu satırda geçerlidir.
RUN DATABASE_URL=postgresql://x:x@localhost/x APP_URL=http://localhost GAMES_SECRET=derleme-derleme-derleme-derleme-00 \
    TWO_FACTOR_KEY=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA npm run build \
    && rm -rf .next/cache && mkdir -p /veri && chown -R node:node /veri .next
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 STORAGE_DIR=/veri
USER node
CMD ["node", "--import", "tsx", "scripts/server.mts"]
