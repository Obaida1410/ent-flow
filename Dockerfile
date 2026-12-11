# =========================================================
# ENT Flow v2.6: one container that serves the API and the built website.
#   docker build -t ent-flow .
#   docker run -p 4000:4000 -v ent-flow-data:/data --env-file backend/.env ent-flow
# All data (database, uploads, OCR files, demo-credentials.txt) lives in /data:
# mount a persistent disk / volume there so nothing is lost on restart.
# =========================================================

# ---- 1. Build the website ----
FROM node:22-slim AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---- 2. Backend + built website ----
FROM node:22-slim
ENV NODE_ENV=production \
    PORT=4000 \
    DATA_DIR=/data \
    UPLOAD_DIR=/data/uploads \
    TRUST_PROXY=1 \
    SEED_DEMO_ON_EMPTY=true
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev
COPY backend/src ./src
COPY --from=web /app/frontend/dist /app/frontend/dist
RUN mkdir -p /data/uploads
# /data must be a persistent disk: "docker run -v ent-flow-data:/data",
# or a Railway / Render volume mounted at /data
EXPOSE 4000
CMD ["node", "src/server.js"]
