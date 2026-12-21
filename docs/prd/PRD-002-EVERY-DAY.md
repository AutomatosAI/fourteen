# PRD-002: Something to do every day

| Field    | Value                                                                                                                                                                                                                   |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status   | Written 15 December 2026, after the first run on a phone. Gerard: the app "seems light", "let's build all now", and it needs "loads of testing"                                                                         |
| Extends  | [PRD-001](PRD-001-FOURTEEN.md). Its decisions (D1 to D13) and rules (R1 to R11) stand; where this page brings a later wave forward, it says so                                                                          |
| Contract | Each story's routes are below. The build moves them into [docs/api.md](../api.md), which is the page the app and the server are held to                                                                                 |
| Delivery | Part A (seasons, appearance) and part B (the book, challenges, cheers and plans, what you've kept) reach the phone as over-the-air updates. Part C (photos, more from Health) needs one native build and waits for both |

## 1. Why

Two things made the first run feel empty.

1. **Nothing runs before the season.** The app only ever offered 1 to 31 January. Before that date there is no dry question, no check-in, no board and no target, so there is nothing to use and nothing to test.
2. **The coaches only talk.** There is nothing to follow, keep or share.

## 2. What we add

| #   | Story                               | Part |
| --- | ----------------------------------- | ---- |
| 1   | A season that starts any day        | A    |
| 2   | Appearance, and looks you can pick  | A    |
| 3   | Workouts you can follow             | B    |
| 4   | Recipes, and the group's book       | B    |
| 5   | The week's challenge                | B    |
| 6   | Cheers, and who's training tomorrow | B    |
| 7   | Drinks not had, money kept          | B    |
| 8   | Photos                              | C    |
| 9   | More from Health                    | C    |

## 3. Rules that hold for all of it

- Every figure on a board, an event line or a push comes from the server's own records, never from a model (FR-13).
- Nothing new scores. The week score stays out of 14.
- No calories in any coach's words, no calorie target, no count of what a person ate, and no body measure or praise for losing weight anywhere, in any coach's words or any built-in content (R9, as [PRD-005](PRD-005-THE-CATALOGUE.md) section 8 changes it). The app shows a dish's calories a portion, worked out by the server from the food catalogue, and a person can hide them.
- Where another member's `checkIns` switch is off, or one of the two blocked the other, nothing new about them shows (docs/api.md, What the group sees, Block).
- Muted, quiet hours and the 12 pushes a day hold for every new push.
- "Delete all my data" and leaving the group cover every new table in the same change that adds it.
- Anything a coach wrote carries the AI caption and can be reported (FR-14). Anything a person shared can be reported (FR-15).
- No new log line holds what a person typed, a title, or a name.

## 4. Part A

### US-201: A season that starts any day

**Starting a group** (step 2 of 3). The person picks when it starts: **Today** or **Next Monday**, and how long it runs: **2 weeks**, **4 weeks**, **The month** (offered for a start on the 1st) or **8 weeks**. It opens on "Today, 4 weeks". The screen shows the dates it makes. There is no date picker: none is in the build.

**A group may have one season running and one to come.** They never overlap. When one ends, the next takes over on its own first day, with its own boards, crowns, targets and forfeit at nothing.

**The current season** on a group's day D is the one holding D; if none does, the earliest one still to come; if there is none, the last one that ended. Every route that speaks of "the season" means that one. `members`, the chat and the invite are the group's and do not change with it.

**A warm-up: no group waits for a date.** While a season is still to come and none is running, a warm-up runs by itself, from today to the day before that season (at most 92 days, then another), the targets proposed and no forfeit. Nothing in the app is off until a date, and nobody presses anything. It gives way when the owner moves the season to come, keeping what was done in it. Everyone starts at nothing when the season begins, and the chat says so. (Changed 16 December 2026: the first version had the owner press "Start a warm-up now", and everything was off until they did.)

**The next season.** While a season runs with none to come, or once it has ended, the owner can add the next one in Group settings, with the same choices. While a season has not started, the owner can change its dates.

- [ ] A group can be started today, and its dry question, check-ins, week and boards work the same day
- [ ] A group whose season starts later runs from the day it is made: a warm-up to the day before the season, which then starts at nothing, with no one doing anything
- [ ] The scores, crown, boards, round-up, 18:00 push and Me's month read the current season only
- [ ] A day's answer or check-in is taken only for a day of the current season (the last day of a season answered the morning after still counts while no other season has begun; once one has, that day is closed)
- [ ] Only the owner can add, change or start one

**Contract**

- `GET /v1/groups/current`: `season` gains `"id"` and `"state": "before" | "running" | "ended"`; the group gains `"nextSeason": { "id", "startsOn", "endsOn", "targets", "forfeit" } | null` (the one to come while another is running, with its own targets and forfeit).
- `POST /v1/groups/current/seasons` `{ "startsOn", "endsOn", "targets": { "sessions": null, "dryDays": null }, "forfeit": null }` → `201 { "group" }`. `200 { "group" }` for the same dates sent again by the owner who added them (nothing written). `403 owner_only`. `409 season_date_passed` for a first day before today on the group's clock. `409 season_overlaps`. `409 season_waiting` when one is already to come and the new one would not come before it.
- `PUT /v1/groups/current/seasons/{id}/dates` `{ "startsOn", "endsOn" }` → `200 { "group" }`, only for a season that has not started: `409 season_started`. The same refusals as above. `404 season_not_found`.
- `PATCH /v1/groups/current`'s `targets` and `forfeit` change the current season, or the one its optional `"seasonId"` names (`404 season_not_found`; `409 season_ended` for one ended and no longer current). Group settings shows the next season's targets and forfeit to everyone, "From 1 January", and the owner edits them.
- `GET /v1/invites/{code}` gains `"nextSeason": { "startsOn", "endsOn", "forfeit" } | null`; Join shows it.
- Event line `season` `{ "startsOn", "endsOn" }`, written when a season's first day begins (a job, once a season), and at once for one that starts today. Written for the season a group is started with only when a warm-up ran before it, and never for a warm-up.

### US-202: Appearance

Settings gains **Appearance**: System, Light, Dark. It is kept on this phone through a sign-out and is never sent. Settings opens from Me's bar as well as from its last row.

- [ ] The choice repaints the app at once and survives a restart

### US-203: Looks you can pick

The first look is black, white and one orange, and orange is only on training. The dark look read as plain black and white. Three coloured looks were drawn beside it and all three are kept, so the person chooses. Settings > Appearance gains four looks under System / Light / Dark, each with light and dark: **Night match** (navy; the default, also for a phone with nothing stored or a value it does not know), **Racing green**, **Late licence** (plum) and **Classic** (the first look, unchanged). Each coloured look gives a colour with a meaning to each thing the app counts. Every screen reads roles, so this is a change of tokens, plus the few places that must name the right role (`src/styles/tokens/fourteen-roles.ts`).

- [x] Dry days have their own colour, sessions keep orange, the crown its own, each coach its own, and people's initials are told apart by colour (six fills)
- [x] In dark, the page, a card and a raised card are told apart without reading a border (1.2 to 1 or more in each coloured look, held by a test; Classic is the design's own)
- [x] Every text pair is 4.5 to 1 or better and every graphic pair 3 to 1 or better, in every look and both schemes, held by the contrast tests (`src/styles/__tests__/contrast.test.ts`, `role-contrast.test.ts`); the colours moved from the drawing to get there are listed in each look's file
- [x] Nothing is said by colour alone: each mark keeps its shape or its word
- [x] The look is picked from four small drawings, each painted in that look, with a ring and a tick on the one picked; a radio group to VoiceOver
- [x] The look applies at once, is kept on the phone beside the theme choice, stays through a sign-out and is never sent
- [x] The first frame after the launch screen, the status bar and the navigators' grounds are the chosen look
- [ ] Checked on a phone, every look in light and dark, at the largest text size

## 5. Part B

### US-204: Workouts you can follow

Coaches gains **Workouts**: the person's own, the group's, and eight that come with the app (since [PRD-007](PRD-007-THE-RECIPES-AND-WORKOUTS-LIBRARY.md) in the library on the server, with Trainer's).

- **Ask Trainer.** The person picks minutes, kit and focus, and may add a line ("sore left knee"). Trainer writes the session; the person reads it, then starts it, saves it or asks again.
- **From a chat.** A reply of Trainer's has "Make it a workout", and one of Chef's "Make it a recipe": the coach lays its own words out the same way.
- **Follow it.** One move at a time, big: its name, reps or a countdown, the note, what's next. Tick to go on; the rest counts down by itself and can be skipped. The clock is worked out from times, not ticks, so a locked phone or a closed app loses nothing: it is kept on the phone and carried on. The screen says plainly "Stop if anything hurts."
- **What you lifted.** A move in the main part can take the kilos used. They are kept on this phone only and shown next time ("Last time: 20 kg").
- **Finish** offers the check-in: the type, and the minutes it really took. Under 20 minutes it says it does not count for the week, and why.

- [ ] Trainer's session arrives as a workout the app can run, or the app says it could not and offers again; a half-made one is never shown
- [ ] Closing the app in the middle and opening it again carries on at the same move
- [ ] The kilos are in no request (a test on the request bodies proves it)

### US-205: Recipes, and the group's book

Coaches gains **Recipes**, the same way: ask Chef with minutes, how many it serves, what is in the fridge and what to avoid; six come with the app (since PRD-007 in the library, with Chef's). A recipe shows what it needs (tick as you go) and the steps. Every recipe says "Check labels if anyone has an allergy."

**The group's book** is what its members shared: "Add to the group's book" on one's own workout or recipe. The group sees the title, who added it and a line in the chat. Anyone can open it, start it and save a copy. The one who added it, and the owner, can take it out.

- [ ] A shared item leaves the book when its owner leaves the group or deletes everything; copies others saved stay, with no name on them
- [ ] A shared item can be reported

**Contract (204 and 205)**

Shapes, held by one schema on each side:

```json
{
  "kind": "workout",
  "title": "Twenty minutes, no kit",
  "minutes": 20,
  "kit": ["a mat"],
  "parts": [
    {
      "part": "main",
      "rounds": 3,
      "moves": [
        {
          "name": "Press-ups",
          "reps": 10,
          "seconds": null,
          "rest": 30,
          "note": "Knees down is fine."
        }
      ]
    }
  ]
}
```

`title` 1 to 60; `minutes` 5 to 120; `kit` up to 6 of 1 to 30; `parts` 1 to 3, each `warm_up`, `main` or `cool_down`, at most once, in that order, `main` always there; `rounds` 1 to 10; `moves` 1 to 12; exactly one of `reps` (1 to 100) and `seconds` (5 to 1800); `rest` 0 to 300; `note` null or 1 to 140.

```json
{
  "kind": "recipe",
  "title": "Chicken and chickpea tray bake",
  "minutes": 45,
  "serves": 4,
  "ingredients": [{ "item": "chicken thighs", "amount": "8" }],
  "steps": ["Heat the oven to 200°C."],
  "note": null
}
```

`minutes` 5 to 240; `serves` 1 to 12; `ingredients` 1 to 25, `item` 1 to 60, `amount` null or 1 to 30; `steps` 1 to 12 of 1 to 280; `note` null or 1 to 200. Every text here follows the one-line rule the forfeit has.

- `POST /v1/workouts/drafts` `{ "minutes": 15|20|30|45|60, "kit": "none"|"band"|"dumbbells"|"gym", "focus": "full_body"|"legs"|"upper_body"|"core"|"cardio"|"mobility", "note": null }` or `{ "text": "…" }` (1 to 4,000) → `200 { "draft": <workout> }`.
- `POST /v1/recipes/drafts` `{ "minutes": 15|30|45|60, "serves": 1..12, "have": null, "avoid": null }` (each up to 300) or `{ "text" }` → `200 { "draft": <recipe> }`.
  - A draft is a coach turn: it takes the one-at-a-time place and counts towards the turns a day. The server asks the coach's agent in a conversation of its own (never the person's thread, whose id it leaves alone), says the shape in fixed words, gives the person's text as quoted data, reads the answer with the schema, and asks once more when it does not fit. `502 draft_failed` after that. `409`, `429`, `502`, `503` as a private turn's. Nothing is kept.
- `GET /v1/book` → `{ "mine": [item], "group": [item] }`, newest first. An item: `{ "id", "content": <workout or recipe>, "by": "trainer" | "chef" | "app" | null, "shared": true, "addedBy": member | null, "createdAt" }`. `group` is `[]` with no group.
- `POST /v1/book` `{ "content", "by" }` → `201 { "item" }`. At most 100 a person: `409 book_full`.
- `DELETE /v1/book/{id}` → `204`. `PUT` and `DELETE /v1/book/{id}/share` → `204`; `404 no_group`; the owner of the group may `DELETE …/share` on anyone's.
- `POST /v1/book/{id}/copy` → `201 { "item" }`, for one in the group's book. `by` stays, `addedBy` is not kept.
- `POST /v1/reports` takes `{ "target": { "type": "book", "id" } }`.
- Event line `book` `{ "member", "kind", "title", "itemId" }`, taken back when it is unshared.

### US-206: The week's challenge

Each Monday at 08:00 on the group's clock the group gets one challenge for the week, for bragging rights. The server picks it from a fixed list, never the same one twice running, and works out who has done it from check-ins alone:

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

Every week of the season has one, and a short week gets one there is time for; the first week's is set when the season starts. The owner can swap it for the next on the list once a week, until someone has done it. Dry days are never a challenge: a slip is nobody's business.

Today shows it with the person's own progress and who has done it. Me counts the ones done this season. The chat gets a line when it is set and one for each person who does it.

- [ ] Taking back a check-in takes back a challenge it won
- [ ] A person who does not share check-ins sees their own progress, and nobody else sees them

**Contract**: `GET /v1/today` gains `"challenge": null | { "kind", "endsOn", "you": { "done", "target", "met" } | null, "doneBy": [member], "group": { "done", "target", "met" } | null, "canSwap": false }` and `"challengesDone": 0`. `POST /v1/groups/current/challenge/swap` → `200` with Today's answer; `403 owner_only`; `409 challenge_settled`. Event lines `challenge_set` `{ "kind" }` and `challenge_done` `{ "member" | null, "kind" }`. Push `challenge_set`: "This week's challenge is up."

### US-207: Cheers, and who's training tomorrow

**Cheers.** One tap on a line about a friend (`check_in`, `challenge_done`, `plan`, `book`) cheers them on; another takes it back. The line shows how many and who.

**Who's training?** Today asks "Training tomorrow?" from noon, and "Training today?" in the morning until the person has checked in: "I'm in", with morning, midday or evening and, if they like, what. The group sees who is in, with "Me too" beside a friend's. It works before and between seasons. Changing your mind says nothing to anyone.

**Contract**

- `PUT` and `DELETE /v1/groups/current/chat/events/{id}/cheer` → `204`. `404 not_found` for a line the caller cannot see or that takes no cheers; `400 invalid_request` for one's own. An event line that takes cheers carries `"cheers": { "count", "you", "by": [member] }`; a changed one comes again in the next poll.
- `PUT /v1/plans/{date}` `{ "part": "morning" | "midday" | "evening", "type": null }` (`type` a check-in type) and `DELETE /v1/plans/{date}` → `204`, for today and tomorrow on the group's clock: `409 day_closed`. `GET /v1/today` gains `"plans": { "today": [plan], "tomorrow": [plan] }`, a plan `{ "member", "part", "type" }`.
- Event line `plan` `{ "member", "date", "part", "type" }`, one a person a day, changed in place and taken back with it.
- Pushes: `cheer` "{Name} cheered you on.", at most one in any 60 minutes; `plan` "{Name} is training tomorrow. Are you in?", for the first plan of a day in the group only.
- Plans older than 7 days are deleted.

### US-208: Drinks not had, money kept

For a person doing dry days. They say what a usual week was (drinks a week, 1 to 100) and what one costs. Me then shows, for the season's dry days: "About 12 drinks not had. About €54 kept." It is "about" because it is worked out from a usual week. Both answers stay on the phone, in the encrypted store, and are never sent. A slip takes nothing away: it only adds no day. Off until they answer; one tap clears it.

- [ ] Neither answer is in any request (a test on the request bodies proves it)

## 6. Part C

### US-209: Photos

A photo on a check-in, photos in the group chat, and a food photo Chef can talk about. Taken with the camera or picked from the library with the system's own picker, so the app never asks for the whole library.

- The phone makes each picture small (1,600 pixels on its long side, JPEG) and drops everything else in the file, its place above all, before it is sent.
- The server keeps it in private storage, never at a public address: a member of the group reads it through the server, signed in. It goes when its message or check-in goes, when its person leaves or deletes everything, and after 90 days.
- A photo can be reported, and a blocked person's is not shown.
- A food photo to Chef goes to Automatos with that one turn. The consent wording, the privacy policy and the App Store answers say so before the build ships.
- Pictures in the group's room need a change in Automatos (PRD-001 C5). Until it is live, a photo in the chat is the server's own line and no coach sees it.

### US-210: More from Health

Read on the phone and shown only to the person: steps today and their week, how far a session went, hours asleep, and resting heart rate. **Since you stopped** sets the last seven days' sleep and resting heart rate beside the two weeks before the season began, in plain words with no verdict ("Resting heart rate: 61, was 64"). None of it leaves the phone, and no coach is told. Each kind is asked for on its own, when it is first wanted.

## 7. What this page decides for itself

Each is my call until Gerard says otherwise.

1. Challenges, cheers and plans never score, so the week stays out of 14 and the name stays true.
2. Dry days are never a challenge.
3. A warm-up carries no forfeit.
4. Lifted kilos, drinks and money stay on the phone.
5. No calories in any coach's words, no calorie target and no count of what a person ate. Changed by [PRD-005](PRD-005-THE-CATALOGUE.md) section 8: the app shows a dish's calories a portion, worked out by the server, and a person can hide them.
6. One season running and one to come, no more.
