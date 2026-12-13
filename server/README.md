# Fourteen's server

Fourteen's own server. The phone app talks to it and to nothing else. It signs people in by
checking session tokens from Fourteen's own Clerk application, keeps Fourteen's records in
Postgres, and will be the only thing that calls the Automatos API, with the one server key held
in its settings. It follows the product-server pattern in Automatos Go's `docs/product-apps.md`
(rules 2, 3, 4 and 9).

This is Wave 0: the server's shape, its package, its lockfile and its CI job. It signs a person in
and gives them an id. Groups, check-ins, scores, invites, push and the AI turns come in later
stories.

Node 22, TypeScript (ES modules), Express 5, Postgres through `pg`, `node-pg-migrate`, `zod` and
`@clerk/backend`, each pinned to an exact version in `package.json`. The server is on zod 4
(4.6.7). Built, not deployed.

## Routes today

| Route | Sign-in | Answer |
| --- | --- | --- |
| `GET /healthz` | none | 200 `{status: "ok"}` while the process is up. Touches nothing else |
| `GET /readyz` | none | 200 `{status: "ready"}` when the database answers; 503 `not_ready` when it does not |
| `GET /v1/me` | `Authorization: Bearer <Clerk session token>` | 200 `{id}`: the person's product id, made on their first call |

Anything else is 404 `not_found`.

**The person's id** is `fourteen:` and 18 random bytes as base64url (24 characters), made by the
server (`src/people/ids.ts`). It is never reused, holds no name, email or device identifier, and
uses only characters Automatos accepts (letters, digits, `. _ : @ -`, at most 128). It is the only
id Automatos will know a person by; their Clerk user id stays in this server. When two first
calls race, the insert names the unique Clerk user id with `ON CONFLICT DO NOTHING` and the loser
reads back the winner's row, so there is only ever one row per Clerk user.

**Every failure** answers in one envelope:

```json
{ "error": { "code": "limit_reached", "message": "Too many tries. Wait a minute, then try again.", "requestId": "…" } }
```

| `code` | Status | When |
| --- | --- | --- |
| `invalid_request` | 400 | The body is not JSON, is over 16 KB, or cannot be read. The message never repeats it |
| `unauthorized` | 401 | No bearer token, a malformed one, one with a bad `kid`, one Clerk does not accept (wrong signature, expired, another authorized party), or one that is not an active session's. Sent with `WWW-Authenticate: Bearer` |
| `limit_reached` | 429 | Over the per-person limit, the per-address limit, or the limit on refused sign-ins (below). Sent with `Retry-After` in seconds |
| `not_found` | 404 | No such route |
| `not_ready` | 503 | `/readyz` cannot reach the database |
| `server_error` | 502 | Clerk could not be asked (or failed in the last 5 seconds), or the unknown-key-id limit is reached (below). Never a 401 or a 429, so an outage never signs anyone out |
| `server_error` | 500 | Anything else. No stack and no internal detail |

Every answer carries `X-Request-Id`, a random UUID the server makes (it never takes the caller's),
and the same id is in the envelope and in every log line about the request.

## Signing in

The app sends the session token Clerk gave it. The server checks it with `@clerk/backend`'s
`verifyToken(token, { secretKey, authorizedParties })` (`src/clerk/backend.ts`): the library
fetches the application's signing keys from Clerk with `CLERK_SECRET_KEY`, caches them, and checks
the signature, the times and, when `CLERK_AUTHORIZED_PARTIES` is set, the token's `azp`. A token
whose `azp` is not in the list is refused; in `@clerk/backend` 1.34.0 a token with no `azp` passes
(pinned by `src/clerk/__tests__/backend.test.ts`). The Clerk user is the token's `sub`.

Only a session token signs in: after the library accepts a token, the server also requires a
non-empty `sid` claim and an `sts` claim that is not `pending` (a session waiting on a step Clerk
asks for). Otherwise the answer is 401 (`src/clerk/token-shape.ts`).

Before the library sees a token, the server reads its `kid` (the signing key's id) and refuses it
with 401, asking nothing, when it is missing, empty, not a string, longer than 128 characters, or
the name of a property every JavaScript object has (`constructor`, `toString`, `__proto__` and the
rest, tested with `in Object.prototype`). In `@clerk/backend` 1.34.0 the key cache is a plain
object, so such a name would count as a cached key with no fetch.

A token naming a key id the library has not cached makes it fetch Clerk's keys again, so forged
tokens with made-up key ids could make the server call Clerk on every request
(`src/clerk/key-ids.ts`):

- A key id is known only once a token with it has fully verified, signature included. An expired
  or refused token never makes its key id known. Up to 8 are kept; when full, the oldest goes. Only
  this application's real keys can get in, so a flood cannot push a real one out.
- A known key id goes to the check freely, from any address.
- An unknown one spends a unit: at most 3 a minute from one address, and 30 a minute from all
  addresses together. Past either, the answer is 502 without asking Clerk, never a 401: a key
  Clerk rotates during a flood must not sign everyone out.
- A token whose unknown key id is already being checked waits for that check, spending nothing,
  then goes on: free if that token verified, its own unit if not. So a phone's first few calls at
  once after a deploy spend one unit between them.

When Clerk's keys cannot be loaded (Clerk down or slow), the check answers 502 and, for the next
5 seconds (`PAUSE_AFTER_FAULT_MS`, `src/clerk/pause.ts`), answers 502 at once without calling the
library, then tries again. The key-id limit's own 502 does not start the pause.

## Limits

- **Per person**, on every signed-in route: a burst of 30 requests, one coming back every 2
  seconds, kept per Clerk user (`src/http/person-limit.ts`). Every person will share one Automatos
  server key and one Clerk secret key, so one person's loop must not spend everyone's.
- **Per address**, on the open routes (`/healthz`, `/readyz`): 60 requests a minute from one
  address (`src/http/address-limit.ts`).
- **Refused sign-ins per address**, in front of every `/v1` route (`src/http/refusal-limit.ts`):
  an address with 30 answers of 401 in a minute is answered 429 `limit_reached` ("Too many sign-in
  attempts from this network…") until the minute ends, unless the request's own token verifies.
  So a signed-in person is never held back by refusals counted against their address (a shared
  wifi, or a forged `X-Real-IP`): the limit slows the refused and locks nobody out. Only 401s
  count, once answered; a 200, a 404 or a 429 counts nothing. Its log line holds the event and the
  request id, never the address.

  With the address full, the token is checked once, by the limit; a good one goes on with its
  Clerk user known, so the sign-in check does not run again. Both checks share the unknown-key-id
  limit above, and a request spends at most one unit of it. A token naming a key id that has
  verified before (every real person's, between Clerk's key rotations) is checked against the
  cached keys and spends nothing, so a flood of forged tokens cannot use the limit up for real
  people. Once a caller's or everyone's units are spent, a token with an unknown key id is answered
  502 without asking Clerk, never 401 or 429. A token refused for its `kid` before the library sees
  it is a 401 and counts as a refusal.

  A genuine token that has just expired also passes a full address and gets its normal 401
  `unauthorized`, which still counts as a refusal. The app answers a 401 by asking Clerk for a
  fresh token once and sending the call again; a 429 would not do that, so without this a real
  person would see an error for up to a minute during a flood. "Just expired" means: the token
  was refused as expired, and checking it again with `verifyToken`'s clock-skew allowance widened
  to one hour (`EXPIRED_GRACE_MS`, `src/clerk/backend.ts`) passes, signature included. The second
  check is needed because `@clerk/backend` 1.34.0 checks the expiry before the signature, so the
  first refusal says nothing about who signed the token; a forged token that only claims to be
  expired fails the second check and is held back with 429. This never signs anyone in. The second
  check runs only on the first check's own expired refusal (it takes that refusal as its argument,
  once), and the first check has already loaded the token's key, so it spends no key-id unit and
  asks Clerk nothing. Neither check makes the key id known: only a token that fully verifies does.

Every address is counted as an IPv4 address or an IPv6 address's /64. `X-Real-IP` is trusted only
when Railway's own variables are present (behind Railway's edge, which sets it); elsewhere the
address is the socket's. Inside Railway, another service in the same project that can reach this
one directly could set `X-Real-IP` to anything, so keep this service reachable only through the
edge, and check it on the first deploy (below). Every limit, and the pause, is kept in memory, one
table per replica, with a bounded size (10,000 entries for each per-address table; when full, the
entry counted least recently is forgotten; `src/windows.ts`). The route limits' numbers are in
`src/deps.ts`; the key-id limit's in `src/clerk/key-ids.ts`.

## Settings

Each is read once at start and checked with zod (`src/settings.ts`). A missing, empty or wrong
setting stops the server with a line naming it and what is wrong, never its value. The names
follow `docs/product-apps.md`. `env.example` lists the setting names with no values; the values
go in the host's settings.

| Setting | Needed | Holds |
| --- | --- | --- |
| `DATABASE_URL` | yes | The Postgres address (`postgres://…`) |
| `CLERK_SECRET_KEY` | yes | The secret key of Fourteen's own Clerk application (`sk_live_…`, or `sk_test_…` for a development instance). Checks every session token |
| `PORT` | no | The port to listen on. Default 8080 |
| `CLERK_AUTHORIZED_PARTIES` | no | Comma-separated origins a token's `azp` may name, at most 20. Not set: no `azp` check |
| `CLERK_WEBHOOK_SECRET` | no, for now | The signing secret of the Clerk webhook endpoint (`whsec_…`). Checked when set; used once the `user.deleted` webhook arrives |
| `AUTOMATOS_API_URL` | no, for now | The Automatos API's https address |
| `AUTOMATOS_SERVER_KEY` | no, for now | The product's server key (`ak_srv_…`). In the host's settings only: never in a file, a build setting or a log |
| `AUTOMATOS_AGENT_AUTO_ID` | no, for now | The public id (UUID, as Studio shows it) of the Auto agent |
| `AUTOMATOS_AGENT_TRAINER_ID` | no, for now | The public id of the trainer agent |
| `AUTOMATOS_AGENT_CHEF_ID` | no, for now | The public id of the chef agent |

**Why the Automatos settings are optional now.** Nothing in this wave calls Automatos, so
requiring them would mean minting a server key and making three agents before anything uses
them. They are still parsed and typed when set, and they are all or nothing: setting one without
the other four stops the server, naming the missing ones. The first story that calls Automatos
makes the group required. `CLERK_WEBHOOK_SECRET` is optional for the same reason, until the
webhook's story.

## Logs

One JSON line per event on stdout (`src/logger.ts`): ids, counts, status codes and timings only.
A request line holds the request id, the method, the route's pattern (never the address as sent,
never a query), the status and the time taken. Never a token, a header value, a body, an email or
a setting's value; a Clerk user id is never logged. A string field that is not a short id is
written as `?`, so even a mistaken caller cannot put words in a line. Errors are logged by their
class and, for Postgres, their SQLSTATE: never a message or a stack.

## Migrations

`migrations/*.sql`, applied by `node-pg-migrate` on every boot before the server listens
(`src/migrate.ts`), with an advisory lock so two replicas booting together wait for each other.
`npm run migrate` (after `npm run build`) applies them once and exits, reading `DATABASE_URL`
only. Today there is one table, `people`: `id` (the product id), `clerk_user_id` (unique) and
`created_at`.

## Checks

Run from `server/`:

| Command | What it does |
| --- | --- |
| `npm ci --ignore-scripts` | Installs from the committed `package-lock.json` |
| `npm run typecheck` | `tsc --noEmit` over the source and the tests |
| `npm run lint` | `eslint .`: no `console`, no `fetch` (until a story adds the one Automatos module), `@clerk/backend` only in `src/clerk/`, files warn over 400 lines and fail over 800, functions 50 lines, depth 4, complexity 10, type-aware rules |
| `npm test` / `npm run test:coverage` | vitest. The database is PGlite, a Postgres inside the test process, built from the migration files' own SQL. Clerk is the real adapter around a fake `verifyToken` (`src/clerk/__tests__/support/fake-verifier.ts`); the adapter is also tested with `@clerk/backend`'s own `verifyToken` on tokens signed in the test, with Clerk's keys answered by a stubbed `fetch`. No socket, no server, no network. Coverage gate 80/80/80, branches 70 |
| `npm run build` | `tsc -p tsconfig.build.json` into `dist/` |
| `npm start` | `node dist/main.js` (needs the settings and a database) |

CI (`.github/workflows/server.yml`, on every change under `server/`) runs two jobs:

- **`server · typecheck · lint · test`**: the steps above. The tests need no Postgres service.
- **`server · image boots`**: builds the image and runs `scripts/smoke-image.sh` against a
  Postgres 16 service. The script holds: the first boot applies every migration and `/healthz` and
  `/readyz` answer 200; `GET /v1/me` with no token, a malformed header, and a token with a JWT's
  shape that is not a JWT each answers 401 `unauthorized` in the envelope without asking Clerk; an
  unknown path is 404; SIGTERM stops the server with exit code 0; a second boot applies nothing; a
  missing or wrongly shaped setting stops the boot, named, never printed; one Automatos setting
  without the other four stops the boot, naming them; and the logs hold no token, key or database
  password. It is CI only: never run it on a laptop. A signed-in person's routes need a real Clerk
  session token, which CI does not have; the tests cover them.

`Dockerfile` builds the image with `server/` as the build context (`docker build -t fourteen-server
server/`; on Railway, the service's root directory set to `server`).

## First deploy on Railway

One check before anyone signs in: from one machine, send `GET /v1/me` with a made-up bearer token
31 times with `X-Real-IP: 198.51.100.1`, then once with `X-Real-IP: 198.51.100.2`. The last answer
must be 429 `limit_reached`, not 401: the refusal limit counted both as one address, so Railway's
edge overwrote the header with the real one. A 401 means the header reached the server as sent,
and every per-address limit can be dodged: stop and fix that before going on.

## Not here yet

Each arrives with its story:

- **Consent**: the wording's version and time stored here, then recorded in Automatos with the
  retention, before a person's first turn.
- **Erase**: deleting a person here, in Automatos and in Clerk.
- **Clerk's `user.deleted` webhook**: deleting a person when their Clerk account goes.
- **Turns**: the calls to Automatos's three agents, and the module that is the only caller of
  Automatos.
- **Groups**, check-ins, scores and invites.
- **Push**.
