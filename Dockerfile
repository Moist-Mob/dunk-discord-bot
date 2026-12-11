# The bot's image. Run it with config.json and secrets.json mounted (secrets.json writable: the
# bot rewrites it when the Twitch token refreshes) and a writable directory at /data. See the
# README.
FROM node:26-slim AS build
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# pnpm at the version package.json names (Node no longer ships corepack).
RUN npm install -g "$(node -p 'require("./package.json").packageManager')" && \
    pnpm install --frozen-lockfile
COPY tsconfig.json ./
COPY src src
RUN pnpm run build && pnpm prune --prod

FROM node:26-slim
ENV NODE_ENV=production \
    CONFIG_FILE=/app/config.json \
    SECRETS_FILE=/app/secrets.json \
    DATA_DIR=/data
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
# Run as `node` unless the container is given another user that can write /data and
# secrets.json.
USER node
# The bot has no port; it rewrites /data/heartbeat every 15s while connected to Discord.
# Healthy while that file is under a minute old. Connecting can take a while after a restart.
HEALTHCHECK --interval=15s --timeout=3s --start-period=60s --start-interval=2s --retries=2 \
  CMD node -e "try { process.exit(Date.now() - require('fs').statSync(process.env.DATA_DIR + '/heartbeat').mtimeMs < 60000 ? 0 : 1) } catch { process.exit(1) }"
CMD ["node", "dist/index.js"]
