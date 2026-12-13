# Fourteen's server

Fourteen's own server. The phone app talks to it and to nothing else. It signs people in by
checking session tokens from Fourteen's own Clerk application, keeps Fourteen's records in
Postgres, and is the only thing that calls the Automatos API, with the one server key held in its
settings. It follows the product-server pattern in Automatos Go's `docs/product-apps.md` (rules 2,
3, 4 and 9).

Wave 1, first slice: a person signs in, agrees to the wording of what leaves the phone (recorded
here and in Automatos), picks the name their group sees, starts a group or joins one with an
invite code. The routes and their shapes are the contract in `docs/api.md` (at the repository's
root); `route-manifest.json` lists them for the app's route check. Rooms, check-ins, dry days,
scores, push, leaving a group and erasing a person come later in the wave.

Node 22, TypeScript (ES modules), Express 5, Postgres through `pg`, `node-pg-migrate`, `zod` and
`@clerk/backend`, each pinned to an exact version in `package.json`. The server is on zod 4
(4.6.7). Built, not deployed.

## Routes today

Every `/v1` route takes `Authorization: Bearer <Clerk session token>`. `docs/api.md` has the
bodies and the answers.

| Route | Consent gate | What it does |
| --- | --- | --- |
| `GET /healthz` | (no sign-in) | 200 `{status: "ok"}` while the process is up. Touches nothing else |
| `GET /readyz` | (no sign-in) | 200 `{status: "ready"}` when the database answers; 503 `not_ready` when it does not |
| `GET /j/{code}` | (no sign-in) | The invite link's page: a static page with the code and a `fourteen://join/{code}` link. Never looks the code up |
| `GET /v1/me` | open | The person (made on their first call): id, display name, consent, group, targets |
| `POST /v1/consent` | open | Records the agreement here, then in Automatos (below) |
| `PUT /v1/me/name` | gated | The name the group sees |
| `POST /v1/groups` | gated | Starts a group: the caller its owner, its season, its first invite |
| `GET /v1/groups/current` | gated | The caller's group as they see it |
| `PATCH /v1/groups/current` | gated | The owner changes the name, the targets or the forfeit |
| `POST /v1/groups/current/invite` | gated | The owner makes a new invite; the open one stops |
| `DELETE /v1/groups/current/invite` | gated | The owner cancels the open invite |
| `GET /v1/invites/{code}` | gated | What "Join" shows: the group's name, the members' names, the forfeit, whether it is full |
| `POST /v1/invites/{code}/join` | gated | Joins the code's group |
| `PUT /v1/me/targets` | gated | The person's sessions a week and whether they do dry days, from this week on |
| `PUT /v1/dry-days/{date}` | gated | The person's dry answer for an open day |
| `POST /v1/check-ins` | gated | A session (20 minutes or more): one a person a day; health takes the place of manual |
| `DELETE /v1/check-ins/{date}` | gated | Takes back the check-in of an open day |
| `GET /v1/today` | gated | Everything the Today place shows |
| `GET /v1/me/days` | gated | The person's own days, from a date to a date |
| `GET /v1/boards` | gated | Every board, the crowns, and the season's end |

Anything else is 404 `not_found`.

**The consent gate** (`src/http/consent-gate.ts`): every gated route answers 403
`consent_required` until the current wording (`CURRENT_CONSENT_VERSION`, `2027-01`, in
`src/consent/store.ts`) is on record here AND Automatos has taken the record. `src/routes/v1.ts` is
the one table of `/v1` routes, each marked gated or open; `src/__tests__/consent-gate.test.ts`
walks `route-manifest.json` and calls every route, and `route-manifest.test.ts` holds the file
equal to the router.

**Consent in Automatos** (`src/automatos/client.ts`, the only module allowed `fetch`): `PUT
{AUTOMATOS_API_URL}/api/memory/end-users/{person id}` with `Authorization: Bearer <server key>`
and `{"consent": true, "retention_days": <AUTOMATOS_RETENTION_DAYS>}`, as core's
`orchestrator/api/end_user_memory.py` serves it (the key needs the `memory:write` scope). Only a
2xx naming the same `end_user_id` counts. Every call has a 10-second limit covering the answer and
its body, never follows a redirect, and throws its failure away unread: a refusal (401, 403, 409
while the person is being erased, 422, 429, 5xx), a timeout, a network failure or an unreadable
answer is 502 `automatos_unavailable` to the app, with the server's own record kept; the same call
finishes it. A call that has succeeded is not made again.

**People and groups.** One group a person; 20 people a group. A join locks the group's row,
counts its members and inserts only below 20, so two joins racing for the last place get one 200
and one 409 `group_full`; the database refuses the same cases on its own (below). Other members are
named by a `memberId` made for the membership: a person's product id is in no answer but their own.
A display name is 1 to 40 letters of any alphabet, digits, space, `.`, `'`, `’` and `-`, with at
most three combining marks in a row. A group's name is 1 to 40 characters of any text but control
characters, line or paragraph breaks and bidirectional overrides, with one character that is not
white space or invisible. Both are trimmed and kept in NFC, and counted in code points
(`src/text/names.ts`). `name-cases.json` holds the cases both rules are tested against, here and in
the app. Every member sees the group's open invite; only the owner makes or cancels one. The join
preview names the current members, never by memberId.

**The season's days.** A day is a date in the group's time zone, open for answers until noon the
next day on the group's clocks (`src/scoring/calendar.ts`, Intl's zone rules, summer time
included). Targets, dry answers and check-ins hang off the membership
(`migrations/1797206400002_fourteen-days.sql`). Targets are kept with the Monday of the week they
were set in, so a change counts from its own week and a final week keeps its score.

**The scoring** (`src/scoring/`) is one pure module: no database, no clock, no network. The routes
(`src/routes/today.ts`) read the group's records and pass them in with the server's clock and the
group's zone. It works out the week score, a person's days in a week and their prorated target,
`outOf`, ranks (1, 1, 3, then by name), the crowns, most improved, the dry streak, the group's two
bars and the season's end. Nothing else in the server computes a score.

**Invite codes** (`src/invites/codes.ts`): six characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`,
each picked with `crypto.randomInt`; taken in any case (ASCII letters only, so a look-alike such as
`ſ` that upper-cases to `S` is no code); never reused; 7 days. A new invite cancels
the open one. Expired, cancelled, replaced and never-existed are one 404 `invite_not_found`, from
one query.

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
| `invalid_request` | 400 | The body is not JSON, is over 16 KB, cannot be read, does not match its route, or has a field the route does not name; or the path has a broken `%`-escape. The message never repeats it |
| `unauthorized` | 401 | No bearer token, a malformed one, one with a bad `kid`, one Clerk does not accept (wrong signature, expired, another authorized party), or one that is not an active session's. Sent with `WWW-Authenticate: Bearer` |
| `consent_required` | 403 | A gated route before the person has agreed to the current wording here and in Automatos |
| `owner_only` | 403 | A group change by a member who is not its owner |
| `no_group` | 404 | A group route for a person in none |
| `invite_not_found` | 404 | A code that never existed, has expired, was cancelled or was replaced |
| `consent_version_stale` | 409 | `POST /v1/consent` with a wording that is not the current one |
| `name_required` | 409 | Starting or joining a group with no display name |
| `already_in_group` | 409 | Starting or joining a group while in one |
| `group_full` | 409 | Joining a group of 20 |
| `session_not_finished` | 409 | A check-in whose `startedAt` plus `minutes` is more than 5 minutes after the server's clock (`CHECK_IN_CLOCK_SKEW_MS`); nothing is kept |
| `not_in_season` | 409 | A day outside the season, or before the person joined the group |
| `not_doing_dry` | 409 | A dry answer from a person not doing dry days that week |
| `day_closed` | 409 | A day not open for answers: after noon the next day (group's zone), or not yet begun |
| `limit_reached` | 429 | Over the per-person limit, the per-address limit, the limit on refused sign-ins, or the wrong-code limit (below). Sent with `Retry-After` in seconds |
| `not_found` | 404 | No such route |
| `not_ready` | 503 | `/readyz` cannot reach the database |
| `automatos_unavailable` | 502 | Automatos did not take the consent record; the server's own is kept |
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
- **Per address**, on the open routes (`/healthz`, `/readyz`, `/j/{code}`): 60 requests a minute
  from one address (`src/http/address-limit.ts`).
- **Wrong invite codes**, on `GET /v1/invites/{code}` and `POST /v1/invites/{code}/join`
  (`src/http/wrong-code-limit.ts`): 10 answers of 404 `invite_not_found` to one person, or 30 to
  one address, in 15 minutes, and every code is answered 429 until the window ends, a good one
  too, so guessing stops. A try is counted when it arrives (tries sent all at once are held back
  too) and taken off the count when its answer is anything but 404, so a good code counts nothing.
  The log line names the side that is full,
  never the code or the address.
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
table per replica, with a bounded size (10,000 entries for each table; when full, the entry counted
least recently is forgotten; `src/windows.ts`). The route limits' numbers are in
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
| `AUTOMATOS_API_URL` | yes | The Automatos API's https address, with no sign-in, query or fragment |
| `AUTOMATOS_SERVER_KEY` | yes | The product's server key (`ak_srv_…`, with the `memory:write` scope). In the host's settings only: never in a file, a build setting or a log |
| `AUTOMATOS_RETENTION_DAYS` | yes | Days Automatos keeps a person's memories, 1 to 3650, sent with each consent record. Must match what the consent wording says |
| `INVITE_LINK_BASE_URL` | yes | The https address invite links start with (a link is `<this>/j/<code>`); this server serves `/j/` |
| `PORT` | no | The port to listen on. Default 8080 |
| `CLERK_AUTHORIZED_PARTIES` | no | Comma-separated origins a token's `azp` may name, at most 20. Not set: no `azp` check |
| `CLERK_WEBHOOK_SECRET` | no, for now | The signing secret of the Clerk webhook endpoint (`whsec_…`). Checked when set; used once the `user.deleted` webhook arrives |
| `AUTOMATOS_AGENT_AUTO_ID` | no, for now | The public id (UUID, as Studio shows it) of the Auto agent |
| `AUTOMATOS_AGENT_TRAINER_ID` | no, for now | The public id of the trainer agent |
| `AUTOMATOS_AGENT_CHEF_ID` | no, for now | The public id of the chef agent |

**Automatos's address, key and retention are required** because every route but two waits on
consent, and consent is recorded in Automatos. Nothing calls Automatos at start: the first call is
a person's `POST /v1/consent`. **The agents' ids** are optional until the chat uses them, and all
three or none: setting one without the other two stops the server, naming the missing ones.
`CLERK_WEBHOOK_SECRET` is optional until the webhook's story.

## Logs

One JSON line per event on stdout (`src/logger.ts`): ids, counts, status codes and timings only.
A request line holds the request id, the method, the route's pattern (never the address as sent,
never a query), the status and the time taken. Never a token, a header value, a body, an email or
a setting's value; a Clerk user id is never logged. A string field that is not a short id is
written as `?`, so even a mistaken caller cannot put words in a line. Errors are logged by their
class and, for Postgres, their SQLSTATE: never a message or a stack.

Display names, group names, forfeits and invite codes are never logged. The events
(`src/logger.ts`): `server.started`, `server.stopping`, `server.fault`, `migrate.done`,
`migrate.failed`, `database.fault`, `request`, `request.failed`, `request.refused`,
`token.refused`, `clerk.refused`, `limit.reached` (with `call`: `person`, `address`, `refusals`,
`wrong-codes-person` or `wrong-codes-address`), `person.created`, `name.set`, `consent.recorded`,
`automatos.failed` (`call: consent`, `kind`: `refused`, `timeout`, `network` or `unreadable`, the
status when there was one, and the time taken: never the key, the address or the answer),
`group.created`, `group.updated`, `group.joined` and `invite.created`, `invite.cancelled` (by the
group's id), `invite.not_found` (the request id only), and `targets.set`, `dry_day.answered`,
`check_in.recorded` (with `kind`: `created`, `replaced` or `kept`) and `check_in.deleted` (by the
person's and the group's ids: never the date, the answer or the session).

## Migrations

`migrations/*.sql`, applied by `node-pg-migrate` on every boot before the server listens
(`src/migrate.ts`), with an advisory lock so two replicas booting together wait for each other.
`npm run migrate` (after `npm run build`) applies them once and exits, reading `DATABASE_URL`
only. A change is a new file, never an edit to one that has been applied. The tables:

| Table | Holds | What the database itself refuses |
| --- | --- | --- |
| `people` | `id` (the product id), `clerk_user_id` (unique), `display_name` (null until set), `created_at` | An id or Clerk user id of the wrong shape; a name of 0 or over 40 characters, with a space at either end or a control character |
| `consents` | One row per person and wording `version`: `agreed_at` (here), `automatos_recorded_at` (null until Automatos took it) | A version not shaped `YYYY-MM`; Automatos's time before the agreement |
| `groups` | `id`, `name`, `time_zone` (IANA), `created_at` | A name as for `display_name`; a zone of the wrong shape |
| `members` | `id` (the `memberId`), `group_id`, `person_id`, `role` (`owner` or `member`), `joined_at`, `left_at` (null: current) | A second current group for a person (`members_one_current_group`); a second owner; a 21st current member (`members_cap` trigger: it locks the group's row and counts) |
| `seasons` | One a group: `starts_on`, `ends_on`, `sessions_target` and `dry_days_target` (null: proposed), `forfeit` | A season under 2 or over 92 days; a target outside 1 to 1840; a forfeit over 120 characters |
| `invites` | `code` (the key: never reused), `group_id`, `created_at`, `expires_at`, `cancelled_at` | A code of the wrong shape; a second invite of a group not cancelled (`invites_one_open`) |
| `member_targets` | One row a member a week: `from_monday`, `sessions_a_week`, `dry`, `set_at` | A `from_monday` that is not a Monday; sessions outside 1 to 7 |
| `dry_days` | One answer a member a day: `day`, `answer` (`dry` or `drink`), `answered_at` | Another answer; a second row for a day |
| `check_ins` | One a member a day: `day`, `started_at`, `minutes`, `type`, `source` (`health` or `manual`), `recorded_at` | Minutes outside 20 to 600; an unknown type or source; a second row for a day |

Dates are read as text (`::text`), never turned into a JavaScript Date in the server's time zone.

## Checks

Run from `server/`:

| Command | What it does |
| --- | --- |
| `npm ci --ignore-scripts` | Installs from the committed `package-lock.json` |
| `npm run typecheck` | `tsc --noEmit` over the source and the tests |
| `npm run lint` | `eslint .`: no `console`, no `fetch` outside `src/automatos/`, `@clerk/backend` only in `src/clerk/`, files warn over 400 lines and fail over 800, functions 50 lines, depth 4, complexity 10, type-aware rules |
| `npm test` / `npm run test:coverage` | vitest. The database is PGlite, a Postgres inside the test process, built from the migration files' own SQL (one connection: its transactions run one at a time). Clerk is the real adapter around a fake `verifyToken` (`src/clerk/__tests__/support/fake-verifier.ts`); the adapter is also tested with `@clerk/backend`'s own `verifyToken` on tokens signed in the test, with Clerk's keys answered by a stubbed `fetch`. Automatos is the real client around a fake `fetch` that answers as core's consent route does (`src/automatos/__tests__/support/fake-core.ts`). No socket, no server, no network. Coverage gate 80/80/80, branches 70 |
| `npm run build` | `tsc -p tsconfig.build.json` into `dist/` |
| `npm start` | `node dist/main.js` (needs the settings and a database) |

CI (`.github/workflows/server.yml`, on every change under `server/`) runs two jobs:

- **`server · typecheck · lint · test`**: the steps above. The tests need no Postgres service.
- **`server · image boots`**: builds the image and runs `scripts/smoke-image.sh` against a
  Postgres 16 service. The script holds: the first boot applies every migration and `/healthz` and
  `/readyz` answer 200; `GET /v1/me` with no token, a malformed header, and a token with a JWT's
  shape that is not a JWT each answers 401 `unauthorized` in the envelope without asking Clerk; an
  unknown path is 404; the invite page answers 200 with its policy, no cookie and no script;
  SIGTERM stops the server with exit code 0 and nothing called Automatos at start; a second boot
  applies nothing; a missing or wrongly shaped setting (Automatos's included) stops the boot,
  named, never printed; one agent's id without the other two stops the boot, naming them; and the
  logs hold no token, key or database password. Automatos's address in CI is a `.invalid` host. It is CI only: never run it on a laptop. A signed-in person's routes need a real Clerk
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

- **Rooms**: a group's room in Automatos, with its members and the three agents; the chat.
- **Leaving a group**, removing a person, and the owner passing on when they leave.
- **Erase**: deleting a person here, in Automatos and in Clerk.
- **Clerk's `user.deleted` webhook**: deleting a person when their Clerk account goes.
- **Turns**: the calls to Automatos's three agents, added to `src/automatos/`.
- **Push**.
