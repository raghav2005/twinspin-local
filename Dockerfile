FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY --from=build /app/runtime ./runtime
COPY package.json LICENSE ./
ENV TWINSPIN_HOME=/data TWINSPIN_CONTAINER=1
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 4783
CMD ["node","runtime/cli.js","daemon"]
