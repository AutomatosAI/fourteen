# Fourteen's copy of wger's catalogue (PRD-005 US-501): wger's own image, unchanged, with a small
# web server in front that serves the pictures and videos (wger serves them itself only in debug
# mode). Both images are pinned by digest; a new version is a change to this file.
FROM docker.io/library/caddy:2.11.2-alpine@sha256:834468128c7696cec0ceea6172f7d692daf645ae51983ca76e39da54a97c570d AS caddy

FROM docker.io/wger/server:2.7.0@sha256:1c5789b93bfe5eed0b7287255782d9177027b255de2b22b59f511a693a48db04

# Root, so the service's volume (mounted owned by root) can be written. wger's packages are
# installed in the wger user's own site, which PYTHONUSERBASE points Python at.
USER root
ENV HOME=/home/wger \
    PYTHONUSERBASE=/home/wger/.local \
    WGER_PORT=8000

COPY --from=caddy /usr/bin/caddy /usr/local/bin/caddy
COPY Caddyfile accounts.py start.sh keeper.sh /catalogue/
RUN chmod 0755 /catalogue/start.sh /catalogue/keeper.sh

CMD ["/catalogue/start.sh"]
