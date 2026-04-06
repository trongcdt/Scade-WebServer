# Stage 1: Build
FROM node:20-slim AS builder

WORKDIR /app

# Install system dependencies for node-snap7 (native C++ build)
RUN apt-get update && \
    apt-get install -y python3 make g++ && \
    rm -rf /var/lib/apt/lists/*

COPY package*.json ./
COPY apps/gateway/package*.json ./apps/gateway/
COPY packages/shared-types/package*.json ./packages/shared-types/

# Use npm ci for clean build
RUN npm ci

COPY . .

RUN npm run build --filter=@scada/gateway

# Stage 2: Production
FROM node:20-slim AS runner

WORKDIR /app

# Final system dependencies for the runtime
RUN apt-get update && \
    apt-get install -y --no-install-recommends ca-certificates && \
    rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/apps/gateway/dist ./apps/gateway/dist
COPY --from=builder /app/apps/gateway/package*.json ./apps/gateway/
COPY --from=builder /app/packages/shared-types ./packages/shared-types
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

CMD ["npm", "start", "--filter=@scada/gateway"]
