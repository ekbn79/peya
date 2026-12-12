# Build from the repository root: docker build -f apps/api/Dockerfile .
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/core packages/core
COPY apps/api apps/api
COPY apps/web/package.json apps/web/package.json
RUN npm ci --workspaces --include-workspace-root
RUN npm run build -w @peya/api

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/apps/api/dist/server.mjs ./server.mjs
RUN npm init -y >/dev/null && npm install express@5 --omit=dev --no-audit --no-fund
USER node
EXPOSE 8080
CMD ["node", "server.mjs"]
