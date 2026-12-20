FROM node:24-slim AS base
WORKDIR /app
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable && corepack prepare pnpm@10.19.0 --activate

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY e2e/package.json ./e2e/package.json
RUN CI=true pnpm install --frozen-lockfile --filter @secret-santa/web...

FROM deps AS build
ARG VITE_API_URL=""
ARG VITE_APP_VERSION="0.1.0"
ARG VITE_OTLP_ENABLED="false"
ARG VITE_SENTRY_DSN=""
ARG VITE_SENTRY_TRACES_SAMPLE_RATE="0.2"
ARG VITE_SENTRY_REPLAY_SAMPLE_RATE="0.1"
ARG VITE_DD_APPLICATION_ID=""
ARG VITE_DD_CLIENT_TOKEN=""
ARG VITE_DD_SITE="datadoghq.com"
ARG VITE_DD_SERVICE="secret-santa-web"
ARG VITE_DD_SESSION_SAMPLE_RATE="100"
ARG VITE_DD_REPLAY_SAMPLE_RATE="20"
ENV VITE_API_URL=$VITE_API_URL \
    VITE_APP_VERSION=$VITE_APP_VERSION \
    VITE_OTLP_ENABLED=$VITE_OTLP_ENABLED \
    VITE_SENTRY_DSN=$VITE_SENTRY_DSN \
    VITE_SENTRY_TRACES_SAMPLE_RATE=$VITE_SENTRY_TRACES_SAMPLE_RATE \
    VITE_SENTRY_REPLAY_SAMPLE_RATE=$VITE_SENTRY_REPLAY_SAMPLE_RATE \
    VITE_DD_APPLICATION_ID=$VITE_DD_APPLICATION_ID \
    VITE_DD_CLIENT_TOKEN=$VITE_DD_CLIENT_TOKEN \
    VITE_DD_SITE=$VITE_DD_SITE \
    VITE_DD_SERVICE=$VITE_DD_SERVICE \
    VITE_DD_SESSION_SAMPLE_RATE=$VITE_DD_SESSION_SAMPLE_RATE \
    VITE_DD_REPLAY_SAMPLE_RATE=$VITE_DD_REPLAY_SAMPLE_RATE

COPY apps/web/index.html apps/web/openapi.json apps/web/openapi.patch.json apps/web/tsconfig.json apps/web/vite.config.ts ./apps/web/
COPY apps/web/public ./apps/web/public
COPY apps/web/src ./apps/web/src
RUN pnpm --filter @secret-santa/web generate:api && pnpm --filter @secret-santa/web build && find apps/web/dist -name '*.map' -delete

FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY e2e/package.json ./e2e/package.json
RUN CI=true pnpm install --prod --frozen-lockfile --ignore-scripts --filter @secret-santa/web...

FROM node:24-slim AS runtime
WORKDIR /app/apps/web
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0

RUN chown -R node:node /app

COPY --from=prod-deps --chown=node:node /app/node_modules /app/node_modules
COPY --from=prod-deps --chown=node:node /app/apps/web/node_modules /app/apps/web/node_modules
COPY --from=build --chown=node:node /app/apps/web/dist ./dist
COPY --chown=node:node apps/web/package.json ./package.json

USER node
EXPOSE 3000

CMD ["node", "dist/server/index.js"]
