# Frontend Dockerfile - Multi-stage build for React app
# Stage 1: Build
FROM node:18-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

# Build with placeholder that will be replaced at runtime
ENV VITE_API_BASE_URL=__API_BASE_URL__
RUN npm run build

# Stage 2: Serve with nginx
FROM nginx:alpine

# Install envsubst for runtime config
RUN apk add --no-cache gettext

COPY --from=builder /app/dist /usr/share/nginx/html

# Create nginx config with API proxy
COPY nginx.conf /etc/nginx/templates/default.conf.template

# Create entrypoint script that substitutes environment variables
RUN echo '#!/bin/sh' > /docker-entrypoint.sh && \
    echo 'envsubst "\$API_HOST" < /etc/nginx/templates/default.conf.template > /etc/nginx/conf.d/default.conf' >> /docker-entrypoint.sh && \
    echo 'echo "window.ENV = { API_HOST: \"$API_HOST\" };" > /usr/share/nginx/html/env-config.js' >> /docker-entrypoint.sh && \
    echo 'exec nginx -g "daemon off;"' >> /docker-entrypoint.sh && \
    chmod +x /docker-entrypoint.sh

EXPOSE 80

ENTRYPOINT ["/docker-entrypoint.sh"]
