FROM node:22-alpine

WORKDIR /app/frontend

# Copy dependency definitions
COPY package.json package-lock.json ./

# Install dependencies cleanly
RUN npm ci

# Copy application source
COPY . .

ENV HOST=0.0.0.0
ENV PORT=5173

EXPOSE 5173

HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=3 \
    CMD wget -q --spider http://127.0.0.1:5173/ || exit 1

CMD ["npm", "run", "dev"]
