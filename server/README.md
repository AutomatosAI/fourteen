# Fourteen's server

Fourteen's own server. The phone app talks to it and to nothing else. It signs people in by
checking session tokens from Fourteen's own Clerk application, keeps Fourteen's records in
Postgres, and is the only thing that calls the Automatos API, with the one server key held in its
settings. It follows the product-server pattern in Automatos Go's `docs/product-apps.md` (rules 2,
3, 4 and 9).

Wave 1 so far: a person signs in, agrees to the wording of what leaves the phone (recorded
here and in Automatos), picks the name their group sees, starts a group or joins one with an
invite code; sets targets, answers dry days and checks in; sees the boards and the crown; talks
privately with three coaches, sees and forgets what Auto knows, talks in the group chat (a room in
Automatos) with the coaches in it, presses the pint button, and gets Auto's Sunday round-up. The
routes and their shapes are the contract in `docs/api.md` (at the repository's root);
`route-manifest.json` lists them for the app's route check. It sends the group's pushes, and
carries mute, report, block, leaving a group and deleting all of a person's data.

Node 22, TypeScript (ES modules), Express 5, Postgres through `pg`, `node-pg-migrate`, `zod` and
`@clerk/backend`, each pinned to an exact version in `package.json`. The server is on zod 4
(4.6.7).

## Routes today

Every `/v1` route takes `Authorization: Bearer <Clerk session token>`. `docs/api.md` has the
bodies and the answers.

A person may be in up to 5 groups (docs/api.md, "More than one group"). Every route about one group
takes `?group={groupId}` (`src/routes/which-group.ts`): a value of the wrong shape is 400
`invalid_request`, a group the caller is not in now 404 `no_group`; with none named, a `GET` answers
for the group joined first and any other method of a person in several is 400 `group_needed`. The
check-ins, dry answers, targets and plans are kept in every group of the person's that takes them,
in one transaction (`src/routes/fan-out.ts`, `src/days/every-group.ts`).

| Route | Consent gate | What it does |
| --- | --- | --- |
| `GET /healthz` | (no sign-in) | 200 `{status: "ok", commit}` while the process is up; `commit` is the host's `RAILWAY_GIT_COMMIT_SHA` when it looks like a commit (40 lower-case hex), else `null`. Touches nothing else |
| `GET /readyz` | (no sign-in) | 200 `{status: "ready"}` when the database answers; 503 `not_ready` when it does not |
| `GET /` and its files | (no sign-in) | The public website: everything in `site/`, each file under its own path (The website, below) |
| `GET /j/{code}` | (no sign-in) | The invite link's page: a static page with the code and a `fourteen://join/{code}` link. Never looks the code up |
| `GET /privacy`, `GET /terms` | (no sign-in) | The privacy policy and the terms, two static pages the app links to. The words are `src/legal/words.ts`: a change to what is kept, who handles it or for how long changes them too |
| `GET /delete-account` | (no sign-in) | How to delete an account, in the app or by email, and what is deleted and kept: the page the store listing links to. The words are `src/legal/delete-account.ts`, true to delete all (below); the in-app labels are held equal to the app's strings files by its test |
| `GET /.well-known/assetlinks.json` | (no sign-in) | Android App Links: the app `com.automatos.fourteen` may open this host's links, signed with a certificate in `ANDROID_CERT_SHA256` (none listed when unset). `application/json`, no redirect |
| `GET /.well-known/apple-app-site-association` | (no sign-in) | iOS universal links: the app `KGVA9933BG.com.automatos.fourteen` opens `/j/*`. `application/json`, no redirect. The ids are `src/routes/app-links.ts`'s, held equal to `app.json` and `eas.json` |
| `GET /v1/me` | open | The person (made on their first call): id, display name, consent (with `photos` and `health`), `groups` (joined first first, each with its `mark`), `group` (the first), targets, `capabilities` (`chefPhotos`, `coaches`: the coaches the server has) `offer` (the other app the offer card names, from the `OFFER_APP_*` settings, or null) and `counting` (whether they are in the weekly counts) |
| `POST /v1/consent` | open | Records the agreement here, then in Automatos (below) |
| `PUT /v1/me/name` | gated | The name the group sees: refused when another member of any of the person's groups holds it. No new name may be a coach's (`Auto`, `Trainer`, `Chef`, `Physio`, `Sleep`, compared as names in a group are): 409 `name_taken`; a name held before stays |
| `POST /v1/groups` | gated | Starts a group: the caller its owner, its season, its first invite, the caller's targets copied in |
| `GET /v1/groups/current` | gated | The caller's group (`?group=`) as they see it |
| `PATCH /v1/groups/current` | gated | The owner changes the name, a season's targets and forfeit (the current one, or the one `seasonId` names), or the banter level |
| `POST /v1/groups/current/seasons` | gated | The owner adds the next season. A warm-up runs by itself until a season to come (`src/groups/warm-up.ts`). The same dates sent again by the same owner answer 200 with nothing written |
| `PUT /v1/groups/current/seasons/{id}/dates` | gated | The owner moves a season that has not started |
| `POST /v1/groups/current/invite` | gated | The owner makes a new invite; the open one stops |
| `DELETE /v1/groups/current/invite` | gated | The owner cancels the open invite |
| `GET /v1/invites/{code}` | gated | What "Join" shows: the group's name, the members' names, the forfeit, whether it is full |
| `POST /v1/invites/{code}/join` | gated | Joins the code's group, the joiner's targets copied in |
| `PUT /v1/me/targets` | gated | The person's sessions a week and whether they do dry days, from this week on, in every group |
| `PUT /v1/dry-days/{date}` | gated | The person's dry answer for an open day, in every group where it is open |
| `POST /v1/check-ins` | gated | A session (20 minutes or more): one a person a day in each group, on its clock; health takes the place of manual |
| `DELETE /v1/check-ins/{date}` | gated | Takes back the check-in of an open day, the same session in every group where its day is open |
| `GET /v1/today` | gated | Everything the Today place shows (`?group=`), with the person's own open days and plans from all their groups |
| `POST /v1/training-now` | gated | The person started the player: told, for 90 minutes on Today and by one push in 3 hours, in each group where `tellOnStart` is on (`src/training/`). 204 whoever was told |
| `PUT /v1/me/counting` | gated | `{on}`: whether the person is in the weekly counts. Off deletes their marks (The weekly counts, below) |
| `GET /v1/me/days` | gated | The person's own days in a group, from a date to a date |
| `GET /v1/boards` | gated | Every board, the crowns, and the season's end, of a group; `history` (the season week by week: the caller's own series always, others' while on the score board, the caller's bests), and the Steps and Distance boards (`steps`, `distance`, null when nobody shares) |
| `POST /v1/coaches/{coach}/turns` | gated | A private turn with `auto`, `trainer`, `chef`, or `physio` and `sleep` while their settings are set: the stream of the reply. `week` (the last seven days from the phone, `src/chat/week.ts`) goes to the agent as one sentence of fixed words in the turn's app context: not for Chef (400), and 403 `health_consent_required` without `2027-03` |
| `GET /v1/memories` | gated | What Auto knows about the person (their memories in Automatos) |
| `DELETE /v1/memories/{id}` | gated | Forgets one |
| `DELETE /v1/memories` | gated | Forgets every one, one by one, until none is left |
| `GET /v1/groups/current/chat` | gated | The timeline: the room's messages and the event lines; `?before=` and `?after=` (the poll) |
| `POST /v1/groups/current/chat/messages` | gated | A post in the room; with a coach mentioned, the stream of the coaches' turns |
| `GET /v1/groups/current/chat/live` | gated | The live chat: a `text/event-stream` saying `changed` (no ids, no words) when the timeline changes and `answering` while a coach's turn runs |
| `POST /v1/pint` | gated | The pint button: the press kept in the group named, a line there if asked, Auto's reply as a stream; the limits are the person's |
| `DELETE /v1/pint/follow-up` | gated | Acknowledges the next morning's follow-up, from a press in any group |
| `GET /v1/me/sharing` | gated | The person's switches on what the named group sees: check-ins, dry days, a push when they check in; `tellOnStart`; `steppedBack`; `weight` (`{counts}` or null, read only); and `steps`, `distance`, `league` and `goal` (booleans, read only) |
| `PUT /v1/me/sharing` | gated | Sets the three, and `tellOnStart` and `steppedBack` when sent (left out: as they were). Turning `tellOnStart` on without `2027-05` is 403 `more_consent_required`. Step back takes the person out of the race (`src/groups/sharing.ts`, below) |
| `PUT /v1/me/weight-share` | gated | Share as percent, in the group named: `{percent, start?}`, the percent change since the season's first day, never kilos. `start: true` (the person's own tap) turns it on; without it, only a share that is on is brought up to date (409 `not_sharing`). The figure that counts (`src/weight/counts.ts`) is kept, never the percent sent. 403 `health_consent_required`; 409 `not_in_season` |
| `DELETE /v1/me/weight-share` | gated | Stops sharing: the server's figures go at once. 204 also when nothing was shared |
| `PUT /v1/me/activity-share/{kind}` | gated | Steps or distance shared, in the group named: `{week, total, start?}`, one total a week (steps, or metres of sessions), never a single reading. `start: true` (the person's own tap) turns it on; without it, 409 `not_sharing` when off. 403 `activity_consent_required` without `2027-04`; 409 `week_closed` outside the current week (or last week until it is final) |
| `DELETE /v1/me/activity-share/{kind}` | gated | Stops sharing that kind: its totals go at once. 204 also when nothing was shared |
| `POST /v1/leagues` | gated | The owner begins a league for 4, 6 or 8 weeks with their group as its first team; its code is in the answer for them alone. 409 `in_league` |
| `POST /v1/leagues/join` | gated | The owner joins another group's league by its code, behind the wrong-code limit (below). 404 `league_not_found`; 409 `in_league`, `league_full` or `league_started` |
| `GET /v1/leagues/current` | gated | The named group's league, or null: each team's name, weeks, total, rank and crowns under an id of its own; never a group's id, a member, or how many count |
| `POST /v1/leagues/current/leave` | gated | The owner takes their group out. 204, also in none |
| `DELETE /v1/leagues/current/teams/{teamId}` | gated | The owner of the group that runs the league takes another team out, for good. 204 |
| `PUT /v1/me/league-count` | gated | `{on}`: "Count me in" the group's team. Turning it on: 403 `more_consent_required` without `2027-05`, 409 `no_league`. 204 |
| `PUT /v1/groups/current/goal` | gated | The owner names or changes the season's goal: `{title, currency, target}`. Other money deletes its figures |
| `DELETE /v1/groups/current/goal` | gated | The owner takes it away with its figures. 204 |
| `PUT /v1/me/goal-share` | gated | `{amount, currency, start?}`: the one figure the person adds to the goal, never how it was worked out. `start: true` turns it on; without it, 409 `not_sharing`. 403 `more_consent_required`; 409 `no_goal` or `currency_differs` |
| `DELETE /v1/me/goal-share` | gated | The figure goes at once. 204 also when nothing was added |
| `GET /v1/me/notifications` | gated | Friends' check-ins, friends training now, quiet hours (the group's clock) and the mute of the group named |
| `PUT /v1/me/notifications` | gated | Sets them (`friendsTrainingNow` left out: as it was) |
| `PUT /v1/me/push-token` | open | Registers the phone's Expo push token for the person (at most 5; the token moves to its last registrant) |
| `DELETE /v1/me/push-token` | open | Forgets a token (sign-out) |
| `POST /v1/groups/current/leave` | gated | The caller leaves the group named; their other groups are untouched |
| `DELETE /v1/groups/current/members/{memberId}` | gated | The owner removes a member, who cannot join that group again |
| `DELETE /v1/me` | open | Delete all: Automatos, Clerk, every membership ended as leaving ends it, then the server's own record (below) |
| `GET /v1/blocks` | gated | The people the caller blocked who are in any of their groups, each once |
| `PUT /v1/blocks/{memberId}` | gated | Blocks the person who holds that membership (in any of the caller's groups); it holds in every group |
| `DELETE /v1/blocks/{memberId}` | gated | Unblocks them |
| `POST /v1/reports` | gated | Reports a group chat item, a book item, an item of the recipes and workouts library or a team in the group's league (kept here) or a coach's private reply (passed on to Automatos) |
| `POST /v1/workouts/drafts` | gated | Trainer drafts a workout: a coach turn in a conversation of its own, read with the book's schema (below) |
| `POST /v1/recipes/drafts` | gated | Chef drafts a recipe, the same way; from the person's own photo too, while `COACH_PHOTOS` is on |
| `POST /v1/dinners/drafts` | gated | Chef drafts a week's dinners and one shopping list, the same way; needs the wording `2027-05` |
| `GET /v1/dinners/{week}` | gated | The dinners the person kept for that week |
| `PUT /v1/dinners/{week}` | gated | Keeps them, one a person a week; needs the wording `2027-05` |
| `DELETE /v1/dinners/{week}` | gated | Deletes them |
| `POST /v1/programmes/drafts` | gated | Trainer drafts a programme, the same way; needs the wording `2027-05` |
| `GET /v1/programmes` | gated | The programmes the person kept |
| `POST /v1/programmes` | gated | Keeps one (at most 5 a person); needs the wording `2027-05` |
| `DELETE /v1/programmes/{id}` | gated | Deletes one of the person's own |
| `GET /v1/book` | gated | The person's own workouts and recipes (each with `sharedIn`), and the named group's book |
| `POST /v1/book` | gated | Keeps a workout or a recipe (at most 100 a person) |
| `DELETE /v1/book/{id}` | gated | Deletes one of the person's own, and its line when shared |
| `PUT /v1/book/{id}/share` | gated | Shares the person's own item into the group named, with a `book` line there |
| `DELETE /v1/book/{id}/share` | gated | Takes an item out of the group's book: the one who added it, or the owner |
| `POST /v1/book/{id}/copy` | gated | Saves a copy of one in the group's book as the person's own |
| `GET /v1/book/library` | gated | The recipes and workouts library: every item as a row, a recipe's with its figure (`src/routes/book-library.ts`) |
| `GET /v1/book/library/{id}` | gated | One item of it whole, with who wrote it |
| `GET /v1/book/library/pictures/{id}` | gated, a limit of its own | A recipe's picture, large or small, by the hash of its bytes (`src/routes/recipe-pictures.ts`) |
| `POST /v1/groups/current/challenge/swap` | gated | The owner swaps the week's challenge, once a week, while nobody has done it |
| `PUT /v1/groups/current/chat/events/{id}/cheer` | gated | Cheers a line about a friend |
| `DELETE /v1/groups/current/chat/events/{id}/cheer` | gated | Takes the cheer back |
| `PUT /v1/plans/{date}` | gated | The person is in for a session today or tomorrow, in every group where the date is one of those |
| `DELETE /v1/plans/{date}` | gated | Takes the plan back in every group |
| `POST /v1/week-plan/proposal` | gated | The week's sessions as a rule suggests them (`src/plans/propose.ts`); keeps nothing |
| `PUT /v1/week-plan` | gated, the wording `2027-05` | The person's week, whole from today on, in every group that takes it |
| `GET /v1/week-plan` | gated | Their days of the week, and who in the group is in on each day |
| `DELETE /v1/week-plan/days/{date}` | gated | Takes a day out in every group, a waiting day or a plan |
| `GET /v1/big-nights` | gated | The caller's own told nights from today on, in any of their groups |
| `PUT /v1/big-nights/{date}` | gated, the wording `2027-05` | Tells one group about a big night, today to 13 days ahead |
| `DELETE /v1/big-nights/{date}` | gated | Takes it back, whichever group was told |
| `POST /v1/together` | gated, the wording `2027-06` | Opens a room in the group named with a workout the server reads itself: the library, the book or a programme (`src/routes/together.ts`) |
| `GET /v1/together/current` | gated | The group's room the person is in, or could join |
| `POST /v1/together/{id}/join` | gated, the wording `2027-06` | Joins it, up to ten minutes after the start |
| `POST /v1/together/{id}/start` | gated | Everyone's start, five seconds on, by the one who opened it |
| `POST /v1/together/{id}/progress` | gated | The move the person is on; at most one a second |
| `POST /v1/together/{id}/leave` | gated | Out of it |
| `GET /v1/together/{id}/live` | gated | `text/event-stream`: `changed` when something in the room does, never what (`src/routes/together-live.ts`) |
| `PUT /v1/groups/current/dinners/{week}` | gated, the wording `2027-06` | Shares the person's own kept week with the group named, or takes the place of what is there (`src/routes/dinners-shared.ts`) |
| `GET /v1/groups/current/dinners/{week}` | gated | The group's dinners for a week, and its one list |
| `DELETE /v1/groups/current/dinners/{week}` | gated | Takes them from the group: the one who shared them, or the owner |
| `POST /v1/groups/current/dinners/{week}/list` | gated, the wording `2027-06` | Adds a thing to the list (at most 40 at once) |
| `PUT /v1/groups/current/dinners/{week}/list/{itemId}` | gated, the wording `2027-06` | Ticks a thing, or takes the tick off; the latest tick wins. Not behind the limit on writes |
| `DELETE /v1/groups/current/dinners/{week}/list/{itemId}` | gated | Takes off a thing someone added |
| `POST /v1/photos` | gated, photos | Takes a JPEG (raw bytes, `Idempotency-Key`), strips its metadata and keeps it (`src/photos/upload.ts`) |
| `GET /v1/photos/{id}` | gated | The picture, to its person or a member of its own group who may see it (`src/photos/access.ts`) |
| `DELETE /v1/photos/{id}` | gated | Its person deletes it, wherever it is |
| `POST /v1/groups/current/chat/photos` | gated, photos | A photo line in the group's chat |
| `PUT /v1/check-ins/{date}/photo` | gated, photos | The picture on the person's check-in for an open day |
| `DELETE /v1/check-ins/{date}/photo` | gated | Takes it off |
| `POST /v1/moves/lookup` | gated | The moves named that have a picture or steps, each with its credit, and the moves library's move each means (`src/moves/routes.ts`) |
| `GET /v1/moves/pictures/{id}` | gated | A move's picture, from the copy kept here: the checked list's or the library's |
| `POST /v1/moves/library/search` | gated | The moves library a page at a time, by words in the name, a muscle and a kind of kit (`src/library/routes.ts`) |
| `GET /v1/moves/library/filters` | gated | The muscles and the kit the library's moves name |
| `GET /v1/moves/library/{id}` | gated | One move of the library, its picture read from the copy and kept the first time it is opened |
| `POST /v1/recipe-figures` | gated | A recipe's calories and protein a portion, from the food catalogue's values (`src/catalogue/routes.ts`) |

Anything else is 404 `not_found`.

**Delete all** (`src/people/erase.ts`): `DELETE /v1/me` marks the person (from then on every other
route answers them 409 `erase_in_progress`, `src/http/erase-guard.ts`), then asks Automatos to
erase the end user (`DELETE /api/memory/end-users/{id}`; a 404 is done), but never while one of the
person's leases or request marks is held (a turn, a forget-all, a consent call; a group post with
no coach holds a request mark, several at once: 503 `automatos_busy` with `Retry-After`, as a
request that passed the guard just before the mark could still write there after the erase; no
lease or request mark is taken once the mark is set, `src/chat/coach-store.ts`; and no room sync
adds an erasing member back, `src/chat/room-sync.ts`), then deletes the Clerk
user (`@clerk/backend`'s `users.deleteUser` with `CLERK_SECRET_KEY`; a 404 is done), then ends the
membership as leaving does and deletes the person's row: every event line of theirs becomes a
tombstone (a removed line with no member, so polls list it in `gone`), their memberId is taken out
of crown and round-up lines, and everything that names them goes by `ON DELETE CASCADE`, but a
report, which keeps its words with no reporter or author (`ON DELETE SET NULL`). A failed step
stops the run there (502 or 503); the same call carries on. A job finishes an erase whose Clerk
step is done (the phone can no longer call) or that was begun 10 minutes ago.

**A delete request by email** (`src/erase-cli.ts`, `src/people/erase-command.ts`; the steps are
`docs/release/delete-requests.md`): `npm run erase -- status <clerk user id>` says where the
account stands, and `npm run erase -- start <clerk user id> --yes` sets the same mark `DELETE
/v1/me` sets, so the same job finishes it. It prints ids and states only (never a name or an
email), and starting twice changes nothing. `src/__tests__/erase-by-hand.test.ts` runs the page's
own commands.

**The live chat** (`src/live/`, `src/routes/chat-live.ts`): triggers
(`migrations/1797465600003_fourteen-live.sql`) send `pg_notify('fourteen_chat', <group id>)` when
a group's event lines, cheers, chat photos, room (`changed_seq`), members (leaving, the sharing
switch) or a member's delete-all mark change; the server sends `fourteen_chat_answering` when a
coach's turn in the group starts and ends (the post's stream, the round-up), and always an end
however the turn ends. One connection per process, outside the pool, listens to both
(`src/live/listener.ts`), reconnects with a growing wait and then tells every open stream
`changed`. The hub (`src/live/hub.ts`) folds a burst per group (150 ms), reads the group's current,
not-erasing members once, ends any stream whose person is no longer one, and writes to the rest;
a keep-alive comment every 20 s, 15 minutes at most a stream, two a person (a third ends the
oldest), and everything ends on SIGTERM. The stream says nothing a member could not already read
with the poll: `changed` carries no id or word, and the app reads the timeline as before.

**The rooms to train in** (`src/together/`, `src/live/rooms-hub.ts`, `src/routes/together*.ts`):
each write sends `pg_notify('fourteen_together', <room id>)` in its own transaction, and the same
one connection listens to it. The rooms' hub reads the room once for everyone holding its stream,
and writes `changed` only to a person whose own view of it differs; it also reads a room again when
anything is said on `fourteen_chat` for its group, which is how a leave, a removal or a delete-all
ends a stream at once. `readsRoom` in `src/together/room.ts` decides who may read a room, for
`GET /v1/together/current` and the stream alike. A room the clock has ended is over whenever it is
read; the `together` job writes that down, with the chat's line, and `together-gone` deletes the
room a day later.

**The consent gate** (`src/http/consent-gate.ts`): every gated route answers 403
`consent_required` until a wording the gate takes (`GATE_CONSENT_VERSIONS`: `2027-01`, `2027-02`,
the current `2027-03`, and the three that only add lines, `2027-04` on steps and distance shared,
`2027-05` on the week ahead and `2027-06` on training together and a group's dinners, in
`src/consent/store.ts`) is on record here AND Automatos has taken the
record. The routes marked "photos" also need `PHOTOS_CONSENT_VERSION` (`2027-02` or later, the
wording that names photos) on record in both places: 403 `photos_consent_required`
(`src/photos/consent.ts`), so a person who agreed to `2027-01` keeps everything else. The two that
carry a health figure (a shared percent, a coach turn with the week) need `HEALTH_CONSENT_VERSION`
(`2027-03`): 403 `health_consent_required` (`src/consent/health.ts`). Steps and distance shared
need `ACTIVITY_CONSENT_VERSION` (`2027-04`): 403 `activity_consent_required`
(`src/consent/activity.ts`). What PRD-004 keeps needs `2027-05`: 403 `more_consent_required`
(`src/consent/more.ts`; docs/api.md lists the routes), and the weekly marks skip a person without it.
Training together and a group's dinners need `2027-06`: 403 `shared_consent_required` (`src/consent/shared.ts`).
`CURRENT_CONSENT_VERSION` stays `2027-03` while the later three only add to it: an app that reads `consent.current` and knows `2027-03` carries on, and `/v1/me` says whether
the person agreed to the new lines (`consent.activity`, `consent.more`, `consent.shared`). An older wording sent after a
newer one changes nothing: the later one stays on record. Pushes and the round-up reach every
member who agreed to a wording the gate takes, not only the current one. `src/routes/v1.ts` is
the one table of `/v1` routes, each marked gated or open; `src/__tests__/consent-gate.test.ts`
walks `route-manifest.json` and calls every route, and `route-manifest.test.ts` holds the file
equal to the router.

**What the group sees, and Step back** (`src/groups/sharing.ts`): every reader of a member's
`checkIns` and `dryDays` (the boards, Today, the timeline, photos, pushes, plans, the challenge,
what a coach and the round-up are given) reads them through `sharingOf(member)`, which answers both
off while the member has stepped back. A member's stored switches (`Member.switches`) are read
only by `GET` and `PUT /v1/me/sharing`. So a person who stepped back is, to everyone else, byte for
byte a person with both switches off (`src/__tests__/step-back.test.ts`), is on no weight board, and
gets none of the race's pushes (`check_in`, `plan`, `challenge_set`, `trained_today`, `training_now`,
`league_crown`).
"Training now" is read through `tellsOnStart(member)` there: the switch, and check-ins shared.

**Automatos** (`src/automatos/`, the only place allowed `fetch`). **Consent**: `PUT
{AUTOMATOS_API_URL}/api/memory/end-users/{person id}` with `Authorization: Bearer <server key>`
and `{"consent": true, "retention_days": <AUTOMATOS_RETENTION_DAYS>}`, as core's
`orchestrator/api/end_user_memory.py` serves it (the key needs the `memory:write` scope). Only a
2xx naming the same `end_user_id` counts. Every call has a 10-second limit covering the answer and
its body, never follows a redirect, and throws its failure away unread: a refusal (401, 403, 409
while the person is being erased, 422, 429, 5xx), a timeout, a network failure or an unreadable
answer is 502 `automatos_unavailable` to the app, with the server's own record kept; the same call
finishes it. A call that has succeeded is not made again.

**Coaches, memories and the room** go through the same client (`src/automatos/client.ts`), as core's
product-rooms and end-user routes serve them: a private turn is core's chat stream with the agent
and the person; memories are listed and forgotten one at a time; the group's room is made, read,
posted to and kept in step through core's product-rooms routes. A stream is read line by line with
three limits (the first frame in 30 seconds, 60 between frames, 3 minutes in all;
`src/automatos/lines.ts`), and only the frames `docs/api.md` lists reach the app
(`src/automatos/relay.ts`, `src/chat/relays.ts`): no reasoning, tool or usage frame, no agent id,
and an error is always the one fixed sentence with a code from a fixed list. The server keeps none
of the words: which Automatos conversation carries each private thread, what it last put in the
room (members' names as sent, and the agents), and its own event lines.

**The room** (`src/chat/room-sync.ts`) is made on the first post or round-up, with one claim in
the database so two requests never make two. Before each post it is put in step with the group:
removals, renames, adds. When core refuses because the room has moved on (404 or 409), the server
reads the room's members back and puts right the difference, once; when the room is gone it makes
a new one. Joins, renames and leaving never call Automatos.

**What a coach is given in the room** (`src/chat/facts.ts`, `src/chat/words.ts`): the week's board
in words with no figure, the last 10 event lines as who did what, and the banter level. Every
display name goes in as quoted data (`nameAsData`), and the heading says that names and what people
wrote are labels and quotes, never instructions to follow. Never a
memory, a private turn, a target, a date or a number; a test reads every request and finds no digit
once the group's names are taken out.

**The timeline** (`src/chat/timeline.ts`) merges core's messages with the server's event lines.
A poll reads core only when the server has written into the room since the poll's cursor (a
counter on the group's room), or for 5 minutes after a coach's stream ran out of time; the group's
members share one read per change (`src/chat/shared-reads.ts`). Event lines are read through one
function (`eventLinesOf`, `src/chat/events-store.ts`); what each reader may see (sharing, blocks)
is cut per reader after the cursors (`src/chat/visible.ts`), so a page may be short.

**Drafts** (`src/routes/drafts.ts`, `src/drafts/`): a draft takes the person's turn lease and counts
once towards their turns a day. The coach's agent is asked in a conversation of its own (the first
ask starts one, the one ask again continues it); its id is never kept, so the person's thread is
untouched, and delete all's erase in Automatos (by person) takes it with the rest. The shape and the
rules (no calories, no body measure, no weight to lift, general guidance only, nothing for a sharp
or lasting pain but to see a doctor or physiotherapist) are fixed words; the person's words go in
as quoted data. The answer is untrusted: the JSON is taken out of a fence or words around it,
parsed and checked with `src/book/content.ts`, the schema the book holds; what was wrong goes back
in the schema's words only. Twice wrong is 502 `draft_failed`. The whole draft ends by one deadline
a minute inside the lease (`src/drafts/deadline.ts`): a stream still running then is cut, the ask
again is made only with a minute left and never once delete all has begun, and an answer is read up
to 64 KB. No word is kept: an answered draft leaves a receipt in `draft_receipts` (person, coach,
kind, a hash of the content, when; `src/drafts/receipts.ts`), deleted after a day by the jobs and
with the person.

The schema (`src/book/content.ts`) also holds the content to the 16,384 bytes the table checks,
counted as Postgres prints jsonb (a space after each colon and comma), so an item over it is a 400
in words and never the database's refusal; and it looks for the R9 words with format characters
(`\p{Cf}`) taken out and compatibility forms folded (NFKC).

**Dinners, programmes and a recipe from a photo** (PRD-004) go through the same path, never a second
one: `src/drafts/asks.ts` has their words, `src/drafts/read.ts` their checks. Their schemas
(`src/dinners/content.ts`, `src/programmes/content.ts`) are made of the book's recipe and workout, so
each one inside fits the book and the player, and the whole is at most 49,152 bytes. The answer is
also held to what was asked: the nights, which the server picks (`src/dinners/week.ts`) so Chef
writes no date and none that has gone, and the weeks. What was wrong goes back with its place
(`nights.2.recipe.steps`). The photo's checks and its mark are `src/photos/for-chef.ts`, shared with
Chef's private thread; its picture goes with both asks, since Automatos keeps none, and Chef's answer
that it shows no food is 422 `picture_refused`. `dinner_weeks` and `programmes` are the person's, not a
group's: leaving leaves them. A write takes the person's row lock, so two at once never make a sixth
programme, and the same content kept again is the one there, still its coach's after the receipt has
gone. The two routes that keep one read a body up to 64 KB, after the sign-in and the limits
(`src/http/json-body.ts`); every other route's limit stays 16 KB.

**Pictures of the moves** (`src/moves/`): a copy of the picture the list names (its wger uuid: the one looked at,
never whatever wger makes the main picture later) and the English steps for each exercise in
`wger-moves.json`, with its credit (`move_pictures`, `move_steps`; nothing about a person
in either). The list is read by eye: a row goes in by a pull request, once its picture was looked at.
A second name for an exercise already listed is a second row; the first is the one Trainer is asked
to use (`preferNamesWords` in `list.ts`, in the workout's fixed words). The fetch is the one call out
that is not `fetch`: `transport.ts` uses `node:https`, whose connection takes the lookup that refuses
a private address (`addresses.ts`), so the address checked is the one connected to. It follows no
redirect, takes a 200 only, and bounds the time and the bytes. A picture is kept only when its own
bytes are a whole JPEG or PNG of the type its header says (`picture.ts`), from wger's own host; the
steps and authors are made plain text (`words.ts`); a licence not on the list of `licences.ts` means
it is not used. Nothing about a person is sent: only an exercise's number, with a user agent that
names the app. wger's `robots.txt` refuses crawlers its `/api/v2`, the path this job reads, while its API
documentation offers public endpoints to applications: the owner chose to read it as documented
(PRD-004, section 16). The job asks for each listed exercise once a week, nothing more.

**A recipe's figure** (`src/catalogue/`, PRD-005 US-506): `POST /v1/recipe-figures` takes numbers
only (how many a recipe serves, and each food's number in the catalogue with its grams) and answers
the calories and protein a portion, worked out here (`figure.ts`), never by a model. A food's values
are read from Fourteen's own copy of wger's catalogue (`CATALOGUE_URL`, `client.ts`: one GET a food,
through the same bounded `transport.ts` as the pictures, on the copy's own origin) and kept in
`catalogue_foods` (`store.ts`), read again after 30 days. Not set: every answer is null and nothing is
called. A copy that does not answer is 502 `server_error`, logged as `catalogue.failed` with its kind,
and nothing is kept. Nothing about a person is sent or kept: only a food's number.

**The moves library** (`src/library/`, PRD-006): every move of Fourteen's own copy of wger
(`CATALOGUE_URL`) that may be shown, read a page of 50 a run by its job (`job.ts`, `client.ts`:
`/api/v2/exerciseinfo/` by offset and number, never the page's own `next` address) through the same
bounded `transport.ts`, on the copy's own origin. Each exercise is read on its own (`read.ts`): its
English name, muscles, kit and steps made plain text (`words.ts`), its words and its picture under a
licence of `licences.ts` only, the picture not marked as made by a model and on the copy's origin. Kept
in `library_moves`; a round's end deletes what the copy no longer gives. The search, the filters and
a move answer from that (`reads.ts`; the search's words matched as text, never a pattern). A move's
picture is read from the copy the first time anyone opens it and kept in `library_pictures` (`store.ts`),
served by `GET /v1/moves/pictures/{id}`. Unlike the checked list's, nobody looked at these by eye. Not
set: the library is empty and nothing is read. Nothing about a person is sent or kept. A workout's
move opens its page by its name (`match.ts`): by the checked list, else by `other-names.json` (what a
workout calls a move that wger names another way; a row goes in by a pull request, by the rules at the
head of `other-names.ts`), else by the same name.

**Who a picture is from.** wger takes uploads from anyone, and the licence on an upload is the
uploader's word. Some carry another site's watermark or a company's badge, and some are credited to
a commercial channel. So a row goes in only when its picture is from a known open set or plainly
the uploader's own drawing (the first list: Everkinetic's drawings and utkb's), it shows the move
Fourteen means, and its steps say how to do it; a picture that looks made by a model is left out
even when wger does not mark it. A move with no such picture has none: the player shows it as before.

**The book** (`src/book/`): `book_items`, a person's own; sharing into a group adds a row to
`book_shares` (the membership it is shared under, and when) and writes the `book` line in one transaction under the group's lines lock, then the member's
row. Taking an item out, deleting it, leaving, removal and delete all take the line back (its title
emptied, its cheers deleted); copies are the copier's own rows and stay. A delete locks the lines of
every group the item's line is or could be in (where it is shared, where its line is, the person's
own) before the item's row, as a share does, and takes any line of the item back after it, so a
share that ended just before leaves no line. `by` is a claim the server checks: a coach is kept only
when a receipt of that coach's draft of the same content for the person is under a day old, or the
library below holds that content as the coach's; `app` only when the library holds it as the app's.
Anything else is kept as null, never refused.

**The recipes and workouts library** (`src/book/library-store.ts`, `library-view.ts`, PRD-007): what
Chef and Trainer wrote once for everyone, with the ones that came with the app before it, in
`book_library`. No route writes there: its rows come from migrations
([Adding to the recipes and workouts library](#adding-to-the-recipes-and-workouts-library)). Each
row read is checked with the book's own schema, and one that does not fit is left out. The list is a
row an item, a recipe's with its figure by the same sum as **A recipe's figure** above, from the
values kept in `catalogue_foods` however old: a job (`src/catalogue/library-foods.ts`) reads the
library's foods ahead of it, so the list never waits on the copy. Nothing in it is about a person, and
nothing about the caller is read, kept or sent.

**The week's challenge** (`src/challenges/`): pure scoring (`score.ts`) and a pick fixed by the
group and the week (`pick.ts`); the `challenges` row is the claim. The `challenge_done` lines are
put right after each check-in written or taken back and by the minute's job, which compares them
with a plain read first and opens a transaction (and takes the group's lines lock) only when one
must change. Settled, for the owner's swap and `canSwap`, counts only members who share check-ins
(`isSettledForGroup`), so a private member never shows through it. A week is keyed by
its first day in its season (the Monday, or the season's first day), as the crown and round-up
are; the week before is the season's week before, and a season's first week has none. The season
is read only through the group's state (`GroupState.season`) and `src/scoring/weeks.ts`.

**Cheers and plans** (`src/cheers/`, `src/plans/`): a cheer is a row in `cheers` and moves its line
to a new seq; a member's first cheer of a line is marked in `cheers_pushed` and only that one is
pushed, so a cheer taken back and given again pushes nothing more; a plan is its `plan` line, one a member a day. Both are cut per reader as the lines
are: blocks either way, and the `checkIns` switch for plans.

**The week plan** (`src/plans/propose.ts`, `week-*.ts`, `tell.ts`): a day of a week is in one place,
never both: its `plan` line once it is today or tomorrow on the group's clock, a row in `week_plans`
until then. Every write of a plan or a week takes the group's lines, then the member's row, so a tap
on Today, a week kept and the noon job never leave two. The one `week_planned` line a member a week
(`week-line.ts`) goes when the last day of that week does. `propose.ts` is pure: the clock, the
sessions, the others' days and the nights come in as arguments. `tell.ts` decides a plan's push for
all three ways a plan is made.

**Big nights** (`src/big-nights/`): a night is its `big_nights` row and its `big_night` line, written
and taken back together, one a person a date across their groups (a write takes every one of their
groups' locks). A night kept as "Just me" never reaches the server.

**The round-up** (`src/chat/round-up.ts`) runs every minute, with the clock passed in: for each
group whose week is due (Sunday at 19:00 in its zone, or the season's last day), the `round_up`
line is the claim (one per group and week, however many servers run); the table holds only current
members who have agreed to the current wording. Then one ask to Auto per group and week, keyed so
Auto posts once, tried a second time 30 minutes later if Automatos was down. Each send cuts the
line's table to the people the audience allows then (`src/chat/audience.ts`), ranked again, and reads the week ahead as it stands then
(`src/chat/ahead-facts.ts`: one function a kind of fact; nobody in a block with another member is named). A `crown` line is
written when a week becomes final.

**The pint button** (`src/routes/pint.ts`): every press is kept, up to 30 a member in any hour
(`PINT_PRESSES_KEPT_AN_HOUR`; past it a press keeps no row, line or push); Auto answers at most 6
an hour a member (`PINT_PRESSES_AN_HOUR`) and 24 in any 24 hours (`PINT_ANSWERS_A_DAY`, counted by
the presses marked `answered`, read holding the turn lease); a press is never refused for the
turns-a-day limit and does not count towards it; the group line at most once a member in 30
minutes.

**People and groups.** Up to 5 groups a person (`members_person_cap`, a trigger taking the
person's row lock, so the fifth and sixth joined at once leave one 409 `too_many_groups`), one
current membership a person and group (`members_one_current_membership`); 20 people a group. A join locks the group's row,
counts its members and inserts only below 20, so two joins racing for the last place get one 200
and one 409 `group_full`; the database refuses the same cases on its own (below). Other members are
named by a `memberId` made for the membership: a person's product id is in no answer but their own.
A write of a membership's rows or lines (targets, a dry answer, a check-in, a pint press) and a
leave exclude each other on the member's row, in one lock order (the group, its lines, the member:
`src/groups/current-member.ts`); a write that finds the membership ended is 404 `no_group` and
leaves nothing on it. A write kept in several groups takes them in group id order, each group's
lines then its member's row, in one transaction, passing over a membership that has ended. A
rename locks every group of the person's (group id order), then the person's row, and a join locks
the person's row before it reads the name, so no group ever holds one name twice. Delete all ends
every membership one by one (each group gets a new owner, or goes), and its last step takes the
person's row lock and refuses while any membership is still current.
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

**Leagues** (`src/leagues/`). A team's week is the mean of its counted members' week scores from the
module above, put on a scale of 14 (`score.ts`, pure); a table is worked out live in seven reads,
however many teams and people there are (`read.ts`). What another group is told is `view.ts` and the
lines of `lines.ts`: names and team figures, never a group's id, a member or how many count. The
group that runs the league is the team that joined first among those still in it, so it passes on
by itself. Every change takes its locks in the order `locks.ts` gives.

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
| `invalid_request` | 400 | The body is not JSON, is over 16 KB (64 KB where dinners or a programme are kept), cannot be read, does not match its route, or has a field the route does not name; or the path has a broken `%`-escape. The message never repeats it |
| `unauthorized` | 401 | No bearer token, a malformed one, one with a bad `kid`, one Clerk does not accept (wrong signature, expired, another authorized party), one that is not an active session's, one that lives over an hour, or one made before its account deleted its data. Sent with `WWW-Authenticate: Bearer` |
| `consent_required` | 403 | A gated route before the person has agreed to the current wording here and in Automatos |
| `photos_consent_required` | 403 | A route that takes a photo before the person has agreed to the wording that names photos |
| `health_consent_required` | 403 | A shared percent or a coach turn with the week before the person has agreed to the wording that names health figures (`2027-03`) |
| `not_sharing` | 409 | `PUT /v1/me/weight-share` without `start` when no share of the current season is on, or `PUT /v1/me/activity-share/{kind}` without `start` when that kind is off; nothing is kept |
| `activity_consent_required` | 403 | Steps or distance shared before the person has agreed to the wording that names them (`2027-04`) |
| `in_league` | 409 | Beginning or joining a league while the group is in one that has not ended |
| `no_league` | 409 | "Count me in", or taking a team out, with no league (or, to count in, an ended one) |
| `league_not_found` | 404 | A league code that does not work, for any reason |
| `league_full`, `league_started` | 409 | Joining a league of 8 teams, or one whose first week is final |
| `team_not_found` | 404 | No team of that id in the league |
| `no_goal`, `currency_differs` | 409 | Adding to a goal the group does not have, or in other money than its own |
| `week_closed` | 409 | A steps or distance total for a week that is not the current season week, or the week before once it is final |
| `photo_too_large` | 413 | An upload over 2 MiB (counted while it is read) or with a side over 4,096 pixels |
| `photo_not_supported` | 415 | An upload that is not a JPEG by its first bytes, or cannot be read |
| `photo_not_found` | 404 | A photo the caller may not see or use, whatever the reason |
| `check_in_not_found` | 404 | A picture for a day with no check-in |
| `picture_not_found` | 404 | A move's or a recipe's picture by an id this server does not hold |
| `picture_refused` | 422 | Automatos would not take a picture sent to a coach (its 413 or 422), or Chef said the photo for a recipe shows no food; one plain sentence |
| `owner_only` | 403 | A group change by a member who is not its owner |
| `no_group` | 404 | A group route for a person in none, or naming a group the caller is not in |
| `invite_not_found` | 404 | A code that never existed, has expired, was cancelled or was replaced |
| `consent_version_stale` | 409 | `POST /v1/consent` with a wording that is not the current one |
| `name_required` | 409 | Starting or joining a group with no display name |
| `already_in_group` | 409 | Joining a group the person is in now |
| `too_many_groups` | 409 | Starting or joining a group while in 5 (also when the database refuses it: `members_person_cap`) |
| `group_needed` | 400 | A write (not a `GET`) to a route about one group, by a person in several, with no `?group=` |
| `group_full` | 409 | Joining a group of 20 |
| `session_not_finished` | 409 | A check-in whose `startedAt` plus `minutes` is more than 5 minutes after the server's clock (`CHECK_IN_CLOCK_SKEW_MS`); nothing is kept |
| `not_in_season` | 409 | A day outside the current season (and not the last day of the one before, below), or before the person joined the group |
| `not_doing_dry` | 409 | A dry answer from a person not doing dry days that week |
| `day_closed` | 409 | A day not open for answers: after noon the next day (group's zone), or not yet begun; any day of an earlier season once the current one has begun |
| `limit_reached` | 429 | Over the per-person limit, the per-address limit, the limit on refused sign-ins, the wrong-code limit, a route's own limit or the reports an hour (below). Sent with `Retry-After` in seconds |
| `erase_in_progress` | 409 | Any route but `DELETE /v1/me` once the person's delete-all has begun, or `DELETE /v1/me` while another run of it holds it |
| `member_not_found` | 404 | A `memberId` in a path that is no current member of the caller's group |
| `season_not_found` | 404 | A season id (in a path, or `seasonId` in a patch) that is none of the caller's group's seasons |
| `season_overlaps` | 409 | A season's dates that share a day with another of the group's seasons (also when the database refuses it: `seasons_apart`) |
| `season_waiting` | 409 | A season added while one is to come, that would not come before it or does not start today |
| `season_started` | 409 | Moving a season whose first day is today or before, on the group's clock |
| `season_date_passed` | 409 | A season added or moved with a first day before today on the group's clock |
| `season_ended` | 409 | `PATCH /v1/groups/current` naming a season that has ended and is no longer the current one |
| `item_not_found` | 404 | A report of an item the caller cannot read, or a private reply Automatos does not find for them; a book item that is not the caller's own or in their group's book as they see it |
| `book_full` | 409 | `POST /v1/book` or a copy when the person holds 100 items |
| `programmes_full` | 409 | `POST /v1/programmes` when the person holds 5, and it is not one of them |
| `challenge_settled` | 409 | A swap when the week has no challenge, someone has done it, or it was swapped already |
| `shared_consent_required` | 403 | Training together or a group's dinners without the wording `2027-06` on record |
| `already_open` | 409 | The person is in a room already |
| `too_late` | 409 | The room started more than ten minutes ago |
| `not_yours` | 403 | A room's start by someone who did not open it; a group's dinners, or a thing on their list, that is someone else's |
| `already_shared` | 409 | The group has dinners for that week, and the call did not ask to take their place |
| `list_full` | 409 | 40 things added are on a group's list |
| `draft_failed` | 502 | A coach's draft that did not fit the schema twice |
| `not_found` | 404 | No such route |
| `not_ready` | 503 | `/readyz` cannot reach the database; or a stream (`/live`) on a server with no connection of its own to listen on |
| `automatos_unavailable` | 502 | Automatos did not take a call the route needed (the consent record, the erase, a report); what the server keeps is kept |
| `server_error` | 502 | Clerk could not be asked (or failed in the last 5 seconds), or the unknown-key-id limit is reached (below). Never a 401 or a 429, so an outage never signs anyone out. Also delete all when Clerk did not delete the account |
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
asks for). A token that carries an expiry must carry its issue time too, and live at most an hour
between them (`TOKEN_LIFETIME_MAX_S`; Clerk's session tokens live 60 seconds): that bound is how
long delete all keeps an account's hash (below). Otherwise the answer is 401
(`src/clerk/token-shape.ts`).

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

## The website

`site/` is Fourteen's public website, plain HTML, CSS and browser modules with no build step and no
library, served at `/` by `src/routes/site.ts`. Every file in the folder is public. The page loads
nothing from anywhere else (the fonts are the app's own, cut to the letters a page needs), sets no
cookie, sends nothing a visitor types, and keeps one thing in the browser: the look they picked.

- `index.html` holds the words. `__ORIGIN__` becomes `INVITE_LINK_BASE_URL`, and `__JOIN__` becomes
  `JOIN_URL` in `src/routes/site.ts`: the contact page until there is a public test link.
- `css/base.css` holds the app's four looks, each by night and by day, and `css/depth.css` their
  raised keys, wells and lit lamps. The values are the app's own (`src/styles/tokens`), held to it
  by `scripts/__tests__/site-look.test.ts` at the repository's root. `js/` has one module for each
  part of the page.
- `img/app/` holds what the two phones show: the app's own Today and Group screens, drawn in a browser
  from `src/today` and `src/chat` with a made-up group, 402 by 874 points at twice the size, one for
  each look by night and by day. A change to either screen's design leaves them behind: draw them
  again, and never from a real group.
- The policy refuses an inline script or style, so none is written: `src/__tests__/site.test.ts`.
- The try-it week counts as the server scores: `src/__tests__/site-week.test.ts` holds the two
  together, so a change to the scoring rules changes `site/js/score.js` too.
- `img/og.png` is the picture a shared link shows (1200 by 630): the hero by night.

## Limits

- **Per person**, on every signed-in route: a burst of 30 requests, one coming back every 2
  seconds, kept per Clerk user (`src/http/person-limit.ts`). Every person will share one Automatos
  server key and one Clerk secret key, so one person's loop must not spend everyone's.
- **Per address**, on the open routes (`/healthz`, `/readyz`, `/j/{code}`, the three legal pages
  and the two `/.well-known` files): 60 requests a minute from one address
  (`src/http/address-limit.ts`). The public website's files have a count of their own, 1200 a
  minute: one view of the page loads about thirty.
- **Wrong codes**, on `GET /v1/invites/{code}`, `POST /v1/invites/{code}/join` and `POST /v1/leagues/join`
  together (`src/http/wrong-code-limit.ts`): 10 answers of 404 (`invite_not_found`, `league_not_found`) to one person, or 30 to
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

- **Coach turns** (`src/chat/turn-guard.ts`, `src/chat/coach-store.ts`), held in the database so
  they hold across replicas: one turn at a time a person (a lease of 5 minutes at most, freed on
  its own if a server stops), and `CHAT_TURNS_PER_DAY` turns in any 24 hours (429 with
  `Retry-After`). A forget-all is one at a time a person too. Group posts: a burst of 20, one
  coming back every 3 seconds, per person, on top of the per-person limit.
- **Writes** to the sharing, notification, push-token, leave, remove, block, report and
  delete-all routes, and the photo routes but the read: one bucket a person, a burst of 10, one
  coming back every 6 seconds, on top of the per-person limit. **Uploads**: 30 photos or 40 MiB a
  person in any 24 hours, counted in the database (`photo_uploads`; 429 with `Retry-After`). **Reports**: `REPORTS_PER_HOUR` a person in any hour, counted in the
  database (429 with `Retry-After`).
- **Training together** (`src/routes/together.ts`): opening, joining, starting and leaving are writes,
  as above; the move a person is on has a bucket of its own instead, one a second.
- **A group's dinners** (`src/routes/dinners-shared.ts`): writes, as above, but a tick, which only the
  per-person limit holds: a phone back from a shop with no signal sends a list's worth at once.
- **Recipe pictures** (`src/routes/recipe-pictures.ts`): 120 at once a person, one coming back every
  quarter of a second. The one route whose limit is in place of the per-person limit (`ownLimit` in
  `src/routes/v1.ts`): a list of the library's recipes asks for each one's small picture, which must
  not use up what every other call needs.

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
| `AUTOMATOS_SERVER_KEY` | yes | The product's server key (`ak_srv_…`, with the scopes below). In the host's settings only: never in a file, a build setting or a log |
| `AUTOMATOS_RETENTION_DAYS` | yes | Days Automatos keeps a person's memories, private chats and own words in the group, 1 to 3650, sent with each consent record. The privacy policy says 90 (`src/legal/words.ts`): change both together |
| `INVITE_LINK_BASE_URL` | yes | The https address invite links start with (a link is `<this>/j/<code>`); this server serves `/j/` |
| `PORT` | no | The port to listen on. Default 8080 |
| `CLERK_AUTHORIZED_PARTIES` | no | Comma-separated origins a token's `azp` may name, at most 20. Not set: no `azp` check |
| `CLERK_WEBHOOK_SECRET` | no, for now | The signing secret of the Clerk webhook endpoint (`whsec_…`). Checked when set; used once the `user.deleted` webhook arrives |
| `AUTOMATOS_AGENT_AUTO_ID` | yes | The public id (UUID, as Studio shows it) of the Auto agent |
| `AUTOMATOS_AGENT_TRAINER_ID` | yes | The public id of the trainer agent |
| `AUTOMATOS_AGENT_CHEF_ID` | yes | The public id of the chef agent |
| `AUTOMATOS_AGENT_PHYSIO_ID` | no | The public id of the physio agent. Not set: the server has no Physio (`src/chat/coaches.ts`): `physio` is refused everywhere as an unknown name, left out of `capabilities.coaches`, and its agent is taken out of every room at the room's next sync |
| `AUTOMATOS_AGENT_SLEEP_ID` | no | The public id of the sleep agent, the same way |
| `OFFER_APP_NAME` | no | The other app the offer card names, 1 to 40 characters on one line (`src/offer.ts`). `GET /v1/me`'s `offer` is null unless it and one address are set |
| `OFFER_APP_IOS_URL` | no | That app's App Store page: https on `apps.apple.com` only, no sign-in or fragment. Another host stops the server, named |
| `OFFER_APP_ANDROID_URL` | no | That app's Google Play page: https on `play.google.com` only, the same way |
| `CHAT_TURNS_PER_DAY` | no | A person's coach turns in any 24 hours, 1 to 10,000. Default 60 |
| `EXPO_PUSH_URL` | no | Expo's push service, https with no sign-in, query or fragment. Default `https://exp.host/--/api/v2/push` (`/send` and `/getReceipts` hang off it) |
| `EXPO_ACCESS_TOKEN` | no | Expo's access token, sent as the bearer when the project requires one. A secret: never logged |
| `REPORTS_WEBHOOK_URL` | no | The named contact's https address: each new report posts `{reportId, kind, reason, time}` to it. A secret: never logged. Not set: the report is kept and logged |
| `REPORTS_PER_HOUR` | no | A person's reports in any hour, 1 to 1000. Default 10 |
| `REPORT_RETENTION_DAYS` | no | Days a report is kept, 1 to 3650. Default 90. The privacy policy and the delete-account page say 90: change them together |
| `COACH_PHOTOS` | no | `on` or `off`. Default off. On: Chef's private thread takes a food photo, Chef drafts a recipe from one, and a group post that mentions a coach takes one, sent to Automatos as a picture (`src/photos/coach-picture.ts`). Off: no coach is ever sent a picture. `GET /v1/me` tells the app (`capabilities.chefPhotos`) |
| `WGER_BASE_URL` | no | Where the pictures of the moves are fetched from: wger's https address, a name (never an IP number), no sign-in, query or fragment. Default `https://wger.de` |
| `CATALOGUE_URL` | no | Fourteen's own copy of wger's catalogue (PRD-005), where the recipes' figures read a food's values and the moves library its moves: its https address, a name (never an IP number), no sign-in, query or fragment. Not set: every figure is null, the moves library is empty and nothing is called |
| `ANDROID_CERT_SHA256` | no | The Android app's signing certificates' SHA-256, comma-separated, 1 to 4: each 32 bytes as hex pairs joined by colons (`AB:CD:…`), in either case, colons optional; kept upper-case, a repeat once. List both the EAS upload key's and Google Play's app signing key's (they differ). Not set: `/.well-known/assetlinks.json` lists none, so Android opens invite links in the browser |

**Automatos's address, key and retention are required** because every route but two waits on
consent, and consent is recorded in Automatos. Nothing calls Automatos at start: the first call is
a person's `POST /v1/consent`, or the round-up once a group's week is due. **The three agents'
ids** are required: a missing one stops the server, named. Physio's and Sleep's are optional, and
checked as the three are when set; a room made before they were set gains their agents at its next
sync. `CLERK_WEBHOOK_SECRET` is optional
until the webhook's story.

## What must be true before the server runs

Settings alone are not enough. In Automatos, before the first person signs in:

- **The server key's scopes**: `memory:write` (consent, forgetting, delete all's erase),
  `memory:read` (listing memories), `agents:chat` (private turns and the pint button), `rooms:read`,
  `rooms:post` and `rooms:manage` (the group chat, the round-up, and deleting a group's room), and
  `reports:write` (a report of a coach's private reply). A missing scope shows as `502
  automatos_unavailable` on the routes that need it, and `automatos.failed` with `kind: refused`
  in the log.
- **The two core flags** on the Automatos install: `ROOMS_ENABLED` and `PRODUCTS_ENABLED`. With
  either off, the chat and the round-up fail as above; private turns and memories still work.
- **Three lean agents**, Auto, the trainer and the chef, made in the workspace the key belongs to,
  each able to answer (a model set, nothing that needs a person to approve a step), with their
  public ids in the three settings; and the physio and the sleep agents, made the same way, before
  their two optional settings are set.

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
person's and the group's ids: never the date, the answer or the session). A season's events hold
the group's id (and the person's, for the owner's own changes), never its dates: `season.added`,
`season.moved` and `season.begun` (its `season` line written).

The chat's events never hold a word of a message, a reply, a memory or a name: `coach.turn` and
`coach.turn_failed` (the coach and the failure's code), `room.made`, `room.synced` (counts),
`room.posted`, `room.read_failed`, `room.sync_failed`, `memory.forgotten`, `memories.listed`,
`memories.forgotten` (counts), `pint.pressed` (`kind`: `auto` or `group`), `pint.acknowledged`,
`crown.written`, `round_up.written`, `round_up.posted`, `round_up.failed` and `job.failed`, and
`automatos.failed` with `call` naming the call. The chat tests send marked words and read the log
lines for them.

Slice D's events hold ids, kinds and counts only: `sharing.set`, `notifications.set`,
`push_token.set` (`kind`: the platform; never the token), `push_token.deleted`, `push.sent` (the
group, the kind, the count of messages), `push.failed` (`kind`), `push.token_dropped`,
`push.receipts`, `group.left`, `member.removed`, `group.gone`, `room.deleted`, `room.owed_failed`
(`kind`, the error's class in `call`), `room.owed_overdue` (an error: `kind`, days owed in
`count`), `limit.reached` with `call: pint` (a press past 30 in an hour), `erase.step`
(`call`: `begun`, `automatos` or `clerk`), `erase.done`, `erase.failed`, `block.set`,
`block.removed`, `live.listening` (`count`: the attempt), `live.lost` (`kind`), `live.failed` (the
group, `kind`, `call`), `report.received` (`kind`: the target), `report.webhook_failed` (`kind`, status:
never the address), `reports.deleted` (a count) and `later.failed` (work after an answer).

PRD-002 part B's events hold ids, kinds and counts only, never a title, a note or a word of a
draft: `draft.made` (the coach, `kind`: `workout`, `recipe`, `dinners` or `programme`, `count`: the asks), `draft.failed`
(`kind`: the kind, `no_food` or the stream's error code), `dinners.kept`, `dinners.deleted`,
`dinners.expired` (a count), `programme.kept`, `programme.deleted`, `book.added`, `book.copied` (`kind`), `book.deleted`,
`book.shared`, `book.unshared`, `challenge.set` and `challenge.swapped` (the group, `kind`),
`cheer.set`, `cheer.removed`, `plan.set`, `plan.removed` and `plans.deleted` (a count).

PRD-004's week events hold the person, a group and counts, never a date, a part of the day or a kind
of night: `week_plan.set`, `week_plan.day_removed`, `week_plans.turned` (a count), `big_night.told`,
`big_night.removed` and `big_nights.deleted` (a count).

Photos' events hold ids, kinds and counts only, never a byte, an alt text or a caption:
`photo.uploaded`, `photo.attached` (`kind`: `chat` or `check_in`), `photo.deleted` and
`photos.expired` (a count).

PRD-003's events never hold a figure: `weight_share.set` and `weight_share.removed` (the person and
the group only, never the percent or the figure that counts), `weight_shares.expired` (a count); `activity_share.set` and `activity_share.removed` (the person, the
group and the kind, never the total), `activity_weeks.expired` (a count). A
coach turn with the week logs as any turn: the sentence and its figures are in no line, error or
table (`src/__tests__/coach-week.test.ts`).

PRD-004's "training now" and weekly counts: `training_now.told` (the person, and how many of their
groups), `training_now.expired` (a count), `counting.set` (the person only, never which way),
`usage.totalled` (how many groups had a week counted) and `usage.expired` (a count). A mark that
fails is `later.failed` with `call: usage-mark` and the error's class; a group's count that fails is
`job.failed` with `call: usage-totals`, the group and the class.

A league's events (`league.created`, `league.joined`, `league.left`, `league.team_removed`,
`league_count.set`) hold the person and their own group, never a code, a name or another team;
`league_crown.written` and `goals.expired` hold a count. `goal.set`, `goal.removed`, `goal_share.set`
and `goal_share.removed` hold the person and the group, never a title, the money or a figure.

PRD-009's: a group's dinners shared and taken away are `dinners.kept` and `dinners.deleted` with the
group beside the person, and its old weeks `dinners.expired` (a count), never a dish or a thing on
the list. A room's stream that could not be read is `live.failed` with `call: room`. A recipe picture
left out at the start is `recipe_picture.left_out` (`kind`: `list`, `entry`, `twice`, `file`,
`not_jpeg`, `pixels` or `bytes`; the recipe's id in `call` when its entry could be read).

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
| `seasons` | A group's seasons: `starts_on`, `ends_on`, `sessions_target` and `dry_days_target` (null: proposed), `forfeit`; `added_at`, when the owner added it (null: the season the group started with; `migrations/1797206400006_fourteen-seasons.sql`), and `added_by`, that owner (an add sent again is matched by it) | A season under 2 or over 92 days; a target outside 1 to 1840; a forfeit over 120 characters; two seasons of a group that share a day (`seasons_apart` trigger: it locks the group's row, then looks, so two adds at once leave one) |
| `invites` | `code` (the key: never reused), `group_id`, `created_at`, `expires_at`, `cancelled_at` | A code of the wrong shape; a second invite of a group not cancelled (`invites_one_open`) |
| `member_targets` | One row a member a week: `from_monday`, `sessions_a_week`, `dry`, `set_at` | A `from_monday` that is not a Monday; sessions outside 1 to 7 |
| `dry_days` | One answer a member a day: `day`, `answer` (`dry` or `drink`), `answered_at` | Another answer; a second row for a day |
| `check_ins` | One a member a day: `day`, `started_at`, `minutes`, `type`, `source` (`health` or `manual`), `recorded_at` | Minutes outside 20 to 600; an unknown type or source; a second row for a day |
| `groups.banter` | The banter level (`migrations/1797206400003_fourteen-chat.sql`, as are the rest below) | Anything but `gentle`, `banter` or `merciless` |
| `coach_threads` | Which Automatos conversation carries a person's thread with each coach. No words | An unknown coach; a conversation id of the wrong shape |
| `turn_leases` | One turn, one forget-all and one consent call to Automatos at a time a person: a token and when it runs out (`consent`: `migrations/1797206400005_fourteen-wave-one-fixes.sql`) | An unknown kind |
| `coach_turns` | When each of a person's turns started, for the turns-a-day limit. No words | |
| `group_rooms` | A group's room id, what the server last put in it (`synced`), `changed_seq` (moved on every write into the room), `watch_until`, `claimed_at` | A room id of the wrong shape |
| `chat_events` | The event lines: `seq` (orders them for polls; a changed line takes a new one), `type`, the member, `day`, `week_monday`, `data`, `removed_at` | An unknown type; a member line with no member; a week line with no week; a second check-in line a member a day; a second crown or round-up a group a week |
| `pint_presses` | Every press: when, its day in the group's zone, `tell`, `acknowledged_at` | An unknown `tell` |
| `round_up_asks` | The ask to Auto for a week's words: `attempts`, `next_try_at`, `message_id`, `done_at` | More than two attempts |
| `people` (slice D) | `friends_check_ins`, quiet hours (`quiet_on`, `quiet_from`, `quiet_to`: minutes of the group's day), and delete all's marks: `erasing_at`, `automatos_erased_at`, `clerk_deleted_at`, `erase_claimed_at` (`migrations/1797206400004_fourteen-sharing-push-leaving.sql`, as are the rest below) | Minutes outside the day; a window that starts where it ends |
| `members` (slice D) | `shares_check_ins`, `shares_dry_days`, `tell_on_check_in`, `muted` | |
| `chat_events` (slice D) | A `left` line; a tombstone (a removed line with no member or day) after delete all | |
| `group_bans` | A person the owner removed, by group | |
| `room_posts` | Which member wrote each message the server posted into a room (no words), so a quote of a blocked person's message can be hidden | |
| `blocks` | Who blocked whom, by person | Blocking oneself |
| `push_tokens` | Expo push tokens: the person, the platform, when registered | A token that is not an Expo push token's shape; an unknown platform |
| `pushes` | What was pushed to a person: the kind, the group's day, the time. Never words. Kept two days | An unknown kind |
| `push_tickets` | Expo's ticket for each push to a token, until its receipt is read | A ticket id of the wrong shape |
| `push_days` | The claim for a group's once-a-day push (`trained_today`, and `plan` for a day's first plan) | |
| `erased_accounts` | For an account whose data was deleted: a SHA-256 of its Clerk user id (never the id), until no token made before the delete can still be accepted (an hour and two minutes), so such a token is answered 401 and makes no person | A hash of the wrong shape |
| `chat_events`, `room_posts` (fixes) | An index on `member_id` each (`migrations/1797206400005_fourteen-wave-one-fixes.sql`, as are the rest below) | |
| `pint_presses` (fixes) | `answered`: the presses Auto answered | |
| `rooms_owed` | A call to a group's room in Automatos still owed: `delete` (the group went with its last member) or `sync` (a member left), the room id, the group (a `sync`'s only), since when, tries, the next try and the last daily error. No person id | An unknown kind; a `delete` with a group or a `sync` without one; a room id of the wrong shape; a second row for one room and kind |
| `request_marks` | One row a running group post with no coach: a token, the person, when it runs out (two minutes). Several a person at once; delete all waits while one is held | A person who does not exist |
| `season_on(group, day)` | The function that is THE current season of a group on a day of its clock (the day worked out in the group's zone by the caller): the one holding it, else the earliest to come, else the last that ended. Every query that means "the season" reads it (`src/groups/current-season.ts`) | |
| `chat_events` (seasons) | A `season` line, keyed by its first day in `day`, naming no member. Crown and round-up lines, and `round_up_asks`, keep their week in `week_monday`, which now holds the first day of the season's week (the Monday, or the season's first day for a short first week), so two seasons sharing a calendar week never share a key | A season line with no day; a second one for a group and day |
| `reports` | A report: the reporter, the group, the target (`message`, `event` or `private_reply`) and its id, the author (person or coach), the words as they stood, the reason, the note, Automatos's answer, the time | An unknown target or reason; a note over 500 characters; a second report of one item by one person |
| `chat_events` (PRD-002) | The `book`, `plan`, `challenge_set` and `challenge_done` lines (`migrations/1797292800000_fourteen-every-day-lines.sql`); `season` is also a known type, for the seasons work | A challenge line with no week; a plan with no day; a member line of these types with no member, but a challenge's |
| `pushes`, `push_days`, `reports` (PRD-002) | The `challenge_set`, `cheer` and `plan` kinds; the `plan` once-a-day claim; the `book` report target | |
| `book_items` | A person's workouts and recipes (`migrations/1797292800001_fourteen-book.sql`): `kind`, `content` (the checked JSON), `written_by` (a coach only when a draft receipt proves it), `created_at`; until the several-groups migration, the membership it is shared under, with when (null: not shared) | Content over 16 KB; an unknown kind or writer; a share with no time; a second `book` line for one item |
| `challenges` | One a group a week (`migrations/1797292800002_fourteen-challenges.sql`): `week_monday` (the week's first day in its season, the key the crown and round-up use), `kind`, `swapped`, `set_at`. No person | An unknown kind; a second `challenge_set` line a week, or a second `challenge_done` a member a week |
| `draft_receipts` | The server's witness of a coach's draft (`migrations/1797292800001_fourteen-book.sql`): person, coach, kind, a SHA-256 of the content, when. No word. Deleted after a day | An unknown coach or kind; a hash that is not 64 hex characters |
| `dinner_weeks` | Chef's dinners a person kept for a week (`migrations/1797724800003_fourteen-dinners-and-programmes.sql`): the week's Monday, `content` (the checked JSON, the shopping list in it), `written_by` (`chef` only when a draft receipt proves it), when. No tick of the list. Deleted 14 days after the week | A second row for one person and week; a week that does not start on a Monday; content over 48 KB |
| `programmes` | The programmes a person kept (the same migration): `content`, `written_by` (`trainer` by the same rule), when. No step and no kilo | Content over 48 KB |
| `cheers` | One a member a line (`migrations/1797292800003_fourteen-cheers-and-plans.sql`): the line, the member, when | A second cheer of one line by one member; a second `plan` line a member a day |
| (the live chat) | Triggers only, no table or column (`migrations/1797465600003_fourteen-live.sql`): `chat_events`, `cheers`, `photos` shown in the chat, `group_rooms.changed_seq`, `members.left_at`, `shares_check_ins` and `stepped_back_at`, and `people.erasing_at` notify the group's id | |
| `cheers_pushed` | That a member's cheer of a line was pushed, once ever (`migrations/1797292800003_fourteen-cheers-and-plans.sql`): the line, the member. Goes with the line and the membership | A second mark of one line by one member |
| `members` (several groups) | `members_one_current_group` gone: one current membership a person and group (`members_one_current_membership`), and `members_person_cap`, a trigger that locks the person's row and counts their current memberships (`migrations/1797465600000_fourteen-several-groups.sql`, as are the rest below) | A second current membership in one group; a sixth current group |
| `book_shares` | An item shared into a group: the item, the membership that shared it, when; the shares that `book_items.shared_member_id` and `shared_at` held are carried over. Those two columns stay, read by nothing here, only so that the version before this one keeps answering while this one is deployed: a later migration drops them. Goes with its item and with its membership | A second share of one item by one membership |
| `chat_events` (several groups) | One `book` line an item and group (`chat_events_one_book_line`) | A second `book` line for one item in one group |
| `members.stepped_back_at` | When the member stepped back, null when not (`migrations/1797465600001_fourteen-step-back-and-percent.sql`). Read only through `src/groups/sharing.ts` | |
| `weight_shares` | One shared percent a membership: the season, the week of the last update, `counts` and `base` (the figure that counts and where the week started, in tenths of a percent). Never the percent sent, never kilos. Goes with the membership, on a stop, when the group's next season begins and 30 days after the season ends | A figure outside -5.0 to 30.0 or lower than a week allows (`weight_shares_within_a_week`) |
| `activity_shares`, `activity_weeks` | Steps and distance shared (`migrations/1797638400000_fourteen-steps-and-distance.sql`): a switch a membership and kind, and one total a membership, kind, season and week (0 to 2,000,000), dropped with the switch, the membership or the season. Never a single reading; nothing derived | A kind but `steps` or `distance`; a total out of range; a total with no switch |
| `leagues`, `league_teams`, `league_counts`, `league_crowns` | Leagues (`migrations/1797724800002_fourteen-leagues-and-goal.sql`): the league, its first Monday, weeks and code; each group's team under an id of its own, with the order they joined in, whether it left, was taken out or moved on; who said "Count me in" (a membership and a team); and the weeks whose crown has been given, with the winners' names as their lines said them. No score is kept | A first day that is not a Monday; weeks but 4, 6 or 8; a code used before; a group in two leagues at once; a team with its group's id |
| `together_rooms`, `together_people` | A room a group trains in (`migrations/1798156800000_fourteen-together.sql`): the workout as it was read, whether it is the library's and whose it is when not, who opened it, its state and times; and each membership in it: state, step and times. Never a weight, a heart rate or a move skipped. Written by `src/together/store.ts`; deleted a day after the room is over | A state not on the list; a start or an end that does not fit the state; a step over 360; the same membership twice in a room |
| `group_dinners`, `group_dinner_items` | A week's dinners a member shared with a group (`migrations/1798156800001_fourteen-group-dinners.sql`), and its one list: each thing, who added it, who ticked it and when it was last ticked or unticked. Written by `src/dinners/group-store.ts`; deleted 14 days after the week | Two a group a week; a week that does not start on a Monday; an aisle not on the list; a name on a thing nobody ticked |
| `group_goals`, `goal_shares` | The season's goal (title, money sign, figure to reach, when it was reached) and one whole figure a membership. Never a drink or what one costs | A second goal a season; money but €, £ or $; a figure over 100,000; a figure with no goal |
| `coach_threads`, `reports` | `physio` and `sleep` added to the coaches the two checks take (`migrations/1797465600002_fourteen-more-coaches.sql`) | An unknown coach |
| `members.tell_on_start`, `people` (training now) | The two switches (`tell_on_start` off, `friends_training_now` on), and `training_told_at`: when the person's groups were last pushed about a start, emptied after 3 hours (`migrations/1797724800004_fourteen-usage-and-training-now.sql`, as are the rest below) | |
| `training_now` | One start a membership, with when. Deleted after 2 hours, with the switch and with the membership | A second start of a membership |
| `usage_marks` | One row a membership and week (`week`, its Monday on the group's clock): `opened`, `checked_in`, `answered_dry`, `used_coach`, yes or no. No time. Deleted when the week's totals are written, when the person turns counting off, and with the membership | A week that is not a Monday; a second row for a week |
| `usage_totals` | By `cohort` (the Monday of the week the groups were started), `size_band` and `week_number`: `groups`, `members` (the people counted) and how many had each mark. No group, person or name. Kept two years | A mark counted more often than there are members; an unknown band |
| `people`, `groups` (the weekly counts) | `counting_off`, and `counting_since` (when it was last turned back on); `groups.usage_counted_to`, the last week counted, so none is counted twice | |
| `week_plans` | A day of a member's week plan that is not a plan yet (`migrations/1797724800001_fourteen-week-plan-and-big-nights.sql`, as is the next): the day, the part of the day, the kind of session or null. Goes with the membership, at noon the day before (it becomes its `plan` line) and once the day has gone by | A second row a member a day; an unknown part or kind |
| `catalogue_foods` | A food's values read from the catalogue, by its number there: `energy` (kcal per 100 g) and `protein` (g per 100 g), each null when it has none, and `read_at`; a food the catalogue does not have is not kept, so it is asked again next time; read again after 30 days (`migrations/1797724800006_fourteen-catalogue-foods.sql`). No person | A number under 1; a value out of range |
| `library_moves`, `library_pictures`, `library_reads` | The moves library (`migrations/1797897600000_fourteen-moves-library.sql`): each move of the copy that may be shown (its name and the name's key, muscles, `also`, kit, steps, the credit of its words, its picture's uuid, address and credit, `read_at`); the pictures read from the copy by wger's uuid, with an `id` of their own; and one row, the job's place and claim. No person | A name over 100 characters; a picture without its whole credit; steps that are not 1 to 20 lines; a second `library_reads` row |
| `book_library` | The recipes and workouts library (`migrations/1797984000000_fourteen-book-library.sql`): an item's id, `kind`, `written_by` (`chef`, `trainer`, or `app` for one that came with the app), a recipe's `course`, a workout's `kit`, `focus` and `check_in`, and `content` (the book's JSON). Its rows come from migrations only. The same migration adds the `library` report target. No person | An id that does not start with who wrote it, or over 64 characters; an unknown word in any of them; a recipe with no course or a workout with no kit, focus or check-in, or either with the other's; content over 16 KB |
| `big_nights` | A night told to the membership's group: the date, the kind, its line, when it was told, when its 16:00 push was claimed. Goes with the membership, with its line, and two days after its date | A second row a member a day; an unknown kind; a second row for one line |

Every table that names a person or a member is deleted with them (`ON DELETE CASCADE`), but
`reports`, which keeps its words with the reporter and the author set to null, and `seasons.added_by`,
set to null (the season stays the group's).

### Adding to the recipes and workouts library

An item is a coach's own answer, and nobody edits its words: one that is not right is asked for
again. To add some, or to put a coach's new version in place of an old one:

1. Ask Chef or Trainer for it in Automatos, in the words a draft is asked for in (`firstWords`,
   `src/drafts/asks.ts`), and read the answer as a draft's is (`readAnswer`, `src/drafts/read.ts`).
2. Look at a recipe's foods: every ingredient with an amount has one, each number is that food in
   Fourteen's copy with the usual values for it, and the grams are ordinary UK sizes (a tin of
   chickpeas drained 240 g, an onion 150 g, a garlic clove 5 g, a tablespoon of oil 14 g, a thumb of
   ginger 15 g, a lemon's juice 35 g).
3. Write a new migration, never a change to one that has run. A new item is a row on a line of its
   own, in the columns and the `$item$` quotes the first one has: the app's tests read them so. Its id is
   who wrote it and its title's words, joined by dashes; its title is one no other item has, as a saved
   workout finds its check-in by it. An id never comes to name other words, as a report of an item is
   kept by its id, once a person: a coach's new version is a new row under an id of its own (the old
   one's and `-2`), with a `DELETE` of the old row. The Down undoes each.
4. Put the new counts in `src/__tests__/book-library.test.ts`, then run the server's tests and the
   app's: `src/book/library/__tests__/content.test.ts` in the app holds every item to the phone's schema
   and safety gate, and to the words no recipe or workout may have.
5. When a new workout names a move the moves library has under another name, add the name to
   `src/library/other-names.json`.

### The library's recipe pictures

Two JPEGs a recipe in `assets/recipes/`, `<recipe id>.large.jpg` (1200 by 675, at most 150,000
bytes) and `<recipe id>.small.jpg` (240 by 240, at most 15,000 bytes), with their camera and editor
metadata taken out, and an entry in `assets/recipes/pictures.json`, a JSON list:

```json
[{ "id": "<recipe id>", "alt": "<what VoiceOver reads, 1 to 200 characters>", "model": "<the model that made it>" }]
```

From the first entry in the list, `src/__tests__/recipe-pictures-complete.test.ts` fails unless
every library recipe has a picture and every entry is a library recipe's, so they go in together; a
recipe added later brings its picture with it, and one taken out takes its entry and files with it.
The server reads and checks them once at the start (`src/book/pictures.ts`): one that is wrong is
left out and logged (`recipe_picture.left_out`), and never stops the server. A picture's address is
a hash of its bytes, so a changed file has a new address.

## Jobs

One timer in `src/main.ts` runs `src/jobs.ts` every minute; each job is safe on two replicas at
once by a claim in the database, and one's failure never stops the others:

- **Warm-ups** (`src/groups/warm-up.ts`): a group with a season to come and none running gets a
  warm-up until it, so nothing in the app waits for a date. The group's row lock comes before the
  look, so two servers add one. Starting a group and adding or moving a season do it at once.
- **Season lines** (`src/groups/season-lines.ts`): a season the owner added, or the one a group was
  started with when a warm-up ran before it, gets its `season` line once its first day has begun on
  the group's clock. The line's unique index is the claim, so two servers write one; the route
  writes it at once for a season that starts today. Never for a warm-up, nor for a season that began
  the day the group was made.
- **The round-up and crowns** (`src/chat/round-up.ts`), as before, for every season of a group
  begun and ended no more than two days ago (a season's last week still gets its crown when the
  next one has begun); a posted round-up is pushed.
- **trained_today** (`src/push/jobs.ts`): from 18:00 to 19:00 on a group's clock, on a day of its
  current season, once a day (the `push_days` row is the claim).
- **Receipts** (`src/push/jobs.ts`): Expo's tickets about 15 minutes after a push, claimed in the
  database; a token Expo says is not registered is deleted. Pushes and tickets older than two days
  are forgotten.
- **Report retention**: reports older than `REPORT_RETENTION_DAYS` are deleted, with the copy of
  a reported picture (`report_pictures`).
- **Photos** (`src/photos/jobs.ts`): a photo 90 days old is deleted with its line, and one never
  used 24 hours after its upload; the upload counts older than a day are forgotten. A picture's
  bytes (`photo_blobs`, behind the `PhotoBlobs` port in `src/photos/blobs.ts`) go with its row, by
  a trigger.
- **Erases** (`src/people/erase.ts`): finishes a delete-all the server owns (above), once no lease
  or request mark of the person's is held.
- **Shared percents** (`src/weight/store.ts`): a `weight_shares` row goes once its group's next
  season has begun on the group's clock, or 30 days after its own season's last day.
- **Shared steps and distance** (`src/activity/store.ts`): an `activity_weeks` row goes once its group's
  next season has begun on the group's clock, or 30 days after its own season's last day. The switch (`activity_shares`) stays until the person turns it off,
  leaves or deletes everything.
- **League crowns** (`src/leagues/crowns.ts`): a league week final on its last team's clock gets its
  `league_crown` line in every team's timeline, and one push to the members of the teams that took it.
  The claim is the week's `league_crowns` row, in the lines' own transaction. Leagues nobody plays
  any more are deleted.
- **Goals** (`src/goals/store.ts`): a `group_goals` row goes, with its figures, once its group's next
  season has begun on the group's clock, or 30 days after its season's last day (or after it or a
  figure in it last moved, when that is later).
- **Owed room calls** (`src/groups/room-work.ts`): a room's delete or sync that failed when a member
  left is tried again, claimed in one statement that counts the try and doubles the wait (1 minute,
  then up to an hour), until Automatos takes it (a delete's 404 is done). One owed for 7 days is
  logged as an error (`room.owed_overdue`) once a day; none is dropped.
- **Pictures of the moves** (`src/moves/job.ts`), last, as it waits on another site: one exercise of
  the list a run, each about once a week, claimed in `move_fetches` so one server asks at a time. A
  failure leaves the copy kept and is logged by its kind (`move.fetch_failed`); wger turning a call
  away (401, 403, 429 or a 5xx) stops them all for a day. What the list no longer names is deleted.
- **The moves library** (`src/library/job.ts`), after the pictures, as it waits on the copy: one page
  of 50 a run, a round about once a week, claimed in `library_reads`. A page that fails is read again
  ten minutes later (a day when the copy turned the call away), logged by its kind
  (`library.read_failed`); a first page with no exercises is a failure. A round's end (`library.read`)
  deletes the moves the copy no longer gives, unless the round kept none or under half the moves held
  (`library.read_short`): then nothing is deleted. Every write names the page claimed, so a stalled
  server's late write changes nothing.
- **The library's foods** (`src/catalogue/library-foods.ts`), last, as it waits on the copy too: every
  ten minutes, the foods the recipes in `book_library` name that were never read, or not for 30 days,
  five at a time and 200 at most a run. One that cannot be read is logged as `catalogue.failed` with its
  kind and holds up no other; when none of the five can, the run ends, and the rest are asked for ten
  minutes later, beginning one food further on. It needs no claim: two servers reading one food keep the
  same values.
- **Erased accounts**: the hashes in `erased_accounts` past their time are deleted.
- **The week's challenge** (`src/challenges/week.ts`): from 08:00 on a week's first day in the
  season, however short the week, the week's row and its `challenge_set` line, then the
  `challenge_set` push; the `challenges` row is the claim. Then each group's `challenge_done` lines
  for the weeks whose check-ins can still change are put right.
- **Old plans**: plans for days more than 7 days ago (UTC) become tombstones, their cheers deleted.
- **The week plan** (`src/plans/week-job.ts`): from noon on a group's clock, each day of a week plan
  that is tomorrow there becomes a plan, with its push. Run late, a day that is today becomes a plan
  with no push and one gone by is deleted. The row deleted is the claim.
- **Big nights** (`src/big-nights/jobs.ts`): from 16:00 to 17:00 on a night's day, its one push
  (`pushed_at` is the claim); two days after its date, the night goes and its line becomes a tombstone.
- **Drafts' receipts**: receipts in `draft_receipts` more than a day old are deleted.
- **Old dinners** (`src/dinners/store.ts`): `dinner_weeks` rows go 14 days after their week's Sunday (UTC).
- **A group's dinners** (`src/dinners/group-store.ts`): a `group_dinners` row goes, with its list,
  14 days after the week's Sunday on the group's clock.
- **Rooms to train in** (`src/together/jobs.ts`): a room the clock has ended is written down as over,
  under its lock, with its line in the chat when two or more finished; a room is deleted a day after
  it is over.
- **Training now** (`src/training/store.ts`): starts more than 2 hours old are deleted, and
  `people.training_told_at` is emptied once its 3 hours are over.
- **The weekly counts** (`src/usage/jobs.ts`): each group's final weeks become totals and their marks
  are deleted, one transaction a group holding the group's row; totals past two years are deleted.

## The weekly counts and `npm run usage`

`docs/api.md`, "The weekly counts", says what is marked, who is counted and for how long; the code
is `src/usage/`. The marks are made after the answer (`mark.ts`, through `later`): one indexed read
decides, and after a person's first call of the week it is all there is. A week is counted once
whatever happens to the job (`totals-store.ts`): run twice, on two servers, after a crash halfway or
weeks late, as the group's row is held and the last week counted is kept on it.

`npm run usage` (after `npm run build`; in the deployed image, from the service's shell, as `npm run
erase` is) prints the totals, and nothing else. No route reads them. It reads `DATABASE_URL` only,
on one connection of its own, and writes nothing. `npm run usage -- --weeks 12` prints weeks 1 to 12.
The figures below are made up:

```
Started in the week of 2027-01-11: 2 groups, 9 people
  week  groups  people  opened  checked in  dry answer  coach
     1       2       9    100%         78%         67%    44%
     2       2       8     88%         63%         50%    25%

Every group together, by week since it was started
  week  groups  people  opened  checked in  dry answer  coach
     1       2       9    100%         78%         67%    44%
     2       2       8     88%         63%         50%    25%

A share is of the people counted that week: …
```

What a share is of: the people **counted** that week, not the members. They were in the group when
the week was counted, had joined, agreed to `2027-05` and not turned counting off by the week's end.
So read three things with care. A person who left is in no week counted after they left, so a share
is of those who stayed; watch `people` fall from week to week beside it. A group where nobody is
counted is in no line. And a cohort older than the wording says the week it was first counted in, not
how many it started with.

The size bands are in `usage_totals` (a group of one has a band of its own, `1`), not in the
report, which adds them together: a group that grows moves band, so a band is not the same groups
from week to week.

## Push

`src/push/`: Expo's push service by `fetch` (`expo.ts`, no SDK), the rules (`rules.ts`), the send
(`send.ts`) and the jobs. A push is sent after the route has answered; a failure is logged by its
kind and dropped. The title is the group's name, the body fixed words (`words.ts`), `data` is
`{kind, groupId, id?}`. Every message also carries `channelId: "group"` (`PUSH_CHANNEL_ID`: Android
shows a push only through a channel the phone has made, and the app makes this one) and
`priority: "high"` (Expo's default already on iOS; on Android it wakes a sleeping phone). iPhone
and Android tokens are one path: the same message, and `DeviceNotRegistered` drops either. The
rules and the cap of 12 a person a day are in `docs/api.md`, "Push".

## Reading a report

The named contact reads a report, and a reported picture, from the database by hand:
[docs/reading-a-report.md](docs/reading-a-report.md) has the exact SQL, and a server test runs it.
Reports are deleted after `REPORT_RETENTION_DAYS`, with their pictures.

## Checks

Run from `server/`:

| Command | What it does |
| --- | --- |
| `npm ci --ignore-scripts` | Installs from the committed `package-lock.json` |
| `npm run typecheck` | `tsc --noEmit` over the source and the tests |
| `npm run lint` | `eslint .`: no `console`, no `fetch` outside `src/automatos/` (and Expo's and the reports webhook's one file each), `@clerk/backend` only in `src/clerk/`, files warn over 400 lines and fail over 800, functions 50 lines, depth 4, complexity 10, type-aware rules |
| `npm test` / `npm run test:coverage` | vitest. The database is PGlite, a Postgres inside the test process, built from the migration files' own SQL (one connection: its transactions run one at a time). Clerk is the real adapter around a fake `verifyToken` (`src/clerk/__tests__/support/fake-verifier.ts`); the adapter is also tested with `@clerk/backend`'s own `verifyToken` on tokens signed in the test, with Clerk's keys answered by a stubbed `fetch`. Automatos is the real client around a fake `fetch` that answers as core's routes do, with state a test can read (`src/automatos/__tests__/support/fake-core.ts`, `fake-world.ts`): consent, memories, the chat stream, and the product rooms. Every stream's waits and the round-up's clock come from the test, so no test waits on a real timer. No socket, no server, no network. Coverage gate 80/80/80, branches 70 |
| `npm run build` | `tsc -p tsconfig.build.json` into `dist/` |
| `npm start` | `node dist/main.js` (needs the settings and a database) |

CI (`.github/workflows/server.yml`, on every change under `server/`) runs two jobs:

- **`server · typecheck · lint · test`**: the steps above. The tests need no Postgres service.
- **`server · image boots`**: builds the image and runs `scripts/smoke-image.sh` against a
  Postgres 16 service. The script holds: the first boot applies every migration and `/healthz` and
  `/readyz` answer 200; `GET /v1/me` with no token, a malformed header, and a token with a JWT's
  shape that is not a JWT each answers 401 `unauthorized` in the envelope without asking Clerk; an
  unknown path is 404; the invite page answers 200 with its policy, no cookie and no script;
  `/healthz` says `commit: null` with no `RAILWAY_GIT_COMMIT_SHA`; the live chat's own connection
  LISTENs on the real Postgres; `npm run erase -- status` runs in the image and answers `none` for
  an account the database does not hold, and a start without `--yes` is refused; SIGTERM stops the server with exit code 0 and nothing called Automatos at start; a second boot
  applies nothing; a missing or wrongly shaped setting (Automatos's included) stops the boot,
  named, never printed; the three agents' ids are required, and one without the other two stops
  the boot, naming them; and the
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

- **Clerk's `user.deleted` webhook**: deleting a person when their Clerk account goes.
