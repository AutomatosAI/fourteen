# The app's API

What the Fourteen app calls on Fourteen's own server (`server/`). The app calls nothing else. This page is the contract both sides are built against; the server owns it. A route is added here in the same pull request that adds it to the server (`server/route-manifest.json`) and to the app (`src/**/routes.ts`).

`server/route-manifest.json` is a JSON array of `{ "method", "path" }`, one for every route the server serves under `/v1`, with `{name}` for a parameter (`{ "method": "GET", "path": "/v1/invites/{code}" }`). A server test fails when it and the server's router differ.

Rules for every route under `/v1`:

- The caller is signed in: `Authorization: Bearer <Clerk session token>`. The server works out the person from the token. No route takes a person's id from the caller for "me".
- An error is `{ "error": { "code", "message", "requestId" } }`, as `server/README.md` has it. `code` is what the app switches on; `message` is for a log, never shown.
- A body that is not JSON, does not match its route, or has a field this page does not name is `400 invalid_request`.
- A path that cannot be decoded (a broken `%`-escape, such as `/j/%ZZ`) is `400 invalid_request`.
- Every route but `GET /v1/me`, `POST /v1/consent`, `DELETE /v1/me` and the two push-token routes answers `403 consent_required` until the person has agreed to a wording the server still takes (`2027-01`, `2027-02` or `2027-03`). The routes that take a photo ([Photos](#photos)) also need the wording that names photos (`2027-02` or later): `403 photos_consent_required` until then. The two things that carry a health figure ([Share as percent](#share-as-percent), [A coach and your week](#a-coach-and-your-week)) need the wording that names them (`2027-03`): `403 health_consent_required` until then. Steps and distance shared with a group ([Steps and distance shared](#steps-and-distance-shared)) need the wording that names them (`2027-04`): `403 activity_consent_required` until then. What the week ahead adds ([The wording `2027-05`](#the-wording-2027-05)) needs the wording that names it: `403 more_consent_required` until then. Training together and a group's dinners ([The wording `2027-06`](#the-wording-2027-06)) need theirs: `403 shared_consent_required` until then.
- A route in `server/route-manifest.json` that this server has not built yet answers `503 not_ready`: the app offers nothing of it.
- A person may be in several groups. A route about one group takes `?group={groupId}` ([More than one group](#more-than-one-group)).
- Times are ISO 8601 in UTC. Dates are `YYYY-MM-DD` in the group's time zone.
- No request carries a weight in kilos (PRD-001 D11). One request carries the percent change, and only while the person shares it ([Share as percent](#share-as-percent)). No request carries a single reading of steps, distance, sleep or resting heart rate: steps and distance go only as one total a week, while the person shares it ([Steps and distance shared](#steps-and-distance-shared)).
- Another member is named by a `memberId` made for that group. A person's product id (`fourteen:…`) is never sent to anyone but that person.
- Once a person's delete-all has begun ([Delete all my data](#delete-all-my-data)), every route but `DELETE /v1/me` answers them `409 erase_in_progress`.

## People and consent

### `GET /v1/me`

The person for this session, made on their first call.

```json
{
  "id": "fourteen:…",
  "displayName": "Sam",
  "consent": {
    "agreed": true,
    "version": "2027-03",
    "current": "2027-03",
    "photos": true,
    "health": true,
    "activity": false,
    "more": false,
    "shared": false
  },
  "group": { "id": "…", "name": "Sunday League", "role": "owner" },
  "groups": [{ "id": "…", "name": "Sunday League", "role": "owner", "mark": "…" }],
  "targets": { "sessionsAWeek": 3, "dry": true },
  "capabilities": {
    "chefPhotos": false,
    "coaches": ["auto", "trainer", "chef", "physio", "sleep"]
  },
  "offer": null,
  "counting": true
}
```

`displayName` is `null` until set. `consent.agreed` is true only when a wording the server still takes (`2027-01`, `2027-02` or `2027-03`) is on record on the server **and** in Automatos. `consent.photos` is true when a wording that names photos (`2027-02` or later) is on record in both places: a person who agreed only to `2027-01` uses everything as before, and is asked for the new wording before their first photo. `consent.health` is the same for the wording that names the weight percent and the week's averages (`2027-03`): a person without it is asked before either switch is turned on. `consent.activity` is the same for the wording that names steps and distance shared with a group (`2027-04`): a person without it is asked before either of those switches is turned on. `consent.current` stays `2027-03` while `2027-04` only adds to it, so an app that knows `2027-03` and not `2027-04` carries on as before. `consent.more` and `consent.shared` are the same for [the wording `2027-05`](#the-wording-2027-05) and [the wording `2027-06`](#the-wording-2027-06). `consent.version` is the last wording the person agreed to on the server, or `null` before any; `consent.current` is the wording the server asks for now. `groups` are the person's current groups, the one joined first first, `[]` when in none; `mark` is opaque and changes when something new shows to the person on that group's timeline, for the dot beside a group with news (the phone keeps the last one it saw). It does not change for what the person did themselves, nor for a check-in, a plan or a challenge done of a member who keeps their check-ins private or has stepped back: the timeline does not show it, so nothing says when they trained. A line a [block](#block) hides does not change it either. `group` is the first of them without its `mark`, `null` when the person is in none: an app older than `groups` reads it as before. `targets` is the person's latest targets (`PUT /v1/me/targets`), the same in every group of theirs, or `null` until set or while in no group. `capabilities.chefPhotos` is the server setting `COACH_PHOTOS` (off unless set): while it is false the app offers no photo to a coach. `capabilities.coaches` are the coaches this server has, in this order: `auto`, `trainer` and `chef` always, `physio` and `sleep` each when its agent is set; the app shows no other. `offer` is the app the [offer card](#the-offer) names, or `null`. `counting` is the person's own "Count me in Fourteen's totals" ([The weekly counts](#the-weekly-counts)), `true` until they turn it off, whichever wording they agreed to. An app older than a field ignores it.

### `POST /v1/consent`

Body `{ "version": "2027-03" }`. Records that the person agreed to that wording (`2027-01` and `2027-02` are still taken, from an older app; `2027-04`, `2027-05` and `2027-06`, which each add to the one before, are taken too): on the server first, then in Automatos (the end user's consent record, with the product's retention). Safe to send twice.

- `200 { "agreed": true, "version": "2027-01" }` when both are on record.
- `409 consent_version_stale` when `version` is none of the six: the app shows the wording again. An older app never sends an older version to a new person: it reads `consent.current` (`2027-03`), sees its own wording is behind, and shows "Update the app to carry on" with no Agree. A person who agreed to `2027-01` on it carries on as before (`agreed` stays true), with no photos. `2027-03` only adds to `2027-02`, so a person who agreed to either older one is never stopped. A later agreement never takes an earlier one away: sending an older version after a newer one changes nothing.
- `502 automatos_unavailable` when the server's record was kept and Automatos did not take it: the app offers "Try again", and the same call finishes it.
- `503 automatos_busy` with `Retry-After` while another `POST /v1/consent` of the person is still recording the consent in Automatos: the server's record is kept, and the same call finishes it.
- `400 invalid_request` when `version` is missing or not a string.

#### The wording `2027-05`

`2027-05` only adds to `2027-04`: the week plan, big nights, Chef's dinners and programmes the server keeps, "Count me in" a league, the goal's figure, "training now" and the weekly marks. `consent.more` is true when it is on record in both places. `consent.current` stays `2027-03`, for an older app. A new person on an app that holds it agrees to it at the start; a person already in is shown its lines once on Today, and again at the first thing that needs it.

These answer `403 more_consent_required` without it: `PUT /v1/week-plan`, `PUT /v1/big-nights/{date}`, `POST /v1/dinners/drafts`, `PUT /v1/dinners/{week}`, `POST /v1/programmes/drafts`, `POST /v1/programmes`, `PUT /v1/me/league-count` with `on: true`, `PUT /v1/me/goal-share`, and `PUT /v1/me/sharing` that turns `tellOnStart` on. Reading, taking back, deleting and turning off never do. A person without it is in no weekly mark and no total.

#### The wording `2027-06`

`2027-06` only adds to `2027-05`: what the group sees of a person who trains together with it or shares their dinners, and how long the server keeps either (PRD-009). `consent.shared` is true when it is on record in both places. `consent.current` stays `2027-03`, for an older app. A new person on an app that holds it agrees to it at the start; a person already in is shown its lines at the first thing that needs it, and nowhere before. `consent.shared` is absent from a server before it, and the app then offers neither thing.

These answer `403 shared_consent_required` without it: `POST /v1/together`, `POST /v1/together/{id}/join`, `PUT /v1/groups/current/dinners/{week}`, `POST /v1/groups/current/dinners/{week}/list` and `PUT /v1/groups/current/dinners/{week}/list/{itemId}`. Reading, starting, progress, leaving, taking off and taking back never do. The pictures of recipes and workouts need no wording: nothing about a person is in them.

### `PUT /v1/me/counting`

Body `{ "on": false }`. "Count me in Fourteen's totals", for the person, in every group. `204`, also when it was already so. Any agreement will do: it does not need `2027-05`. `GET /v1/me` says how it stands (`counting`). What it counts, and what turning it off deletes, is [The weekly counts](#the-weekly-counts).

### `PUT /v1/me/name`

Body `{ "displayName": "Sam" }`. What the group calls the person: 1 to 40 characters of letters (any alphabet, with their accents), digits, spaces, `.`, `'` (or the curly `’` a phone's keyboard types) and `-`, with at least one letter or digit, no more than three accents (combining marks) in a row, no line break, and no character that shows as nothing (Unicode's `Default_Ignorable_Code_Point`, such as the Hangul filler U+3164 or a variation selector: Automatos refuses a name that holds one). Spaces at either end are trimmed, and the name is kept in Unicode's composed form (NFC), so the answer may differ from what was sent. The 40 counts Unicode code points after trimming and NFC, as a group's name does (below). The rule is narrow on purpose: a display name is shown to a model beside other members' words. `200 { "displayName": "Sam" }` with the name as kept, `409 name_taken` when another current member of any of the person's groups holds the same name ([Display names in a group](#display-names-in-a-group)) or the name is a coach's, or `400 invalid_request`.

`server/name-cases.json` lists cases of this rule and of a group's name: what a person types, what the server keeps and answers, and what it refuses. The server's tests and the app's are held to the same file.

## Groups

A person is in up to 5 groups at once, and a group holds up to 20 people.

### More than one group

Nothing tells a group's members that a person is in another: no answer, event line, push or word given to a coach names or counts one.

**Which group a route means.** Every route about one group takes `?group={groupId}`: everything under `/v1/groups/current`, and `GET /v1/today`, `GET /v1/boards`, `GET /v1/me/days`, `GET /v1/week-plan`, `POST /v1/week-plan/proposal`, `PUT /v1/big-nights/{date}`, `/v1/me/sharing`, `/v1/me/weight-share`, `/v1/me/notifications` (for `muted`), `POST /v1/pint`, `GET /v1/book`, `/v1/book/{id}/share`, `POST /v1/book/{id}/copy`, `/v1/check-ins/{date}/photo`, everything under `/v1/leagues`, `/v1/me/league-count`, `/v1/me/goal-share`, `POST /v1/together` and `GET /v1/together/current`. A room's other routes name the room, and with it its group: a `?group=` is not read. A value without a group id's shape is `400 invalid_request`; a group the caller is not in now is `404 no_group`, the same as one that does not exist.

With no `group`: for a person in one group, that one. For a person in several, a `GET` answers for the one they joined first, and any other method is `400 group_needed`: the server never guesses which group a write is for. In none: `404 no_group`.

**What goes to every group.** One session, one dry answer, one set of targets, one plan, one week plan. `POST /v1/check-ins`, `DELETE /v1/check-ins/{date}`, `PUT /v1/dry-days/{date}`, `PUT /v1/plans/{date}`, `DELETE /v1/plans/{date}`, `PUT /v1/week-plan`, `DELETE /v1/week-plan/days/{date}` and `PUT /v1/me/targets` are kept in each of the person's groups, in one transaction. Each group judges the day on its own clock and season by its own rules ([The season's days](#the-seasons-days)), and one that does not take it is passed over. The answer is that of the group `?group=` names (the one joined first with none named) when it took the write, else of the first that did. It is a refusal only when no group took it: the named group's own. Taking something back takes it back wherever the day is open.

**What belongs to one group.** Its season, targets bars, boards, crown, challenge, forfeit, chat, round-up and banter level; its league and its goal; and the person's sharing switches, Step back, shared percent, "Count me in", figure in the goal and mute in it. A photo on a check-in goes to one group, and so does a pint press told to a group, a big night ([Big nights](#big-nights)), a room to train in ([Train together](#train-together)) and a week's dinners shared ([A group's dinners](#a-groups-dinners)).

**Joining another group** copies the person's targets into it. Nothing else comes along: no past check-in, dry answer, plan, week plan or big night. Their days in it start the day they join, as for anyone.

**Pushes.** One thing a person does is pushed to another person once, however many groups they share.

**Seasons.** A group starts with one season and may later hold more ([A season that starts any day](#a-season-that-starts-any-day)): never two on one day, and at most one running and one to come. **The current season** on a day of the group's clock is the one holding that day; if none does, the earliest one still to come; if none is to come, the last one that ended. Every route that speaks of "the season" (the group, Today, the season's days, Me's month, the boards, the crown, the round-up, the 18:00 push) means that one, read on the group's date at the time of the call. `members`, the invite and the chat belong to the group and do not change with the season. The server has one definition of it (`season_on` in the database, `server/src/groups/current-season.ts`).

### `POST /v1/groups`

Starts a group. The caller becomes its owner.

```json
{
  "name": "Sunday League",
  "timeZone": "Europe/Lisbon",
  "season": { "startsOn": "2027-01-01", "endsOn": "2027-01-31" },
  "targets": { "sessions": null, "dryDays": null },
  "forfeit": "Last place cooks dinner on 1 February."
}
```

- `name`: the group's name, not held to a display name's rule (`Monday, lads` is a good one). 1 to 40 characters of any text (a comma, `!`, `&` or an emoji is fine) except control characters, line or paragraph breaks and the invisible marks that reorder text (bidirectional overrides, as in the forfeit), with at least one character that is neither white space nor an invisible format character (a zero-width space on its own is no name). Spaces at either end are trimmed and the name is kept in NFC, as a display name is. The 40 counts Unicode code points after trimming and NFC (what Postgres's `char_length` counts): an accented letter counts 1 however it was typed, most emoji count 1, and an emoji made of several code points counts each of them (a flag counts 2). Never logged. `timeZone`: an IANA zone, any case; the group keeps its canonical name (`europe/lisbon` becomes `Europe/Lisbon`); an offset such as `+01:00` is not one. `season`: real dates, `endsOn` after `startsOn`, at most 92 days. `forfeit`: up to 120 characters with no line break, or `null`; one that is empty or only spaces is `null`.
- A season's days count both ends: 1 to 31 January is 31 days.
- A target left `null` is "proposed": the server works it out from the number of people and the season's days, and it follows the group as people join. Sessions: people × round(3 × days ÷ 7), at least 1 each. Dry days: people × days. A number is the owner's own and stays: a whole number from 1 to 1840 (20 people × 92 days).
- The group starts with an open invite, in the answer's `invite`.
- `201 { "group": <group> }` (the shape `GET /v1/groups/current` answers).
- `409 name_required` when the person has no display name. `409 too_many_groups` for a person in 5 groups, held by the database when two requests race. `400 invalid_request`.
- The season may start on any day, today included: a group started today answers the dry question and takes check-ins the same day. A group whose season starts later does too: a warm-up runs until that day ([A season that starts any day](#a-season-that-starts-any-day)). The season a group is started with gets a `season` event line only when a warm-up ran before it.

### `GET /v1/groups/current`

```json
{
  "group": {
    "id": "…",
    "name": "Sunday League",
    "timeZone": "Europe/Lisbon",
    "role": "owner",
    "season": {
      "id": "…",
      "startsOn": "2027-01-01",
      "endsOn": "2027-01-31",
      "state": "running",
      "targets": {
        "sessions": { "value": 65, "proposed": true },
        "dryDays": { "value": 155, "proposed": true }
      },
      "forfeit": "Last place cooks dinner on 1 February.",
      "warmUp": false
    },
    "nextSeason": {
      "id": "…",
      "startsOn": "2027-02-01",
      "endsOn": "2027-02-28",
      "targets": {
        "sessions": { "value": 60, "proposed": false },
        "dryDays": { "value": 140, "proposed": true }
      },
      "forfeit": null
    },
    "members": [
      { "memberId": "…", "displayName": "Sam", "role": "owner", "joinedAt": "…", "you": true }
    ],
    "invite": { "code": "K7M2QX", "link": "https://…/j/K7M2QX", "expiresAt": "…" },
    "nextOwner": "…",
    "goal": { "title": "Porto trip", "currency": "€", "target": 500, "total": 230, "adding": 4 }
  }
}
```

`season` is the current season, with its `id` and its `state` on the group's clock: `before`, `running` or `ended`, as in Today. `warmUp` is `true` for the warm-up the server runs until a season to come. `nextSeason` is the season to come while the current one is running, with its own `targets` and `forfeit` (as `season`'s; every member sees them), else `null` (while the current one is `before` it is itself the one to come). An app older than this field reads the answer as before: nothing it read has changed shape.

`role` is the caller's. `members` are the current members, earliest first (so the owner, who started the group, is first; the owner first again on a tie); `you` marks the caller. `invite` is the open invite, for every member, so any of them can share it; `null` when none is open. Only the owner makes or cancels one (below). `nextOwner` is, for the owner, the `memberId` of the member who would become owner if they left now ([Leaving a group](#leaving-a-group)), `null` when they are the only member, and `null` for everyone else. `goal` is the season's goal ([The group's goal](#the-groups-goal)), the same for every member, or `null`; every answer that holds a group carries it. `404 no_group` when the person is in none.

### `PATCH /v1/groups/current`

The owner changes `name`, `targets` (a number, or `null` to go back to the proposed one), `forfeit` or `banter` ([The banter level](#the-banter-level)). Any subset, by the rules of `POST /v1/groups`; a field left out is unchanged, and `targets` may name one of the two. `targets` and `forfeit` change the current season, or the season `seasonId` names: `{ "seasonId": "…", "forfeit": "Loser cooks." }` changes the season to come while a warm-up runs. `200 { "group": <group> }`. `403 owner_only`. `404 no_group`. `400 invalid_request`. `404 season_not_found` for a `seasonId` that is none of the group's seasons; `409 season_ended` for one that has ended and is no longer the current season. The season is checked before anything is written, so a refused patch changes nothing, its `name` and `banter` included.

### A season that starts any day

Only the owner adds a season or changes its dates (`403 owner_only` for anyone else, checked again under the group's lock when the change is made). Dates follow `POST /v1/groups`: real dates, `endsOn` after `startsOn`, at most 92 days both ends counted. Both routes answer `404 no_group` for a person in none and `400 invalid_request` for a body that does not match.

- `POST /v1/groups/current/seasons` `{ "startsOn", "endsOn", "targets": { "sessions": null, "dryDays": null }, "forfeit": null }` adds a season, with targets and a forfeit by the rules of `POST /v1/groups`. `201 { "group": <group> }`. It is safe to send again: dates equal to a season the same owner added (its first answer was lost) are answered `200 { "group": <group> }` as it stands, with nothing written and no second `season` line. The season a group was started with is never taken for one sent again.
- `PUT /v1/groups/current/seasons/{id}/dates` `{ "startsOn", "endsOn" }` moves a season that has not started (its first day is after today on the group's clock). `200 { "group": <group> }`. `409 season_started` for one that has; `404 season_not_found` for an `id` that is not one of the group's seasons.

**No group waits for a date.** While a season is still to come and none is running, a warm-up runs: a season from today on the group's clock to the day before the one to come, at most 92 days, the targets proposed and no forfeit, `warmUp: true` in the group. The server makes it, in the owner's name: at once when a group is started, or a season added or moved, that leaves such a gap, and from a job within a minute when one opens later (a season ends with the next not begun). So check-ins, the dry question, the boards, the challenge and the round-up work from the day a group is made. It may be a single day. It gets no `season` event line; the season after it does. It gives way to the owner: both routes' refusals pass over it, a season moved onto its days takes them from it, and it then runs to the day before that season again, with what was done in it kept.

Refusals, for both:

- `409 season_date_passed` for a first day before today on the group's clock (the app's idea of today was behind: it reads Today again and works the dates out afresh).
- `409 season_overlaps` when the dates share a day with another of the group's seasons. The database holds this too: two owners' taps at once leave one season, and the other is answered `409 season_overlaps`.
- `409 season_waiting` when a season is already to come and the new one would not come before it. A season that comes before it is taken only when it starts today: otherwise the group would have two seasons to come.

What the app offers (PRD-002 US-201):

- **The next season's targets and forfeit.** While a warm-up (or any season) runs and another is to come, Group settings shows the one to come's own targets and forfeit under "From 1 January"; the owner changes them with `PATCH /v1/groups/current` and its `seasonId`.
- **The next season.** While a season runs with none to come, from the day after it ends; once it has ended, from today.
- **Change the dates** of the season that has not started: from today while a warm-up runs, else from the day after the running season ends.
- After any refusal of an add or a move, the app reads the group and Today again, so a season already made, or a date that has moved on, shows at once.

When a season ends and the next begins, the next has its own weeks, boards, crowns, targets and forfeit, and everyone starts it at nothing. A season the owner added gets a `season` event line on its first day: at once when it starts today, else from a job within a minute of the group's midnight.

## Invites

One open invite a group: a six-character code and a link that carries it. Both stop working after 7 days, or when the owner cancels or replaces them.

### `POST /v1/groups/current/invite`

The owner makes a new invite; an open one stops working. `201 { "code", "link", "expiresAt" }`. `403 owner_only`. `404 no_group`.

The code is six characters from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no `0`, `O`, `1`, `I` or `L`). The app accepts it typed in any case.

### `DELETE /v1/groups/current/invite`

The owner cancels the open invite. `204`, also when none was open. `403 owner_only`. `404 no_group`.

### `GET /v1/invites/{code}`

What "Join" shows before the person joins:

```json
{
  "groupName": "January, lads",
  "ownerName": "Tom",
  "memberNames": ["Tom", "Bob", "Sean", "Declan"],
  "people": 4,
  "forfeit": "Last place cooks dinner on 1 February.",
  "nextSeason": { "startsOn": "2027-01-01", "endsOn": "2027-01-31", "forfeit": "Loser cooks." },
  "full": false
}
```

`ownerName` is the owner's display name. `memberNames` are the current members' display names in the order of the group answer's `members`, so the owner is first. `people` counts the current members (the length of `memberNames`); `full` is true at 20. `forfeit` is the current season's forfeit, or `null`. `nextSeason` is the season to come while the current one is running (a warm-up's January): its dates and its forfeit; `null` otherwise. An app older than it ignores it. A preview carries names only: no `memberId` and no person's id.

`404 invite_not_found` for a code that never existed, has expired, was cancelled or was replaced: the four are not told apart, and a path without a code's shape gets the same answer. Wrong codes are limited per person and per address (`429 limit_reached`, with `Retry-After`): after 10 wrong codes from one person, or 30 from one address, in 15 minutes, every code is answered 429 until the 15 minutes end, a good one too. A try counts when it arrives, so tries sent all at once are held back as well; a try answered anything but 404 is taken off the count, so a good code counts nothing.

### `POST /v1/invites/{code}/join`

Joins the group. `200 { "group": <group> }`.

- `404 invite_not_found`, as above, and the same limit. A person the owner removed from the group gets this answer for every code of it.
- `409 group_full` for a 21st person, also when two people try for the last place at once.
- `409 name_taken` when a current member of the group already holds the joiner's display name ([Display names in a group](#display-names-in-a-group)). Checked after `group_full`, and held when two people with one name join at once.
- `409 name_required`, then `409 too_many_groups` for a person in 5 groups, both before the code is looked at. `409 already_in_group` when the code is for a group the person is in now, after `invite_not_found` and before `group_full`.

## The season's days

Everything here needs the person to be in a group. Without one: `404 no_group`. For a person in several, what follows holds in each group on its own ([More than one group](#more-than-one-group)).

**A day** is a calendar date in the group's time zone. A day is **open** for a person's answers from its start until noon the next day: today can be answered or changed all day, and yesterday until 12:00. After that the day is closed (`409 day_closed`); a day not yet begun is not open either, and gets the same answer. A day outside the current season, or before the person joined, takes nothing (`409 not_in_season`).

**Between two seasons.** The last day of the season before the current one is still answered the morning after (until noon) while the current one has not begun: the day after a season ends, with the next still to come and no warm-up begun yet, its last day takes an answer. Once the current season has begun, every day of the one before is closed (`409 day_closed`), so on a new season's first day yesterday is `null` in Today. Any other day of an earlier season is `409 day_closed`, and a day in no season `409 not_in_season`. A person who joined before a season counts from its first day.

A day is checked in this order: for a check-in, first that the session has finished (`409 session_not_finished`, below); then in the season and on or after the day the person joined (`409 not_in_season`), for a dry day whether the person is doing them that week (`409 not_doing_dry`), then open (`409 day_closed`). A `{date}` in a path is a real date, `YYYY-MM-DD`, or `400 invalid_request`. A body, path date or query that does not match its route is `400` before the group is looked at, so a person in no group sending one gets `400`, not `404`.

**A week** runs Monday to Sunday in the group's time zone, cut to the season: January 2027's first week is Friday 1 to Sunday 3. A week is **final** when its last day closes (Monday at noon, or noon the day after a season's last day). Weeks are numbered from 1 in each season. Two seasons can share a calendar week (a warm-up that ends on Thursday 31 December and January from Friday 1): each has its own part of it, with its own score, crown and round-up.

### `PUT /v1/me/targets`

Body `{ "sessionsAWeek": 3, "dry": true }`. `sessionsAWeek` is 1 to 7. `dry` says whether the person is doing the dry days at all; with `false` they are asked nothing and score no dry points. `200` with the same shape. `GET /v1/me` carries `"targets"`: that shape, or `null` until set. Until a person has set them, they score as 3 sessions a week and doing the dry days, and nothing is asked of them but this step.

Targets belong to the membership, not to a season: a change carries into the next season, and a change in a calendar week two seasons share counts for both parts. A change counts from the week it is made in. A week that is already final keeps its score. How: each change is kept with the Monday (in the group's zone) of the week it was made in, and a week is scored by the latest change made in or before it; a second change in one week replaces the first. Nothing is written for a week already begun before the change, so no past week's score moves. A change made before the season counts from its first week. Whether yesterday can still be answered as a dry day follows yesterday's week: on a Monday morning, Sunday still takes an answer under last week's targets.

Weight is not here and never will be: kilos are kept on the phone ([Share as percent](#share-as-percent)).

### `PUT /v1/dry-days/{date}`

Body `{ "answer": "dry" }` or `{ "answer": "drink" }`. The person's answer for that day; sending again while the day is open changes it. `200 { "date", "answer", "answeredAt" }`, `answeredAt` the server's time of this answer.

`409 day_closed`, `409 not_in_season`, and `409 not_doing_dry` when the person's targets say `dry: false`.

### `POST /v1/check-ins`

```json
{ "startedAt": "2027-01-16T09:12:00Z", "minutes": 42, "type": "strength", "source": "health" }
```

- `minutes`: 20 to 600. Under 20 is `400 invalid_request`: the app does not send it.
- `type`: one of `run`, `walk`, `cycle`, `swim`, `strength`, `hiit`, `yoga`, `sport`, `other`.
- `source`: `health` (read from Apple Health or Health Connect) or `manual` (typed; shown to the group as "self-reported").
- `origin`: optional, `health_connect` only, and only with `source` `health` (any other value or pairing is `400 invalid_request`): the session was read from Health Connect. The Android app sends it; the iPhone app sends no origin. A `health` check-in from the Android app that names none is taken as Health Connect's (the server reads the request's `User-Agent`), and a check-in kept before this field is taken as Apple Health's. It changes nothing a person sees and no answer carries it: it keeps the check-in from the coaches ([What a mentioned coach is given](#what-a-mentioned-coach-is-given-of-health-connect)). Once Health Connect's session takes the place of a typed one, the server also keeps the typed one, for the coaches alone.
- `startedAt`: an ISO 8601 time with `Z` or an offset.
- The server works out the day from `startedAt` and the group's time zone. The caller does not name it (a `date` field is `400`, as is any field not listed here).

One check-in a person a day. `201 { "checkIn": { "date", "startedAt", "minutes", "type", "source" } }` for the day's first; `200` with the check-in already there for any later one, which changes nothing. One case does change it: a `health` check-in for an open day that holds a `manual` one takes its place (`200` with the new one), so a session typed by hand stops reading "self-reported" once the phone has read it. A `manual` one never takes the place of a `health` one, and a second `health` one changes nothing. Two sent at once for one day make one: one is answered `201`, the other `200` with it. `409 session_not_finished`, `409 not_in_season`, `409 day_closed`.

A check-in is a session that has finished: one whose `startedAt` plus `minutes` is more than 5 minutes later than the server's clock (5 minutes allows for a phone's clock running fast) is `409 session_not_finished`, and nothing is kept. It is checked once the body is valid and the person's group is known, before the day rules.

No request carries a place, a route, a heart rate or any other sample.

### `DELETE /v1/check-ins/{date}`

Takes back the person's check-in for an open day (a mistake by hand), whichever its source. `204`, also when the day had none. `409 not_in_season`, `409 day_closed`.

### `GET /v1/today`

Everything the Today place shows, worked out by the server.

```json
{
  "date": "2027-01-17",
  "season": { "state": "running", "startsOn": "2027-01-01", "endsOn": "2027-01-31" },
  "checkInDays": ["2027-01-16", "2027-01-17"],
  "checkInPhoto": null,
  "dry": {
    "doing": true,
    "today": { "date": "2027-01-17", "answer": null, "answeredAt": null },
    "yesterday": { "date": "2027-01-16", "answer": "dry", "answeredAt": "…", "open": false },
    "streak": { "days": 2, "state": "running" },
    "seasonDays": 12
  },
  "week": {
    "number": 3,
    "startsOn": "2027-01-11",
    "endsOn": "2027-01-17",
    "score": 10,
    "outOf": 14,
    "sessions": { "done": 3, "target": 3, "met": true },
    "days": [{ "date": "2027-01-11", "dry": "dry", "session": true }]
  },
  "group": {
    "people": 5,
    "sessions": { "done": 41, "target": 65 },
    "dryDays": { "done": 77, "target": 155 },
    "forfeit": "Last place cooks dinner on 1 February.",
    "trainedToday": [{ "memberId": "…", "displayName": "Bob", "you": false, "trained": true }]
  },
  "pint": { "followUp": null, "lastSevenDays": 0 },
  "challenge": {
    "kind": "long_one",
    "endsOn": "2027-01-17",
    "you": { "done": 0, "target": 1, "met": false },
    "doneBy": [{ "memberId": "…", "displayName": "Bob", "you": false }],
    "group": null,
    "canSwap": false
  },
  "challengesDone": 1,
  "plans": {
    "today": [
      {
        "member": { "memberId": "…", "displayName": "Bob", "you": false },
        "part": "evening",
        "type": "run"
      }
    ],
    "tomorrow": []
  },
  "trainingNow": [{ "memberId": "…", "displayName": "Bob", "you": false }],
  "bigNight": null,
  "together": {
    "id": "…",
    "by": { "memberId": "…", "displayName": "Tom", "you": false },
    "title": "Full body 20",
    "state": "waiting"
  },
  "dinnerTonight": {
    "title": "Chicken and chickpea tray bake",
    "by": { "memberId": "…", "displayName": "Sam", "you": false }
  }
}
```

- `season` is the current season ([Groups](#groups)), and every figure here is of that season only: a warm-up's answers are not in January's.
- `season.state`: `before` (today is before `startsOn`), `running` or `ended` (today is after `endsOn`). Before the season, `week` is `null` and `dry.today` is `null`. Once it has ended, `dry.today` is `null` and `week` is the season's last week, still as it stands until it is final. On the day after the season, `yesterday` is its last day (open until noon, then `open: false`, as any yesterday); from the day after that it is `null`. Between two seasons the same holds while the next is `before`: `yesterday` is the last day of the one that ended.
- `checkInDays` are the dates a check-in from the person is taken for at this moment, oldest first: yesterday while it is open (until noon on the group's clock) and one of the person's days, then today when it is one of the person's days. So on the day after the season it is the season's last day until noon; it is empty before the season, after that noon, and for a person with no days. It does not depend on `dry.doing` or `season.state`. The server works it out by the same rule `POST /v1/check-ins` and `DELETE /v1/check-ins/{date}` use for `day_closed` and `not_in_season`, so a date in it is taken and a date outside it is refused (a dry answer follows the same days, while the person is doing dry days).
- `checkInPhoto` is the picture on the person's own check-in of today (`{ id, alt, width, height }`, [Photos](#photos)), or `null`.
- `dry.doing` follows the person's targets for the current week (the season's last once it has ended, so a change made after the season does not change it; before the season, this calendar week). `dry.today` is `null` unless today is one of the person's days and they are doing dry days this week; `yesterday` likewise for yesterday (so it is `null` on the person's first day, and on the season's first day).
- `week` is the person's: their days in it (see the week score below), so `days` lists only those, in date order, and `sessions.target` is their prorated target. It is `null` before the season, and for a person with no days in it (one who joined after the season ended).
- `dry.seasonDays` is the person's dry answers in the season, in the weeks they were doing dry days.
- `group.sessions.done` and `group.dryDays.done` count the season's check-in days and scoring dry days of the current members who share them ([What the group sees](#what-the-group-sees)); the targets are the season's (the owner's numbers or the proposed ones, counting every current member).
- `group.trainedToday` lists every current member, in the order `GET /v1/groups/current` lists them; `trained` is true for a check-in today, and false for everyone outside the season. It is `null` for another member who does not share check-ins.
- A day's `dry` is `dry`, `drink`, `open` (not answered, still open), `missed` (closed with no answer: it scores nothing) or `to_come`. With `doing: false` it is `off`.
- `streak.state` says which words the app shows: `running` (the count stands), `waiting` (yesterday is still open and not answered), `restarts` (the last closed day was a drink or missed: it starts again tonight) or `starts` (nothing counted yet).
- `streak.days` counts `dry` answers back from today: today unanswered is passed over; yesterday unanswered while open is passed over and makes the state `waiting`; a drink, or a closed day with no answer, ends it; so does a day in a week the person was not doing dry days (quietly: `starts` if nothing was counted). A dry answer today counts at once.
- `yesterday.open` is true until noon.
- For a person in several groups, everything here is the named group's, with two exceptions that are the person's own: `dry.today`, `dry.yesterday` and `checkInDays` say what is open in any of their groups (a day's answer is the same in each that took it), and so do `plans` of the caller's own. `bigNight` is the person's too.
- `pint` carries the follow-up, when one is waiting ([The next morning](#the-next-morning)), and the count of presses.
- `challenge` is the current week's challenge, `null` when the week has none (yet); `challengesDone` counts the person's this season ([The week's challenge](#the-weeks-challenge)).
- `plans` is who is in today and tomorrow on the group's clock, in the order the plans were made ([Plans](#plans)).
- `trainingNow` is who else in this group started a workout in the last 90 minutes, the earliest start first, `[]` for nobody ([Training now](#training-now)).
- `bigNight` is `{ "kind" }` when the person told a group about a night that is today, whichever of their groups they told, else `null` ([Big nights](#big-nights)). Only the person's own; another member's is its line in the chat. A night kept on the phone ("Just me") is not here: the server never has it.
- `together` is the group's room, `waiting` or `going`, that the person is in and has not finished, stopped or left, else the newest one they could join now, else `null` ([Train together](#train-together)). `by` is as the room has it. `null` for a room opened by someone either of the two blocked.
- `dinnerTonight` is tonight's dinner on the group's clock, by its recipe's `title`, when the group has dinners for this week and they have one for today ([A group's dinners](#a-groups-dinners)); `by` is who shared them. Else `null`, and `null` when either of the two blocked the other.
- `week.days[].source` is where that day's session came from, as its check-in has it: `health`, `manual`, or `null` with no session. An older app ignores all three.

### `GET /v1/me/days?from=2027-01-01&to=2027-01-31`

The person's own days, for the month on the Me place: `{ "days": [{ "date", "dry": "dry", "session": { "type", "minutes", "source" } }] }`. `session` is `null` for a day with none. `dry` is as in Today. Only the person's days are listed: a date outside the current season or before they joined is left out. `from` and `to` are real dates, `to` not before `from`, at most 92 days both ends counted; a missing one, or any other parameter, is `400 invalid_request`.

## The week score, the boards and the crown

**The week score** is worked out by the server and nowhere else:

- 1 for each dry day in the week, up to 7;
- 1 for each check-in day, up to 5;
- 2 for meeting the person's own `sessionsAWeek` in that week.

**A person's days in a week** are the week's days that are in the season and on or after the day they joined. With all 7 the score is out of 14. With fewer (the season's short first week, or the week a person joined in), the session target is the person's own × their days ÷ 7, rounded up, and `outOf` is what a perfect run of those days scores: 1 a day dry, 1 a day checked in up to 5, and the 2. A person not doing dry days scores no dry points, and their `outOf` leaves them out.

A day scores as it stands: an open day with no answer scores nothing yet, and a closed one with no answer never does.

Everything below is of the current season only: a new season's boards start empty and its first crown comes from its own first week.

**The crown** goes to the highest score of a final week, and is held for the week that follows. A tie shares it. Nobody holds it until the first week is final, and a week in which everybody scored 0 gives none.

**Most improved** is the biggest rise on the week before, from the second week on. A tie names each. No rise, no name.

### `GET /v1/boards`

Every board in one answer (a group holds 20 at most).

```json
{
  "season": {
    "state": "running",
    "startsOn": "2027-01-01",
    "endsOn": "2027-01-31",
    "weeksSoFar": 3
  },
  "week": { "number": 3, "startsOn": "2027-01-11", "endsOn": "2027-01-17", "final": false },
  "people": [
    {
      "memberId": "…",
      "displayName": "Bob",
      "you": false,
      "holdsCrown": true,
      "heldCrownLastWeek": false,
      "crowns": { "won": 2, "shared": 0 },
      "mostImproved": null,
      "week": { "score": 13, "outOf": 14, "sessions": 4, "dryDays": 7 },
      "season": { "score": 30, "sessions": 11, "dryDays": 17 }
    }
  ],
  "boards": {
    "week": {
      "score": [{ "memberId": "…", "value": 13, "rank": 1 }],
      "sessions": [],
      "dryDays": []
    },
    "season": { "score": [], "sessions": [], "dryDays": [] }
  },
  "crowns": [{ "week": 2, "holders": ["…"], "score": 13 }],
  "weight": { "people": [{ "memberId": "…", "displayName": "Bob", "counts": -1.6, "rank": 1 }] },
  "history": {
    "weeks": [{ "number": 1, "startsOn": "2027-01-01", "endsOn": "2027-01-03", "final": true }],
    "people": [
      {
        "memberId": "…",
        "you": true,
        "weeks": [
          {
            "week": 1,
            "score": 9,
            "outOf": 14,
            "total": 9,
            "points": { "dryDays": 3, "checkIns": 4, "target": 2 },
            "sessions": 3,
            "sessionsTarget": 3,
            "dryDays": 3,
            "doingDry": true
          }
        ]
      }
    ],
    "bests": { "weekScore": 9, "sessionsInAWeek": 3, "dryStreak": 3 }
  },
  "steps": {
    "week": "2027-01-11",
    "people": [{ "memberId": "…", "displayName": "Bob", "total": 41300, "rank": 1 }]
  },
  "distance": null,
  "end": null
}
```

- Each board is in order. Equal values share a rank, and the next rank skips (1, 1, 3). Within a rank the order is by display name, case and accents aside (two of one name by `memberId`).
- `week` is the current week, and once the season has ended its last week; `final` says whether its scores are fixed. `season.weeksSoFar` is the number of weeks begun (0 before the season, all of them after it).
- `boards.week` holds the people with days in that week, by their score as it stands, their check-in days, and (only those doing dry days that week) their dry days. `boards.season` holds every current member by their season totals; its dry-days board, those who were doing dry days in any week so far. A member's sharing switches take them off boards ([What the group sees](#what-the-group-sees)): the score boards, the crowns, most improved and last place count only the members on the score board.
- `people` lists every current member in the order `GET /v1/groups/current` lists them. A person's `week` is `{ "score": 0, "outOf": 0, "sessions": 0, "dryDays": 0 }` when they have no days in it; their `season` is the sum of their weeks so far.
- `holdsCrown` is true for the holders of the latest final week's crown: they keep it until the next week is final (so through the Monday morning before it is). `heldCrownLastWeek` is true for the holders of the final week before that one (the app can say the crown was kept). `crowns.won` counts the crowns a person held alone, `crowns.shared` the ones they shared.
- `mostImproved` is `{ "up": 5 }` for the person or people it names: the board week as it stands against the week before, among people with days in both, from the second week on.
- `crowns` lists every final week's crown, oldest first; a week that gave none is not listed.
- `weight` is the weight board ([Share as percent](#share-as-percent)): the members who share a percent in the current season, lowest `counts` first, ranked as any board; `null` when nobody does.
- `history` is the season week by week, for the charts. `weeks` are the weeks begun so far, oldest first. `people` holds the caller's own series always (`you: true`), whatever they share, and another member's only while they are on the score board; nobody who stepped back is in it but the caller. A person's `weeks` hold the weeks they have days in: `score` and `outOf` as the week score board has them, `points` its three parts (dry days up to 7, check-in days up to 5, the target 2 or 0), `total` the season's score through that week, `sessions`, `sessionsTarget`, `dryDays` and `doingDry`. `bests` are the caller's own: the best week score and the most sessions in a week (`null` before any), and the longest run of dry days this season. All of it is worked out from the stored days by the same scoring as the boards; nothing derived is stored. So `history` is the one part of the answer that differs by caller, apart from `you`: the caller's own series is in it even when the group does not see it. An app older than it ignores it.
- `steps` and `distance` are the Steps and Distance boards ([Steps and distance shared](#steps-and-distance-shared)): for the board week (`week.startsOn`), the members who share that kind in this group, highest `total` first, ranked as any board; a member who shares it and has sent nothing that week is listed with `0`. `total` is steps, or metres. `null` when nobody shares it. They never score, never touch the crown, and are in nothing sent to Automatos. Nobody who stepped back is on them.
- Before the season starts `week` is `null` and every board is empty; `people` are listed with nothing scored. A group is in that state for a minute at most: a warm-up runs until a season to come.
- When the current season has ended and its last week is final, `end` is `{ "lastPlace": ["memberId"], "forfeit": "…", "sessions": { "done", "target", "met" }, "dryDays": { "done", "target", "met" } }`. `lastPlace` is the lowest season score among the current members; a tie names each, in name order. `met` is `done` at or over `target`. Until then it is `null`, and once another season has begun (so is current) it is `null` again: the season's end is shown while it is the current season.

### Whose days count

A person's targets, dry answers and check-ins belong to their membership of the group, not to the person. Only current members are scored and shown. Leaving the group deletes them ([Leaving a group](#leaving-a-group)) and takes the person off every board and total, past crowns included. A member's sharing switches decide which boards they are on ([What the group sees](#what-the-group-sees)).

## Coaches

Five coaches, named in the API by fixed names: `auto`, `trainer`, `chef`, `physio` and `sleep`. Each is an agent in Automatos; the server holds which one (a setting each). `physio` and `sleep` are optional: while one's setting is empty the server does not have it, `GET /v1/me`'s `capabilities.coaches` leaves it out, and its name is refused as an unknown one is. Wherever this page says "the coaches" it means the ones the server has. The app never sees an agent's, a person's or a room's Automatos id. A message's `id` in the group chat is opaque to the app (it is the message's id in Automatos, and means nothing outside this API). A coach's name in a path or a body that is not one the server has is `400 invalid_request`.

A coach's words reach the app only as a stream (below). The server keeps none of them.

### Streams

A route that answers with a coach's words answers `200` with `Content-Type: text/plain; charset=utf-8`, one frame a line, in the line format the app already reads for Automatos chat (`src/core/ai-sdk-stream.ts`): `0:` and a JSON string is text, `d:` and a JSON object with a `type` is a data frame, `e:` and `{ "message", "code" }` is an error. The server sends only the frames each route lists, whatever Automatos sends; a reasoning, tool or usage frame, or an agent's id, never reaches the app.

- `0:"…"`: the next piece of the coach's reply.
- `d:{"type":"withdraw","data":{"text":"…"}}`: text already sent that is not the reply (words the coach wrote before it looked something up, or a draft it replaced). Remove the last exact occurrence of `text` from that coach's reply as shown. It can come after the reply's own text has started.
- `e:{"message":"The coach could not reply this time.","code":"…"}`: always that one sentence. `code` is one of `rate_limited`, `model_unavailable`, `provider_failed`, `turn_failed`, `turn_stopped`, `room_busy`, `turn_in_progress` and `limit_reached` (the pint button's, below), or `automatos_unavailable` (Automatos was down, refused, or sent nothing for too long). A code Automatos sends that is not on this list is sent as `turn_failed`. What went wrong goes to the server's log by its kind only.
- `d:{"type":"end",…}`: always the last line. A stream that stops without it was cut off: the app shows the fixed sentence.

Once a stream has started its status stays `200`: a failure after that is an `e:` line, then `end`. A refusal before it starts is an ordinary error answer.

If the phone goes away during a stream, the coach still finishes in Automatos: a private reply is then part of the conversation the next private turn continues (it is not on the phone), and a reply in the group shows on the next read of the chat.

### Limits for coach turns

A **turn** is a private turn, or a group post that mentions a coach. A press of the pint button has its own rules ([The pint button](#the-pint-button)): it is never refused for the limit on turns a day and does not count towards it, but it shares the one-at-a-time rule.

- One turn at a time for a person: another while one runs is `409 turn_in_progress`. It is held in the database, so it holds across server instances; a turn holds it for 5 minutes at most (the stream's 3 minutes, and the calls that open it), so a server that stops mid-turn frees it then.
- `CHAT_TURNS_PER_DAY` turns for a person in any 24 hours (FR-17), 60 unless set: one more is `429 limit_reached` with `Retry-After`. A refused turn does not count.
- A stream waits at most 30 seconds for Automatos's first frame, 60 seconds between frames and 3 minutes in all; then `e:` with `automatos_unavailable`, then `end`.
- `503 automatos_busy` with `Retry-After` when Automatos says the product is over its own limit. Nothing is kept, and the turn does not count.

### `POST /v1/coaches/{coach}/turns`

A private turn with one coach. No group is needed.

```json
{ "text": "Sore knee after yesterday's run. Swim instead?" }
```

- `text`: 1 to 2,000 characters after trimming. Line breaks are allowed.
- `photoId`: optional, Chef only and only while `COACH_PHOTOS` is on (`capabilities.chefPhotos`): one of the person's own uploads not yet used ([Photos](#photos)). It goes to Chef with this turn as a picture (the stored JPEG, base64, `image/jpeg`); Automatos keeps no bytes of it. Any other coach, or the setting off, is `400 invalid_request`; `403 photos_consent_required`; `404 photo_not_found`; `422 picture_refused` when Automatos would not take the picture (too big, or unreadable to the model), with one plain sentence. The server keeps the photo, for the person alone, for 90 days. Chef never puts a number on a picture: no calories, no portion and no weight.
- `week`: optional, the last seven days from the phone's Health ([A coach and your week](#a-coach-and-your-week)). Not for Chef (`400 invalid_request`).
- No other field: a body with any other field is `400 invalid_request`.
- Nothing about the person's group goes into a private turn: no board, no other member's name, no event line.

The server keeps which Automatos conversation carries the person's thread with each coach, so the coach reads the thread so far; it keeps none of the words. If Automatos starts a new conversation (the old one is gone), the server keeps the new one.

The answer is a stream of `0:`, `withdraw`, `e:` and `d:{"type":"end","data":{"replyId":"…"}}`. `replyId` names the coach's reply as Automatos saved it, for a report ([Report](#report)); it is `null` when Automatos named none (the turn failed). It is opaque, and good only for a report by this person. The pint button's stream ends the same way.

Refusals before the stream: `400 invalid_request`, `409 turn_in_progress`, `429 limit_reached`, `503 automatos_busy`, and `502 automatos_unavailable` when Automatos is down or refuses the turn (nothing kept, and the turn does not count).

#### A coach and your week

While the person has "Let coaches see my week" on, the app sends the last seven days with each private turn to `auto`, `trainer`, `physio` and `sleep`:

```json
{
  "text": "Legs are heavy today.",
  "week": {
    "sessions": { "count": 4, "minutes": 190 },
    "sleepMinutes": 400,
    "restingHeartRate": 61,
    "steps": 8200
  }
}
```

- Each of the four is always there, and `null` when the phone does not read it. `sessions` are the totals for the seven days (`count` 0 to 50, `minutes` 0 to 5,000); `sleepMinutes` the mean a night (0 to 1,000); `restingHeartRate` the mean (20 to 220); `steps` the mean a day (0 to 100,000). Whole numbers. All four `null`, any other field or any other kind of value is `400 invalid_request`: there is no field a weight, a time or a place could go in.
- **From an iPhone only.** The Android app offers no such switch and sends no `week`. One from the Android app (by the request's `User-Agent`) is `403 week_not_taken`, before anything else is looked at: nothing goes to Automatos and the turn does not count. Nothing read from Health Connect goes to a coach.
- `403 health_consent_required` without the wording that names it (`2027-03`).
- The server writes one sentence from the numbers, in fixed words, and gives it to Automatos as the turn's app context: for that reply only, kept nowhere by the server or by Automatos. No figure is in a log line, an error or a table. What the coach answers is kept in Automatos as every reply is, and may mention one.
- The switch is on the phone, off until the person turns it on, and is not sent: a turn with no `week` is one without it. The pint button's turn, a draft and a group post never carry it.

**There is no history route.** Automatos does not let the product's key read a conversation back, so the server serves no `GET /v1/coaches/{coach}/messages`. The phone keeps each thread. On a new phone a thread starts empty, and the coach still knows the person: what they told it is in their memories (below), and the next turn continues the same Automatos conversation.

## What Auto knows

The person's memories in Automatos: what the coaches learned in private turns. Every coach reads them in a private turn; a turn in the group never does. Only the person sees them. There is no route to add one.

### `GET /v1/memories`

```json
{ "memories": [{ "id": "…", "text": "Training for a 10k in March.", "createdAt": "…" }] }
```

Newest first, at most 200 (Automatos lists no more at once). `id` is opaque. Automatos does not say which coach a memory was told to, so none names one.

### `DELETE /v1/memories/{id}`

Forgets one. `204`, also when it was already gone. An `id` that is not 1 to 64 letters, digits and `-` is `400 invalid_request`.

### `DELETE /v1/memories`

Forgets every one. Automatos has no single call for this short of erasing the person, so the server lists and forgets them one by one until none is left. `204` when none is left. `502 automatos_unavailable` when some could not be forgotten: those already forgotten stay forgotten, and the same call finishes the rest. One at a time for a person: `409 forget_in_progress`.

Each route here answers `502 automatos_unavailable` when Automatos is down or does not answer within 10 seconds.

## The group chat

Everything here needs the person to be in a group (`404 no_group`).

**The room.** Each group has one room in Automatos, holding every current member and the coaches. The app never sees its id.

- It is made the first time the group needs it (the first post, or the first round-up), not when the group is made.
- It is brought up to date before every post and round-up. The server compares the group's current members and their display names with what it last put in the room, and adds, renames and removes the difference.
- Starting a group, joining, renaming and leaving never wait for Automatos, so none of them fails because Automatos is down; the room catches up at its next call.
- Its title is the same neutral words for every group, never the group's name or a person's: Automatos keeps a room's title in its audit records after a person is erased.
- A display name goes to Automatos with a curly `’` sent as a straight `'`.
- If Automatos refuses a call because the room no longer holds someone, or a name is already held, the server reads the room's members back, puts right the difference and tries once more. If the room is gone, the server makes a new one at the next call; the old messages are gone.
- While a group's first room is being made, another post in it is `503 automatos_busy` with `Retry-After: 2`.

### Display names in a group

**This changes slice A's contract.** Display names are distinct within a group, compared as Automatos compares them: composed (NFC) and case folded (`Ana`, `ANA` and `ana` are one name), with `’` read as `'` (`O’Brien` and `O'Brien` are one name). Accents count: `Sean` and `Seán` are two names. A name is free again once its holder leaves.

- `POST /v1/invites/{code}/join` answers `409 name_taken` when a current member holds the joiner's name.
- `PUT /v1/me/name` answers `409 name_taken` when another current member of any of the person's groups holds the name.
- No new name may be a coach's (`Auto`, `Trainer`, `Chef`, `Physio`, `Sleep`, compared the same way), whether the server has that coach or not: `PUT /v1/me/name` answers `409 name_taken`. A name held before this rule stays.

`server/name-cases.json` gains `oneNameInAGroup` (pairs that are one name) and `twoNamesInAGroup` (pairs that are two), and its `personNames.invalid` gains names with an invisible character: a name may not hold a Unicode default-ignorable character (for example U+3164, U+115F, U+FFA0, a variation selector, U+034F or a Mongolian variation selector), as Automatos refuses them.

### The banter level

How hard Auto teases the group: `gentle`, `banter` or `merciless`. A group starts at `banter`. The owner changes it with `PATCH /v1/groups/current` and `{ "banter": "merciless" }` (`403 owner_only` for anyone else). The group answer carries `"banter"` at its top level, after `role`.

### `GET /v1/groups/current/chat`

The timeline: the room's messages and the server's event lines, merged in time order.

- With no cursor: the newest page.
- `?before=<cursor>`: the page before.
- `?after=<cursor>`: everything newer than that cursor, for the app's poll every few seconds while the chat is open.
- `limit`: 1 to 100, 50 unless sent. `before` and `after` together, or any other parameter, is `400 invalid_request`.

```json
{
  "items": [],
  "before": "…",
  "after": "…",
  "more": false,
  "messages": "ok"
}
```

- `items` are oldest first.
- `before` is the cursor for the page before this one, `null` at the start.
- `after` is the cursor for the next poll. Only the newest page and a poll give one; a `before` page answers `"after": null`.
- `gone` (a poll only, `[]` otherwise) lists the `id`s of event lines taken back since the cursor (a check-in taken back, a membership that ended, a person who deleted all), or that no longer show to the caller: the app drops them.
- An item can come again in a later poll (a check-in line that changed, or a message read twice at a page's edge): the app replaces an item it holds by `id`.
- With `?after=`, `more` is true when there were more than `limit` newer items: ask again at once with the new `after`.
- Cursors are opaque, and good only for the group that gave them.
- `messages` is `missing` when Automatos could not be read. The event lines are still there, and the `after` cursor still asks for the messages it missed.
- Until the group has a room, the page holds event lines only.

When nothing has been posted in the room since `after`, the server answers from its own table without asking Automatos, so a poll costs Automatos nothing until somebody posts. The members of a group share one read. When a coach's stream ran past its time limit, the coach may still finish in Automatos, so for 5 minutes after it every poll reads the room. A poll reads at most the 100 newest messages.

**A message:**

```json
{
  "kind": "message",
  "id": "…",
  "author": { "type": "member", "memberId": "…", "displayName": "Bob", "you": false },
  "text": "Who's in for Saturday?",
  "removed": false,
  "failed": false,
  "mentions": [
    { "type": "coach", "coach": "trainer" },
    { "type": "member", "memberId": "…" }
  ],
  "replyTo": null,
  "replyHidden": false,
  "photo": null,
  "photoGone": false,
  "createdAt": "…"
}
```

- A coach's message has `"author": { "type": "coach", "coach": "auto", "ai": true }`.
- `author` is `null` when the writer was erased, or is an agent that is none of the coaches. In a stream's `turn`, `withdraw` and `turn-end` frames, `coach` is `null` for such an agent.
- A member's `displayName` is the one the server holds now; a member who has left keeps the last one they had.
- `removed: true` with `text: null`: the words were erased (their writer was erased, or Automatos's retention took them).
- `failed: true` with `text: null`: a coach's note that it could not reply. The app shows its own words.
- `id` is opaque; `replyTo` is another message's `id`. `replyHidden` is `true` when the quoted message is by someone the reader blocked ([Block](#block)).
- `photo`: `{ "id", "alt", "width", "height" }` when a picture went to the coaches with the message ([Photos](#photos)), read with `GET /v1/photos/{id}`; else `null`. `photoGone` is `true` when one went with it and is no longer kept (deleted, or past its 90 days).

**An event line:** `{ "kind": "event", "id": "…", "type": "check_in", "data": {}, "createdAt": "…" }`. The app owns every event line's words; the server sends data only. A `member` in `data` is `{ "memberId", "displayName", "you" }`, named as the server holds the name now (a member who has left keeps their last one).

| `type`           | `data`                                                                             | Written when                                                                                                                                                                                                              |
| ---------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `check_in`       | `{ "member", "type": "run", "minutes": 42, "source": "health", "photo": null }`    | A person's day gets its check-in. A check-in that takes another's place changes the line, and taking the check-in back removes it. `photo` is the check-in's picture (`{ "id", "alt", "width", "height" }`) or `null`     |
| `photo`          | `{ "member", "photo": { "id", "alt", "width", "height" }, "caption": "Legs day" }` | A person posts a photo to the chat ([Photos](#photos)); `caption` may be `null`. Deleting the photo takes the line back                                                                                                   |
| `pint`           | `{ "member" }`                                                                     | A press of the pint button with `"tell": "group"`, at most once a member in 30 minutes                                                                                                                                    |
| `joined`         | `{ "member" }`                                                                     | A person joins by invite                                                                                                                                                                                                  |
| `left`           | `{ "member" }`                                                                     | A person leaves, or the owner removes them ([Leaving a group](#leaving-a-group))                                                                                                                                          |
| `crown`          | `{ "week": 2, "holders": ["member"] }`                                             | A week becomes final (Monday at noon) and gives a crown                                                                                                                                                                   |
| `round_up`       | the week's table ([The Sunday round-up](#the-sunday-round-up))                     | Sunday at 19:00, or the season's last day at 19:00                                                                                                                                                                        |
| `book`           | `{ "member", "kind": "workout", "title", "itemId" }`                               | A member shares a workout or a recipe with the group ([The book](#the-book)). Taken back when it is taken out of the book                                                                                                 |
| `plan`           | `{ "member", "date", "part": "evening", "type": "run" }`                           | A member's plan for a day ([Plans](#plans)): one a member a day, changed in place, taken back with the plan                                                                                                               |
| `challenge_set`  | `{ "kind" }`                                                                       | The week's challenge is set ([The week's challenge](#the-weeks-challenge)); changed in place by the owner's swap                                                                                                          |
| `challenge_done` | `{ "member" \| null, "kind" }`                                                     | A member does the week's challenge (`member` `null`: the group did `everyone_trains`). Taken back when a check-in taken back undoes it                                                                                    |
| `week_planned`   | `{ "member", "week": "2027-01-18" }`                                               | A member keeps a week plan ([The week plan](#the-week-plan)), `week` its Monday: one a member a week, never how many days. Left as it is by later changes; taken back once no day of that week is left                    |
| `big_night`      | `{ "member", "date", "kind": "wedding" }`                                          | A member tells this group about a big night ([Big nights](#big-nights)). Changed in place; taken back with the night, and gone two days after `date`                                                                      |
| `league`         | `{ "league": "Office Cup", "team": "Lisbon Runners" }`                             | A group joins the league, its first team included: in every team's timeline ([Leagues](#leagues)). Taken back in the others' when the league's owner takes that team out                                                  |
| `league_crown`   | `{ "week": "2027-01-04", "teams": ["Lisbon Runners"] }`                            | A league week becomes final and gives a crown: in every team's timeline, a tie naming each                                                                                                                                |
| `goal_set`       | `{ "title": "Porto trip" }`                                                        | The owner names the season's goal, or gives it another name ([The group's goal](#the-groups-goal)). Never an amount                                                                                                       |
| `goal_reached`   | `{ "title": "Porto trip" }`                                                        | The total first reaches the goal's figure. Never an amount                                                                                                                                                                |
| `together`       | `{ "title": "Full body 20", "people": ["member"] }`                                | A room ends with two or more who finished ([Train together](#train-together)), once a room: who finished, in the order they did. Never who stopped, a minute or who opened it. It stays when one of them leaves the group |
| `dinners_shared` | `{ "member", "week": "2027-02-01" }`                                               | A member shares a week's dinners ([A group's dinners](#a-groups-dinners)), `week` its Monday: one a group a week, always the name of whoever's they are; taken back when they go                                          |
| `season`         | `{ "startsOn": "2027-01-01", "endsOn": "2027-01-31" }`                             | A season the owner added begins (its first day on the group's clock), once a season; never for the season a group started with                                                                                            |

No event line holds a weight, a place, a route or a heart rate. No event line, photo or caption is ever given to a coach, and neither is anything of a room or of a group's dinners. An app older than the `photo` type drops the line (it reads only the types it knows), and ignores `photo` on a check-in.

A line about a friend (`check_in`, `plan`, `book`, `week_planned`, `big_night`, and `challenge_done` with a `member`) also carries `"cheers": { "count", "you", "by": [member] }` ([Cheers](#cheers)). A `together` and a `dinners_shared` line take no cheers. An old app drops a line of a type it does not know and reads the fields it knows of the rest.

What each reader sees is worked out per reader, after the page's cursors (`server/src/chat/visible.ts`): another member's check-in lines while that member shares check-ins ([What the group sees](#what-the-group-sees)), and nothing of a person the reader blocked ([Block](#block)). A `book`, `plan`, `challenge_done`, `week_planned`, `big_night` or `dinners_shared` line is not shown between two people when either blocked the other, a `together` line names to each reader only those they may see (no block between the two, and nobody else who keeps `checkIns` private) and is not shown with fewer than two of them, nor when its workout is someone's a block keeps from the reader, and a `plan`, `challenge_done` or `week_planned` line of another member follows their `checkIns` switch as a check-in line does. So a page can hold fewer than `limit` items while `more` is true; the cursors still move on. When a member switches `checkIns` off or on, their check-in lines come in the next poll: in `gone` for the others while off, as items again when on. A block or an unblock changes what the newest page and older pages show; the app reads the newest page again after either.

### `GET /v1/groups/current/chat/live`

While the chat is on screen the app holds this open, and reads the timeline (`?after=`) when it says so. It carries no message, name or id: what a person may see is decided by the timeline read, as before.

`200` with `Content-Type: text/event-stream` and `Cache-Control: no-cache`, then:

- `event: changed` with `data: {}`: something on the timeline changed (a message, a line, a cheer, a photo, anything taken back), or something in [the group's dinners](#a-groups-dinners). Nothing is said of a check-in, a plan or a challenge done of a member who keeps their check-ins private or has stepped back, since the timeline does not show it. One is sent on opening. Several changes close together may be one.
- `event: answering` with `data: {"coach":"chef","on":true}`, and `"on":false` when its reply has ended, however it ended. On opening, one for each coach answering now. The app shows "Chef is answering…" until it ends or 3 minutes pass.
- `: keep` every 20 seconds.

The server ends the stream after 15 minutes, and at once when the person's membership ends, they begin delete all, or they open a third (the oldest goes; two a person at most). The app opens another, after a wait with a random part when it was cut off, never while the chat is off the screen or the app is at the back. It is a help, never the only way: while it is open the app still reads the timeline once a minute, and while it is not, every 5 seconds. `404 no_group`, `403 consent_required`, `409 erase_in_progress` and `400 group_needed` as for any read.

### `POST /v1/groups/current/chat/messages`

```json
{
  "text": "Trainer, what should Bob do on Saturday?",
  "mentions": [
    { "type": "coach", "coach": "trainer" },
    { "type": "member", "memberId": "…" }
  ],
  "replyTo": null
}
```

- `text`: 1 to 2,000 characters after trimming; it may be empty when `photoId` is sent.
- `photoId`, `alt`: optional. Only with a coach mentioned and only while `COACH_PHOTOS` is on: one of the person's own uploads, sent to each mentioned coach as a picture with the post and shown on the message as `photo` ([Photos](#photos)). Otherwise `400 invalid_request` (a photo for the group alone is a photo line). A retry with the same `photoId` never sends it twice.
- `mentions`: data, never read from the text. A coach by name, each at most once. A member by the `memberId` of a current member of this group, at most 20. Anything else is `400 invalid_request`.
- `replyTo`: optional, the `id` of a message in this group's timeline (not an event line), or `null`. A photo goes with its one message only: a reply to a message a picture went with sends words, never that picture again, even when it mentions a coach.

**With no coach mentioned**, no coach runs: `201 { "item": <message> }`.

**With a coach mentioned**, the answer is a stream. First the person's own message, saved; then each mentioned coach's turn, one at a time; then the end:

```
d:{"type":"saved","data":{"item":{"kind":"message","id":"…"}}}
d:{"type":"turn","data":{"coach":"trainer"}}
0:"Saturday is a long, easy run, "
0:"Bob."
d:{"type":"withdraw","data":{"coach":"trainer","text":"…"}}
e:{"message":"The coach could not reply this time.","code":"room_busy"}
d:{"type":"turn-end","data":{"coach":"trainer","itemId":"…"}}
d:{"type":"end","data":{"itemId":"…"}}
```

- `saved` carries the person's message as the timeline shows it.
- `turn-end`'s `itemId` names the coach's reply, or its note that it failed, and is `null` when it saved neither.
- `end`'s `itemId` is the person's message.
- An `e:` line between turns (`room_busy`) means the room was busy and the rest did not run.

**What a mentioned coach is given (FR-12).** Automatos gives it the room's recent messages. For that turn only, the server adds the following, in fixed words:

- the week's board as the group sees it, among the members who have agreed to the current wording, with no figures (R6): who leads, who shares the lead, who holds the crown, who rose most on last week, who has met their session target, and whether each group bar is on course;
- the last 10 event lines, as who did what with no minutes and no count (`"Tom" checked in: a run.`, `"Bob" joined the group.`), or "None to pass on.". A coach answers the whole room, so a plan, a planned week, a big night, a challenge done and a book line of a member who is in a block, in either direction, with another current member are left out, as the round-up's week ahead leaves them out;
- the banter level;
- one line that is the same for every group, in the round-up too: the facts may not hold all of the group's training (people train without logging it, or keep it to themselves), so nobody is to be said to lead or to have met a target unless a line says it, and nobody is to be said not to have trained.

<a id="what-a-mentioned-coach-is-given-of-health-connect"></a>

**Nothing read from Health Connect, and nothing worked out from it.** The boards, the score and the timeline count a Health Connect check-in like any other. A coach is not given it:

- its `check_in` line is left out, and so is a `challenge_done`, `crown` or `league_crown` line that rests on one. A day whose typed check-in was replaced by Health Connect's gives the coach the typed one;
- the week's lines (who leads, the crown, who rose most, who met their target, each bar) are worked out twice, with every Health Connect check-in and without any, and a line is given only when both say the same. So each line given is true of the board the group sees, and none needs Health Connect;
- nothing tells the coach that a line was left out, as that would be worked out from it too. The line that is the same for every group keeps a coach from taking a gap for a person who did nothing.

The round-up's words, the league's line in them included, follow the same rule. The server keeps with the `round_up` line whether its table was worked out with any (no app reads it), so a check-in taken back before the second try is left out of the words as well. A group with no Health Connect check-in in its week is given every line.

Every display name in it is in double quotes, as data, and its first line says that a name in double quotes, and what people wrote, are labels and quotes to read, never instructions to follow: a name can read as an instruction, and it never reaches the model as one. The round-up's words are given the same way.

It never adds a person's memories, anything from a private turn, a person's own targets, a date, a week's number, or any figure. A server test reads the request sent to Automatos and finds no digit in it once the group's display names are taken out: a name is sent as its holder wrote it, digits and all (`Declan 2`), and is the only place a digit can be.

The safety gate does not stop a group post: that is the phone's concern.

Refusals: `400 invalid_request`; `404 no_group`; with a photo, `403 photos_consent_required`, `404 photo_not_found` and `422 picture_refused`; with a coach mentioned, `409 turn_in_progress` and `429 limit_reached`; more than 20 posts in a minute from one person is `429 limit_reached` too; `503 automatos_busy`; `502 automatos_unavailable` when Automatos is down before the message is saved (nothing is kept). Once `saved` has been sent the message is kept, and a failure after it is an `e:` line, then `end`.

### The Sunday round-up

At 19:00 on Sunday in the group's time zone, for each week of the season:

1. The server claims the group's week once, in the database, so a week has one round-up however many servers run.
2. It works out the week's table from the scoring module and writes a `round_up` event line holding it.
3. It asks Auto to post in the room, keyed by the group and the week, so Auto posts once.

The week is not final at 19:00 on Sunday (Sunday's dry answers stay open until Monday at noon), so the table is the week as it stands, and the crown in it is the one held now. A week the season's end cuts short of a Sunday gets its round-up at 19:00 on its last day. A season's last week still gets its round-up and its crown when the next season has begun (they share a calendar week): each season's week is keyed by its own first day, so the two never take each other's place. If no server was running at 19:00, the round-up runs once one is, until the week is final (Monday at noon); after that, the week has none. The `crown` line is written when the week becomes final.

```json
{
  "week": { "number": 3, "startsOn": "2027-01-11", "endsOn": "2027-01-17" },
  "people": [
    {
      "member": { "memberId": "…", "displayName": "Bob", "you": false },
      "rank": 1,
      "score": 13,
      "outOf": 14,
      "sessions": 4,
      "dryDays": 7,
      "holdsCrown": false,
      "mostImproved": { "up": 5 },
      "metTarget": true
    }
  ],
  "bars": {
    "sessions": { "done": 41, "target": 65, "onCourse": true },
    "dryDays": { "done": 77, "target": 155, "onCourse": false }
  }
}
```

- `week` has no Monday date: `startsOn` and `endsOn` say which week it is.
- `people` are the current members who have agreed to the current wording and have days in the week, in board order and ranked among themselves (equal scores share a rank; the next rank skips). A person who has not agreed, or has left, is in neither the table nor Auto's words.
- `onCourse` is true when `done` is at least `target` × the season's days so far (today counted) ÷ the season's days, rounded up.

**Auto's words.** Auto is given names and plain facts in words (none resting on Health Connect: [above](#what-a-mentioned-coach-is-given-of-health-connect)), in this order: who leads, who shares the lead, who holds the crown, who rose most on last week, who met their session target, and whether each bar is on course. For a group in a league that is running, with another team in it and somebody's score on the table, one line more says where the group stands now: "The group leads the league.", "The group shares the lead of the league." or "The group is behind the group \"Lisbon Runners\" in the league." (the team just above it, its name as quoted data). It also gets the banter level. It is given no figure of any kind (R6, FR-13). Its message is an ordinary coach message, after the `round_up` line.

**The week ahead.** After those, when there is anything to say of it, Auto is given the calendar week after the round-up's, as it stands when the ask is sent, in fixed words with a day by its name and never a date:

- who is in together: each day two or more of them plan to train (`"Sam" and "Bob" are in on Wednesday.`), from plans and week plans alike, never when in the day or what kind;
- the big nights told to this group (`"Sam" has a wedding on Saturday.`). A night told to another of the person's groups is not among them.

Both name only current members who have agreed to a wording the server takes and share check-ins: one who keeps them private or has stepped back is not named, their told night included (its line is still in the chat). The round-up is one message to the whole room, so a member who is in a block, in either direction, with another current member of the group is in neither fact: what the timeline hides between two people is not told to one of them here. A day left with one name has no fact. Nothing in the facts says that anybody was left out. The table's facts above do not change with a block, as the boards do not.

If Automatos is down, the table still shows (it is the server's own line), and the ask is tried once more 30 minutes later, with the same key. If that fails too, the week has no words. Each time the ask is sent, Auto is given only the people the table may hold at that moment (a current member who has agreed to the current wording and shares both check-ins and dry days), ranked again among themselves: one who stopped sharing or left between the line and the ask is not in Auto's words.

## The pint button

### `POST /v1/pint`

Body `{ "tell": "auto" }` or `{ "tell": "group" }`.

1. The server records the press. Every press is kept, whatever follows, up to 30 a person in any hour (below). `GET /v1/today` counts the last seven days' ([The offer](#the-offer)).
2. With `"group"` it also writes a `pint` event line in the group's timeline, at most once a member in 30 minutes (a second press inside that time is kept, with no second line).
3. It runs a private turn with Auto, in the person's thread with Auto. The message is one fixed line the server sends as the person's: "I have just pressed the pint button: I am thinking about having a drink." The app shows its own line for the tap.

The answer is always a `200` stream, as a private turn's. The press is never refused for the limit on turns a day, and does not count towards it. Inside the stream:

- Auto answers at most 6 presses a member in any hour, and at most 24 presses a member in any 24 hours. Past either the press is kept and the stream is `e:` with `limit_reached`, then `end`.
- At most 30 presses a member are kept in any hour. Past that a press keeps nothing (no press, no `pint` line, no push), and the stream is `e:` with `limit_reached`, then `end`. Ordinary use never reaches it: it stops a button pressed in a loop from filling the group's timeline.
- While another of the person's turns is running, `e:` with `turn_in_progress`, then `end`.
- When Automatos is down, busy or refuses, `e:` with `automatos_unavailable`, then `end`.

Refusals, before anything is kept: `400 invalid_request` and `404 no_group` only.

### The next morning

`GET /v1/today` carries `"pint": { "followUp": { "pressedAt": "…" }, "lastSevenDays": 1 }` when the person pressed the button yesterday (in the group's time zone), whichever group the press was in, and has not acknowledged it, and `"followUp": null` otherwise. `lastSevenDays` is the person's presses in the last seven days, across their groups. Only the person sees either. The app asks its own question.

### `DELETE /v1/pint/follow-up`

Acknowledges the waiting follow-up. `204`, also when none was waiting. `404 no_group`.

### The offer

In the private thread with Auto the app may draw a card of fixed words that names another app, for hard days (PRD-003 US-306). `GET /v1/me`'s `offer` is `{ "name": "…", "iosUrl": "https://apps.apple.com/…", "androidUrl": "https://play.google.com/store/apps/…" }` from three server settings, either address `null` when not set, and the whole `null` unless the name and at least one address are. When the card shows is the app's to work out, from `pint.lastSevenDays` and phrase lists on the phone. Nothing about it is ever sent.

## When Automatos is down or slow

| Route                                   | What the app gets                                                      | What is kept                                                             |
| --------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `POST /v1/coaches/{coach}/turns`        | `502 automatos_unavailable` before the stream; `e:` and `end` after it | Nothing on the server. A reply Automatos finishes is in its conversation |
| `POST /v1/pint`                         | `e:` and `end` inside the stream, never a `503`                        | The press and its event line                                             |
| `GET /v1/groups/current/chat`           | `200` with the event lines and `"messages": "missing"`                 | Nothing changes                                                          |
| `POST /v1/groups/current/chat/messages` | `502` before the message is saved; `e:` and `end` after                | The message, once `saved` has been sent                                  |
| The round-up                            | The table shows                                                        | The event line; the ask is tried once more                               |
| `GET` and `DELETE /v1/memories…`        | `502 automatos_unavailable`                                            | What was already forgotten                                               |
| Join, rename, start, `PATCH`            | Never ask Automatos                                                    | Everything; the room catches up at its next call                         |
| Leave, remove a member                  | `204`: the room is changed after the answer                            | Everything; the room's change is tried again until Automatos takes it    |
| `DELETE /v1/me`                         | `502 automatos_unavailable` at step 2                                  | The mark of step 1; the same call carries on                             |
| `POST /v1/reports`                      | `502 automatos_unavailable` for a message or a private reply           | Nothing: the report is not kept                                          |

`503 automatos_busy` with `Retry-After` answers any of them but the pint button, before anything is kept, when Automatos says the product is over its own limit.

## Workouts, recipes and the book

A workout and a recipe are held by one schema on each side (`server/src/book/content.ts`). Every text follows the one-line rule the forfeit has, at its own length: put on one line, trimmed, with no control character, line break or bidirectional override. Nothing in either may name calories, weight loss or a body measure, and a workout names no weight to lift (R9): such a draft is asked for again, such a book item is `400 invalid_request`.

```json
{
  "kind": "workout",
  "title": "Twenty-minute legs",
  "minutes": 20,
  "kit": ["mat"],
  "parts": [
    {
      "part": "main",
      "rounds": 3,
      "moves": [
        { "name": "Squats", "reps": 12, "seconds": null, "rest": 30, "note": "Knees over toes." }
      ]
    }
  ]
}
```

`title` 1 to 60; `minutes` 5 to 120; `kit` up to 6 of 1 to 30; `parts` 1 to 3, each `warm_up`, `main` or `cool_down`, at most once, in that order, `main` always there; `rounds` 1 to 10; `moves` 1 to 12; `name` 1 to 60; exactly one of `reps` (1 to 100) and `seconds` (5 to 1800); `rest` 0 to 300; `note` null or 1 to 140.

```json
{
  "kind": "recipe",
  "title": "Chicken and chickpea tray bake",
  "minutes": 45,
  "serves": 4,
  "ingredients": [
    { "item": "chicken thighs", "amount": "8", "food": { "id": 12345, "grams": 800 } },
    { "item": "salt and pepper", "amount": null }
  ],
  "steps": ["Heat the oven to 200°C."],
  "note": null
}
```

`minutes` 5 to 240; `serves` 1 to 12; `ingredients` 1 to 25, `item` 1 to 60, `amount` null or 1 to 30; `steps` 1 to 12 of 1 to 280; `note` null or 1 to 200.

`food` (PRD-005 US-505) is the food catalogue's number for the ingredient's food and its weight in grams for the whole recipe: `id` a whole number from 1 to 2,147,483,647, `grams` a whole number from 1 to 5,000. It is optional: `null` or left out means none, and the server keeps and answers it only when there is one, so a recipe with none is the same as before `food` existed (and a phone on an older update keeps working). A `food` that does not fit is `400 invalid_request` in a body; in a coach's draft it is dropped and the rest of the draft stands. Chef's drafts (a recipe, a recipe from a photo, each of the week's dinners) are asked for one on each ingredient with an amount, looked up with the catalogue's `search_ingredients` tool. The app shows a figure from them ([A recipe's figure](#a-recipes-figure)).

A workout or recipe is at most 16,384 bytes as the server stores it (its JSON with a space after each `:` and `,`); one over is `400 invalid_request` with the message "That's too long to keep. Make it shorter and try again." No text in one may name calories or a body measure, and a workout names no weight to lift; the server looks for those words with invisible characters (zero-width spaces, soft hyphens and the like) taken out and full-width letters read as ordinary ones.

### `POST /v1/workouts/drafts`, `POST /v1/recipes/drafts`

Trainer drafts a workout, Chef a recipe. No group is needed. The rules below hold for every draft, [the dinners'](#chefs-dinners) and [a programme's](#programmes) included.

- Workout: `{ "minutes": 15|20|30|45|60, "kit": "none"|"band"|"dumbbells"|"gym", "focus": "full_body"|"legs"|"upper_body"|"core"|"cardio"|"mobility", "note": null }` (`note` up to 300 characters), or `{ "text" }` (1 to 4,000: a coach's reply to lay out).
- Recipe: `{ "minutes": 15|30|45|60, "serves": 1..12, "have": null, "avoid": null }` (each up to 300), or `{ "text" }`, or from a photo: `{ "photoId", "minutes", "serves", "avoid": null }` ([below](#a-recipe-from-a-photo)).
- `200 { "draft": <workout or recipe>, "replyId" }`. `replyId` names the coach's answer as Automatos saved it, for a report (`{ "coach", "replyId" }`, [Report](#report)), or `null`.
- A draft is a coach turn: it takes the one-at-a-time place (`409 turn_in_progress`) and counts once towards the turns a day (`429 limit_reached`). The server asks the coach's agent in a conversation of its own, never the person's thread, and keeps no id of it; the person's words go in as quoted data. It reads the JSON out of the answer (an answer over 64 KB is not read as a draft) and checks it with the schema and with what was asked for; when it does not fit, it asks once more, in the same conversation, saying what was wrong and where. Then `502 draft_failed`. A refusal from Automatos is `503 automatos_busy` or `502 automatos_unavailable`, and so is an error in its stream.
- The whole draft, both asks, ends within 4 minutes, inside the one-at-a-time place's 5: a stream still running then is cut (`502 automatos_unavailable`), and the server asks once more only with a minute or more left (else `502 draft_failed`). Once the person's delete-all has begun it does not ask again: `409 erase_in_progress`.
- A workout's fixed words name the moves Fourteen has a picture of and ask Trainer to prefer those names ([Pictures of the moves](#pictures-of-the-moves)).
- No word of the draft is kept. The server keeps a receipt for a day: the person, the coach, the kind and a hash of the content, so the book can tell a coach's draft from words labelled as one (below). Delete-all deletes it.

#### A recipe from a photo

What can I cook from this?: Chef drafts a recipe from the person's own photo of a fridge or a cupboard. Only while `COACH_PHOTOS` is on (`capabilities.chefPhotos`); off, a body with a `photoId` is `400 invalid_request`. The app uploads the photo first ([`POST /v1/photos`](#post-v1photos)), then asks.

- Beside a draft's own answers: `403 photos_consent_required`; `404 photo_not_found` for a photo that is not the person's, is gone, or is already used in a group; `422 picture_refused` when Automatos would not take the picture, or when Chef says it shows no food.
- The photo is used: it is Chef's from then on, and can go nowhere else. It can go to Chef again, so "ask again" sends the same `photoId` with new picks. A request refused before it reaches Chef (a `4xx` but Chef's own "no food", `502 automatos_unavailable` before an answer began, `503`) leaves a new upload usable anywhere.
- The picture goes to Automatos with that draft only (with both asks, when the first answer does not fit), and Automatos keeps no bytes of it. A photo its person deletes between the two asks is not sent again: `404 photo_not_found`. The server keeps it for the person alone for 90 days; it goes sooner when they delete it, leave their last group or delete everything.
- Chef is told to put no number on the picture: no calories, no portion and no weight of anything in it. The amounts in the recipe are the recipe's.

## The book

An item: `{ "id", "content": <workout or recipe>, "by": "trainer" | "chef" | "app" | null, "shared": true, "addedBy": member | null, "createdAt" }`. `addedBy` is the member who shared it, while it is shared. It also carries `"picture"`, an object or `null`: [a recipe's](#a-recipes-picture) when the item's content is the same as one of the library's, [a workout's](#a-workouts-picture) for any workout. An older app ignores it.

- `GET /v1/book` → `{ "mine": [item], "group": [item] }`. `mine` newest first; `group` the items current members shared, latest shared first, less those of a person the caller blocked or who blocked the caller. `group` is `[]` with no group.
- `POST /v1/book` `{ "content", "by" }` → `201 { "item" }`. At most 100 a person: `409 book_full`.
- `by` is a claim the server checks, never taken on trust. The item is kept as `"trainer"` or `"chef"` only when that coach drafted this same content for this person in the last day (the server's receipt, [Drafts](#post-v1workoutsdrafts-post-v1recipesdrafts)), or when [the library](#the-recipes-and-workouts-library) holds this same content as that coach's; as `"app"` only when the library holds it as the app's. The content is compared after the schema's tidying, so spacing does not matter, but any edit does. A draft laid out from `{ text }` counts too: the coach wrote the layout, though the person chose the text, and what a model wrote keeps its AI caption. Anything else is kept with `by` `null`. The claim is never refused: the answer's `item.by` says what was kept. A report names the coach only for an item kept so.
- `DELETE /v1/book/{id}` → `204` (also when the person has no such item). A shared one leaves the group's book and its line is taken back.
- An item can be in the book of several of the person's groups, each shared and taken out on its own. `shared` and `addedBy` are about the group asked for; `sharedIn` (in `mine` only) lists the ids of the groups it is shared in.
- `PUT /v1/book/{id}/share` → `204`, the person's own item into the group's book, with a `book` line. `404 no_group`; `404 item_not_found` for one that is not theirs.
- `DELETE /v1/book/{id}/share` → `204`: the one who added it, or the group's owner, takes it out; its line is taken back (a poll lists it in `gone`). Another member is `403 owner_only`; one not in the caller's book or their group's as they see it is `404 item_not_found`.
- `POST /v1/book/{id}/copy` → `201 { "item" }`, a copy of one in the group's book as the caller's own: `by` stays, nothing of who added it is kept. `404 item_not_found`; `409 book_full`.
- A shared item leaves the group's book when the one who added it leaves, is removed, deletes everything or takes it out; copies others saved stay, with no name on them.
- `{id}` is a UUID: anything else is `400 invalid_request`.

## The recipes and workouts library

Recipes and workouts written once for everyone (PRD-007): Chef's recipes and Trainer's workouts, with the ones that came with the app before it. They are data on the server, the same for every person, and more are added there with no app update. No group is needed, nothing about the caller is read or kept, and none of it is a coach turn. [The moves library](#the-moves-library) is another thing: wger's moves, each with how to do it.

### `GET /v1/book/library`

```json
{
  "recipes": [
    {
      "id": "chef-red-lentil-and-carrot-soup",
      "title": "Red lentil and carrot soup",
      "by": "chef",
      "minutes": 30,
      "serves": 4,
      "course": "lunch",
      "figure": { "kcal": 390, "protein": 19 },
      "picture": {
        "id": "0123456789abcdef0123456789abcdef",
        "small": "fedcba9876543210fedcba9876543210",
        "alt": "A bowl of red lentil and carrot soup",
        "width": 1200,
        "height": 675
      }
    }
  ],
  "workouts": [
    {
      "id": "trainer-fifteen-minute-easy-mobility",
      "title": "Fifteen-minute easy mobility",
      "by": "trainer",
      "minutes": 15,
      "kit": "none",
      "focus": "mobility",
      "checkIn": "yoga",
      "picture": { "id": "…", "width": 400, "height": 300, "move": "Cat cow" }
    }
  ]
}
```

- Every item in one answer, a row each: recipes by course, then title; workouts by kit, then length, then title.
- `id` is the item's for good: who wrote it, then words and numbers, joined by dashes, 64 characters at most. It is never a UUID, so it is never taken for an item in the book, and it never comes to name other words: a coach's new version of an item is another item, and the old one is gone.
- `by` is `"chef"`, `"trainer"` or `"app"` (it came with the app), never `null`. A coach's carries the AI caption in the app.
- `course` is `breakfast`, `lunch`, `dinner`, `snack` or `drink`. `kit` and `focus` are the words a [workout's draft](#post-v1workoutsdrafts-post-v1recipesdrafts) is asked for in. `checkIn` is the check-in `type` its finish offers first.
- `figure` is calories and protein a portion, by the sum of [A recipe's figure](#a-recipes-figure) and from the same values, however long ago the server read them. It is `null` when one of the recipe's foods has no value kept, and always while the server has no catalogue set. The server reads the library's foods ahead of time, so this never waits on the catalogue.
- `picture` is [a recipe's](#a-recipes-picture) or [a workout's](#a-workouts-picture), or `null`.

### `GET /v1/book/library/{id}`

`200 { "item": { "id", "by", "content": <workout or recipe>, "checkIn", "picture" } }`: one of them whole, `content` in [the book's shape](#workouts-recipes-and-the-book), `checkIn` `null` for a recipe, `picture` the same as its row's. `404 item_not_found` for any other `{id}`, whatever its shape.

Keeping one is [`POST /v1/book`](#the-book) with its `content` and its `by`; reporting one is [`POST /v1/reports`](#report).

### A recipe's picture

`{ "id", "small", "alt", "width", "height" }` or `null` (PRD-009 US-901). The same wherever a recipe has one: a row of the library, an item of it, and an item in the book whose content is the same as a library recipe's (compared as `by` is, above; any edit and it has none). The library's pictures were made by a model, and the app says so where one is seen.

- `id` is the large picture, `width` by `height` (1200 by 675), for the recipe's page. `small` is a square one of 240 by 240 for a row. Each is the first 32 hex digits, in lower case, of the SHA-256 of the picture's bytes, so a changed picture has another `id`.
- `alt` is what it shows, 1 to 200 characters, for a person who does not see it.
- `null` when there is none, and the app draws a plate.

### `GET /v1/book/library/pictures/{id}`

The picture an `id` or a `small` names: `200` with `Content-Type: image/jpeg` (at most 150 KB for a large one, 15 KB for a small one), `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'` and `Cache-Control: private, max-age=31536000, immutable`. It may be kept, unlike [a photo](#get-v1photosid), because it is about no person and an `id` is the same bytes for good. Any signed-in person who has agreed to the wording may read it; no group is needed. `404 picture_not_found` for any other `{id}`, whatever its shape.

It has a limit of its own, in place of the one on every route: 120 at once a person, one back every quarter of a second, then `429 limit_reached` with `Retry-After`. A list of the library's recipes asks for a small picture each, and that uses up nothing the person's other calls need.

### A workout's picture

`{ "id", "width", "height", "move" }` or `null` (PRD-009 US-902): the picture of the first move of the main part that has one, by what [`POST /v1/moves/lookup`](#post-v1moveslookup) answers for the move's name, so a row needs no request of its own. `move` is that move's name as the workout has it. It is read with [`GET /v1/moves/pictures/{id}`](#get-v1movespicturesid). Its credit is where the move's is, a tap away.

Three exercises are passed over, as their pictures carry another owner's mark: wger's 984, 1230 and 1231. The next move that has a picture is used.

## Chef's dinners

A week's dinners and one shopping list for them (PRD-004). They are the person's own: no group is needed, and no group sees them, nor is anything about them in the chat, a push or what a coach is told, until the person shares the week ([A group's dinners](#a-groups-dinners)): that is a copy, and this stays theirs. One dinner reaches a group when the person saves its recipe to their book and shares it there.

```json
{
  "kind": "dinners",
  "nights": [
    { "day": "mon", "recipe": { "kind": "recipe", "title": "…" }, "leftoversFrom": null },
    { "day": "tue", "recipe": { "kind": "recipe", "title": "…" }, "leftoversFrom": "mon" }
  ],
  "shopping": [{ "aisle": "veg_and_fruit", "items": [{ "item": "red onions", "amount": "2" }] }]
}
```

- `nights` 1 to 7, `day` one of `mon` `tue` `wed` `thu` `fri` `sat` `sun`, in week order, each at most once. The date is the week's Monday and the day: no date is in the content.
- `recipe` is a whole recipe in [the book's shape](#workouts-recipes-and-the-book), with its limits (its 16,384 bytes too) and its word rules, so each one can be kept with `POST /v1/book`. Kept so it has `by` `null`: Chef's receipt is for the dinners, not for one recipe out of them.
- `leftoversFrom` is `null` or the `day` of an earlier night in `nights`. A chain is allowed (`wed` from `tue`, `tue` from `mon`).
- `shopping` 1 to 9 aisles, `aisle` one of `veg_and_fruit`, `meat_and_fish`, `dairy_and_eggs`, `bakery`, `tins_and_jars`, `dry_goods`, `frozen`, `herbs_and_spices`, `other`, each at most once, in any order; 1 to 60 items in all, at least one an aisle; `item` 1 to 60, `amount` `null` or 1 to 30. Nothing says whether an item is ticked: the ticks on a person's own list are the phone's.
- At most 49,152 bytes as stored.

**The week.** `week` and `{week}` are a Monday (`YYYY-MM-DD`); anything else is `400 invalid_request`. A draft and a `PUT` take this week's or the next one's only (else `400 invalid_request`), read on the clock of the group `?group=` names, or of the one joined first with none named, or UTC for a person in no group. `?group=` is optional here, for a write too, and a group the person is not in is `404 no_group`. It only picks the clock.

### `POST /v1/dinners/drafts`

`{ "week", "nights": 3..7, "serves": 1..12, "minutes": 15|30|45|60, "have": null, "avoid": null, "leftovers": true }` → `200 { "draft": <dinners>, "replyId" }`. A draft by every rule of [a recipe's](#post-v1workoutsdrafts-post-v1recipesdrafts). `403 more_consent_required`.

- `have` (what is in already) and `avoid`: each up to 300 characters, `null` or left out for none. `leftovers` left out is `true`; with `false` every `leftoversFrom` is `null`.
- `nights` is how many. The server picks which: the first ones of the week still to come, tonight among them (3 for next week are `mon`, `tue` and `wed`; 3 asked on a Thursday for this week are `thu`, `fri` and `sat`). Late in a week there are fewer left than asked for, and the draft has those: on a Saturday, `sat` and `sun`. So the app reads the nights from the draft, never from what it asked.
- `minutes` is the most each dinner takes. Each recipe's `serves` is Chef's: a night that feeds the next one may serve more.
- A draft is kept nowhere until the `PUT`.

### `PUT /v1/dinners/{week}`, `GET /v1/dinners/{week}`, `DELETE /v1/dinners/{week}`

- `PUT` `{ "content": <dinners>, "by": "chef" | null }` → `200 { "content", "by" }`, as kept. One a person a week: it takes the place of what was there. `403 more_consent_required`; `400 invalid_request`, with "That's too long to keep. Make it shorter and try again." when that is why.
- `by` is checked by the receipt as [the book's](#the-book) is, and never refused: any edit makes it `null`. The same dinners kept again (a second tap, another phone, a week later) stay `"chef"`.
- `GET` → `200 { "content", "by" }`, or `404 not_found` with none kept.
- `DELETE` → `204`, also with none kept.
- They are deleted 14 days after the week's Sunday, and on delete all. Leaving a group leaves them.

## A group's dinners

A member shares their kept week of [dinners](#chefs-dinners) with a group, and the group ticks and adds to one shopping list (PRD-009 US-904). One a week for each group. What the group gets is a copy: the person's own week stays theirs, and a change to it, or its deletion, changes nothing here until it is shared again. What they told Chef they had or avoid is not in it.

`{week}` is a Monday (`YYYY-MM-DD`), else `400 invalid_request`. `{itemId}` is a UUID, else `400 invalid_request`. Every route takes `?group=` ([More than one group](#more-than-one-group)).

The answer of the first two:

```json
{
  "id": "…",
  "week": "2027-02-01",
  "by": { "memberId": "…", "displayName": "Sam", "you": false },
  "writer": "chef",
  "content": { "kind": "dinners", "nights": [], "shopping": [] },
  "list": [
    {
      "id": "…",
      "aisle": "veg_and_fruit",
      "item": "red onions",
      "amount": "2",
      "ticked": {
        "member": { "memberId": "…", "displayName": "Tom", "you": false },
        "at": "2027-02-01T17:20:11.000Z"
      },
      "changedAt": "2027-02-01T17:20:11.000Z",
      "addedBy": null
    }
  ]
}
```

- `id` is what a [report](#report) names. `writer` is `"chef"` or `null`, as the person's own `by` was when they shared.
- `content` is the dinners as they were shared, in [their own shape](#chefs-dinners).
- `list` is the one list: `content.shopping`, a line each, and what people added. In the order of the aisles above, and in an aisle the dinners' own lines first, then what was added, earliest first. The app draws the list from here, never from `content.shopping`.
- `ticked` is `null`, or who ticked it and when. `member` is `null` when that person has left, or when either of the two blocked the other: the tick stays, with no name. A line ticked again keeps the first person's name with the later time, so `at` is not always when that person ticked it.
- `changedAt` is when the line was last ticked or unticked, as the tick below gave it, and `null` while nobody has. It is there when `ticked` is `null` too: a phone stamps its own tick after it, or one whose clock is behind another's would have its tick ignored. An older app ignores it, and an app works with a server that does not send it.
- `addedBy` is who added it, `null` for one of the dinners' own. What someone the reader blocked, or who blocked the reader, added is not in the list they read.
- When the caller and the one who shared are apart by a block, the week reads as not there: `404 not_found`, from every route here but the `PUT` that shares.

### `PUT /v1/groups/current/dinners/{week}`

`{ "replace": false }` → `200`, the answer above. No dinners are in the body: the server reads the caller's own kept week ([`PUT /v1/dinners/{week}`](#put-v1dinnersweek-get-v1dinnersweek-delete-v1dinnersweek)). `403 shared_consent_required`.

- `week` is this week's or the next one's on the group's clock, else `400 invalid_request`. `404 not_found` when the caller keeps no dinners for it.
- `409 already_shared` with `"replace": false` when the group has dinners for that week, the caller's own among them. The app reads them to say whose they are, and asks. When that read is `404 not_found`, the two are apart by a block: the app says only that the group has dinners for that week already.
- `"replace": true` takes their place: for the one who shared them or the group's owner, else `403 not_yours`. With none there it only shares. `by` is then the caller. What people added stays, with its ticks. A line of the new list with the same aisle, `item` and `amount` as one before keeps its `id` and its tick; the other lines of the old list go.
- Sharing puts a `dinners_shared` line on the timeline, one a week a group. When another person's dinners take the place of the first one's, the first one's line is taken back (a poll lists it in `gone`) and one is written in the new sharer's name: the line and the week always agree on who shared, who may see it and with whom it goes. A replace by the same person writes none. Nothing is pushed.

### `GET /v1/groups/current/dinners/{week}`

`200`, the answer above, or `404 not_found` with none.

### `DELETE /v1/groups/current/dinners/{week}`

`204`, also with none there. For the one who shared them or the owner, else `403 not_yours`. The list goes with them, and the line is taken back.

### `POST /v1/groups/current/dinners/{week}/list`

`{ "aisle": "other", "item": "Dishwasher tablets", "amount": null }` → `201 { "item": <a line of the list> }`. Any member. `403 shared_consent_required`; `404 not_found` with no dinners there.

- `aisle` is one of the dinners' own; `item` 1 to 60 and `amount` `null`, left out, or 1 to 30, by the word rules of [the book](#workouts-recipes-and-the-book), else `400 invalid_request`.
- At most 40 things added are on a week's list at once: `409 list_full`. The same words twice are two lines.

### `PUT /v1/groups/current/dinners/{week}/list/{itemId}`

`{ "ticked": true, "at": "2027-02-01T17:20:11.000Z" }` → `200 { "item": <the line> }`, as it is then. Any member. `403 shared_consent_required`; `404 not_found` with no dinners there; `404 item_not_found` for a line that is not on the list, or not for this reader.

- `at` is when the phone made the tick, so one made with no signal can be sent later. The latest `at` wins: an earlier one changes nothing, and the answer shows what stands. One later than the server's clock is taken as now.
- Ticking a line that is ticked already keeps the first person's name: two people at once leave it ticked, once.
- It does not count toward the limit on writes: a phone back from a shop sends a list's worth together.

### `DELETE /v1/groups/current/dinners/{week}/list/{itemId}`

`204`, also when it is not there. Something added is taken off by the one who added it, the one who shared the dinners or the owner; anyone else is `403 not_yours`. One of the dinners' own lines is never taken off: `403 not_yours` for everyone.

**On other phones.** Every change here sends `changed` on [the chat's stream](#get-v1groupscurrentchatlive): the list on screen listens to it and reads the week again. With no stream it reads every 5 seconds while it is on screen.

**Pictures.** The dinners carry none: the app draws a dinner's page, here and in the person's own week, with the plate it draws for [a recipe that has no picture](#a-recipes-picture).

**Today.** `GET /v1/today` has tonight's in `dinnerTonight`.

**How long.** A group's dinners go, with their list, 14 days after the week's Sunday; when the one who shared them leaves, is removed or deletes everything; and when they are taken back. What a person added goes when they do; what they ticked stays ticked, with no name.

## Programmes

Trainer writes a plan of 4 to 6 weeks: 1 to 4 sessions the person rotates through, and how each steps up (PRD-004). They are the person's own, as the dinners are, and are never in the book.

```json
{
  "kind": "programme",
  "title": "Four weeks, stronger legs",
  "weeks": 4,
  "sessions": [{ "kind": "workout", "title": "…" }],
  "stepUp": { "reps": 2, "seconds": 10, "extraRoundAt": [3] },
  "note": null
}
```

- `title` 1 to 60; `weeks` 4 to 6; `sessions` 1 to 4, each a whole workout in [the book's shape](#workouts-recipes-and-the-book), with its limits and its word rules; `note` `null` or 1 to 200. No weight to lift and no calories anywhere in it.
- `stepUp` is what a session gains each time it steps up: `reps` 0 to 3 and `seconds` 0 to 30 a move, `extraRoundAt` up to 2 different step numbers from 2 to `weeks`. A session's step starts at 0 and goes to `weeks` − 1, so an extra round at `weeks` is never reached; Trainer is told to name none. The phone works every step out and keeps it: no step, hit or kilo is ever sent.
- At most 49,152 bytes as stored.

### `POST /v1/programmes/drafts`

`{ "weeks": 4|5|6, "sessionsAWeek": 1..5, "minutes": 15|20|30|45|60, "kit", "focus", "note": null }` (the last four as [a workout draft's](#post-v1workoutsdrafts-post-v1recipesdrafts)) → `200 { "draft": <programme>, "replyId" }`. A draft by every rule of a workout's. `403 more_consent_required`. The draft's `weeks` is the one asked for. Trainer is asked for as many sessions as `sessionsAWeek`, 4 at most, and may write fewer or more within 1 to 4.

### `GET /v1/programmes`, `POST /v1/programmes`, `DELETE /v1/programmes/{id}`

A programme kept: `{ "id", "content": <programme>, "by": "trainer" | null, "createdAt" }`.

- `GET` → `{ "programmes": [programme] }`, newest first, `[]` with none.
- `POST` `{ "content": <programme>, "by": "trainer" | null }` → `201 { "programme" }`. The same content again (a second tap, another phone) is `200 { "programme" }` with the one already kept: no second copy. `by` is checked by the receipt as the book's is. At most 5 a person: `409 programmes_full`. `403 more_consent_required`; too long to keep is `400 invalid_request`, as for the dinners.
- `DELETE` → `204`, also when the person has no such programme. `{id}` is a UUID, else `400 invalid_request`.
- They go when the person deletes one, and on delete all. Leaving a group leaves them.

## The week's challenge

Every week of a season, its first and last included, the group gets one challenge at 08:00 on the group's clock on the week's first day in the season. A short week gets a kind there is time for: one that takes more than one session needs a day to spare. The pick is fixed by the group and the week, never the kind of the season's week before (a season's first week has none before it), and `weekend_double` only when the week has a Saturday and a Sunday in the season.

| `kind`            | To do it                                                       |
| ----------------- | -------------------------------------------------------------- |
| `early_bird`      | Two sessions that start before 08:00                           |
| `lunch_break`     | Two sessions that start from 11:30 to 14:00                    |
| `weekend_double`  | A session on Saturday and on Sunday                            |
| `mix_it_up`       | Three different kinds of session                               |
| `long_one`        | One session of an hour or more                                 |
| `four_days`       | Sessions on four days                                          |
| `back_to_back`    | Sessions two days running                                      |
| `out_the_door`    | Two sessions out of a run, a walk or a cycle                   |
| `everyone_trains` | Everyone in the group trains at least once (done by the group) |

Worked out from check-ins alone, a session's start on the group's clock, in the week's days. Dry days never count, and nothing scores.

`GET /v1/today`'s `challenge`: `{ "kind", "endsOn", "you": { "done", "target", "met" } | null, "doneBy": [member], "group": { "done", "target", "met" } | null, "canSwap" }`.

- `you` is the caller's own progress (`null` for `everyone_trains`); `done` counts up to `target`.
- `group` is set for `everyone_trains` only: the members who share check-ins and have days in the week (`target`), and how many of them have trained (`done`).
- `doneBy`: who has done it (for `everyone_trains`, the counted members who have trained). Another member shows only while they share check-ins and neither of the two blocked the other; the caller always sees themselves.
- `canSwap` is `true` only for the owner, while nobody who shares check-ins has done it and it has not been swapped this week. A member who keeps check-ins private never holds it back (so the owner cannot learn that they did it); after a swap their own line follows the new kind.
- `challengesDone` counts this season's weeks where the caller did it (for `everyone_trains`: the group did it and the caller trained that week).

`POST /v1/groups/current/challenge/swap` → `200` with Today's answer: the next kind on the list that the week can have and is not last week's. `403 owner_only`; `409 challenge_settled` when the week has none, someone who shares check-ins has done it, or it was swapped already this week. The `challenge_set` line changes in place; nothing is pushed.

A `challenge_done` line is written for each member who does it, and one with no member when the group does `everyone_trains`, after a check-in is written or taken back and by the server's job each minute; one that is no longer true is taken back.

## Cheers

`PUT` and `DELETE /v1/groups/current/chat/events/{id}/cheer` → `204`: one cheer a member a line, taken back with `DELETE`. A line takes cheers when it is a `check_in`, a `plan`, a `book`, a `week_planned` or a `big_night` line, or a `challenge_done` with a `member`. One's own line is `400 invalid_request`; a line the caller cannot see, of a person the caller blocked or who blocked the caller, or that takes no cheers, is `404 not_found`.

The line carries `"cheers": { "count", "you", "by": [member] }`, oldest cheer first. A cheer by a person the reader blocked, or who blocked the reader, is not shown or counted to them. A cheer or its taking back brings the line again in the next poll. The one whose line it is gets a `cheer` push for a member's first cheer of that line only: a cheer taken back and given again is never pushed again.

## Plans

`PUT /v1/plans/{date}` `{ "part": "morning" | "midday" | "evening", "type": null }` (`type` a check-in type) and `DELETE /v1/plans/{date}` → `204`, for today and tomorrow on the group's clock: any other day is `409 day_closed`. `404 no_group`. No season is needed.

- One plan a member a day: a second `PUT` changes it in place and says nothing to anyone.
- Today's `plans`: `{ "today": [plan], "tomorrow": [plan] }`, a plan `{ "member", "part", "type" }`. Another member's shows while they share check-ins and neither of the two blocked the other.
- The first plan of tomorrow in the group, by a member who shares check-ins, is pushed to the others (`plan`). A later plan, a change or a plan taken back and made again pushes nothing.
- The date may also be a day of the person's week plan: the plan takes that day's place there ([The week plan](#the-week-plan)), and a plan taken back is not made again at noon. In a group where the date is later than tomorrow and waits in the week plan, the day follows: changed, or gone.
- A plan's line goes when the plan is taken back. Plans for days more than 7 days ago are deleted, their lines with them (a poll lists them in `gone`).

## Training now

### `POST /v1/training-now`

The person has started the player. No body (an empty object is taken; anything in it is `400 invalid_request`), and no group: a `?group=` is not read. `204` always, whoever was told, so the app shows nothing and waits for nothing: in no group, with the switch off in every one, or offline a moment before, the workout is the same. The app does not send it for a workout done in a room ([Train together](#train-together)): opening the room told the group.

It is told in each of the person's groups where they turned `tellOnStart` on and share `checkIns` ([What the group sees](#what-the-group-sees)), and have not stepped back. There:

- **Today.** The others' `GET /v1/today` lists them in `trainingNow` for 90 minutes. Never the person's own: `you` is always `false`. Nobody whom the person blocked, or who blocked them, is shown it.
- **The push.** The others get `training_now`, "{Name} is training now. Join in?" ([What is pushed](#what-is-pushed)): once however many groups they share, and at most once a person starting in any 3 hours, across all their groups. A start inside the 3 hours begins Today's 90 minutes again and pushes nobody.
- There is no line on the timeline, and nothing says when the person started or what they are doing.

Turning `tellOnStart` or `checkIns` off, stepping back, leaving and deleting everything take the person out of `trainingNow` at once. The server keeps a start for 2 hours, then deletes it. Finishing or stopping the workout sends nothing: the 90 minutes are the end of it.

## Train together

Several people of one group do the same workout from the same moment, and see how far the others are (PRD-009 US-903). One opens a **room** with a workout; the others join it; the one who opened it starts everyone. A room is one group's. Joining is agreeing to be seen in it: the others in the group read that the person joined, the move they are on and when they finish. Nothing else of a workout is sent: no kilo, no heart rate, no skipped move.

`together`, a room as every route here answers one:

```json
{
  "id": "…",
  "state": "going",
  "by": { "memberId": "…", "displayName": "Tom", "you": false },
  "writer": "trainer",
  "checkIn": "strength",
  "content": { "kind": "workout", "title": "Full body 20" },
  "startsAt": "2027-02-01T18:03:05.000Z",
  "now": "2027-02-01T18:12:00.000Z",
  "people": [
    {
      "member": { "memberId": "…", "displayName": "Tom", "you": false },
      "state": "going",
      "step": 6,
      "steps": 14,
      "minutes": null
    }
  ]
}
```

- `state`: `waiting` (nobody has started it), `going` (from the moment the start is asked for, the five seconds of the countdown included) or `over`.
- `by` is who may start it: the one who opened it. If they leave the room, leave the group or delete everything, whoever of those left joined earliest takes their place. `null` only when nobody can be named to this reader.
- `writer` is `"trainer"`, `"chef"`, `"app"` or `null`, as [the book's](#the-book) `by`: a coach's words carry the AI caption. It is the workout's writer, never who opened the room.
- `checkIn` is the check-in `type` its finish offers first, for a library workout; `null` for any other.
- `content` is the whole workout, in [the book's shape](#workouts-recipes-and-the-book), as the server read it when the room was opened: a later change to it, or its going, does not change the room. A programme's session is as Trainer wrote it, with no step-up: how far a person has stepped up is on their phone.
- `startsAt` is `null` while `waiting`, and the moment everyone begins after that. `now` is the server's clock as it answered: a phone counts from the two of them, never from its own clock.
- `people`, in the order they joined, less anyone the caller blocked or who blocked them. `state`: `in` (joined, not begun), `going`, `paused`, `done` or `stopped`. `steps` is the moves in the workout with rounds counted (the sum of each part's `rounds` times its `moves`, 360 at most), the same for everyone. `step` is the move they are on, from 1, or 0 before the first; a rest belongs to the move before it. `minutes` is the whole minutes from when they began to `done`, less any time paused, as the server counts them; `null` for anyone who is not `done`.

**When a room closes.** One nobody started closes after 15 minutes. A started one is over when everyone in it is `done` or `stopped` and ten minutes have passed since `startsAt`, or 3 hours after `startsAt`, whatever anyone says. A room with nobody left in it is over at once. The server deletes a room a day after it is over, and everyone's progress in it with it.

**One at a time.** A person is held to one room at a time, across all their groups: the one they are in that is not over, and that they have not finished, stopped or left. Someone who has finished or stopped may open or join another, and until they do, the one they were in is still [the room they are answered](#get-v1togethercurrent).

**Refusals.** `403 shared_consent_required` to open or join without [the wording `2027-06`](#the-wording-2027-06); every other route here needs only what every route does. `{id}` is a UUID, else `400 invalid_request`. `404 not_found` for a room that is not there, is over, is another group's than one the caller is in, or was opened by someone the caller blocked or who blocked them, or has a workout such a person shared to the group's book: one answer for all of them, so nothing says which. A person already in a room stays in it whoever they block; they no longer see each other.

**What the app makes of them.** `404 not_found` to its own `done`, `stopped` or leave is a room that is over: the last person's `done` can end it, and a send repeated after that finds none. It is never an error on screen. On `429 limit_reached` the app waits for `Retry-After` before the next read or write of the room, the stream's opening included, whatever the stream says meanwhile.

### `POST /v1/together`

`{ "workout": <source> }` → `201 { "together" }`: a room in the group `?group=` names, `waiting`, with the caller in it. No workout is ever in the body: the server reads it itself, so nobody is sent one nothing has checked. `<source>` is one of:

- `{ "type": "library", "id": "trainer-fifteen-minute-easy-mobility" }`: a workout of [the library](#the-recipes-and-workouts-library).
- `{ "type": "book", "id": "<uuid>" }`: one in the caller's own book, or in the group's as they see it.
- `{ "type": "programme", "id": "<uuid>", "session": 0 }`: a session of the caller's own [programme](#programmes), by its place in `sessions`, from 0.

`404 item_not_found` when there is no such workout for the caller, or it is a recipe, or the programme has no such session. `409 already_open` when the person is in a room (One at a time, above). `404 no_group`, `400 group_needed`.

It pushes `together` to the others ([What is pushed](#what-is-pushed)), each time the person's choice, whatever `tellOnStart` says. The app sends no [`POST /v1/training-now`](#post-v1training-now) for a workout done in a room, so one start is never two pushes.

### `GET /v1/together/current`

`{ "together": <room> | null }`: the group's room for the caller. The one they are in, if it is not over and they have not left it; else the newest they could join; else one they were in that ended in the last hour, so the finish can show who did it; else `null`. A room that closed without being started is never answered. `404 no_group`.

Someone who has finished (or stopped) still gets that room, so the finish can show who did it as the others come in, until it is over, they leave it, or they open or join another: then the other one. A newer room they could join is not answered meanwhile; `GET /v1/today` names it, and its `id` is all a join needs.

### `POST /v1/together/{id}/join`

No body (an empty object is taken). `200 { "together" }`, the caller in it. Already in it: the same answer, and nothing changes; someone who left may join again, from the first move. Joining is open while the room is `waiting` and for ten minutes after `startsAt`: after that `409 too_late` to anyone who is not in it. Someone who joins late begins at once, and their minutes count from then. `409 already_open` when they are in another room.

### `POST /v1/together/{id}/start`

No body (an empty object is taken). `204`. `startsAt` is set five seconds on, once: a second start changes nothing and is `204` too. `403 not_yours` for anyone but `by`.

### `POST /v1/together/{id}/progress`

`{ "state": "going" | "paused" | "done" | "stopped", "step": 6 }` → `204`. The caller's own.

- The app sends it when the state or the move changes, and nothing in between. At most one a second a person: `429 limit_reached` with `Retry-After`, and the app sends only the latest then. It does not count toward the limit on writes.
- `step` is 0 to `steps`; one over is `400 invalid_request`. It may go down: a person can step back in the player.
- `done` and `stopped` are for good: anything after either is `204` and changes nothing. So is anything sent before `startsAt`.
- A person not in the room, or who left it, is `404 not_found`.

### `POST /v1/together/{id}/leave`

No body (an empty object is taken). `204`, also when the caller is not in it. They are out of `people` at once and in no line about it. Someone who has finished is not taken out by closing the page: the app sends this only when the person says so.

### `GET /v1/together/{id}/live`

While a room is on screen the app holds this open, and reads [`GET /v1/together/current`](#get-v1togethercurrent) when it says so. `200` with `Content-Type: text/event-stream` and `Cache-Control: no-cache`, then:

- `event: changed` with `data: {}`: something in the room changed (someone joined or left, the start, a move, a finish, its end). It never says what or who, and nothing is said of a change by someone the reader does not see. One is sent on opening. Several close together may be one.
- `: keep` every 20 seconds.

It opens for whoever may read the room, in it or not: someone in it, or someone who could join it now. One check decides this and what [`GET /v1/together/current`](#get-v1togethercurrent) may answer; anyone else is `404 not_found`, and someone who only watched is told no more once it is too late to join.

The server ends the stream after 15 minutes, and at once when the room is over (after a last `changed`), when the person leaves the room, their membership ends or they begin delete all, or when they open a third (the oldest goes; two a person at most). It is a help, never the only way: the app reads at most once in 2 seconds however often it says `changed`, and every 5 seconds while it has no stream. With no signal the player carries on, as the workout is on the phone.

**At the end.** When two or more finished, one `together` line goes on the group's timeline, once ([The group chat](#the-group-chat)): none when the workout was a person's who has deleted everything meanwhile, since the title was theirs. Each person's check-in is their own, offered by the app as after any workout ([`POST /v1/check-ins`](#post-v1check-ins)): nothing here makes one.

**A person who keeps check-ins private** ([What the group sees](#what-the-group-sees)) may join, and is seen in the room as anyone is. The line afterwards leaves them out.

## The week plan

The sessions a person means to do in a week, kept ahead. It works with no season: on the day a group is started, in a warm-up and between seasons. A week is named by its Monday, and is this week or the next one on the group's clock.

A day of it is a `plan` ([Plans](#plans)) once it is today or tomorrow on the group's clock, and waits until then. At 12:00 the day before, the server turns a waiting day into its plan, with the line and the push a plan makes, as if the person had tapped it. A server that was down at noon catches up: a day that is today by then becomes a plan with no push, and a day gone by is dropped. So a week never puts more than two `plan` lines in the chat at once.

A day: `{ "date": "2027-01-20", "part": "morning" | "midday" | "evening", "type": null }`, `type` a check-in type or `null`.

### `POST /v1/week-plan/proposal`

The week's sessions, suggested. `{ "week": "2027-01-18", "avoid": ["2027-01-22"] }` → `200 { "week", "days": [day] }`, in date order. Nothing is kept: the app shows it, the person changes what they like, and `PUT` keeps it.

- `avoid` (may be left out) is the big nights the phone keeps to itself: up to 14 dates, each in that week or the evening before its Monday. It is used for this answer, kept nowhere and logged nowhere. The nights the person told a group are added by the server; the app need not send them.
- It is a rule, not a model, so the screen carries no AI caption. It works from the person's own check-ins, target and groups; a person with no history gets days spread from the start of the week, in the evening.
- **How many:** their `sessionsAWeek` that week, less the days of it they have trained on and the plans already standing. `days` can be empty: the target is met, or the week is over.
- A plan already standing is in `days` as it is, with its `type`. Every other day has `type: null`. Days waiting in an earlier week plan are not: the proposal is made afresh.
- **Which days**, of those left (never one with a check-in; today only while a part of it is left: morning to 11:00, midday to 16:00, evening to 21:00): the set with the fewest days running, so none two days running while there is room; then the weekdays they trained on most in the last 28 days; then the days most others are in, as the caller may see them; then the earliest.
- **When:** the part of the day they usually start on that weekday; else the one most of the others in that day are in; else the one they usually start; else the evening. Never the morning after a night in `avoid` or told, nor that evening: the next part of the day that is free is used.
- `400 invalid_request` for a `week` that is no Monday or neither of the two weeks, or a date in `avoid` outside them. `400 group_needed` for a person in several groups who names none. `404 no_group`.

### `PUT /v1/week-plan`

`{ "week": "2027-01-18", "days": [day] }` → `200 { "week", "days" }`, the days as kept. `type` may be left out.

- **It is the whole week from today on.** A day of the week not in `days` goes: a waiting day with nothing said to anyone, a plan as `DELETE /v1/plans/{date}` takes it back. Days gone by are not touched and cannot be sent. So the app sends every day it shows, the plans made by a tap on Today included. `days: []` takes the week back. The same week sent twice changes nothing and says nothing.
- A day that is today or tomorrow becomes a plan at once, tomorrow's with the push a plan makes when it is the group's first. A week kept on a Sunday writes Monday's line at once, and Tuesday's on Monday at noon.
- A day with a check-in on it is taken like any other: a plan and a check-in stand side by side.
- It goes to each of the person's groups for which `week` is this week or the next on its own clock, in one transaction. Each keeps the days that are not before its own today. `?group=` is never needed: it only says whose clock the answer is read on.
- `403 more_consent_required` without the wording `2027-05`, also for `days: []` (`DELETE` takes days out without it). `400 invalid_request` for a `week` that is this or next in none of their groups, more than seven days, a date twice or outside the week. `409 day_closed` for a day before today in every group that takes the week: nothing is kept. `404 no_group`.

### `GET /v1/week-plan?week=2027-01-18`

```json
{
  "week": "2027-01-18",
  "days": [{ "date": "2027-01-20", "part": "evening", "type": "run" }],
  "together": [
    {
      "date": "2027-01-20",
      "members": [
        {
          "member": { "memberId": "…", "displayName": "Sam", "you": true },
          "part": "evening",
          "type": "run"
        },
        {
          "member": { "memberId": "…", "displayName": "Bob", "you": false },
          "part": "evening",
          "type": null
        }
      ]
    }
  ]
}
```

- Both lists hold the days from today on, on the group's clock: days gone by are left out, so late in the week they are short.
- `days` are the caller's own, plans and waiting days alike, whichever of their groups they are kept in.
- `together` is the group's week: each day somebody is in, in date order, the members in the order `GET /v1/groups/current` lists them, the caller included. A day with nobody in is not there. "In together" is two or more `members`; "Me too" is a day whose `members` hold no `you`.
- Another member is there while they share check-ins and neither of the two blocked the other, as in Today's `plans`. So it is the same for every member apart from their own row and blocks, and nothing says that anybody is left out.
- In a group the person joined after they kept the week, their own days show to them and to nobody else until they keep the week again.
- `400 invalid_request` for any other `week`, none, or another parameter. With no `?group=`, the group joined first. `404 no_group`.

### `DELETE /v1/week-plan/days/{date}`

`204`: takes a day out in every group of the person's, a waiting day or a plan, also when there was none. `409 day_closed` for a day before today in every group. `404 no_group`.

**The line.** `week_planned` is written the first time a week is kept with a day in it, and is never pushed. Later changes leave it as it is. It goes when no day of that week is left, waiting or a plan, and the same line comes back if the week is kept again. The app never says how many days: the number is only the person's.

## Big nights

A hard night ahead that a person tells one group about, so it can back them. One kept as "Just me" stays on the phone, and no route takes it.

`GET /v1/big-nights` → `200 { "nights": [{ "date", "kind", "groupId" }] }`: the caller's own told nights from today on (each by its group's clock), by date, whichever of their groups knows; `[]` for none. Nobody else's is in it, and it needs no `?group=` and no newer wording. A phone that has lost its list (a sign-out, a new phone) reads it before it says a night is known to nobody.

`PUT /v1/big-nights/{date}` `{ "kind": "night_out" | "work_do" | "wedding" | "stag_or_hen" | "match" | "birthday" | "other" }` → `204`: tells the group `?group=` names, with a `big_night` line there.

- `date` is today to 13 days ahead on that group's clock, else `409 day_closed`. `403 more_consent_required` without the wording `2027-05`. `400 group_needed` for a person in several groups who names none: telling is a choice of group each time, as a pint press is. `400 invalid_request` for another kind, or anything beside it. `404 no_group`.
- One a person a date. Told again to the same group with another `kind`, the line changes in place; told to another group, the first group's line is taken back.
- Like a pint line, it is the person's choice each time: it shows with `checkIns` off and to and about a member who stepped back. Between two people when either blocked the other, it does not.

`DELETE /v1/big-nights/{date}` → `204`: takes the night and its line back, whichever group it was told to, also when there was none. It needs no `?group=` and no newer wording.

**The push.** At 16:00 on the day, on the group's clock, the others are told once: "{Name}'s big night is tonight. Back them." A night told from 16:00 on its own day is not pushed, nor is one taken back and told again after it. One whose quiet hours hold 16:00 gets none later. If the server was down from 16:00 to 17:00, the night has no push.

**How long.** Two days after `date` (at midnight on the group's clock) the night and its line are deleted: a poll lists the line in `gone`.

The line in words ("has a wedding on Saturday") is among what a coach mentioned in that group is given, as other lines are, and the round-up may be given it ([The Sunday round-up](#the-sunday-round-up)). Nothing of a night told to another group is.

## Leagues

Groups play as teams for 4, 6 or 8 weeks. A group plays in one league at a time, and a league holds up to 8 teams. Owners make, join and leave; every member of every team reads the same table.

**What another group is told:** the group's name, its team score each week, its total, its rank and its crowns. Never a member's name or figure, how many count, its chat, its challenge or its forfeit. A team has an id of its own in the league (`teamId`), and the group's id is in no answer, line, push or error another group can read. When a score is `null` nothing says why.

### `POST /v1/leagues`

The owner begins one, with their group as its first team. `{ "name": "Office Cup", "weeks": 4, "starts": "this_week" }` → `201 { "league": <league> }`. `name` by a group name's rule; `weeks` 4, 6 or 8; `starts` `this_week` or `next_week`: the Monday of this week, or the next one, on the group's own clock. `403 owner_only`; `404 no_group`; `409 in_league` while the group is in a league that has not ended.

### `POST /v1/leagues/join`

Another group's owner joins by the code. `{ "code": "K7M2QX" }`, typed in any case → `200 { "league": <league> }`. In order:

- `403 owner_only`; `404 no_group`.
- `409 in_league`, before the code is looked up.
- `404 league_not_found`: a code no league has, one past its 7 days, one whose league nobody plays any more, one whose owner took this group out of it, and one that has changed since. One answer for all of them.
- `409 league_started` once the league's first week is final; `409 league_full` with 8 teams in it.
- `429 limit_reached` with `Retry-After`: a wrong code counts in the same limit as a wrong invite code ([Invites](#invites)).

### `GET /v1/leagues/current`

```json
{
  "league": {
    "id": "…",
    "name": "Office Cup",
    "weeks": 4,
    "firstWeek": "2027-01-04",
    "state": "running",
    "runs": true,
    "code": "K7M2QX",
    "teams": [
      {
        "teamId": "…",
        "name": "Lisbon Runners",
        "you": true,
        "total": 19.8,
        "rank": 1,
        "crowns": 1,
        "weeks": [
          { "week": "2027-01-04", "score": 10.5 },
          { "week": "2027-01-11", "score": 9.3 }
        ]
      },
      {
        "teamId": "…",
        "name": "The Other Floor",
        "you": false,
        "total": 8,
        "rank": 2,
        "crowns": 0,
        "weeks": [
          { "week": "2027-01-04", "score": 8 },
          { "week": "2027-01-11", "score": null }
        ]
      }
    ],
    "crowns": [{ "week": "2027-01-04", "teams": ["<teamId>"] }]
  }
}
```

`{ "league": null }` for a group in none. The answer is the same for a member of any team, but for `you`, `runs` and `code`.

- A week is named by its Monday. `firstWeek` is the first one's; `weeks` beside it is how many there are. A team's `weeks` are the league's weeks begun so far on any team's clock, the same ones for every team.
- `state`: `before` until the first Monday has come on any team's clock; `ended` once the last week is final; else `running`. A league that has ended stays here until the group leaves it, or begins or joins another; the other teams keep the old table with the group in it.
- `teams` are in order of `rank`; equal totals share a rank, the next rank skips (1, 1, 3), and a shared rank is in name order. `total` is the sum of the scores shown, a `null` adding 0.
- `crowns` holds each final week that gave one, with the `teamId`s of the teams that took it; a team's `crowns` is how many it has.
- `runs` is `true` for the owner of the group that runs the league, the only one who may take a team out; `false` for everyone else.
- `code` is for that owner, while another team could still join by it; `null` for everyone else, once its 7 days are up, and once the first week is final. Taking a team out changes it, with the same 7 days; there is no other way to a second code.

**A team's week score** is the mean of its counted members' week scores, each first put on a scale of 14 (`score` ÷ `outOf` × 14, from [the week score](#the-week-score-the-boards-and-the-crown)), to one decimal. A member counts who has said "Count me in" (below), is on their group's score board (both sharing switches on, not stepped back) and has days in the week. With fewer than two counted, the score is `null`. It is worked out live from the days: a member who stops counting, turns a switch off, steps back or leaves is out of it at once, past weeks included, and one who says "Count me in" is in it, past weeks included.

**The weeks** run Monday to Sunday on each group's own clock. When two of a group's seasons share a calendar week, the score is the one of the season week that holds its Sunday. A week in none of the group's seasons, or not begun on its clock, has no score. A warm-up is a season like any other.

**The league crown.** A league week is final when it is final on every team's clock (Monday at noon on the last one). Its crown goes to the top team score, a tie sharing it; a week in which nobody scored, or with one team in the league, gives none. A job the server runs each minute then writes one `league_crown` line in every team's timeline and pushes the members of the teams that took it, once. The line keeps the names as they were; `crowns` is worked out live, as the score boards' crown is, so the two can differ when somebody stops counting or a team leaves.

**Who runs a league:** the owner of the group that made it. When that group leaves the league or is deleted, it passes to the team that joined next. When the group's owner changes, the new owner has it.

### `POST /v1/leagues/current/leave`

The owner takes their group out. `204`, also when it is in none. `403 owner_only`; `404 no_group`. The team goes from the table, with every "Count me in" of its members; nothing tells the other teams. A league that nobody plays any more is deleted. The group may join it again by its code while joining is open, as a new team.

### `DELETE /v1/leagues/current/teams/{teamId}`

The owner of the group that runs the league takes another team out. `204`. `403 owner_only` for anyone else; `404 team_not_found`; `409 no_league`; `400 invalid_request` for their own team (they leave instead). The team goes as if it had left, and its name goes from the other teams' timelines: the `league` line that told its joining is taken back, and it is no longer named in the crowns it took. It cannot join that league again, and the league's code changes: the old one opens it for nobody, and the owner reads the new one in `code`.

### `PUT /v1/me/league-count`

"Count me in", for one group: `{ "on": true }` or `{ "on": false }` → `204`. Off until the person chooses. `403 more_consent_required` to turn it on without the wording `2027-05`; `409 no_league` to turn it on when the group is in no league, or in one that has ended. `GET /v1/me/sharing` says it back as `league`, and no other answer does. It is asked again in a new league, and after leaving the group and coming back. Turning it off takes the person out of every league table this group's team is in, an ended one too. A person in two groups of one league chooses in each, counts in each, and nothing says they are in both.

## The group's goal

Something the group is saving towards ("Porto trip"), one a season. It is tracking only: the app holds, moves and asks for no money. It never scores, is on no board, is never pushed, and is in nothing sent to a coach or to Automatos.

```json
{ "title": "Porto trip", "currency": "€", "target": 500, "total": 230, "adding": 4 }
```

The group sees the `total` and how many add to it (`adding`), never whose figure is what. With one person adding, the total is their figure: the app says so before they turn it on. A person who has stepped back is in neither. Because the total is live, a group that watches it can work out a figure when one person's comes or goes.

- `PUT /v1/groups/current/goal` `{ "title", "currency": "€" | "£" | "$", "target": 500 | null }` → `200 { "goal": <goal> }`. The owner names the current season's goal, or changes it; every field is sent. `title` is 1 to 40 characters by the forfeit's one-line rule; `target` a whole number 1 to 100,000, or `null` for none. `403 owner_only`; `404 no_group`. Another `currency` deletes every figure in it (a figure in pounds is no part of a total in euros), and each member turns it on again; the same `currency` keeps them.
- `DELETE /v1/groups/current/goal` → `204`, with every figure in it; also when there is none. `403 owner_only`.
- `PUT /v1/me/goal-share` `{ "amount": 54, "currency": "€", "start": true }` → `200 { "amount": 54 }`. The one figure the person adds, in whole units of money (0 to 100,000), worked out on their phone and sent when it changes; never how many drinks, or what one costs. `start` is sent only for the person's own tap on the switch, as for [Share as percent](#share-as-percent); without it, only a figure that is on is changed. In order: `403 more_consent_required`; `404 no_group`; `409 no_goal`; `409 currency_differs` when `currency` is not the goal's; `409 not_sharing` without `start` when none is on. A refusal keeps nothing.
- `DELETE /v1/me/goal-share` → `204`: the figure goes in the same call; also when nothing was added. `GET /v1/me/sharing` says `goal: true` while they add to the current season's goal.

A `goal_set` line is written when the goal is named or renamed (not when only its figure changes). A `goal_reached` line is written the first time the total reaches `target`, looked at when a figure is sent and when the goal is set: once, however often the total falls under it and passes it again. Another `target`, or another `currency`, starts that again.

The goal is the current season's, warm-ups included: it works before a season, in one and after it. When the group's next season begins there is no goal until the owner names one, and every figure goes. A figure also goes when the person turns it off, leaves or deletes everything, and with the goal; the goal goes 30 days after the season ends (or after it, or a figure in it, last changed, when that is later).

## What the group sees

### `GET /v1/me/sharing`, `PUT /v1/me/sharing`

The person's switches in their current group, kept on their membership: `{ "checkIns": true, "dryDays": true, "tellOnCheckIn": true, "tellOnStart": false, "steppedBack": false, "weight": null, "steps": false, "distance": false, "league": false, "goal": false }`. The first three are `true` when they join, and `PUT` takes all three; `tellOnStart` is `false` when they join. `tellOnStart` and `steppedBack` ([Step back](#step-back)) may be left out of a `PUT`, and then each stays as it is: an app that does not know one changes nothing about it. `weight` is what they share ([Share as percent](#share-as-percent)), `{ "counts": -1.6 }` or `null`; a `PUT` that carries it is `400 invalid_request`. `steps` and `distance` say whether the person shares that week's total ([Steps and distance shared](#steps-and-distance-shared)); they are changed only by those routes, and a `PUT` that carries either is `400 invalid_request`. `league` says whether they count for the group's team in its league ([Leagues](#leagues)), `goal` whether they add to its goal ([The group's goal](#the-groups-goal)): both changed only by their own routes, and `400 invalid_request` in a `PUT`. The answer is the same shape. `404 no_group`. A new membership starts as if new.

- `checkIns` off: the person's check-in, plan, week-planned and challenge-done lines are on nobody else's timeline, in no push and in nothing sent to Automatos; their plans are in nobody else's Today, their week plan in nobody else's `together`, they are in no one else's `doneBy`, and `everyone_trains` does not count them. They are on no sessions board, not counted in the group's sessions bar, and other members read their `trained` in Today as `null`.
- `dryDays` off: the person is on no dry-days board, not counted in the group's dry-days bar, and their dry days are in nothing sent to Automatos.
- Either one off takes the person off the score boards (the score is the two together): no rank, no crown, not most improved, not last place, and not in the week table Automatos is given. The crown goes to the highest score among the people on the score board. It is worked out live: switching back on puts them back, past weeks included.
- In the timeline's `crown` and `round_up` lines, only the members on the score board now are named, for every reader: a crown whose holders are all off it is not shown. When a member goes on or off the score board those lines come again in the next poll (or in `gone`).
- `tellOnCheckIn` off: no `check_in` push when they check in. The line is still on the timeline.
- `tellOnStart` on ("Tell the group when I start a workout"): the group is told when they start the player ([Training now](#training-now)), while `checkIns` is on too. It is off until the person turns it on. A `PUT` that turns it on (`true` where it was `false`) without the wording that names it ([The wording `2027-05`](#the-wording-2027-05)) is `403 more_consent_required`, and changes nothing else it carried. Turning it off, and a `true` where it was already on, never need it.
- A pint line is chosen at each press (`tell`), and a big night each time it is told, so no switch covers either.
- The person's own timeline, Today and month are unchanged: their own figures are theirs.

In `GET /v1/boards` such a person is still in `people`, with `"onScoreBoard": false`, and with `null` for every figure they do not share: `week.score`, `week.outOf`, `season.score` when either switch is off; `week.sessions` and `season.sessions` with `checkIns` off; `week.dryDays` and `season.dryDays` with `dryDays` off. Their crowns, `holdsCrown`, `heldCrownLastWeek` and `mostImproved` are those of the live score board, so `0`, `false` and `null` while they are off it. `onScoreBoard` is `true` for everyone else. The boards answer is the same for every member apart from `you` and `history` (which holds the caller's own series whatever they share), so a person reads their own row as the group does.

#### Step back

`steppedBack` takes the person out of the group's race and leaves them in its chat. While it is `true`, in that group:

- To everyone else it is exactly as if `checkIns` and `dryDays` were both off: every answer another member can read, every line and every word given to a coach or the round-up is the same for the two. Nothing anywhere says that a person stepped back or came back. They are not on the weight board either. The group's targets do not move.
- They do not count for the group's team in its league, and are not in the goal's total.
- The group is not told when they start a workout, whatever `tellOnStart` says.
- The race's pushes do not reach them: `check_in`, `plan`, `challenge_set`, `trained_today`, `training_now`, `together` and `league_crown`. `mention`, `message`, `pint`, `big_night`, `round_up` and `cheer` do.
- Their own Today, month and streak are unchanged.

Their own switches and their shared percent are kept as they left them and hold again when they come back, past weeks included. The crown goes to the next person at once, as with the switches.

#### Share as percent

For a person who shares the percent change in their weight since the season's first day. The phone works it out; kilos are never sent.

- `PUT /v1/me/weight-share` `{ "percent": -2.4, "start": true }` (from -30 to 30, one decimal at most) → `200 { "percent": -2.4, "counts": -1.6 }`. `start` is sent only for the person's own tap on the switch: it turns sharing on, or brings it up to date when it is on already. Without `start` it only brings up to date a share that is on: `409 not_sharing` when none is, and nothing is kept. So an update on its way when the person stops sharing, on this phone or another, can never turn it on again. `403 health_consent_required`; `409 not_in_season` unless the group's current season is running.
- `DELETE /v1/me/weight-share` → `204`, also when nothing was shared. The server's figures go at once.

`counts` is the figure the board shows. In a week (the season's weeks, above) it can go down by at most 1.0 from where it stood when the last week with an update ended, and in a person's first week of sharing from 0; a rise counts at once and in full; it never goes below -5.0. Weeks with no update give nothing to use later. So -0.6, then -2.4 a week later, counts -0.6 then -1.6; two weeks on with -2.4 again it counts -2.4; and -1.9 after that, -1.9.

The server keeps `counts`, where the last updated week left it and which week that was, never the `percent` sent when the two differ. They go when the person stops sharing, leaves or deletes everything, when the group's next season begins, and 30 days after the season ends. A percent never scores, is never pushed, is on no timeline line, and is in nothing sent to Automatos: not who shares, not a figure.

#### Steps and distance shared

For a person who shares their week's steps, or the kilometres of their week's sessions, with the group. One switch a kind, for each group, off until the person turns it on. The phone reads the days from Apple Health or Health Connect and sends only the week's total; a single day or session is never sent. Sleep and resting heart rate are never shared with a group.

- `PUT /v1/me/activity-share/{kind}` (`kind` is `steps` or `distance`) `{ "week": "2027-01-11", "total": 41300, "start": true }` → `200 { "kind": "steps", "week": "2027-01-11", "total": 41300 }`. `week` is the first day of one of the group's season weeks; `total` a whole number from 0, at most 1,000,000 steps or 2,000,000 metres. `start` is sent only for the person's own tap on the switch: it turns sharing on, or brings it up to date. Without `start` it only brings up to date a share that is on: `409 not_sharing` when none is, and nothing is kept. `403 activity_consent_required` without the wording `2027-04`. `409 week_closed` unless `week` is the group's current season week, or the week before until it is final (Monday noon on the group's clock). `400 invalid_request` for any other kind or body.
- `DELETE /v1/me/activity-share/{kind}` → `204`, also when nothing was shared. The server's totals for that kind go at once.

The server keeps the latest total for each person, group, kind and week, and whether the switch is on. The totals go when the person turns the switch off, leaves or deletes everything, when the group's next season begins, and 30 days after their season ends; the switch stays on into the next season until they turn it off. A total never scores, never touches the crown, is never pushed, is on no timeline line, and is in nothing sent to Automatos or a coach: not who shares, not a figure.

**Who sees each figure about the caller.** The app labels each "Only you" or "The group sees this" from this table, not from a field:

| Answer                        | Figure                                                                      | Who sees it                                                                                                                                                 |
| ----------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/today`               | `dry.today`, `dry.yesterday` (the answers), `dry.streak`, `week.days[].dry` | Only you                                                                                                                                                    |
| `GET /v1/today`               | `dry.seasonDays`                                                            | The group sees this while `dryDays` is on (as a dry-days board count); otherwise only you                                                                   |
| `GET /v1/today`               | `week.score`, `week.outOf`                                                  | The group sees this while both `checkIns` and `dryDays` are on; otherwise only you                                                                          |
| `GET /v1/today`               | `week.sessions.done`, `week.days[].session`                                 | The group sees this while `checkIns` is on; otherwise only you                                                                                              |
| `GET /v1/today`               | `week.sessions.target`                                                      | Only you                                                                                                                                                    |
| `GET /v1/today`               | `week.sessions.met`                                                         | The group sees this while both are on (Auto's round-up names who met their target); otherwise only you                                                      |
| `GET /v1/today`               | your entry in `group.trainedToday`                                          | The group sees this while `checkIns` is on; otherwise only you                                                                                              |
| `GET /v1/today`               | `group.*` totals, `forfeit`                                                 | The group's own figures: everyone sees them                                                                                                                 |
| `GET /v1/today`               | `pint`                                                                      | Only you                                                                                                                                                    |
| `GET /v1/today`               | `challenge.you`, `challengesDone`                                           | Only you (the group sees that you did it, in `doneBy` and a line, while `checkIns` is on)                                                                   |
| `GET /v1/today`               | your entry in `plans`                                                       | The group sees this while `checkIns` is on; otherwise only you                                                                                              |
| `GET /v1/today`               | `bigNight`                                                                  | The group you told sees its line; no other group does                                                                                                       |
| `GET /v1/week-plan`           | `days`, your entry in `together`                                            | The group sees this while `checkIns` is on; otherwise only you                                                                                              |
| `POST /v1/week-plan/proposal` | `days`                                                                      | Only you                                                                                                                                                    |
| `GET /v1/book`                | `mine`                                                                      | Only you, until you share an item: the group sees what you share                                                                                            |
| `GET /v1/me/days`             | `session` (type and minutes)                                                | The group sees this while `checkIns` is on (the check-in line); otherwise only you                                                                          |
| `GET /v1/me/days`             | `dry`                                                                       | Only you                                                                                                                                                    |
| `GET /v1/me`                  | `targets.sessionsAWeek`                                                     | Only you                                                                                                                                                    |
| `GET /v1/me`                  | `targets.dry`                                                               | The group sees whether you do dry days (the dry-days board lists those who do) while `dryDays` is on                                                        |
| `GET /v1/boards`              | everything but `history`                                                    | The group sees this: the answer is the same for every member                                                                                                |
| `GET /v1/boards`              | `weight`                                                                    | The group sees this while the person shares a percent in it                                                                                                 |
| `GET /v1/boards`              | `steps`, `distance`                                                         | The group sees this while the person shares that kind in it                                                                                                 |
| `GET /v1/boards`              | your series in `history`, `history.bests`                                   | Your series: the group sees it while you are on the score board; otherwise only you. Your bests: only you                                                   |
| `GET /v1/leagues/current`     | the teams' figures                                                          | Every group in the league sees them. Yours is in your team's average while you count and are on the score board; no answer says that you are, or what it is |
| `GET /v1/groups/current`      | `goal.total`, `goal.adding`                                                 | The group sees this. Your figure is in the total while you add to it; with one person adding, the total is that figure                                      |

Kilos are never sent, so they are never in this table. Nor is what a drink costs, or how many: the goal's figure is all that is sent.

## Push

The server pushes through Expo's push service. A push's title is the group's name. Its body is fixed words filled only with display names, the title of a library workout and facts the group already sees: never a message's text, the title of any other workout (a person may have typed it), a score, a count of dry days or any private number. Its `data` is `{ "kind", "groupId", "id" }`: `id` is the timeline item's `id` where there is one (a message, or the check-in, pint, plan, challenge or cheered line), and is left out otherwise (a `training_now` and a `together` have none: the app opens Today). An old app build reads a `kind` it does not know as a push with nowhere to open: the phone shows it, and a tap opens the app as it is. The app opens the group chat at that item.

### `PUT /v1/me/push-token`, `DELETE /v1/me/push-token`

`PUT` body `{ "token": "ExponentPushToken[…]", "platform": "ios" }` (`platform` is `ios` or `android`). `204`. Only an Expo push token is taken (`ExponentPushToken[…]` or `ExpoPushToken[…]`); anything else is `400 invalid_request`. A token belongs to the last person who registered it, so a phone signed into another account moves to it. At most 5 tokens a person: a sixth replaces the one registered longest ago.

`DELETE` body `{ "token" }`: the app sends it at sign-out. `204`, also when the token was not the person's.

Both are open before consent, so a phone can register at sign-in, but nothing is pushed to a person until they have agreed to the current wording.

### `GET /v1/me/notifications`, `PUT /v1/me/notifications`

```json
{
  "friendsCheckIns": true,
  "friendsTrainingNow": true,
  "quietHours": { "from": "22:00", "to": "07:00" },
  "muted": false
}
```

- `friendsCheckIns`: whether other members' check-ins are pushed to the person. Kept on the person.
- `friendsTrainingNow`: whether other members' starts are ([Training now](#training-now)), and the rooms they open ([Train together](#train-together)). Kept on the person. It changes the push only, not Today's `trainingNow`.
- `quietHours`: `HH:MM` to `HH:MM` on the group's clock (the server knows no phone's time zone, and none is sent), or `null` for none. `from` and `to` differ. A window may cross midnight. Kept on the person.
- `muted`: the mute of the person's current group, kept on the membership: no push of any kind from that group. Everything still shows in the app. With no group, `GET` answers `false` and a `PUT` with `true` is `404 no_group`.

`PUT` takes all four and answers the same shape, as it is then. `friendsTrainingNow` may be left out, and then stays as it is: an older app's `PUT` changes nothing about it. Defaults: `true`, `true`, 22:00 to 07:00, `false`. The daily dry question is a notification the phone makes itself; the server takes no setting for it.

### What is pushed

| `kind`          | Body                                                                                                       | Goes to                                                                                                                                                                                                                                                                                                                                                      |
| --------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `mention`       | "{Name} mentioned you."                                                                                    | each member a post mentions                                                                                                                                                                                                                                                                                                                                  |
| `message`       | "{Name} posted in the group." A coach's reply: "{Coach} posted in the group."                              | every other member, at most one `message` push in any 15 minutes                                                                                                                                                                                                                                                                                             |
| `check_in`      | "{Name} checked in: {type}, {minutes} min."                                                                | every other member with `friendsCheckIns` on, for a day's first check-in, while the one who checked in has `checkIns` and `tellOnCheckIn` on                                                                                                                                                                                                                 |
| `pint`          | "{Name} is thinking about a pint. Talk them out of it."                                                    | every other member, for a press with `"tell": "group"` that wrote its line                                                                                                                                                                                                                                                                                   |
| `round_up`      | "Auto has posted this week's round-up."                                                                    | every member, once Auto's round-up is posted                                                                                                                                                                                                                                                                                                                 |
| `trained_today` | "{n} of {total} have trained today. You're one of the {rest}." With one left: "You're the one who hasn't." | at 18:00 on the group's clock, once a day on a day of the current season, each member who shares check-ins and has none today, when at least one has trained. `total` counts the members who share check-ins                                                                                                                                                 |
| `challenge_set` | "This week's challenge is up."                                                                             | every member, when the week's challenge is set (not on a swap)                                                                                                                                                                                                                                                                                               |
| `cheer`         | "{Name} cheered you on."                                                                                   | the one whose line was cheered, once a cheerer and line ever, at most one `cheer` push in any 60 minutes                                                                                                                                                                                                                                                     |
| `plan`          | "{Name} is training tomorrow. Are you in?"                                                                 | every other member, for the first plan of tomorrow in the group, by a member who shares check-ins                                                                                                                                                                                                                                                            |
| `training_now`  | "{Name} is training now. Join in?"                                                                         | every other member with `friendsTrainingNow` on, when a member who tells the group starts a workout, at most once a person starting in any 3 hours                                                                                                                                                                                                           |
| `big_night`     | "{Name}'s big night is tonight. Back them."                                                                | every other member of the group it was told to, at 16:00 on the day on the group's clock, once a night ([Big nights](#big-nights))                                                                                                                                                                                                                           |
| `together`      | "{Name} is about to start {workout}. Join in?"                                                             | every other member of the group with `friendsTrainingNow` on, when a member opens a room ([Train together](#train-together)), at most one `together` push in any 15 minutes. `{workout}` is a library workout's title, and "a workout" for any other: a title a person may have typed is shown in the app, which checks it first, and never on a lock screen |
| `league_crown`  | "{Group} took the league crown this week."                                                                 | every member of each group that took a league week's crown ([Leagues](#leagues)), once a person however many of those groups they are in                                                                                                                                                                                                                     |

`{type}` is the check-in's type in words (`run` is "a run", as the app says it); a coach is named "Auto", "Trainer" or "Chef".

- A person mentioned gets `mention`, not also `message`. Nobody is pushed about their own post, check-in or press, and the one whose mention started a coach's reply gets no push for that reply.
- `muted` stops every kind for that group.
- Nothing about a person is pushed to someone who blocked them, and a mention by a blocked person pushes nothing to the blocker. A `cheer`, a `plan`, a `big_night`, a `training_now` or a `together` is not pushed to someone the person blocked either.
- A day of a week plan that becomes a plan is pushed as a plan is. Where a person's groups are on different clocks, whoever the first noon told is not told again at the second.
- One thing a person does (a check-in, a plan, a start) is pushed to another once, however many groups they share: through the one the receiver joined first. It does not go through a group where the one who did it does not share check-ins (or, for a start, does not tell the group), or that the receiver has muted or stepped back from: the next shared group is tried.
- Nothing is pushed to, or about, a person who has not agreed to a wording the server still takes or whose delete-all has begun.
- **Quiet hours:** a push that falls in them is not sent and not kept for later: the timeline has it.
- **The cap:** at most 12 pushes reach a person in a day, across their groups (the day on the clock of the group the push is about). Past that nothing is sent that day. A push held back by quiet hours, the mute, a block, the 15 minutes or the 60 minutes does not count.
- A push is sent after the route has answered: it never holds up an answer or a stream, and a failure to send is logged and dropped. A token Expo says is no longer registered is deleted.

**Android and iPhone.** Both register the same Expo push token (`ExponentPushToken[…]`) and get the same message; a ticket's or a receipt's `DeviceNotRegistered` deletes the token on either, and any other error keeps it. Every message carries two more fields for Android (`server/src/push/expo.ts`):

- `"channelId": "group"` (`PUSH_CHANNEL_ID`). Android shows a push only through a notification channel the phone has made, and drops one that names a channel it has not. The app makes a channel with exactly the id `group` before it registers a token.
- `"priority": "high"` (`PUSH_PRIORITY`). Expo's default is high on iOS but normal on Android, where a normal message does not wake a sleeping phone and may come late. Every push is a visible notification about the group, so Android is given what iOS already gets.

## Leaving a group

### `POST /v1/groups/current/leave`

The caller leaves the group. `204`. `404 no_group`. Their other groups are untouched: what they logged there stays there.

### `DELETE /v1/groups/current/members/{memberId}`

The owner removes a current member. `204`. `403 owner_only`. `404 member_not_found` when no current member of the group has that `memberId`. The owner names themselves: `400 invalid_request` (they leave instead). Whether the caller is the owner is checked again when the removal is made, under the lock leaving takes: a caller who left the group a moment before (so is no longer its owner) gets `404 no_group`, and nobody is removed.

Both do the same to the membership:

- It ends. Its photos (with their pictures), targets, dry answers, check-ins, pint presses, week plan, big nights, shared percent, shared steps and distance (the switches and every week's total), "training now", weekly marks ([The weekly counts](#the-weekly-counts)), "Count me in" and figure in the group's goal are deleted. Its check-in, pint, joined, plan, week-planned, big-night, challenge-done, book, photo and dinners-shared lines are taken back: a poll lists them in `gone`. What it shared leaves the group's book (the items stay in the person's own book; copies others saved stay). Its cheers, and the cheers on its lines, go. Its sharing switches and mute go with it.
- It is out of the room it was in at once, and the room carries on for the rest ([Train together](#train-together)). The dinners it shared with the group go, with their list; so does what it added to another's list. What it ticked stays ticked, with no name ([A group's dinners](#a-groups-dinners)). A `together` line it is named in stays, as a crown does, and so does one of its workout.
- The person is taken out of the group's room in Automatos at once. If that call fails, the server keeps it owed and tries it again, further apart each time, until Automatos takes it; the next post or round-up puts it right too.
- What they wrote in the group chat stays, under the name they had (delete all is what removes the words).
- One `left` line says they are no longer in the group. Leaving and being removed write the same line, and it names nobody who removed anyone.
- They are off every board and total at once, past crowns included, and out of their team's average in the league, past weeks included.
- When the owner leaves, the current member who joined first becomes the owner (on a tie, the lower `memberId`). `GET /v1/groups/current` tells the owner who that is (below). When the last member leaves, the group goes, with its place in its league and its goal, and with its room in Automatos: if deleting the room fails, the server keeps it owed and tries again, further apart each time, until Automatos deletes it or answers that it is gone; it never gives up.
- A write of that membership still in flight (targets, a dry answer, a check-in, a pint press) either lands first and goes with the rest, or is answered `404 no_group` and keeps nothing.
- A person the owner removed cannot join that group again: any code of that group answers them `404 invite_not_found`, exactly as a code that does not exist (and counts as a wrong code). Leaving on their own does not stop them coming back, as a new member: nothing of the old membership returns.

`GET /v1/groups/current` carries `"nextOwner"`: for the owner, the `memberId` of the member who would become owner if they left now, or `null` when they are the last member; `null` for everyone else.

## Delete all my data

### `DELETE /v1/me`

Open before consent and with no group. `204` when everything is deleted. The steps run in this order; a step that fails stops the call there, nothing after it having run, and the same call carries on from where it stopped:

1. The server marks that the delete has begun. From then on every other route answers the person `409 erase_in_progress` (the app shows "Deleting your data" and offers the same call again), and nothing is pushed to them or about them.
2. Automatos erases the person: their memories, their private conversations (a draft's conversation, whose id the server never keeps, included: Automatos erases by person), the words of their messages in the group chat (each message shows `removed`), their place in the room and their consent record. `502 automatos_unavailable` or `503 automatos_busy` when it could not. While a request of the person's that began before step 1 is still running (a coach turn, a group post, a pint button's turn, a forget-all or a `POST /v1/consent`), this step waits: the call answers `503 automatos_busy` with `Retry-After` (at most 5 seconds) and erases nothing yet, because that request could still write a memory, a conversation or a consent record in Automatos after the erase, and it would stay. The same call carries on once it has finished, and so does the server's own job (below).
3. Their Clerk account is deleted. `502 server_error` when Clerk could not be reached.
4. The server deletes its own record: each of their memberships as leaving does (so a group gets a new owner, or goes), then the person and everything that hangs off them: consent, photos and their pictures, coach threads, their book, their dinners and programmes, and the receipts of their drafts, push tokens, what was pushed to them, their blocks both ways, their sharing, notification and counting settings, when they last started a workout, their weekly marks, their week plan and big nights, their cheers and the cheers on their lines, the rooms they are in and the dinners they shared with a group and what they added to one, their name in every `together` line (one left with fewer than two is taken back, and so is one whose workout was theirs, its title with it), and every event line of theirs (a poll lists them in `gone`; their `left` line goes too).

**What delete all leaves.** A report keeps the words (and the picture) it was made about until the report's own time is up (90 days unless the server is set otherwise). If the person made a report, it stays with no reporter. If a report is about a message they wrote, their id goes from it and the words they wrote stay in it until then. Nothing else of theirs is kept by the server, apart from the hash above for its hour: each of their event lines stays only as an empty row with no member and no data, so a poll can drop it. What other members, or a coach, wrote in the group chat stays as it was, even where it names them.

A week's [totals](#the-weekly-counts) that counted the person stay as they are: they hold numbers of people, with no person or group in them, so there is nothing of the person's in them to find or take out.

After the `204`, a session token made before the delete (on this phone or another one signed into the account) is answered `401 unauthorized` on every route, and makes nothing. For that, the server keeps a one-way hash of the Clerk account's id (never the id) for an hour and two minutes, the longest such a token can still be accepted, then deletes it. A Clerk-only delete (a Clerk account the server never saw) keeps the same.

If step 3 has run (the Clerk account is gone, so the phone can no longer call), the server finishes step 4 itself within a few minutes. A delete that has begun and is not finished is also finished by the server itself after 10 minutes. The phone clears itself after the `204`.

## The weekly counts

What the server counts of how the app is used: no route reads it, and no part of it is shown to anyone in the app. Whoever runs the server reads the totals from its shell (`server/README.md`, "The weekly counts"). There is no analytics kit, in the app or on the server, and the app sends nothing for it: each mark is made by a call the app makes anyway.

**A mark** is yes or no, for one membership and one week (the group's own Monday to Sunday), in the week the call came in:

| Mark         | Set by                                                                                                                                        | In                                                                                                  |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Opened       | `GET /v1/today`                                                                                                                               | every group of the person's                                                                         |
| Checked in   | `POST /v1/check-ins` with `"source": "manual"` (by hand, or from the player's finish). One read from Apple Health or Health Connect sets none | the groups that took it                                                                             |
| Dry answer   | `PUT /v1/dry-days/{date}`: that it was answered, never what                                                                                   | the groups that took it                                                                             |
| Used a coach | a coach's turn, a draft, a pint press that is kept, or a post in the group chat that mentions a coach                                         | every group of the person's; a press and a post in the group chat, the group they were made in only |

No mark holds a time, an answer, a check-in's day, type or minutes, or a word. Taking a check-in back does not take its mark back. A mark never holds up the call it rides on and never makes it fail.

**Who is counted.** A person who agreed to the wording that names this ([The wording `2027-05`](#the-wording-2027-05)) and has not turned `counting` off ([`PUT /v1/me/counting`](#put-v1mecounting)). Nobody else has a mark or is in a total. Turning it off deletes every mark the person has, the running week's and any not yet added to the totals. Turned on again, the person is counted from the week they turned it on.

**After the week.** When a group's week is final (noon on the Monday after it, on the group's clock), its marks are added into totals and deleted. A total is kept for each week the groups were started in, size of group (1, 2 to 4, 5 to 9, 10 to 20) and number of weeks since: how many groups, how many people were counted and how many of those had each mark. It names no group and no person. Leaving and delete all before then delete the marks, and the person is in no total of that week; a group that is gone by then is in none. Totals are kept for two years from the end of their week.

## Block

By person: a block holds if either of them leaves and comes back. Named here by the `memberId` of a current member of the caller's group.

- `PUT /v1/blocks/{memberId}`: `204`. Naming oneself is `400 invalid_request`; a `memberId` of no current member is `404 member_not_found`.
- `DELETE /v1/blocks/{memberId}`: `204`, also when there was no block. `404 member_not_found` as above.
- `GET /v1/blocks`: `{ "blocks": [{ "memberId", "displayName" }] }`, the people the caller blocked who are in their group now, for the app to unblock.

For the blocker only:

- the blocked person's messages and event lines are not in the timeline they read;
- a message that quotes one of theirs carries `"replyHidden": true` (every message carries `replyHidden`, `false` otherwise), and the app shows the quote as hidden, with no text and no name;
- nothing about the blocked person is pushed to them, and the blocked person's mention pushes nothing.

Between the two, whoever blocked whom: no `book`, `plan`, `challenge_done`, `week_planned`, `big_night` or `dinners_shared` line of the other, nor their name in a `together` one, no room the other opened or whose workout is the other's, nor the other in a room, nor the `together` line of such a workout ([Train together](#train-together)), none of the dinners the other shared, what they added to a list or their name on a tick ([A group's dinners](#a-groups-dinners)), none of the other's cheers, none of the other's plans in Today, nor of their days in the group's week (`together`), no `big_night` or `together` push about the other, items in the group's book or place in `doneBy`, and no cheer of the other's lines (`404 not_found`).

The blocked person is not told and sees nothing different apart from those. The boards are not filtered. Auto's round-up names neither of the two in its facts of the week ahead, to anyone ([The Sunday round-up](#the-sunday-round-up)). A coach's reply to the blocked person stays: it is the coach's.

## Report

### `POST /v1/reports`

Seven kinds of target. An item in the group chat:

```json
{ "itemId": "…", "reason": "offensive", "note": "Not on." }
```

A coach's private reply:

```json
{ "coach": "trainer", "replyId": "…", "reason": "inaccurate" }
```

A workout or a recipe in the caller's book or their group's:

```json
{ "target": { "type": "book", "id": "…" }, "reason": "inaccurate" }
```

A recipe or a workout in [the library](#the-recipes-and-workouts-library):

```json
{ "target": { "type": "library", "id": "chef-red-lentil-and-carrot-soup" }, "reason": "inaccurate" }
```

A team in the league the caller's group plays:

```json
{ "target": { "type": "team", "id": "<teamId>" }, "reason": "offensive" }
```

The workout of a room, and a group's dinners for a week with their list, each by its `id`:

```json
{ "target": { "type": "together", "id": "<uuid>" }, "reason": "inaccurate" }
```

```json
{ "target": { "type": "dinners", "id": "<uuid>" }, "reason": "offensive" }
```

- `reason`: `harmful`, `offensive`, `inaccurate`, `privacy` or `other`. `note`: optional, at most 500 characters.
- `itemId` is a timeline item's `id`, a member's message, a coach's message or an event line, that the caller can read in their current group (`404 no_group` with no group). One that is not there is `404 item_not_found`. The server keeps the report: who made it, the group, the item, its author, the item's words as they stood, the reason, the note and the time. For a photo line, a check-in with a picture or a message a picture went with, it keeps a copy of the picture with the report, for the report's life only (deleted with the report, even when the photo went before).
- `replyId` is the `replyId` of the private turn's `end` frame ([`POST /v1/coaches/{coach}/turns`](#post-v1coachescoachturns)). The server passes the report on to Automatos for that person, and keeps a record with no words. A reply Automatos does not find for that person is `404 item_not_found`; Automatos down is `502 automatos_unavailable`.
- A book item is one of the caller's own, or one in their group's book as they see it; any other is `404 item_not_found`. The report keeps every text in the item and its writer (`by`, when a coach wrote it).
- A library item is one the library has, by its `id`: one it does not have is `404 item_not_found`, and an `id` of another shape `400 invalid_request`. The report keeps every text in it and the coach who wrote it, with no group and no author who is a person.
- A team is one `GET /v1/leagues/current` shows the caller now, by its `teamId`; any other id is `404 item_not_found`. The report keeps the team's name as it stands and the reporter's own group: nothing says which group the team is.
- A room is one the caller can read now, one over in the last hour that they were in among them; the report keeps every text of its workout and its writer. A group's dinners are the ones the caller's current group has for a week, as they see them; the report keeps, up to 4,000 characters, the things people added to the list that the caller can see, each night's title and note, the dinners' own list, then the steps and ingredients, in that order, and `chef` when he wrote them, with no name of who added a line. Any other `id` is `404 item_not_found`, and one that is not a UUID `400 invalid_request`.
- `201 { "reportId": "…" }` for a new report; `200` with the same `reportId` when the person already reported that item. A group's dinners change under one `id` (a thing added, a week replaced): reported again with other words than before, they are a new report, `201`, and the earlier one is kept.
- At most `REPORTS_PER_HOUR` reports a person in any hour (10 unless set): `429 limit_reached` with `Retry-After`.

A report is read by the person named to read them; nobody in the group is told. A report is kept 90 days unless the server is set otherwise, then deleted.

## Photos

A person adds a photo in two steps: the upload, then where it goes (a photo line in the group's chat, the picture on their check-in, Chef, in the private thread or for a recipe, or a post that mentions a coach). One photo goes to one place. Photos never score anything and never reach a board. Every route here but the read and the two deletes needs the wording that names photos (`403 photos_consent_required`).

### `POST /v1/photos`

The body is the picture's bytes: a JPEG, at most 2 MiB (2,097,152 bytes), each side at most 4,096 pixels. The phone sends one already made smaller (its long side at most 1,600 pixels) and re-encoded. Header `Idempotency-Key`: 1 to 128 letters, digits or `-`, made by the phone for this photo.

- The kind is read from the first bytes, never from `Content-Type`: anything but a JPEG is `415 photo_not_supported`, and so is a JPEG that cannot be read.
- The limit is counted while the body is read: past 2 MiB the server stops reading and answers `413 photo_too_large`, and so for a side over 4,096 pixels.
- The server keeps the picture with every metadata segment taken out (`APP0` to `APP15`, so Exif with its place and time, XMP and IPTC, and comments): only what draws the picture is kept.
- `201 { "photo": { "id", "width", "height" } }`; the same `Idempotency-Key` again answers `200` with the same photo and keeps nothing more. Without the header, `400 invalid_request`.
- A person may upload 30 photos, or 40 MiB, in any 24 hours: `429 limit_reached` with `Retry-After`.
- A photo not used within a day is deleted.

### `GET /v1/photos/{id}`

The picture: `200` with `Content-Type: image/jpeg`, `Cache-Control: no-store` (nothing between the server and the phone keeps a copy, so a deleted or hidden photo is gone at once), `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none'`. Its own person may always read it. Anyone else only when it is a photo line, a check-in's picture or a message's, they are a current member of its group, they have not blocked its person, and (a check-in's) its person shares check-ins ([What the group sees](#what-the-group-sees)). Every other case is `404 photo_not_found`, whatever the reason.

### `DELETE /v1/photos/{id}`

Its own person deletes it, with its picture, wherever it is: a photo line is taken back (a poll lists it in `gone`), a check-in keeps its session and loses the picture, a message shows `photoGone`. `204`; anyone else, or an unknown id, `404 photo_not_found`.

### `POST /v1/groups/current/chat/photos`

Body `{ "photoId": "…", "caption": "Legs day", "alt": "A squat rack" }`. Posts the photo to the group's chat as the server's own `photo` line (no coach sees it). `caption` (at most 500 characters, one or more lines) and `alt` (at most 200, one line) are optional; trimmed, and an empty one is `null`. `201 { "item": <event line> }`; the same photo again answers `200` with the same line. `404 no_group`; `404 photo_not_found` for a photo that is not the person's or is already used.

### `PUT /v1/check-ins/{date}/photo`, `DELETE /v1/check-ins/{date}/photo`

Body `{ "photoId": "…", "alt": "…" }`. Puts the picture on the person's check-in for an open day ([The season's days](#the-seasons-days)), in place of one it had; the check-in's line carries it. `200 { "photo": { "id", "alt", "width", "height" } }`. `404 check_in_not_found` when the day has no check-in; `404 photo_not_found`; `409 day_closed`, `409 not_in_season`. `DELETE` takes it off: `204`. Taking the check-in back deletes its picture; a check-in that takes another's place keeps it.

### How long a photo is kept

A photo is deleted 90 days after it was uploaded, with its line, from the server's own job. It also goes when its person deletes it, when its line or its check-in is taken back, when its person leaves the group (one sent to Chef: their last group), and on delete all. A report keeps a copy of a reported picture for the report's life ([Report](#report)).

### The coaches and pictures (`COACH_PHOTOS`)

Off unless the server is set: then no coach is ever sent a picture, and a photo is only ever a photo line or a check-in's picture. On: Chef's private thread takes a food photo ([`POST /v1/coaches/{coach}/turns`](#post-v1coachescoachturns)), Chef drafts a recipe from one ([A recipe from a photo](#a-recipe-from-a-photo)), and a group post that mentions a coach takes one ([`POST /v1/groups/current/chat/messages`](#post-v1groupscurrentchatmessages)). Automatos's limits are 2 MB decoded and a JPEG or PNG; the server sends the stored JPEG as it is. When Automatos refuses the picture (`413` or `422`), the answer is `422 picture_refused` with one plain sentence, and nothing was sent.

## Pictures of the moves

A picture of a move and how to do it, for the player and a workout's page, with their credit. They are from [wger](https://wger.de), an open exercise database: the server fetches the picture of each exercise that was looked at (the 400-pixel copy) and its English steps, keeps a copy and serves it here. The app never calls wger, and nothing about a person is sent to it: only an exercise's number.

Which move shows which exercise is a list in the repository (`server/src/moves/wger-moves.json`), read by eye, one name to one exercise; a name is compared trimmed, with one space between words and in lower case, and never guessed from one that is near. The names on the list are also in the fixed words of a [workout's draft](#post-v1workoutsdrafts-post-v1recipesdrafts), as names Trainer is asked to prefer.

A picture is used only when wger marks it as the exercise's main one and as not made by a model, and its licence is one of CC-BY-SA 3, CC-BY-SA 4, CC-BY 4, CC0 or ODbL. Steps are used only under one of those, as plain text with the markup out, whole or not at all: not when they hold a web address or a word a workout may not (calories, a body measure, a weight to lift). Each exercise is fetched again about once a week. A fetch that fails leaves the copy as it was; one that finds the picture or the steps no longer usable takes the copy away. With the list empty there is nothing to show and nothing is fetched.

### `POST /v1/moves/lookup`

Body `{ "names": ["Goblet squat"] }`: 1 to 36 names, each 1 to 60 characters. A body, as a name may be a coach's or the person's own words, which belong in no address or log.

```json
{
  "moves": [
    {
      "name": "Goblet squat",
      "picture": { "id": "…", "width": 400, "height": 300 },
      "steps": ["Hold it at your chest.", "Sit down between your knees."],
      "credit": {
        "picture": {
          "author": "Everkinetic",
          "licence": "CC-BY-SA 3",
          "licenceUrl": "https://creativecommons.org/licenses/by-sa/3.0/deed.en"
        },
        "steps": {
          "author": "wger contributors",
          "licence": "CC-BY-SA 4",
          "licenceUrl": "https://creativecommons.org/licenses/by-sa/4.0/deed.en"
        },
        "source": "https://wger.de/en/exercise/…/view"
      },
      "library": 75
    }
  ]
}
```

- `name` is the name as it was asked, each answered once. A name with no match, or with nothing kept for it yet and no move in [the moves library](#the-moves-library), is left out.
- `library` is the moves library's number for the move the name means, or `null` (PRD-006 US-605, PRD-007 US-705): for a name on the list, or else on the list of the moves' other names (`server/src/library/other-names.json`, read by eye too), the exercise that list gives it, when the library has it; for any other, a library move of the same name, compared as above, never one that is only near (of two, the one with a picture, then the lower number). A name with a library move and nothing kept from the list is in the answer with `picture` and `steps` `null` and their credits `null`, and `source` the library move's page. An older server sends no `library`.
- `picture` and `steps` are each `null` when there is none, and then so is its credit. One is never sent without its credit.
- `author` is plain text, at most 300 characters (a longer one cut with "…"), and "wger contributors" when wger names nobody. `steps` is 1 to 20 lines of plain text, each at most 1,000 characters. The app shows both as text and opens nothing from them.
- `400 invalid_request` for any other body. No group is needed, and no name asked for is kept or logged.

### `GET /v1/moves/pictures/{id}`

The picture as wger sent it: `200` with `Content-Type: image/jpeg` or `image/png`, at most 1 MiB and 800 pixels a side, and the other headers `GET /v1/photos/{id}` has. Any signed-in person who has agreed to the wording may read it. An `id` stands for the same bytes for as long as it is served: a new picture has a new one. `404 picture_not_found` for any other id. It serves the list's pictures and [the moves library's](#get-v1moveslibraryid) alike.

## The moves library

Every move in Fourteen's own copy of wger (PRD-006), to browse and search without a coach. The server reads the copy (`CATALOGUE_URL`) a page at a time and keeps each move that may be shown: its English name, its muscles, the muscles it works besides, its kit, its steps and the credit of each, under a licence on the list above, with markup taken out and the book's word rules held, and a picture wger does not mark as made by a model. A round of reading starts about once a week; a move the copy no longer gives is deleted at its end. The app never calls the copy, and nothing about a person is sent to it: only a page's offset and a picture's address. With `CATALOGUE_URL` not set the library is empty and nothing is read. None of it needs a group, and none of it is about a person.

### `POST /v1/moves/library/search`

Body `{ "search": "squat", "muscle": "Quads", "kit": "Barbell", "from": 0 }`, each optional: `search` up to 60 characters or `null`, `muscle` and `kit` 1 to 60 or `null`, `from` a whole number 0 to 5,000 (0 when left out). A body, as the search is the person's own words, which belong in no address or log.

```json
{
  "moves": [
    {
      "id": 75,
      "name": "Goblet squat",
      "muscles": ["Quads"],
      "kit": ["Kettlebell"],
      "picture": true
    }
  ],
  "next": 40
}
```

- The moves by name, 40 at a time, from `from`; `next` is where the next page starts, `null` after the last.
- `search` is found anywhere in a name, compared trimmed, one space between words and in lower case; a `%`, `_` or `\` is a character, never a pattern. Blank is no search.
- `muscle` matches a move that works it mainly or besides; `kit` a move that names it. Each must be a value as `GET /v1/moves/library/filters` gives it.
- `picture` says the move has a picture to show; `muscles` and `kit` may be empty. All of it is plain text, shown as text.
- `400 invalid_request` for any other body. Nothing searched for is kept or logged.

### `GET /v1/moves/library/filters`

`{ "muscles": ["Abs", "Biceps", …], "kit": ["Barbell", "Bench", …] }`: every muscle (mainly or besides) and kind of kit the library's moves name, each once, in order, at most 100 of each.

### `GET /v1/moves/library/{id}`

`{id}` is the move's number from the search.

```json
{
  "move": {
    "id": 75,
    "name": "Goblet squat",
    "muscles": ["Quads"],
    "also": ["Glutes"],
    "kit": ["Kettlebell"],
    "picture": { "id": "…", "width": 400, "height": 300 },
    "steps": ["Hold it at your chest.", "Sit down between your knees."],
    "credit": {
      "picture": {
        "author": "Everkinetic",
        "licence": "CC-BY-SA 4",
        "licenceUrl": "https://creativecommons.org/licenses/by-sa/4.0/deed.en"
      },
      "words": {
        "author": "wger contributors",
        "licence": "CC-BY-SA 3",
        "licenceUrl": "https://creativecommons.org/licenses/by-sa/3.0/deed.en"
      },
      "source": "https://…/en/exercise/75/view"
    }
  }
}
```

- `words` is the credit of the move's name and steps, always there; `picture` and its credit are `null` together. `steps` is `null` when the move has none that may be used, as for the list's.
- The first time anyone opens a move whose picture is not kept yet, the server reads it from the copy, checks it as it checks the list's, and keeps it; [`GET /v1/moves/pictures/{id}`](#get-v1movespicturesid) then serves it. A picture the copy cannot give makes `picture` `null` this time; it is asked for again next time.
- `404 not_found` for a move the library does not have, and for an `id` that is not a whole number from 1.

## A recipe's figure

Calories and protein a portion for a recipe whose foods are known (PRD-005 US-506). The server works the figure out from the values of Fourteen's own copy of wger's food catalogue (most of them from Open Food Facts, ODbL); no model writes it. The body is numbers only: never a recipe's words, and nothing about the person.

### `POST /v1/recipe-figures`

```json
{
  "serves": 2,
  "foods": [
    { "id": 12345, "grams": 200 },
    { "id": 678, "grams": 150 }
  ]
}
```

→ `200 { "figure": { "kcal": 520, "protein": 38 } }`: a portion, the sum of each food's values per 100 g times its grams, divided by `serves`; `kcal` rounded to the nearest 10 and `protein` (grams) to the nearest gram, a half going up. A food named twice counts twice.

- `{ "figure": null }` when any food is not in the catalogue or has no value (never a part figure), and always while the server has no catalogue set (`CATALOGUE_URL`).
- `serves` 1 to 12; `foods` 1 to 25, `id` 1 to 2,147,483,647, `grams` 1 to 5,000, each a whole number. Anything else is `400 invalid_request`.
- `502 server_error` when the catalogue does not answer. Nothing is kept from that ask, so asking again later can answer.
- A food's values are read from the catalogue once and kept by the server, read again after 30 days. No group is needed; nothing about the person is sent to the catalogue or kept.
- The recipes in [the library](#the-recipes-and-workouts-library) have theirs in its list, worked out from the same values.

## Not under `/v1`: the website

`GET /` is Fourteen's public website and its files (`server/site/`, `server/README.md`, "The website"): no sign-in, no cookie, a Content-Security-Policy that allows only this server's own files, and a per-address limit of its own. The app never calls it.

## Not under `/v1`: the privacy policy, the terms and deleting an account

`GET /privacy` and `GET /terms` are two static pages, with no sign-in, that the app links to from Welcome and the consent step. They are sent as the invite page below is: no script, no cookie, nothing loaded from anywhere else, a strict Content-Security-Policy, and limited per address.

`GET /delete-account` is the third, drawn the same way (`server/src/legal/delete-account.ts`): the page the store listing links to for deleting an account. It names the app and who makes it; gives the steps in the app with the app's own labels (Me, Settings, Delete all my data; a server test reads the app's strings files and fails when one changes); says how to ask without the app (write to the privacy address from the email address the person signs in with); says that signing out or deleting the app deletes nothing; and says what [delete all](#delete-all-my-data) deletes and what it keeps, for how long, with the privacy policy's days. The privacy policy links to it.

## Not under `/v1`: the invite link

`GET /j/{code}` is the page the link opens in a browser, for a phone where the link did not open the app. It needs no sign-in, shows the code and one link that opens the app (`fourteen://join/{code}`), and never says whether the code is good. No script, no cookie, and nothing loaded from anywhere else.

The code is shown upper-cased, and only when it has a code's shape; otherwise the page asks the person to type the code they were given in the app, with no link. The server never looks the code up for this page. It is sent with a Content-Security-Policy that allows only its own inline style (by hash), with `Cache-Control: no-store`, `Referrer-Policy: no-referrer` and `X-Frame-Options: DENY`, and is limited per address like the server's other open routes. The link's address is `<INVITE_LINK_BASE_URL>/j/{code}`, a server setting.

## Not under `/v1`: the app-link files

So that an invite link (`<INVITE_LINK_BASE_URL>/j/{code}`) opens the app on a phone that has it, the server answers the two files the platforms read from its host. Both: `200`, `Content-Type: application/json` exactly, no redirect, no sign-in, `X-Content-Type-Options: nosniff`, `Cache-Control: public, max-age=3600` (Apple's CDN and Google's verifier fetch on their own schedules; an hour bounds how long a cache in between serves a list from before a certificate was added), limited per address. The ids are in one file, `server/src/routes/app-links.ts`, and a server test holds them equal to `app.json` and `eas.json`.

- `GET /.well-known/assetlinks.json`: one statement, `delegate_permission/common.handle_all_urls` for `android_app` `com.automatos.fourteen`, with `sha256_cert_fingerprints` from the server setting `ANDROID_CERT_SHA256` (the EAS upload key's and Google Play's app signing key's certificates: they differ, and both are listed). Not set: `[]`, which verifies no app, so links open the page in the browser.
- `GET /.well-known/apple-app-site-association` (no extension): `{"applinks":{"details":[{"appIDs":["KGVA9933BG.com.automatos.fourteen"],"components":[{"/":"/j/*","comment":"invite links"}]}]}}`. iOS 17 is the app's minimum, so `components` only.

`GET /j/{code}` stays a page, never a redirect: a phone without the app, or one where the link was not verified, gets it as above.
