# The image every process runs from: the subscriber, the publisher, each worker
# and the seed are the same build started with a different entry point, so a
# deployment cannot end up running two versions of the code at once.

FROM node:24-alpine AS base
WORKDIR /app

# Prisma needs both: openssl to talk to the database, libc6-compat because its
# query engine is built against glibc.
RUN apk add --no-cache libc6-compat openssl

FROM base AS dependencies

COPY package*.json ./

RUN npm ci

FROM dependencies AS build

COPY tsconfig.json nest-cli.json prisma.config.ts ./
COPY src ./src

# Generates the client and compiles. The client is generated inside node_modules,
# which is why the final image takes node_modules from here and not from the
# stage that installed it.
RUN npm run build

FROM base AS final

ENV NODE_ENV=production

COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./package.json

# The schema and its migrations travel with the image, in the place the Prisma
# config names, so that `prisma migrate deploy` in a container behaves exactly
# as it does on a workstation and a deployment applies the migrations the code
# was built against. The two source files are what that config reads.
COPY --from=build --chown=node:node /app/prisma.config.ts ./prisma.config.ts
COPY --from=build --chown=node:node /app/src/database/prisma ./src/database/prisma
COPY --from=build --chown=node:node /app/src/shared/utils/database-url.utils.ts ./src/shared/utils/database-url.utils.ts

# Anything the CLI writes goes somewhere the unprivileged user can write.
ENV npm_config_cache=/tmp/.npm
USER node

# The subscriber is the default only because a container has to start
# something. Every process is this same image with a different entry point, and
# a deployment names the one it wants.
CMD ["node", "dist/main.subscriber.js"]
