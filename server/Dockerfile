# Fourteen's server. The build context is this folder:
#   docker build -t fourteen-server server/
# On Railway: the service's root directory set to server/. What the build may read is limited by
# server/.dockerignore. Comments stay plain ASCII.
# Stage one compiles the TypeScript. Stage two holds only what runs: production dependencies,
# dist/, migrations/, site/ (the public website) and assets/ (the recipe pictures). node-pg-migrate is a production
# dependency because migrations run on every boot (src/migrate.ts); moving it to devDependencies would break every boot.

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY migrations ./migrations
COPY site ./site
COPY assets ./assets
USER node
ENV PORT=8080
EXPOSE 8080
# node itself is PID 1 and handles SIGTERM (src/main.ts), so a stop is not held up.
CMD ["node", "dist/main.js"]
