# syntax=docker/dockerfile:1.7

# ---------- base ---------- #
# Node 22 LTS — first LTS with a stable global WebSocket, which the
# @neondatabase/serverless driver relies on when no `ws` polyfill is
# installed. Node 20 does not expose globalThis.WebSocket so the Neon
# WebSocket handshake fails inside the container.
ARG NODE_VERSION=22.12.0
FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV NODE_ENV=production \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false \
    NPM_CONFIG_UPDATE_NOTIFIER=false
WORKDIR /app

# libvips42 -> sharp runtime; tini -> PID 1 signal forwarding so
# OnApplicationShutdown (and the RabbitMQ consumer drain) actually run.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      libvips42 \
      tini \
 && rm -rf /var/lib/apt/lists/*

# ---------- deps ---------- #
FROM base AS deps
# Build tools only here; dropped before the runtime stage so they never ship.
RUN apt-get update \
 && apt-get install -y --no-install-recommends \
      build-essential \
      python3 \
      libvips-dev \
 && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --include=dev

# ---------- builder ---------- #
FROM deps AS builder
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN npm run build \
 && npm prune --omit=dev

# ---------- runtime ---------- #
FROM base AS runtime
RUN mkdir -p /app && chown -R node:node /app
USER node

COPY --chown=node:node --from=builder /app/node_modules ./node_modules
COPY --chown=node:node --from=builder /app/dist ./dist
COPY --chown=node:node package.json ./

EXPOSE 3000
STOPSIGNAL SIGTERM

ENTRYPOINT ["/usr/bin/tini", "-g", "--"]
CMD ["node", "dist/main.js"]

HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:3000/health', r => process.exit(r.statusCode === 200 ? 0 : 1)).on('error', () => process.exit(1))"
