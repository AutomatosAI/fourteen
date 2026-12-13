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
  "group": { "id": "…", "name": "Sunday League", "role": "owner" }
}
```

`displayName` is `null` until set. `consent.agreed` is true only when the current wording is on record on the server **and** in Automatos. `consent.version` is the last wording the person agreed to on the server, or `null` before any; `consent.current` is the wording the server asks for now. `group` is `null` when the person is in none.

### `POST /v1/consent`

Body `{ "version": "2027-01" }`. Records that the person agreed to that wording: on the server first, then in Automatos (the end user's consent record, with the product's retention). Safe to send twice.

- `200 { "agreed": true, "version": "2027-01" }` when both are on record.
- `409 consent_version_stale` when `version` is not the server's current one: the app shows the wording again.
- `502 automatos_unavailable` when the server's record was kept and Automatos did not take it: the app offers "Try again", and the same call finishes it.
- `400 invalid_request` when `version` is missing or not a string.

### `PUT /v1/me/name`

Body `{ "displayName": "Sam" }`. What the group calls the person: 1 to 40 characters of letters (any alphabet, with their accents), digits, spaces, `.`, `'` (or the curly `’` a phone's keyboard types) and `-`, with at least one letter or digit, no more than three accents (combining marks) in a row, and no line break. Spaces at either end are trimmed, and the name is kept in Unicode's composed form (NFC), so the answer may differ from what was sent. The 40 counts Unicode code points after trimming and NFC, as a group's name does (below). The rule is narrow on purpose: a display name is shown to a model beside other members' words. `200 { "displayName": "Sam" }` with the name as kept, or `400 invalid_request`.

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

The owner changes `name`, `targets` (a number, or `null` to go back to the proposed one) or `forfeit`. Any subset, by the rules of `POST /v1/groups`; a field left out is unchanged, and `targets` may name one of the two. `200 { "group": <group> }`. `403 owner_only`. `404 no_group`. `400 invalid_request`.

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
- `409 name_required`. `409 already_in_group`. Both are answered before the code is looked at, in that order.

## Not under `/v1`: the invite link

`GET /j/{code}` is the page the link opens in a browser, for a phone where the link did not open the app. It needs no sign-in, shows the code and one link that opens the app (`fourteen://join/{code}`), and never says whether the code is good. No script, no cookie, and nothing loaded from anywhere else.

The code is shown upper-cased, and only when it has a code's shape; otherwise the page asks the person to type the code they were given in the app, with no link. The server never looks the code up for this page. It is sent with a Content-Security-Policy that allows only its own inline style (by hash), with `Cache-Control: no-store`, `Referrer-Policy: no-referrer` and `X-Frame-Options: DENY`, and is limited per address like the server's other open routes. The link's address is `<INVITE_LINK_BASE_URL>/j/{code}`, a server setting.
