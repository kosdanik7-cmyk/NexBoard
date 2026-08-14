FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
COPY server/package.json server/package.json
COPY admin/package.json admin/package.json
COPY packages/contracts/package.json packages/contracts/package.json
RUN npm ci --workspace @nexboard/server --include-workspace-root=false
COPY packages/contracts packages/contracts
COPY server server
RUN npm run build --workspace @nexboard/contracts
RUN npm run build --workspace @nexboard/server

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
COPY server/package.json server/package.json
COPY packages/contracts/package.json packages/contracts/package.json
RUN npm ci --omit=dev --workspace @nexboard/server --include-workspace-root=false
COPY --from=build /app/packages/contracts/dist packages/contracts/dist
COPY --from=build /app/server/dist server/dist
USER node
EXPOSE 8787
CMD ["node", "server/dist/src/index.js"]
