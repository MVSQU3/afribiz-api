# ---- Build ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- Runtime ----
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
# ts-node + sources nécessaires pour la CLI de migration (typeorm-ts-node-commonjs)
COPY --from=build /app/src ./src
COPY --from=build /app/tsconfig.json ./
COPY --from=build /app/node_modules/.bin ./node_modules/.bin
COPY --from=build /app/node_modules/ts-node ./node_modules/ts-node
COPY --from=build /app/node_modules/typescript ./node_modules/typescript
COPY --from=build /app/node_modules/@cspotcode ./node_modules/@cspotcode
COPY --from=build /app/node_modules/arg ./node_modules/arg
COPY --from=build /app/node_modules/diff ./node_modules/diff
COPY --from=build /app/node_modules/make-error ./node_modules/make-error
COPY --from=build /app/node_modules/v8-compile-cache-lib ./node_modules/v8-compile-cache-lib
COPY --from=build /app/node_modules/yn ./node_modules/yn
COPY --from=build /app/node_modules/acorn ./node_modules/acorn
COPY --from=build /app/node_modules/acorn-walk ./node_modules/acorn-walk
COPY --from=build /app/node_modules/@tsconfig ./node_modules/@tsconfig

EXPOSE 3000
# Migrations puis démarrage
CMD ["sh", "-c", "npx typeorm-ts-node-commonjs migration:run -d src/data-source.ts && node dist/main.js"]
