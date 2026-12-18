#!/bin/bash
# Fills the copy from wger.de and keeps it in step (PRD-005 US-501), with wger's own commands:
#   - exercises, their pictures and videos, then the exercise answers warmed: when last done a
#     week ago or more (or never);
#   - foods from wger's published dump (one file): inserted the first time, updated when last
#     done thirty days ago or more.
# When each was last done is kept on the volume, so a restart or a deploy does not start again.
# A run that fails is logged and tried again an hour later; the copy keeps serving what it has.
set -uo pipefail
cd /home/wger/src

STATE=/home/wger/media/.catalogue
WEEK=604800
MONTH=2592000
mkdir -p "$STATE"

until wget -q -O /dev/null "http://127.0.0.1:${WGER_PORT}/api/v2/version/"; do sleep 10; done

due() {
  local last
  [ -f "$STATE/$1" ] || return 0
  last=$(cat "$STATE/$1")
  [ $(( $(date +%s) - last )) -ge "$2" ]
}

run() {
  local name=$1
  shift
  echo "catalogue: $name started"
  if "$@"; then
    date +%s > "$STATE/$name"
    echo "catalogue: $name done"
  else
    echo "catalogue: $name failed, tried again in an hour" >&2
  fi
}

exercises() {
  python3 manage.py sync-exercises &&
    python3 manage.py download-exercise-images &&
    python3 manage.py download-exercise-videos &&
    python3 manage.py warmup-exercise-api-cache --force
}

foods() {
  local mode=update
  [ -f "$STATE/foods" ] || mode=insert
  python3 manage.py sync-ingredients-bulk --set-mode "$mode"
}

while true; do
  if due exercises "$WEEK"; then run exercises exercises; fi
  if due foods "$MONTH"; then run foods foods; fi
  sleep 3600
done
