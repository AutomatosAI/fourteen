#!/usr/bin/env bash
# CI only (.github/workflows/server.yml, job "server · image boots"). Never run it on a laptop:
# it starts containers on the host network and expects the job's Postgres service.
#
# Boots the built image against that Postgres and holds, each as a numbered step:
#   1. the first boot applies every migration; /healthz and /readyz answer 200, and /healthz says
#      commit null (CI sets no RAILWAY_GIT_COMMIT_SHA);
#   2. GET /v1/me with no token, a malformed header, and a token with a JWT's shape that is not a
#      JWT: each 401 unauthorized in the envelope with a request id, and none of them asks Clerk;
#   3. an unknown path is 404 in the envelope; the website's page and files are in the image; the invite page GET /j/{code} answers 200 with no
#      sign-in, its Content-Security-Policy, no cookie and no script;
#   4. on the real Postgres: the live chat's own connection LISTENs (a live.listening line), and
#      the erase command (docs/release/delete-requests.md) runs in the image and answers "none"
#      for an account the database does not hold, and refuses a start without --yes; and the usage
#      command (README.md, "The weekly counts") reads the totals there and says none is counted;
#   5. SIGTERM stops the server with exit code 0 within a few seconds (the live chat's connection
#      included), and nothing called Automatos at start (no automatos.* line);
#   6. a second boot applies no migration;
#   7. a missing required setting, or a wrongly shaped one, stops the boot, names the setting and
#      never prints its value (Automatos's address, key and retention and the invite link's base
#      are required; CHAT_TURNS_PER_DAY when set must be 1 to 10000; EXPO_PUSH_URL and
#      REPORTS_WEBHOOK_URL when set must be https; REPORTS_PER_HOUR and REPORT_RETENTION_DAYS when
#      set must be whole numbers from 1);
#   8. the three agents' ids are required: one without the other two stops the boot and names the
#      missing ones;
#   9. the saved logs hold no token, no key-shaped value and no database password.
# A well-formed token would make the server fetch Clerk's signing keys with the secret key, and CI
# has no real one: that case is the unit tests'. Automatos's address is a .invalid host and only a
# signed-in person's routes and the jobs (which find no group, push, report or delete-all in an
# empty database) call it or Expo, which no step reaches; no step reaches Clerk; so nothing leaves
# the runner. A setting given twice to docker run takes the last value, which is how one is emptied
# or made wrong below.
set -euo pipefail

IMAGE="${1:-fourteen-server:ci}"
NAME="fourteen-smoke"
BASE="http://127.0.0.1:8080"
OUT="${RUNNER_TEMP:-/tmp}/fourteen-smoke"
MIGRATIONS=$(find "$(dirname "$0")/../migrations" -name '*.sql' | wc -l | tr -d ' ')
DB_PASSWORD="${SMOKE_DB_PASSWORD:-fourteen-ci-only}"
# Key-shaped values made at run time, so none is ever written in a file.
SERVER_KEY="ak_srv_$(printf 'c%.0s' $(seq 1 64))"
CLERK_KEY="sk_test_$(printf 'c%.0s' $(seq 1 40))"
WEBHOOK_SECRET="whsec_$(printf 'Y2k%.0s' $(seq 1 12))"
NOT_A_JWT="eyJub3QiOiJqc29uIn0.bm90LWpzb24.c2ln"
WRONG_MARKER="ci-marker-not-a-value"
INVITE_CODE="K7M2QX"
BASE_SETTINGS=(
  -e "DATABASE_URL=postgres://postgres:${DB_PASSWORD}@127.0.0.1:5432/fourteen"
  -e "CLERK_SECRET_KEY=$CLERK_KEY"
  -e "CLERK_WEBHOOK_SECRET=$WEBHOOK_SECRET"
  -e "AUTOMATOS_API_URL=https://automatos.invalid"
  -e "AUTOMATOS_SERVER_KEY=$SERVER_KEY"
  -e "AUTOMATOS_RETENTION_DAYS=365"
  -e "INVITE_LINK_BASE_URL=https://fourteen.invalid"
  -e "PORT=8080"
)
AGENT_SETTINGS=(
  -e "AUTOMATOS_AGENT_AUTO_ID=5b0c9a3e-1f2d-4c6b-9e8a-7d6c5b4a3f21"
  -e "AUTOMATOS_AGENT_TRAINER_ID=6c1d0b4f-2e3a-4d7c-8f9b-8e7d6c5b4a32"
  -e "AUTOMATOS_AGENT_CHEF_ID=7d2e1c5a-3f4b-4e8d-9a0c-9f8e7d6c5b43"
)
mkdir -p "$OUT"

fail() {
  echo "::error::$1"
  docker logs "$NAME" 2>&1 | tail -50 || true
  exit 1
}

boot() {
  docker run -d --network host --name "$NAME" "${BASE_SETTINGS[@]}" "${AGENT_SETTINGS[@]}" "$IMAGE" >/dev/null
  for _ in $(seq 1 60); do
    if curl -fsS "$BASE/healthz" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  fail "the server did not answer /healthz within 60 s"
}

stop() {
  local started=$SECONDS code
  docker stop -t 15 "$NAME" >/dev/null
  code=$(docker inspect -f '{{.State.ExitCode}}' "$NAME")
  [ "$code" = "0" ] || fail "the server exited $code on SIGTERM, not 0"
  [ $((SECONDS - started)) -lt 12 ] || fail "the server took $((SECONDS - started)) s to stop"
  docker logs "$NAME" >"$OUT/boot-$1.log" 2>&1
  docker rm "$NAME" >/dev/null
}

# call METHOD PATH [AUTHORIZATION]: prints the status; the body is left in $OUT/body.
call() {
  local args=(-s -o "$OUT/body" -w '%{http_code}' -X "$1" "$BASE$2")
  if [ -n "${3:-}" ]; then args+=(-H "Authorization: $3"); fi
  curl "${args[@]}"
}

expect_envelope() {
  local want_status="$1" want_code="$2" got="$3" what="$4" code request_id
  [ "$got" = "$want_status" ] || fail "$what: wanted $want_status, got $got"
  code=$(jq -r '.error.code' "$OUT/body")
  request_id=$(jq -r '.error.requestId' "$OUT/body")
  [ "$code" = "$want_code" ] || fail "$what: wanted code $want_code, got $code"
  case "$request_id" in
    '' | null | unknown) fail "$what: the envelope has no request id" ;;
  esac
}

# refused_start NAME_IN_LOG VALUE_THAT_MUST_NOT_SHOW SETTING...: the boot must stop, naming it.
# What it printed is left in LAST_OUT.
LAST_OUT=""
refused_start() {
  local named="$1" hidden="$2" status
  shift 2
  set +e
  LAST_OUT=$(docker run --rm --network host "$@" "$IMAGE" 2>&1)
  status=$?
  set -e
  printf '%s\n' "$LAST_OUT" >>"$OUT/refused-starts.log"
  [ "$status" != "0" ] || fail "the server started when it should not have ($named)"
  grep -qF -- "$named" <<<"$LAST_OUT" || fail "the refused start did not say: $named"
  if [ -n "$hidden" ] && grep -qF -- "$hidden" <<<"$LAST_OUT"; then
    fail "a refused start printed a setting's value ($named)"
  fi
}

echo "1. first boot: every migration applied, /healthz and /readyz answer 200"
boot
[ "$(call GET /healthz)" = "200" ] || fail "/healthz did not answer 200"
[ "$(jq -r .commit "$OUT/body")" = "null" ] || fail "/healthz named a commit with no RAILWAY_GIT_COMMIT_SHA"
[ "$(call GET /readyz)" = "200" ] || fail "/readyz did not answer 200"
[ "$(jq -r .status "$OUT/body")" = "ready" ] || fail "/readyz did not say ready"

echo "2. GET /v1/me refuses, with 401 in the envelope, before anything asks Clerk"
expect_envelope 401 unauthorized "$(call GET /v1/me)" "no token"
expect_envelope 401 unauthorized "$(call GET /v1/me 'Bearer not-a-token')" "a malformed header"
expect_envelope 401 unauthorized "$(call GET /v1/me "Bearer $NOT_A_JWT")" "a token that is not a JWT"

echo "3. an unknown path is 404 in the envelope; the website, the invite page and the two legal pages answer with their policy"
expect_envelope 404 not_found "$(call GET /no-such-path)" "an unknown path"
for file in "" css/base.css js/main.js img/og.png; do
  [ "$(curl -s -o "$OUT/page" -w '%{http_code}' "$BASE/$file")" = "200" ] || fail "the website's /$file did not answer 200"
done
page_status=$(curl -s -D "$OUT/page-headers" -o "$OUT/page" -w '%{http_code}' "$BASE/j/$INVITE_CODE")
[ "$page_status" = "200" ] || fail "the invite page answered $page_status, not 200"
grep -qi "^content-security-policy: default-src 'none'" "$OUT/page-headers" || fail "the invite page has no strict policy"
if grep -qi '^set-cookie:' "$OUT/page-headers"; then fail "the invite page set a cookie"; fi
if grep -qi '<script' "$OUT/page"; then fail "the invite page has a script"; fi
grep -qF "fourteen://join/$INVITE_CODE" "$OUT/page" || fail "the invite page has no app link"
for legal in privacy terms; do
  legal_status=$(curl -s -D "$OUT/page-headers" -o "$OUT/page" -w '%{http_code}' "$BASE/$legal")
  [ "$legal_status" = "200" ] || fail "/$legal answered $legal_status, not 200"
  grep -qi "^content-security-policy: default-src 'none'" "$OUT/page-headers" || fail "/$legal has no strict policy"
  if grep -qi '^set-cookie:' "$OUT/page-headers"; then fail "/$legal set a cookie"; fi
  if grep -qi '<script' "$OUT/page"; then fail "/$legal has a script"; fi
done

echo "4. the live chat listens; the erase and usage commands answer in the image against the real database"
listening=""
for _ in $(seq 1 10); do
  boot_log=$(docker logs "$NAME" 2>&1)
  if grep -qF '"event":"live.listening"' <<<"$boot_log"; then listening=yes; break; fi
  sleep 1
done
[ -n "$listening" ] || fail "the live chat's connection did not LISTEN within 10 s"
set +e
erase_out=$(docker exec "$NAME" npm run --silent erase -- status user_smoke_nobody 2>&1)
erase_status=$?
set -e
printf '%s\n' "$erase_out" >"$OUT/erase.log"
[ "$erase_status" != "0" ] || fail "erase status for an unknown account exited 0"
grep -qF "erase status: none:" <<<"$erase_out" || fail "erase status did not say none for an unknown account"
set +e
erase_out=$(docker exec "$NAME" npm run --silent erase -- start user_smoke_nobody 2>&1)
erase_status=$?
set -e
printf '%s\n' "$erase_out" >>"$OUT/erase.log"
[ "$erase_status" != "0" ] || fail "erase start without --yes exited 0"
grep -qF "nothing changed: add --yes" <<<"$erase_out" || fail "erase start without --yes did not say it changed nothing"
usage_out=$(docker exec "$NAME" npm run --silent usage 2>&1) || fail "the usage command did not exit 0"
printf '%s\n' "$usage_out" >"$OUT/usage.log"
[ "$usage_out" = "No week has been counted yet." ] || fail "the usage command did not say that no week is counted yet"

echo "5. SIGTERM stops it with exit code 0"
stop first
grep -q "\"event\":\"migrate.done\",\"count\":$MIGRATIONS}" "$OUT/boot-first.log" ||
  fail "the first boot did not apply all $MIGRATIONS migrations"
[ "$(grep -c '"event":"token.refused"' "$OUT/boot-first.log")" = "3" ] || fail "the three refusals were not logged"
reached_clerk=$(grep '"event":"token.refused"' "$OUT/boot-first.log" |
  grep -v -e '"kind":"no-bearer"' -e '"kind":"token-unreadable"' || true)
[ -z "$reached_clerk" ] || fail "a refusal reached Clerk's check"
if grep -q '"event":"clerk.refused"' "$OUT/boot-first.log"; then fail "Clerk was asked"; fi
if grep -q '"event":"automatos\.' "$OUT/boot-first.log"; then fail "Automatos was called"; fi

echo "6. a second boot applies no migration"
boot
stop second
grep -q '"event":"migrate.done","count":0}' "$OUT/boot-second.log" || fail "the second boot applied a migration"

echo "7. a missing or wrongly shaped setting stops the boot, named, never its value"
refused_start "DATABASE_URL is not set" "$DB_PASSWORD" "${BASE_SETTINGS[@]}" "${AGENT_SETTINGS[@]}" -e DATABASE_URL=
refused_start "CLERK_SECRET_KEY is not set" "" "${BASE_SETTINGS[@]}" "${AGENT_SETTINGS[@]}" -e CLERK_SECRET_KEY=
refused_start "CLERK_SECRET_KEY must be" "$WRONG_MARKER" "${BASE_SETTINGS[@]}" "${AGENT_SETTINGS[@]}" -e "CLERK_SECRET_KEY=$WRONG_MARKER"
refused_start "DATABASE_URL must be" "$WRONG_MARKER" "${BASE_SETTINGS[@]}" "${AGENT_SETTINGS[@]}" \
  -e "DATABASE_URL=mysql://user:${WRONG_MARKER}@127.0.0.1/fourteen"
refused_start "AUTOMATOS_SERVER_KEY is not set" "" "${BASE_SETTINGS[@]}" "${AGENT_SETTINGS[@]}" -e AUTOMATOS_SERVER_KEY=
refused_start "AUTOMATOS_SERVER_KEY must be" "$WRONG_MARKER" "${BASE_SETTINGS[@]}" "${AGENT_SETTINGS[@]}" -e "AUTOMATOS_SERVER_KEY=$WRONG_MARKER"
refused_start "AUTOMATOS_API_URL is not set" "" "${BASE_SETTINGS[@]}" "${AGENT_SETTINGS[@]}" -e AUTOMATOS_API_URL=
refused_start "AUTOMATOS_RETENTION_DAYS must be" "" "${BASE_SETTINGS[@]}" "${AGENT_SETTINGS[@]}" -e AUTOMATOS_RETENTION_DAYS=0
refused_start "INVITE_LINK_BASE_URL is not set" "" "${BASE_SETTINGS[@]}" "${AGENT_SETTINGS[@]}" -e INVITE_LINK_BASE_URL=
refused_start "CHAT_TURNS_PER_DAY must be" "" "${BASE_SETTINGS[@]}" "${AGENT_SETTINGS[@]}" -e CHAT_TURNS_PER_DAY=0
refused_start "EXPO_PUSH_URL must be" "$WRONG_MARKER" "${BASE_SETTINGS[@]}" "${AGENT_SETTINGS[@]}" \
  -e "EXPO_PUSH_URL=http://push.invalid/$WRONG_MARKER"
refused_start "REPORTS_WEBHOOK_URL must be" "$WRONG_MARKER" "${BASE_SETTINGS[@]}" "${AGENT_SETTINGS[@]}" \
  -e "REPORTS_WEBHOOK_URL=http://hooks.invalid/$WRONG_MARKER"
refused_start "REPORTS_PER_HOUR must be" "" "${BASE_SETTINGS[@]}" "${AGENT_SETTINGS[@]}" -e REPORTS_PER_HOUR=0
refused_start "REPORT_RETENTION_DAYS must be" "" "${BASE_SETTINGS[@]}" "${AGENT_SETTINGS[@]}" -e REPORT_RETENTION_DAYS=0

echo "8. the three agents' ids are required: one without the other two stops the boot, naming them"
refused_start "AUTOMATOS_AGENT_TRAINER_ID is not set" "" "${BASE_SETTINGS[@]}" \
  -e "AUTOMATOS_AGENT_AUTO_ID=5b0c9a3e-1f2d-4c6b-9e8a-7d6c5b4a3f21"
grep -qF "AUTOMATOS_AGENT_CHEF_ID is not set" <<<"$LAST_OUT" || fail "the refused start did not name AUTOMATOS_AGENT_CHEF_ID"

echo "9. the saved logs hold no token, key or database password"
for secret in "$NOT_A_JWT" "$SERVER_KEY" "$CLERK_KEY" "$WEBHOOK_SECRET" "$DB_PASSWORD" "$WRONG_MARKER"; do
  if grep -qF -- "$secret" "$OUT"/*.log; then fail "a token, key or password reached the logs"; fi
done
if grep -qE 'sk_(live|test)_[A-Za-z0-9]|ak_srv_[A-Za-z0-9]|whsec_[A-Za-z0-9]' "$OUT"/*.log; then
  fail "a key-shaped value reached the logs"
fi

echo "image smoke: all good"
