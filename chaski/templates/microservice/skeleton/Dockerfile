FROM node:24.22.0-alpine AS build
WORKDIR /service
RUN corepack enable && corepack prepare yarn@4.13.0 --activate
COPY package.json yarn.lock .yarnrc.yml ./
RUN yarn install --immutable
COPY tsconfig.json ./
COPY src ./src
RUN yarn build && yarn workspaces focus --production

FROM node:24.22.0-alpine
ENV NODE_ENV=production PORT=8080
WORKDIR /service
COPY --from=build --chown=node:node /service/package.json ./
COPY --from=build --chown=node:node /service/node_modules ./node_modules
COPY --from=build --chown=node:node /service/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "dist/server.js"]
