#!/bin/bash
# The copy's start (PRD-005 US-501). wger's own start-up steps, in its order, with the accounts
# made safe before anything answers; then wger and the web server in front, and the keeper that
# fills the copy and keeps it in step. If wger or the web server stops, the container stops and
# Railway starts it again. wger's set-site-url is left out: its field holds 50 characters, the
# https address is longer, and the copy sends no mail with links in it.
set -euo pipefail
cd /home/wger/src

# The database may still be starting: wait for it (five minutes at most) before wger's steps.
for _ in $(seq 60); do
  python3 manage.py showmigrations --plan > /dev/null 2>&1 && break
  sleep 5
done

wger bootstrap --no-process-static
python3 manage.py collectstatic --no-input
python3 manage.py migrate --no-input
python3 manage.py shell < /catalogue/accounts.py

# Railway stops the container with TERM: pass it on, so gunicorn and Caddy finish what they are
# doing. A sync cut off here starts again at the keeper's next hour.
trap 'kill -TERM $(jobs -p) 2> /dev/null; wait; exit 0' TERM INT

/catalogue/keeper.sh &
caddy run --config /catalogue/Caddyfile --adapter caddyfile &
gunicorn wger.wsgi:application --preload --bind "127.0.0.1:${WGER_PORT}" &

wait -n
echo "catalogue: wger or the web server stopped" >&2
exit 1
