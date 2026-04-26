# ─── Production image (built + installed locally) ───
FROM node:20-alpine

WORKDIR /app

# Copy locally installed node_modules
COPY node_modules ./node_modules

# Copy pre-built TypeScript output
COPY dist ./dist

# Copy package.json (needed for require() resolution)
COPY package.json ./

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:${PORT:-3000}/health || exit 1

CMD ["sh", "-c", "node dist/main.js"]
