FROM node:24-slim AS base
WORKDIR /app
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable && corepack prepare pnpm@10.19.0 --activate

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY e2e/package.json ./e2e/package.json
RUN CI=true pnpm install --frozen-lockfile --filter @secret-santa/api...

FROM deps AS build
COPY apps/api/tsconfig.json apps/api/tsconfig.build.json ./apps/api/
COPY apps/api/src ./apps/api/src
RUN pnpm --filter @secret-santa/api build

FROM base AS prod-deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY e2e/package.json ./e2e/package.json
RUN CI=true pnpm install --prod --frozen-lockfile --filter @secret-santa/api...

FROM node:24-slim AS runtime
WORKDIR /app/apps/api
ENV NODE_ENV=production

RUN chown -R node:node /app

COPY --from=prod-deps --chown=node:node /app/node_modules /app/node_modules
COPY --from=prod-deps --chown=node:node /app/apps/api/node_modules /app/apps/api/node_modules
COPY --from=build --chown=node:node /app/apps/api/dist ./dist
COPY --from=build --chown=node:node /app/apps/api/src/infra/db/migrations ./src/infra/db/migrations
COPY --from=build --chown=node:node /app/apps/api/package.json ./package.json

USER node
EXPOSE 9999

CMD ["node", "dist/src/index.js"]
