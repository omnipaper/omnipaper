# syntax=docker/dockerfile:1

FROM oven/bun:1.4.2-alpine AS base
WORKDIR /app

# ---- build: all deps + build the SPA ----
FROM base AS build
COPY package.json bun.lock ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/ai/package.json packages/ai/
COPY packages/database/package.json packages/database/
COPY packages/env/package.json packages/env/
COPY packages/logger/package.json packages/logger/
COPY packages/ocr/package.json packages/ocr/
COPY packages/permissions/package.json packages/permissions/
COPY packages/queue/package.json packages/queue/
COPY packages/settings/package.json packages/settings/
COPY packages/shared/package.json packages/shared/
COPY packages/storage/package.json packages/storage/
COPY packages/tracing/package.json packages/tracing/
COPY packages/ui/package.json packages/ui/
RUN bun install --frozen-lockfile
COPY . .

# Build arguments. An ARG exists only while the image is built; the VITE_ ones are baked into the
# web bundle here. The three features they control are described in packages/tracing/README.md.

# Demo mode (web bundle): builds the UI as the read-only public demo.
ARG DEMO_MODE
ENV VITE_DEMO_MODE=$DEMO_MODE
# Demo analytics (web bundle): OpenPanel page statistics, see apps/web/src/lib/demo-analytics.ts.
# Public builds leave these empty, so the SDK is tree-shaken out of the bundle.
ARG OPENPANEL_CLIENT_ID
ARG OPENPANEL_API_URL
ENV VITE_OPENPANEL_CLIENT_ID=$OPENPANEL_CLIENT_ID
ENV VITE_OPENPANEL_API_URL=$OPENPANEL_API_URL
RUN bun run --cwd apps/web build

# ---- prod-deps: runtime dependencies only (no vite/oxlint/oxfmt/tsc/drizzle-kit) ----
FROM base AS prod-deps
COPY package.json bun.lock ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/ai/package.json packages/ai/
COPY packages/database/package.json packages/database/
COPY packages/env/package.json packages/env/
COPY packages/logger/package.json packages/logger/
COPY packages/ocr/package.json packages/ocr/
COPY packages/permissions/package.json packages/permissions/
COPY packages/queue/package.json packages/queue/
COPY packages/settings/package.json packages/settings/
COPY packages/shared/package.json packages/shared/
COPY packages/storage/package.json packages/storage/
COPY packages/tracing/package.json packages/tracing/
COPY packages/ui/package.json packages/ui/

# only the API workspace's prod dependency closure — not web/docs/ui or any devDeps.
# Tracing (server dependencies): @omnipaper/tracing (OTel + Langfuse, ~33MB) is not a dependency of
# the API on purpose, so it only lands in the image when asked for: --build-arg WITH_TRACING=true.
# It then still needs LANGFUSE_* at runtime to do anything.
ARG WITH_TRACING
RUN if [ "$WITH_TRACING" = "true" ]; then TRACING="--filter=@omnipaper/tracing"; fi; \
    bun install --frozen-lockfile --production --filter='@omnipaper/api' $TRACING

# ---- runtime: final image ----
FROM base AS runtime
ENV NODE_ENV=production
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/apps/web/dist ./apps/web/dist
COPY apps/api ./apps/api
COPY packages ./packages
COPY package.json ./
USER bun
EXPOSE 3000
CMD ["bun", "run", "apps/api/src/index.ts"]
