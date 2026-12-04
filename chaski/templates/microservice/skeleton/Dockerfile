FROM node:24.22.0-alpine AS build
WORKDIR /service
RUN corepack enable && corepack prepare yarn@4.13.0 --activate
COPY package.json yarn.lock .yarnrc.yml ./
RUN yarn install --immutable
COPY tsconfig.json ./
COPY src ./src
RUN yarn build && yarn workspaces focus --production

FROM node:24.22.0-alpine
# microservice-v2: runtime hardening. Patched base packages (minimum fixed versions,
# the build fails if they are unavailable) and no package managers at runtime:
# npm/corepack/yarn are not needed to run the service and carried HIGH CVEs.
RUN apk add --no-cache --upgrade 'musl>=1.2.6-r3' 'musl-utils>=1.2.6-r3' 'zlib>=1.3.2-r1' \
    'busybox>=1.37.0-r32' 'busybox-binsh>=1.37.0-r32' 'ssl_client>=1.37.0-r32' \
    'libcrypto3>=3.5.10-r0' 'libssl3>=3.5.10-r0' \
 && rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx \
    /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
ENV NODE_ENV=production PORT=8080
WORKDIR /service
COPY --from=build --chown=node:node /service/package.json ./
COPY --from=build --chown=node:node /service/node_modules ./node_modules
COPY --from=build --chown=node:node /service/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "dist/server.js"]
