# The fleet simulator as a long-running Node service (Fly.io, Railway, Render…).
# Build from the repo root: docker build -t fleet-simulator .
#
# It runs the TypeScript source with tsx, the same way as in dev, rather than
# adding a compile step: startup is a one-off, and there is one code path to trust.
FROM node:24-slim

WORKDIR /app
RUN corepack enable

# Manifests first, so the dependency layer is cached until they change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY packages/simulator/package.json packages/simulator/
# Only the simulator's runtime dependencies (tsx is one of them): no web app,
# no repo-wide dev tools. pnpm itself and its store live in build caches, not
# the image: only the install needs them.
RUN --mount=type=cache,id=pnpm-store,target=/pnpm-store \
    --mount=type=cache,id=corepack,target=/corepack \
    --mount=type=cache,id=pnpm-cache,target=/root/.cache/pnpm \
    COREPACK_HOME=/corepack pnpm install --frozen-lockfile --prod --store-dir /pnpm-store \
      --filter "@fleet/simulator..."

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY packages/simulator packages/simulator

# Platforms set PORT themselves; 8080 is the fallback. Dev controls are off,
# so no visitor can resize the fleet or turn on chaos for everyone else.
ENV NODE_ENV=production \
    PORT=8080 \
    DEV_CONTROLS=false

USER node
WORKDIR /app/packages/simulator
EXPOSE 8080

# node directly, not pnpm start, so SIGTERM reaches the server's clean shutdown.
CMD ["node", "--import", "tsx", "src/server/index.ts"]
