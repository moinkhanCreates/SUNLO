# Stage 1: Build React app + use bundled local Whisper-tiny model files (download only if missing)
FROM node:20-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --onnxruntime-node-install-cuda=skip

COPY . .

# Skip download when public/models/Xenova/whisper-tiny/ is already committed in the repo
RUN [ -f public/models/Xenova/whisper-tiny/config.json ] || node scripts/download-model.mjs

RUN npm run build

# Stage 2: Serve static SPA with nginx on port 3000
FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 3000

CMD ["nginx", "-g", "daemon off;"]
