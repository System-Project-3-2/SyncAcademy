# SPDX-License-Identifier: MIT
FROM node:24.24.0-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
# nginx passes /api on to the backend, so the website and API share one address
ENV REACT_APP_LOCAL_API_BASE_URL=/api \
    REACT_APP_REMOTE_API_BASE_URL=/api \
    GENERATE_SOURCEMAP=false
RUN npm run build

FROM nginx:1.30.9-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build /usr/share/nginx/html
EXPOSE 80

HEALTHCHECK --interval=10s --timeout=5s --start-period=5s --retries=6 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
