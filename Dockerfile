# ============================================================================
# ربات خانوادهٔ مرادپور — ایمیج همیشه‌روشن
#   docker build -t moradpour-bot .
#   docker run -d --restart=always -p 8080:8080 \
#     -e BOT_TOKEN=... -e OWNER_ID=... -e PANEL_KEY=... \
#     -v moradpour-data:/app/data moradpour-bot
# ============================================================================
FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=8080 \
    DATA_DIR=/app/data

WORKDIR /app

# هیچ وابستگی خارجی لازم نیست — سرور از کتابخانه‌های داخلی Node استفاده می‌کند
COPY package.json ./
COPY server ./server

RUN mkdir -p /app/data && chown -R node:node /app

USER node
VOLUME ["/app/data"]
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=6s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server/index.js"]
