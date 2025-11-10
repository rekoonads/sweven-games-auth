FROM node:18-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Production stage
FROM node:18-alpine AS production

WORKDIR /app

RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001

COPY package*.json ./
RUN npm ci --only=production && npm cache clean --force

RUN chown -R nodejs:nodejs /app

COPY --chown=nodejs:nodejs --from=builder /app/dist ./dist

ENV NODE_ENV=production

USER nodejs

EXPOSE 3000

CMD ["node", "dist/src/main"]