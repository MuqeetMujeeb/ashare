FROM node:20-alpine AS base
RUN apk add --no-cache ffmpeg
RUN corepack enable && corepack prepare pnpm@9 --activate

# ── Install ──
FROM base AS deps
WORKDIR /app
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* ./
COPY packages/types/package.json packages/types/
COPY packages/constants/package.json packages/constants/
COPY packages/utils/package.json packages/utils/
COPY apps/backend/package.json apps/backend/
RUN pnpm install --frozen-lockfile --filter @ashare/backend...

# ── Build ──
FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/ packages/
COPY apps/backend/ apps/backend/
RUN pnpm --filter @ashare/types build
RUN pnpm --filter @ashare/constants build
RUN pnpm --filter @ashare/utils build
RUN pnpm --filter @ashare/backend build

# ── Production ──
FROM base AS production
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/packages/types/dist packages/types/dist
COPY --from=build /app/packages/types/package.json packages/types/
COPY --from=build /app/packages/constants/dist packages/constants/dist
COPY --from=build /app/packages/constants/package.json packages/constants/
COPY --from=build /app/packages/utils/dist packages/utils/dist
COPY --from=build /app/packages/utils/package.json packages/utils/
COPY --from=build /app/apps/backend/dist apps/backend/dist
COPY --from=build /app/apps/backend/package.json apps/backend/
COPY --from=build /app/apps/backend/drizzle.config.ts apps/backend/
COPY --from=build /app/apps/backend/src/db/migrations apps/backend/src/db/migrations

COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* ./
RUN pnpm install --frozen-lockfile --filter @ashare/backend... --prod

EXPOSE 4000
USER node
CMD ["node", "apps/backend/dist/index.js"]
