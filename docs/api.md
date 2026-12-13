# The app's API

What the Fourteen app calls on Fourteen's own server (`server/`). The app calls nothing else. This page is the contract both sides are built against; the server owns it. A route is added here in the same pull request that adds it to the server (`server/route-manifest.json`) and to the app (`src/**/routes.ts`).

`server/route-manifest.json` is a JSON array of `{ "method", "path" }`, one for every route the server serves under `/v1`, with `{name}` for a parameter (`{ "method": "GET", "path": "/v1/invites/{code}" }`). A server test fails when it and the server's router differ.

Rules for every route under `/v1`:

- The caller is signed in: `Authorization: Bearer <Clerk session token>`. The server works out the person from the token. No route takes a person's id from the caller for "me".
- An error is `{ "error": { "code", "message", "requestId" } }`, as `server/README.md` has it. `code` is what the app switches on; `message` is for a log, never shown.
- A body that is not JSON, does not match its route, or has a field this page does not name is `400 invalid_request`.
- A path that cannot be decoded (a broken `%`-escape, such as `/j/%ZZ`) is `400 invalid_request`.
- Every route but `GET /v1/me` and `POST /v1/consent` answers `403 consent_required` until the person has agreed to the current wording.
- Times are ISO 8601 in UTC. Dates are `YYYY-MM-DD` in the group's time zone.
- No request carries a weight, in kilos or as a percent (PRD-001 D11).
- Another member is named by a `memberId` made for that group. A person's product id (`fourteen:…`) is never sent to anyone but that person.

## People and consent

### `GET /v1/me`

The person for this session, made on their first call.

```json
{
  "id": "fourteen:…",
  "displayName": "Sam",
  "consent": { "agreed": true, "version": "2027-01", "current": "2027-01" },
  "group": { "id": "…", "name": "Sunday League", "role": "owner" },
  "targets": { "sessionsAWeek": 3, "dry": true }
}
```

`displayName` is `null` until set. `consent.agreed` is true only when the current wording is on record on the server **and** in Automatos. `consent.version` is the last wording the person agreed to on the server, or `null` before any; `consent.current` is the wording the server asks for now. `group` is `null` when the person is in none. `targets` is the person's latest targets in their current group (`PUT /v1/me/targets`), or `null` until set or while in no group.

### `POST /v1/consent`

Body `{ "version": "2027-01" }`. Records that the person agreed to that wording: on the server first, then in Automatos (the end user's consent record, with the product's retention). Safe to send twice.

- `200 { "agreed": true, "version": "2027-01" }` when both are on record.
- `409 consent_version_stale` when `version` is not the server's current one: the app shows the wording again.
- `502 automatos_unavailable` when the server's record was kept and Automatos did not take it: the app offers "Try again", and the same call finishes it.
- `400 invalid_request` when `version` is missing or not a string.

### `PUT /v1/me/name`

Body `{ "displayName": "Sam" }`. What the group calls the person: 1 to 40 characters of letters (any alphabet, with their accents), digits, spaces, `.`, `'` (or the curly `’` a phone's keyboard types) and `-`, with at least one letter or digit, no more than three accents (combining marks) in a row, no line break, and no character that shows as nothing (Unicode's `Default_Ignorable_Code_Point`, such as the Hangul filler U+3164 or a variation selector: Automatos refuses a name that holds one). Spaces at either end are trimmed, and the name is kept in Unicode's composed form (NFC), so the answer may differ from what was sent. The 40 counts Unicode code points after trimming and NFC, as a group's name does (below). The rule is narrow on purpose: a display name is shown to a model beside other members' words. `200 { "displayName": "Sam" }` with the name as kept, `409 name_taken` when the person is in a group and another current member holds the same name ([Display names in a group](#display-names-in-a-group)), or `400 invalid_request`.

`server/name-cases.json` lists cases of this rule and of a group's name: what a person types, what the server keeps and answers, and what it refuses. The server's tests and the app's are held to the same file.

## Groups

In January a person is in one group, and a group holds up to 20 people.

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

- `name`: the group's name, not held to a display name's rule (`January, lads` is a good one). 1 to 40 characters of any text (a comma, `!`, `&` or an emoji is fine) except control characters, line or paragraph breaks and the invisible marks that reorder text (bidirectional overrides, as in the forfeit), with at least one character that is neither white space nor an invisible format character (a zero-width space on its own is no name). Spaces at either end are trimmed and the name is kept in NFC, as a display name is. The 40 counts Unicode code points after trimming and NFC (what Postgres's `char_length` counts): an accented letter counts 1 however it was typed, most emoji count 1, and an emoji made of several code points counts each of them (a flag counts 2). Never logged. `timeZone`: an IANA zone, any case; the group keeps its canonical name (`europe/lisbon` becomes `Europe/Lisbon`); an offset such as `+01:00` is not one. `season`: real dates, `endsOn` after `startsOn`, at most 92 days. `forfeit`: up to 120 characters with no line break, or `null`; one that is empty or only spaces is `null`.
- A season's days count both ends: 1 to 31 January is 31 days.
- A target left `null` is "proposed": the server works it out from the number of people and the season's days, and it follows the group as people join. Sessions: people × round(3 × days ÷ 7). Dry days: people × days. A number is the owner's own and stays: a whole number from 1 to 1840 (20 people × 92 days).
- The group starts with an open invite, in the answer's `invite`.
- `201 { "group": <group> }` (the shape `GET /v1/groups/current` answers).
- `409 name_required` when the person has no display name. `409 already_in_group`. `400 invalid_request`.

### `GET /v1/groups/current`

```json
{
  "group": {
    "id": "…",
    "name": "Sunday League",
    "timeZone": "Europe/Lisbon",
    "role": "owner",
    "season": {
      "startsOn": "2027-01-01",
      "endsOn": "2027-01-31",
      "targets": {
        "sessions": { "value": 65, "proposed": true },
        "dryDays": { "value": 155, "proposed": true }
      },
      "forfeit": "Last place cooks dinner on 1 February."
    },
    "members": [
      { "memberId": "…", "displayName": "Sam", "role": "owner", "joinedAt": "…", "you": true }
    ],
    "invite": { "code": "K7M2QX", "link": "https://…/j/K7M2QX", "expiresAt": "…" }
  }
}
```

`role` is the caller's. `members` are the current members, earliest first (so the owner, who started the group, is first; the owner first again on a tie); `you` marks the caller. `invite` is the open invite, for every member, so any of them can share it; `null` when none is open. Only the owner makes or cancels one (below). `404 no_group` when the person is in none.

### `PATCH /v1/groups/current`

The owner changes `name`, `targets` (a number, or `null` to go back to the proposed one), `forfeit` or `banter` ([The banter level](#the-banter-level)). Any subset, by the rules of `POST /v1/groups`; a field left out is unchanged, and `targets` may name one of the two. `200 { "group": <group> }`. `403 owner_only`. `404 no_group`. `400 invalid_request`.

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
  "full": false
}
```

`ownerName` is the owner's display name. `memberNames` are the current members' display names in the order of the group answer's `members`, so the owner is first. `people` counts the current members (the length of `memberNames`); `full` is true at 20. `forfeit` is the season's forfeit, or `null`. A preview carries names only: no `memberId` and no person's id.

`404 invite_not_found` for a code that never existed, has expired, was cancelled or was replaced: the four are not told apart, and a path without a code's shape gets the same answer. Wrong codes are limited per person and per address (`429 limit_reached`, with `Retry-After`): after 10 wrong codes from one person, or 30 from one address, in 15 minutes, every code is answered 429 until the 15 minutes end, a good one too. A try counts when it arrives, so tries sent all at once are held back as well; a try answered anything but 404 is taken off the count, so a good code counts nothing.

### `POST /v1/invites/{code}/join`

Joins the group. `200 { "group": <group> }`.

- `404 invite_not_found`, as above, and the same limit.
- `409 group_full` for a 21st person, also when two people try for the last place at once.
- `409 name_taken` when a current member of the group already holds the joiner's display name ([Display names in a group](#display-names-in-a-group)). Checked after `group_full`, and held when two people with one name join at once.
- `409 name_required`. `409 already_in_group`. Both are answered before the code is looked at, in that order.

## The season's days

Everything here needs the person to be in a group. Without one: `404 no_group`.

**A day** is a calendar date in the group's time zone. A day is **open** for a person's answers from its start until noon the next day: today can be answered or changed all day, and yesterday until 12:00. After that the day is closed (`409 day_closed`); a day not yet begun is not open either, and gets the same answer. A day outside the season, or before the person joined, takes nothing (`409 not_in_season`).

A day is checked in this order: for a check-in, first that the session has finished (`409 session_not_finished`, below); then in the season and on or after the day the person joined (`409 not_in_season`), for a dry day whether the person is doing them that week (`409 not_doing_dry`), then open (`409 day_closed`). A `{date}` in a path is a real date, `YYYY-MM-DD`, or `400 invalid_request`. A body, path date or query that does not match its route is `400` before the group is looked at, so a person in no group sending one gets `400`, not `404`.

**A week** runs Monday to Sunday in the group's time zone, cut to the season: January 2027's first week is Friday 1 to Sunday 3. A week is **final** when its last day closes (Monday at noon).

### `PUT /v1/me/targets`

Body `{ "sessionsAWeek": 3, "dry": true }`. `sessionsAWeek` is 1 to 7. `dry` says whether the person is doing the dry days at all; with `false` they are asked nothing and score no dry points. `200` with the same shape. `GET /v1/me` carries `"targets"`: that shape, or `null` until set. Until a person has set them, they score as 3 sessions a week and doing the dry days, and nothing is asked of them but this step.

A change counts from the week it is made in. A week that is already final keeps its score. How: each change is kept with the Monday (in the group's zone) of the week it was made in, and a week is scored by the latest change made in or before it; a second change in one week replaces the first. Nothing is written for a week already begun before the change, so no past week's score moves. A change made before the season counts from its first week. Whether yesterday can still be answered as a dry day follows yesterday's week: on a Monday morning, Sunday still takes an answer under last week's targets.

Weight is not here and never will be: "Off" or "Only me" is kept on the phone.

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
  }
}
```

- `season.state`: `before` (today is before `startsOn`), `running` or `ended` (today is after `endsOn`). Before the season, `week` is `null` and `dry.today` is `null`. Once it has ended, `dry.today` is `null` and `week` is the season's last week, still as it stands until it is final. On the day after the season, `yesterday` is its last day (open until noon, then `open: false`, as any yesterday); from the day after that it is `null`.
- `dry.doing` follows the person's targets for the current week (the season's last once it has ended, so a change made after the season does not change it; before the season, this calendar week). `dry.today` is `null` unless today is one of the person's days and they are doing dry days this week; `yesterday` likewise for yesterday (so it is `null` on the person's first day, and on the season's first day).
- `week` is the person's: their days in it (see the week score below), so `days` lists only those, in date order, and `sessions.target` is their prorated target. It is `null` before the season, and for a person with no days in it (one who joined after the season ended).
- `dry.seasonDays` is the person's dry answers in the season, in the weeks they were doing dry days.
- `group.sessions.done` and `group.dryDays.done` count the season's check-in days and scoring dry days of the current members; the targets are the season's (the owner's numbers or the proposed ones).
- `group.trainedToday` lists every current member, in the order `GET /v1/groups/current` lists them; `trained` is true for a check-in today, and false for everyone outside the season.
- A day's `dry` is `dry`, `drink`, `open` (not answered, still open), `missed` (closed with no answer: it scores nothing) or `to_come`. With `doing: false` it is `off`.
- `streak.state` says which words the app shows: `running` (the count stands), `waiting` (yesterday is still open and not answered), `restarts` (the last closed day was a drink or missed: it starts again tonight) or `starts` (nothing counted yet).
- `streak.days` counts `dry` answers back from today: today unanswered is passed over; yesterday unanswered while open is passed over and makes the state `waiting`; a drink, or a closed day with no answer, ends it; so does a day in a week the person was not doing dry days (quietly: `starts` if nothing was counted). A dry answer today counts at once.
- `yesterday.open` is true until noon.
- `pint` says whether the pint button's follow-up is waiting ([The next morning](#the-next-morning)).

### `GET /v1/me/days?from=2027-01-01&to=2027-01-31`

The person's own days, for the month on the Me place: `{ "days": [{ "date", "dry": "dry", "session": { "type", "minutes", "source" } }] }`. `session` is `null` for a day with none. `dry` is as in Today. Only the person's days are listed: a date outside the season or before they joined is left out. `from` and `to` are real dates, `to` not before `from`, at most 92 days both ends counted; a missing one, or any other parameter, is `400 invalid_request`.

## The week score, the boards and the crown

**The week score** is worked out by the server and nowhere else:

- 1 for each dry day in the week, up to 7;
- 1 for each check-in day, up to 5;
- 2 for meeting the person's own `sessionsAWeek` in that week.

**A person's days in a week** are the week's days that are in the season and on or after the day they joined. With all 7 the score is out of 14. With fewer (the season's short first week, or the week a person joined in), the session target is the person's own × their days ÷ 7, rounded up, and `outOf` is what a perfect run of those days scores: 1 a day dry, 1 a day checked in up to 5, and the 2. A person not doing dry days scores no dry points, and their `outOf` leaves them out.

A day scores as it stands: an open day with no answer scores nothing yet, and a closed one with no answer never does.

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
  "end": null
}
```

- Each board is in order. Equal values share a rank, and the next rank skips (1, 1, 3). Within a rank the order is by display name, case and accents aside (two of one name by `memberId`).
- `week` is the current week, and once the season has ended its last week; `final` says whether its scores are fixed. `season.weeksSoFar` is the number of weeks begun (0 before the season, all of them after it).
- `boards.week` holds the people with days in that week, by their score as it stands, their check-in days, and (only those doing dry days that week) their dry days. `boards.season` holds every current member by their season totals; its dry-days board, those who were doing dry days in any week so far.
- `people` lists every current member in the order `GET /v1/groups/current` lists them. A person's `week` is `{ "score": 0, "outOf": 0, "sessions": 0, "dryDays": 0 }` when they have no days in it; their `season` is the sum of their weeks so far.
- `holdsCrown` is true for the holders of the latest final week's crown: they keep it until the next week is final (so through the Monday morning before it is). `heldCrownLastWeek` is true for the holders of the final week before that one (the app can say the crown was kept). `crowns.won` counts the crowns a person held alone, `crowns.shared` the ones they shared.
- `mostImproved` is `{ "up": 5 }` for the person or people it names: the board week as it stands against the week before, among people with days in both, from the second week on.
- `crowns` lists every final week's crown, oldest first; a week that gave none is not listed.
- Before the season starts `week` is `null` and every board is empty; `people` are listed with nothing scored.
- When the season has ended and its last week is final, `end` is `{ "lastPlace": ["memberId"], "forfeit": "…", "sessions": { "done", "target", "met" }, "dryDays": { "done", "target", "met" } }`. `lastPlace` is the lowest season score among the current members; a tie names each, in name order. `met` is `done` at or over `target`. Until then it is `null`.

### Whose days count

A person's targets, dry answers and check-ins belong to their membership of the group, not to the person. Only current members are scored and shown. Leaving a group and erasing a person come later; today, deleting a membership's row would delete its days with it (the database cascades), and marking it left keeps them but takes the person off every board and total, past crowns included.

## Coaches

Three coaches, named in the API by fixed names: `auto`, `trainer` and `chef`. Each is an agent in Automatos; the server holds which one (three settings), and the app never sees an agent's, a person's or a room's Automatos id. A message's `id` in the group chat is opaque to the app (it is the message's id in Automatos, and means nothing outside this API). A coach's name in a path or a body that is not one of the three is `400 invalid_request`.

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

- `text`: 1 to 2,000 characters after trimming. Line breaks are allowed. No other field: a body with any other field is `400 invalid_request`.
- Nothing about the person's group goes into a private turn: no board, no other member's name, no event line.

The server keeps which Automatos conversation carries the person's thread with each coach, so the coach reads the thread so far; it keeps none of the words. If Automatos starts a new conversation (the old one is gone), the server keeps the new one.

The answer is a stream of `0:`, `withdraw`, `e:` and `d:{"type":"end","data":{}}`.

Refusals before the stream: `400 invalid_request`, `409 turn_in_progress`, `429 limit_reached`, `503 automatos_busy`, and `502 automatos_unavailable` when Automatos is down or refuses the turn (nothing kept, and the turn does not count).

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

**The room.** Each group has one room in Automatos, holding every current member and the three coaches. The app never sees its id.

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
- `PUT /v1/me/name` answers `409 name_taken` when the person is in a group and another current member holds the name.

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
- `gone` (a poll only, `[]` otherwise) lists the `id`s of event lines taken back since the cursor (a check-in taken back): the app drops them.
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
  "createdAt": "…"
}
```

- A coach's message has `"author": { "type": "coach", "coach": "auto", "ai": true }`.
- `author` is `null` when the writer was erased, or is an agent that is none of the three coaches. In a stream's `turn`, `withdraw` and `turn-end` frames, `coach` is `null` for such an agent.
- A member's `displayName` is the one the server holds now; a member who has left keeps the last one they had.
- `removed: true` with `text: null`: the words were erased (their writer was erased, or Automatos's retention took them).
- `failed: true` with `text: null`: a coach's note that it could not reply. The app shows its own words.
- `id` is opaque; `replyTo` is another message's `id`.

**An event line:** `{ "kind": "event", "id": "…", "type": "check_in", "data": {}, "createdAt": "…" }`. The app owns every event line's words; the server sends data only. A `member` in `data` is `{ "memberId", "displayName", "you" }`, named as the server holds the name now (a member who has left keeps their last one).

| `type`     | `data`                                                           | Written when                                                                                                                      |
| ---------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `check_in` | `{ "member", "type": "run", "minutes": 42, "source": "health" }` | A person's day gets its check-in. A check-in that takes another's place changes the line, and taking the check-in back removes it |
| `pint`     | `{ "member" }`                                                   | A press of the pint button with `"tell": "group"`, at most once a member in 30 minutes                                            |
| `joined`   | `{ "member" }`                                                   | A person joins by invite                                                                                                          |
| `crown`    | `{ "week": 2, "holders": ["member"] }`                           | A week becomes final (Monday at noon) and gives a crown                                                                           |
| `round_up` | the week's table ([The Sunday round-up](#the-sunday-round-up))   | Sunday at 19:00, or the season's last day at 19:00                                                                                |

No event line holds a weight, a place, a route or a heart rate.

Every event line is read through one function in the server (`eventLinesOf` in `server/src/chat/events-store.ts`), which already takes a `visible` rule: slice D's per-member switch for what a member's lines show hangs off it, with no change to this page's shapes.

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

- `text`: 1 to 2,000 characters after trimming.
- `mentions`: data, never read from the text. A coach by name, each at most once. A member by the `memberId` of a current member of this group, at most 20. Anything else is `400 invalid_request`.
- `replyTo`: optional, the `id` of a message in this group's timeline (not an event line), or `null`.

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
- the last 10 event lines, as who did what with no minutes and no count ("Tom checked in: a run.", "Bob joined the group.");
- the banter level.

It never adds a person's memories, anything from a private turn, a person's own targets, a date, a week's number, or any figure. A server test reads the request sent to Automatos and finds no digit in it once the group's display names are taken out: a name is sent as its holder wrote it, digits and all (`Declan 2`), and is the only place a digit can be.

The safety gate does not stop a group post: that is the phone's concern.

Refusals: `400 invalid_request`; `404 no_group`; with a coach mentioned, `409 turn_in_progress` and `429 limit_reached`; more than 20 posts in a minute from one person is `429 limit_reached` too; `503 automatos_busy`; `502 automatos_unavailable` when Automatos is down before the message is saved (nothing is kept). Once `saved` has been sent the message is kept, and a failure after it is an `e:` line, then `end`.

### The Sunday round-up

At 19:00 on Sunday in the group's time zone, for each week of the season:

1. The server claims the group's week once, in the database, so a week has one round-up however many servers run.
2. It works out the week's table from the scoring module and writes a `round_up` event line holding it.
3. It asks Auto to post in the room, keyed by the group and the week, so Auto posts once.

The week is not final at 19:00 on Sunday (Sunday's dry answers stay open until Monday at noon), so the table is the week as it stands, and the crown in it is the one held now. A week the season's end cuts short of a Sunday gets its round-up at 19:00 on its last day. If no server was running at 19:00, the round-up runs once one is, until the week is final (Monday at noon); after that, the week has none. The `crown` line is written when the week becomes final.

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

**Auto's words.** Auto is given names and plain facts in words, in this order: who leads, who shares the lead, who holds the crown, who rose most on last week, who met their session target, and whether each bar is on course. It also gets the banter level. It is given no figure of any kind (R6, FR-13). Its message is an ordinary coach message, after the `round_up` line.

If Automatos is down, the table still shows (it is the server's own line), and the ask is tried once more 30 minutes later, with the same key. If that fails too, the week has no words.

## The pint button

### `POST /v1/pint`

Body `{ "tell": "auto" }` or `{ "tell": "group" }`.

1. The server records the press. Every press is kept, whatever follows; nothing is built on them yet.
2. With `"group"` it also writes a `pint` event line in the group's timeline, at most once a member in 30 minutes (a second press inside that time is kept, with no second line).
3. It runs a private turn with Auto, in the person's thread with Auto. The message is one fixed line the server sends as the person's: "I have just pressed the pint button: I am thinking about having a drink." The app shows its own line for the tap.

The answer is always a `200` stream, as a private turn's. The press is never refused for the limit on turns a day, and does not count towards it. Inside the stream:

- Auto answers at most 6 presses a member in any hour. Past that the press is kept and the stream is `e:` with `limit_reached`, then `end`.
- While another of the person's turns is running, `e:` with `turn_in_progress`, then `end`.
- When Automatos is down, busy or refuses, `e:` with `automatos_unavailable`, then `end`.

Refusals, before anything is kept: `400 invalid_request` and `404 no_group` only.

### The next morning

`GET /v1/today` carries `"pint": { "followUp": { "pressedAt": "…" } }` when the person pressed the button yesterday (in the group's time zone) and has not acknowledged it, and `"pint": { "followUp": null }` otherwise. The app asks its own question.

### `DELETE /v1/pint/follow-up`

Acknowledges the waiting follow-up. `204`, also when none was waiting. `404 no_group`.

## When Automatos is down or slow

| Route                                   | What the app gets                                                      | What is kept                                                             |
| --------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `POST /v1/coaches/{coach}/turns`        | `502 automatos_unavailable` before the stream; `e:` and `end` after it | Nothing on the server. A reply Automatos finishes is in its conversation |
| `POST /v1/pint`                         | `e:` and `end` inside the stream, never a `503`                        | The press and its event line                                             |
| `GET /v1/groups/current/chat`           | `200` with the event lines and `"messages": "missing"`                 | Nothing changes                                                          |
| `POST /v1/groups/current/chat/messages` | `502` before the message is saved; `e:` and `end` after                | The message, once `saved` has been sent                                  |
| The round-up                            | The table shows                                                        | The event line; the ask is tried once more                               |
| `GET` and `DELETE /v1/memories…`        | `502 automatos_unavailable`                                            | What was already forgotten                                               |
| Join, rename, start, leave, `PATCH`     | Never ask Automatos                                                    | Everything; the room catches up at its next call                         |

`503 automatos_busy` with `Retry-After` answers any of them but the pint button, before anything is kept, when Automatos says the product is over its own limit.

## Room for slice D

Slice D adds mute, report, block, push and leaving the group. It hangs off what is here, without changing a shape above:

- **Mute and push**: per member, on the member (`memberId`); a push will name the item's `id` and the group, never its words.
- **Report**: will name a message's `id` (opaque, as above) or an event line's `id`.
- **Block**: per member pair, by `memberId`; the timeline will filter on the item's `author.memberId` and an event line's `member.memberId`, and event lines through the `visible` rule above.
- **Leaving**: takes the member out of the room at the next post or round-up (as it does now), and their past items keep their last `displayName`.

## Not under `/v1`: the invite link

`GET /j/{code}` is the page the link opens in a browser, for a phone where the link did not open the app. It needs no sign-in, shows the code and one link that opens the app (`fourteen://join/{code}`), and never says whether the code is good. No script, no cookie, and nothing loaded from anywhere else.

The code is shown upper-cased, and only when it has a code's shape; otherwise the page asks the person to type the code they were given in the app, with no link. The server never looks the code up for this page. It is sent with a Content-Security-Policy that allows only its own inline style (by hash), with `Cache-Control: no-store`, `Referrer-Policy: no-referrer` and `X-Frame-Options: DENY`, and is limited per address like the server's other open routes. The link's address is `<INVITE_LINK_BASE_URL>/j/{code}`, a server setting.
