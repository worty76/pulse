FROM node:22-alpine AS deps
WORKDIR /srv
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund --maxsockets=4

FROM node:22-alpine AS build
WORKDIR /srv
COPY --from=deps /srv/node_modules ./node_modules
COPY . .
# Next bakes the /api rewrite into the build, so the API address is a build argument.
ARG API_ORIGIN=http://api:8080
ENV API_ORIGIN=$API_ORIGIN NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-alpine
WORKDIR /srv
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S pulse && adduser -S -G pulse pulse
COPY --from=build --chown=pulse:pulse /srv/.next/standalone ./
COPY --from=build --chown=pulse:pulse /srv/.next/static ./.next/static
USER pulse
EXPOSE 3000
CMD ["node", "server.js"]
