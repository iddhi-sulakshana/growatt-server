# syntax=docker/dockerfile:1
# The whole shop server (Mosquitto, patched GroBro, backend, nginx + dashboard) as one arm64
# root filesystem for a rooted Android phone. The phone has no Docker: deploy.sh exports this
# image as a tarball and growatt.sh runs it there in a chroot under runit.
# Build context: the repository root.

FROM oven/bun:1.4.0 AS web
WORKDIR /src
COPY frontend/package.json frontend/bun.lock ./
RUN bun install --frozen-lockfile
COPY frontend/ ./
# Same origin as the API: nginx proxies /api/ to the backend.
ENV VITE_API_URL=/api/v1
RUN bun run build

FROM oven/bun:1.4.0-alpine AS backend
WORKDIR /app
COPY backend/package.json backend/bun.lock ./
RUN bun install --frozen-lockfile --production
COPY backend/ ./

# GroBro's image is Alpine, so everything else is added to it.
FROM ghcr.io/robertzaage/grobro:v2.7.5
RUN apk add --no-cache patch mosquitto mosquitto-clients nginx runit openssl libstdc++ ca-certificates
COPY deploy/grobro/cloud-data-interval.patch /tmp/
RUN cd /app && patch -p1 --forward < /tmp/cloud-data-interval.patch && rm /tmp/cloud-data-interval.patch
# deploy.sh runs these on the phone before it switches to a new version.
COPY deploy/grobro/tests /opt/grobro-tests

COPY --from=backend /usr/local/bin/bun /usr/local/bin/bun
COPY --from=backend /app /opt/backend
COPY --from=web /src/dist /usr/share/nginx/html

# Android's kernel only lets members of group 3003 (AID_INET) open sockets, so every
# non-root service user has to be in it. 1884 is unused on Android; 1000 would be "system".
RUN addgroup -g 3003 aid_inet \
    && addgroup -g 1884 growatt && adduser -D -H -u 1884 -G growatt growatt \
    && for u in growatt mosquitto nginx; do addgroup "$u" aid_inet; done \
    && mkdir -p /srv/growatt /opt/backend/logs && chown growatt:growatt /opt/backend/logs

# The same nginx config as the Docker deployment, with the backend on localhost.
COPY frontend/nginx.conf /tmp/nginx.conf
RUN sed -e '/^ *resolver /d' -e 's#http://backend:3000#http://127.0.0.1:3000#' /tmp/nginx.conf \
      > /etc/nginx/http.d/default.conf && rm /tmp/nginx.conf \
    && ! grep -n 'backend:3000\|resolver' /etc/nginx/http.d/default.conf

COPY deploy/phone/bin/ /usr/local/bin/
COPY deploy/phone/services/ /etc/service/
# Every service logs through svlogd to the state folder, which survives upgrades.
RUN chmod +x /usr/local/bin/* \
    && for s in /etc/service/*; do \
         mkdir -p "$s/log" \
         && printf '#!/bin/sh\nd=/srv/growatt/log/%s\nmkdir -p "$d"\nprintf "s1000000\\nn5\\n" > "$d/config"\nexec svlogd -tt "$d"\n' "${s##*/}" > "$s/log/run" \
         && chmod +x "$s/run" "$s/log/run"; \
       done
