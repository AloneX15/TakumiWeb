# syntax=docker/dockerfile:1
# Production image: SvelteKit (adapter-node). Migrations run on startup.
# Needs DATABASE_URL (PostgreSQL) and ORIGIN; see docs/DEPLOY.md.

# --- Build -------------------------------------------------------------------------------------------------------------
FROM node:22-alpine3.24 AS build
WORKDIR /app
# pnpm comes from Corepack, at the exact version in package.json's "packageManager" field.
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# The pnpm store lives in a BuildKit cache mount, so it never ends up in an image layer.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
    pnpm install --frozen-lockfile --store-dir /pnpm-store
COPY . .
# After pruning to production dependencies:
# - PGlite (embedded Postgres for local development, ~26 MB) stays linked as an optional peer of drizzle-orm, but
#   production refuses to run without DATABASE_URL and the build never imports it (src/lib/server/db/index.ts).
# - Type declarations and source maps are never read at runtime.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
    pnpm build \
    && pnpm prune --prod --store-dir /pnpm-store \
    && rm -rf node_modules/.pnpm/@electric-sql+pglite@* node_modules/.pnpm/drizzle-orm@*/node_modules/@electric-sql \
    && find build node_modules -type f \( -name '*.map' -o -name '*.d.ts' -o -name '*.d.cts' -o -name '*.d.mts' \) -delete

# --- Runtime -----------------------------------------------------------------------------------------------------------
# Plain Alpine plus the node binary from the build stage: the same Node without npm, yarn and Corepack (~23 MB), which
# the server never uses. Keep the Alpine version in step with the build stage (node needs its libstdc++).
FROM alpine:3.25
# /app/data is owned by node at build time, so nothing needs chown (or any capability) when the container starts.
# An empty named volume mounted on /app/data/storage starts with this ownership.
RUN apk add --no-cache libstdc++ \
    && addgroup -g 1000 node \
    && adduser -u 1000 -G node -s /sbin/nologin -D node \
    && mkdir -p /app/data/storage \
    && chown -R node:node /app/data
COPY --from=build /usr/local/bin/node /usr/local/bin/node

WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    STORAGE_DIR=/app/data/storage
# package.json is needed at runtime: its "type": "module" makes build/*.js load as ES modules.
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/build ./build

USER node
EXPOSE 3000
# start-period covers the wait for PostgreSQL and the migrations on startup.
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD wget -qO /dev/null http://127.0.0.1:3000/api/health || exit 1
# exec form: node is PID 1 and gets SIGTERM directly, so adapter-node can shut down cleanly.
CMD ["node", "build"]
