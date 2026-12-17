# PRD-004: The week ahead

| Field    | Value                                                                                                                                                                                                                                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Status   | Written on Gerard's picks: four main features and four that ride along. Built on `feat/week-ahead` (17 Dec 2026), but for the pictures of the moves (US-414), whose list is empty until section 16's first line is settled. The privacy manifest (section 10) followed on its own, for the next native build |
| Extends  | [PRD-001](PRD-001-FOURTEEN.md), [PRD-002](PRD-002-EVERY-DAY.md) and [PRD-003](PRD-003-THE-FULL-APP.md). Their decisions and rules stand. Where this page changes one, section 9 says so                                                                                                                      |
| Contract | Each story's routes are below. The build moves them into [docs/api.md](../api.md), which is the page the app and the server are held to                                                                                                                                                                      |
| Delivery | One branch, one pull request, one merge. The server deploys on the merge; the app's part reaches phones **over the air**. The one native change (section 10) is two lines of the privacy manifest, which ride the next build. No new native module                                                           |
| Needs    | No change in Automatos (section 8). Two persona changes. Section 17 lists what Gerard still has to choose                                                                                                                                                                                                    |

## 1. What this adds

| #   | Story                                | Part | Ships                       |
| --- | ------------------------------------ | ---- | --------------------------- |
| 1   | Your week, proposed                  | A    | Over the air                |
| 2   | Who's in together                    | A    | Over the air                |
| 3   | Big nights                           | A    | Over the air                |
| 4   | Chef's dinners and one shopping list | A    | Over the air                |
| 5   | Reminders on the day                 | A    | Over the air                |
| 6   | Plan, then review                    | A    | Server only                 |
| 7   | Your week, wrapped                   | B    | Over the air                |
| 8   | Leagues: made and joined             | B    | Over the air                |
| 9   | A team's week, and the league table  | B    | Over the air                |
| 10  | Money to a group goal                | B    | Over the air, plus manifest |
| 11  | Programmes from Trainer              | C    | Over the air                |
| 12  | Stepping up, and the kilos           | C    | Over the air                |
| 13  | "Tom is training now"                | C    | Over the air                |
| 14  | Pictures of the moves                | C    | Over the air                |
| 15  | What can I cook from this?           | D    | Over the air                |
| 16  | Before `COACH_PHOTOS` goes on        | D    | Nothing to ship: a check    |
| 17  | Usage counts, on the server only     | E    | Server only, plus manifest  |
| 18  | The owner's report                   | E    | Server only                 |

"Over the air" means JavaScript only, through `expo-updates`, as PRD-002's parts A and B went. Everything the app draws here uses what is already in the build: `react-native-svg` for the charts and the cards (`src/charts/`), `react-native-view-shot` and `expo-sharing` for a picture (`src/group/share-picture.ts`), `expo-notifications` for a local reminder (`src/reminders/native.ts`), and `expo-image-picker` for a photo (`src/photos/picker.ts`).

## 2. Rules that hold for all of it

PRD-002 section 3 and PRD-003 section 2 hold for every story here. And:

- **Nothing waits for a date.** Every feature works on the day it ships, for any group, in a season, a warm-up or between seasons. Sunday is when the app suggests a plan and a wrapped card, never the only day they work.
- **The server writes every number; a model writes words** (R6, FR-13). Where a coach drafts something with numbers in it (a recipe's amounts, a programme's reps), it is a draft the person reads before keeping, as PRD-002's drafts are.
- **AI work is an Automatos agent turn, never app code.** The drafts below go through the path the book's drafts use today (`server/src/routes/drafts.ts`, `server/src/drafts/`): the coach's agent, a conversation of its own, the shape in fixed words, the person's words as quoted data, the answer read by a zod schema, one more ask when it does not fit, `502 draft_failed` after that. The app screens every new kind of coach content with the safety gate before it is shown (`docs/safety.md`, `checkBeforeShow`), as `src/book/schemas.ts` does for the book.
- **Kilos never leave the phone.** Nor do the kilos lifted, the drinks a week or what one costs.
- **Every new group-facing number** follows What the group sees and Step back (`docs/api.md`): a person who keeps check-ins private, or has stepped back, is in none of it, and nothing says why.
- **Every switch that sends something new is off until the person turns it on**, shows what will go first, and has its line in the privacy policy (`server/src/legal/words.ts`) and the store forms (section 9).
- **Every personal number on a new screen carries its "Only you" or "The group sees this" label**, from the table in `docs/api.md`, extended in section 9.
- **No calories, no body measure, no body talk, no medical advice**, in any coach's words, any built-in content or anything from outside (the exercise steps in US-414 included).
- **Leaving a group and "Delete all my data" cover every new table** in the change that adds it.

## 3. Part A: the week

The week becomes plan, then review: on Sunday the app suggests the week ahead, and the Sunday round-up looks back on the week just gone and names who is in together for the next one.

### US-401: Your week, proposed

Today gains a card, **Your week**. From Sunday morning (08:00 on the group's clock) it offers next week; on any other day it offers the rest of this one. "Plan my week" opens a screen with the week's days, the person's sessions set out on them, and **Use this plan** · **Change it**.

**Who makes the proposal.** The server, from rules, not a model: picking days from a target and a calendar is sums, as the scores are (R7). It sets out as many sessions as the person's `sessionsAWeek` (`PUT /v1/me/targets`), on the days left in the week:

1. First the weekdays they trained on most in their last four weeks (their own check-ins in this group, `check_ins`), at the part of the day they usually start.
2. Then days where others in the group are already in, so people train together.
3. Never two days running when the week has room, and never the morning after a big night (US-403).

Each day can be moved, dropped or given a type; days can be added up to seven. The screen says "Suggested from your target and the days you usually train." It carries no AI caption, because no model wrote it.

**Accepting.** **Use this plan** keeps the days. A day that is today or tomorrow on the group's clock becomes a plan at once, through the plans code that exists (`server/src/plans/store.ts`, `putEvery`). A later day waits in the week plan and becomes a plan at 12:00 the day before, which is when Today starts asking "Training tomorrow?" (`src/plans/ask.ts`, `NOON_HOUR`). So the group's timeline gets each plan line the day before, as now, and the `plan` push fires as it does now: never a week of lines at once. A `week_planned` line says "Sam has planned their week" (no count: the person's target is "Only you"). It takes cheers.

**One plan for every group.** Like a plan today (PRD-003 US-301), the week plan is the person's and goes to each of their groups that takes it.

- [ ] A person with a target of 3, who trained on Monday, Wednesday and Saturday for four weeks, is offered those three days
- [ ] A week accepted on Sunday writes Monday's plan line at once (Monday is tomorrow), Tuesday's at Monday noon, and so on; the push rules for `plan` are unchanged (`server/src/push/rules.ts`)
- [ ] Changing or dropping a day before it became a plan says nothing to anyone; after, it takes the plan back as `DELETE /v1/plans/{date}` does
- [ ] With `checkIns` off or stepped back, the person's week plan is on nobody else's screen, as plans are now
- [ ] The proposal works on the day a group is started, in a warm-up and between seasons
- [ ] Leaving a group and delete all remove the week plan

**Contract**

- `POST /v1/week-plan/proposal?group=` `{ "week": "YYYY-MM-DD", "avoid": ["YYYY-MM-DD"] }` → `200 { "week", "days": [{ "date", "part", "type" }] }`. `week` is the Monday of this week or next on the group's clock, else `400 invalid_request`. `avoid` (up to 14 dates, each in that week or the evening before it, so a big Sunday night can keep Monday morning free) is the phone's own big nights (US-403), used for this answer and kept nowhere. A `POST` because it carries `avoid` in a body, not a path a log could hold.
- `PUT /v1/week-plan?group=` `{ "week", "days": [{ "date", "part", "type" }] }` (0 to 7 days, each in that week and not before today) → `200 { "week", "days" }`. Written to every group of the person's that takes it, in one transaction, as plans are. `409 day_closed` for a day before today.
- `GET /v1/week-plan?group=&week=YYYY-MM-DD` → `{ "week", "days", "together": [...] }` (US-402).
- `DELETE /v1/week-plan/days/{date}?group=` → `204`.
- Event line `week_planned` `{ "member", "week" }`, one a member a week, taken back with the week plan.

**Data.** `week_plans`: membership, date, part, type. A job turns each row for tomorrow into a plan at 12:00 on the group's clock and deletes it; rows for days gone by are deleted.

### US-402: Who's in together

The week screen has a second half, **The group's week**: each day, who is in and when ("Tue: Sam, Bob, evening"), from the plans and week plans of members who share check-ins. A day with two or more people in gets a mark, and tapping it offers "Me too" for that day, as Today's plan card does for tomorrow (`src/plans/TrainingCard.tsx`, `offersMeToo`).

- [ ] A person who keeps check-ins private, has stepped back, or is blocked either way, is not on another member's group week
- [ ] The group's week is the same for every member apart from their own row

**Contract.** `GET /v1/week-plan`'s `together`: `[{ "date", "members": [{ "member", "part", "type" }] }]`, by the plans visibility rules in `docs/api.md`, Plans.

### US-403: Big nights

A person can mark a night that will be hard: **Night out**, **Work do**, **Wedding**, **Stag or hen**, **Match day**, **Birthday** or **Something else**, from the week screen or the pint button's sheet. A fixed list, so no typed words go anywhere.

- **Just me** (the default): kept on the phone only, in the encrypted store, and never sent. The proposal is asked to avoid the morning after (US-401, `avoid`).
- **Tell the group**: one group, named on the button, as the pint button's "Tell the group" is (PRD-003 US-301). The group gets a `big_night` line ("Sam has a night out on Saturday. Back them."), which takes cheers, so the group can rally. At 16:00 on the day, on the group's clock, the group is pushed once: "Sam's big night is tonight. Back them."
- **On the day**, Today puts the pint button first, with fixed words: "Big night tonight. Have a plan for what you'll order instead." and "Ask Chef for a good alcohol-free drink", which opens Chef's thread. The next morning the person is asked privately how it went, as after a pint press (`src/pint/FollowUpCard.tsx`). The dry question is unchanged and the answer stays honest: a slip is still nobody's business.

Like a pint line, a big night told to the group is the person's choice each time, so it shows when they have stepped back too.

- [ ] A big night kept as "Just me" is in no request (a test on the request bodies)
- [ ] The push goes once, never in quiet hours, never to someone the person blocked, and counts towards the 12 a day
- [ ] A told big night goes two days after its date, and with leaving or delete all
- [ ] Nothing about a big night reaches a coach or the round-up unless it was told to that group (US-406)

**Contract.** `PUT /v1/big-nights/{date}?group=` `{ "kind": "night_out" | "work_do" | "wedding" | "stag_or_hen" | "match" | "birthday" | "other" }` (today to 13 days ahead on the group's clock, one a person a date) → `204`, telling that group. `403 more_consent_required` without the wording `2027-05` (section 9). `DELETE /v1/big-nights/{date}?group=` → `204`, taking the line back. `GET /v1/today` gains `"bigNight": { "kind" } | null` for the person's own told night today. Event line `big_night` `{ "member", "date", "kind" }`. Push `big_night`, not one of the race's kinds, so it reaches a member who stepped back, as `pint` does. **Data.** `big_nights`: membership, date, kind, line.

### US-404: Chef's dinners and one shopping list

The week screen offers **Plan my dinners**: how many nights (3 to 7), how many it serves, the minutes, what is in already and what to avoid, and "Use leftovers" (on). Chef drafts the dinners for the chosen nights and one shopping list, grouped by aisle. The person reads it, then keeps it or asks again.

- Each dinner is a recipe in the book's shape (`src/book/content.ts`), so it opens, saves to the book and shares to a group's book as any recipe does. A dinner made from another's leftovers says so: "Uses Monday's chicken".
- The shopping list is one list for the week, ticked on the phone. The ticks are never sent.
- The dinners show on the week screen against their days ("Tue: Chicken and chickpea tray bake").
- Every recipe still says "Check labels if anyone has an allergy." No calories, no portion talk, no "light" or "lean" about a body.

**This is an agent turn.** The server asks Chef's agent through the draft path (section 2) with a new shape, and the person's "in already" and "avoid" go in as quoted data. Days are named as `mon` to `sun`, so the model writes no dates; the server maps them onto the week. External data Chef might want (recipe or food search) would be an agent tool on the Automatos side: today Chef has none (`docs/persona/README.md`: "Give the agent no tools"), and section 17 asks Gerard about tools.

- [ ] A draft that does not fit the shape is asked for once more, then `502 draft_failed`; a half-made one is never shown
- [ ] A dinner whose `leftoversFrom` names a later night, or a night named twice, does not fit
- [ ] The whole draft passes `checkBeforeShow` before it is drawn, or one line says it was held back
- [ ] The dinners never reach a group unless the person shares a recipe from them

**Contract**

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

`nights` 1 to 7, each day at most once, in week order; `recipe` the book's recipe shape and limits; `leftoversFrom` null or an earlier night's day. `aisle` one of `veg_and_fruit`, `meat_and_fish`, `dairy_and_eggs`, `bakery`, `tins_and_jars`, `dry_goods`, `frozen`, `herbs_and_spices`, `other`, each at most once; 1 to 60 items in all, `item` 1 to 60, `amount` null or 1 to 30. At most 49,152 bytes as stored. The same word rules as the book (`server/src/book/content.ts`).

- `POST /v1/dinners/drafts` `{ "week", "nights": 3..7, "serves": 1..12, "minutes": 15|30|45|60, "have": null, "avoid": null, "leftovers": true }` → `200 { "draft", "replyId" }`. A draft by every rule of `POST /v1/recipes/drafts`: one at a time, counts once towards the turns a day, the receipt, the 4 minutes.
- `PUT /v1/dinners/{week}` `{ "content", "by" }` → `200`, one a person a week, `by` checked against the receipt as the book does. `GET /v1/dinners/{week}` → `{ "content", "by" }` or `404 not_found`. `DELETE` → `204`.

**Data.** `dinner_weeks`: person, week, content, `by`. Deleted 14 days after the week, and on delete all. They are the person's, not a group's, so leaving a group leaves them.

### US-405: Reminders on the day

With a week accepted, the phone schedules a local notification for each planned day: "Training this evening." It names nobody: a reminder is set days ahead, and a friend may stop sharing check-ins before it fires. Who is in shows when the person opens the app (US-402). Morning at 07:30, midday at 11:30, evening at 17:30, on the phone's clock, moved out of the person's quiet hours (`GET /v1/me/notifications`). A day with a check-in already loses its reminder at the next read of Today.

Settings gains **Remind me on the day**, on by default because it sends nothing: "A notification on this phone. Nothing is sent to anyone." (the dry question's words, `src/reminders/strings.ts`).

- [ ] Changing or dropping a day moves or cancels its reminder; sign out, leaving and delete all cancel them all
- [ ] It uses the one notification permission the app already asks for, and never asks again

### US-406: Plan, then review

The Sunday round-up (`server/src/chat/round-up.ts`) already ends with a line about the week ahead. Auto's facts gain, in fixed words with no figure:

- who is in together next week, by day name: "Sam and Bob are in on Tuesday";
- the big nights told to this group: "Sam has a night out on Saturday";
- that the group is in a league, and where it stands in words (US-409): "The group leads the league", "The group is behind Lisbon Runners".

Each comes from the server (`server/src/chat/facts.ts`, `FACT_WORDS`) as names in quoted data, the way the table's facts do now. A week plan accepted after 19:00 misses that round-up, which is not sent again. Its days still reach the group as plan lines the day before each one.

- [ ] No fact holds a number, a date or a person who does not share check-ins
- [ ] A big night told to another of the person's groups is not in this group's facts

## 4. Part B: out of the app, and across groups

### US-407: Your week, wrapped

From the round-up on Sunday, Today offers **Your week, wrapped**: a picture of the person's week, drawn on the phone and shared through the system share sheet, so it goes to WhatsApp, Instagram or anywhere the phone offers. On any other day, Me offers "Share your week so far". It follows the invite card exactly (`src/group/InvitePicture.tsx`, `src/group/share-picture.ts`): a view captured to a PNG with `react-native-view-shot`, handed to `expo-sharing`, the file released when the sheet closes.

**What is on it: only what the group already sees, under the person's switches now** (the table in `docs/api.md`, What the group sees):

| On the card                                                   | Only while                                                 |
| ------------------------------------------------------------- | ---------------------------------------------------------- |
| The week score as lit dots on the dot board, "10 of 14"       | both `checkIns` and `dryDays` are on                       |
| Sessions this week, a dot for each day trained                | `checkIns` is on                                           |
| Dry days this week, as a count                                | `dryDays` is on                                            |
| The crown, if they hold it                                    | they are on the score board                                |
| Their own line in the season race (`src/boards/RaceCard.tsx`) | they are on the score board                                |
| The group's name                                              | the person leaves "Show the group's name" on (the default) |

Never on it: another member's name, line or figure; which day was dry (each day's answer is "Only you"); the streak; a weight, percent, sleep, heart rate, steps or money; a message. With nothing to show (both switches off, or stepped back) the sheet says so and opens What the group sees.

Two sizes: square, and tall for a story. "Fourteen" and "Powered by Automatos AI" in the corner. It sends nothing to the server: drawn from what the phone holds from `GET /v1/today` and `GET /v1/boards`.

- [ ] A test lists every field the card may hold and fails on a new one, as the widget's note test does (`src/widgets/note.ts`)
- [ ] With each switch off, its figure is not drawn (one test per row of the table above)
- [ ] Cancelling the share sheet is not a failure, and the file is released either way

### US-408: Leagues: made and joined

Groups compete as teams over a few weeks: the office against the office next door, one family against another.

**Making one.** A group's owner, in Group settings: **Start a league**, with its name, its length (**4**, **6** or **8 weeks**) and when it starts (**This week** or **Next Monday**; "This week" by default, so nothing waits). The answer is a six-character league code, shown to that owner only, with "Copy code" and Share (text only, no picture).

**Joining.** Another group's owner, in their Group settings: **Join a league**, types the code. Owners talk to owners; a member never sees a code. Joining is open until the league's first week is final. A group is in one league at a time; a league holds 2 to 8 teams. The owner who made it can remove a team; any team's owner can take their group out.

**Telling the members.** Every team's timeline gets a `league` line when a team joins ("Lisbon Runners joined the Office Cup"). Each member sees a card, once: "Your group is in the Office Cup. Your week score counts in the team's average, which the other groups see. They never see your name or your figures." **Count me in** · **Not me**. Off until they choose: the switch sits in What the group sees for that group, as **Count me in the league**.

**What another group sees of yours:** your group's name, its team score each week, its total, its rank and its crowns. Never a member's name, how many are counted, a member's figure, your chat, your challenge or your forfeit. Your group's id is never sent to them: a team has its own id in the league.

A group's name now reaches people outside it, so a team's name can be reported (Apple's rule 1.2), and the owner who made the league can remove a team.

- [ ] Nothing a member of another team can read names a person in your group, or counts them
- [ ] A team's id in the league is not the group's id (a test on every league answer)
- [ ] A wrong code counts towards the wrong-code limit invites have (`server/src/invites/`)
- [ ] A person in two groups in the same league counts in each team, and nothing says so (PRD-003 US-301: one check-in counts in every group)

**Contract**

- `POST /v1/leagues?group=` `{ "name", "weeks": 4|6|8, "starts": "this_week" | "next_week" }` → `201 { "league" }`. `name` by a group name's rule. `403 owner_only`. `409 in_league`.
- `POST /v1/leagues/join?group=` `{ "code" }` → `200 { "league" }`. `403 owner_only`; `404 league_not_found` (also for a code past its 7 days); `409 in_league`; `409 league_full`; `409 league_started`; `429 limit_reached` for wrong codes.
- `GET /v1/leagues/current?group=` → `{ "league": { "id", "name", "weeks", "firstWeek", "state": "before" | "running" | "ended", "code": "…" | null, "teams": [team], "crowns": [{ "week", "teams": [teamId] }] } | null }`. `code` only for the owner of the group that made it. A team: `{ "teamId", "name", "you", "total", "rank", "crowns", "weeks": [{ "week", "score": 9.6 | null }] }`.
- `POST /v1/leagues/current/leave?group=` (owner) → `204`. `DELETE /v1/leagues/current/teams/{teamId}?group=` (the maker's owner) → `204`.
- `PUT /v1/me/league-count?group=` `{ "on": true }` → `204`. `403 more_consent_required`. `GET /v1/me/sharing` gains `"league": false`; a `PUT /v1/me/sharing` that carries it is `400 invalid_request`, as `weight` is.
- `POST /v1/reports` takes `{ "target": { "type": "team", "id": "<teamId>" } }`.
- Event lines `league` `{ "league", "team" }` and `league_crown` `{ "week", "teams": ["name"] }`.

**Data.** `leagues` (name, made by which group, first Monday, weeks, code and its expiry); `league_teams` (league, group, team id, joined, left); `league_counts` (membership, on). Scores are not stored: they are worked out from the stored days, as the boards are.

### US-409: A team's week, and the league table

**A team's week score** is the average of its counted members' week scores, each put on the same scale first, so a group of 4 and a group of 20 meet fairly:

- A member counts when they said **Count me in**, are on their group's score board (both sharing switches on, not stepped back) and have days in that week.
- Each counted member's score is scaled to 14: score ÷ `outOf` × 14. So a person who joined on Thursday is not behind for it.
- The team's score is the mean of those, to one decimal. With fewer than two counted, the team has no score that week (shown as "–", and it adds 0 to the total). Section 17, decision 1.
- Weeks are Monday to Sunday on each group's own clock and named by their Monday. A calendar week that two of a group's seasons share uses the season week holding its Sunday (`server/src/scoring/weeks.ts`).
- The scores are the boards' own, from the scoring module (`server/src/scoring/`). Nothing new scores, and a person's own week score does not change.

**The league table** ranks teams by their total of team week scores, ties sharing a rank, as the boards rank. A league week is final when every team's week is final (Monday noon on the last clock). Then **the league crown** goes to the top team score of that week, a tie sharing it, with a `league_crown` line in each team's timeline and one push to the crowned teams' members: "{Group} took the league crown this week." The winner at the end is the top total. Boards gains a **League** board while the group is in one, with the table and a line chart of each team's weeks (`src/charts/LineChart.tsx`).

- [ ] A member who stops counting, steps back or turns a switch off leaves the average at once, past weeks included, as the boards work; nothing says so
- [ ] With two counted members at 7 of 14 and 14 of 14, the team scores 10.5
- [ ] A team's figures in any answer are the same for a member of any team
- [ ] `league_crown` is one of the race's pushes (`RACE_KINDS`), so it does not reach a member who stepped back

### US-410: Money to a group goal

Me already says "About €54 kept" for a person doing dry days, worked out on the phone and never sent (`src/drinks/drinks.ts`). A group can now name a goal, and members can choose to add their figure to it. Tracking only: the app holds, moves and asks for no money.

- **The goal.** The owner, in Group settings: a title ("Porto trip"), its money sign (€, £ or $) and, if they like, a figure to reach. One a season.
- **Adding to it.** A member doing dry days with "drinks not had" set: **Add my money kept** in What the group sees. Off until they turn it on, with the weight percent's pattern (`src/weight-share/ShareSheet.tsx`): the sheet shows what the group will see ("The group sees: Porto trip, €230 kept between 4 of you"), says "Only the total. Nobody sees your figure, your drinks or what one costs", and asks the added lines of wording `2027-05` first if they have not agreed to them.
- **What goes.** The phone sends one figure, whole units of money, when it changes. Never the drinks a week or the cost of one. A person whose money sign differs from the goal's is told so and sends nothing.
- **What the group sees.** The goal, the total and how many add to it, on Group and on Today's group card, labelled "The group sees this in the total". With one person adding, the total is their figure, and the sheet says so before they turn it on.
- A `goal_set` line, and a `goal_reached` line when the total first reaches the figure ("Porto trip: you've kept enough between you"). No amount in either.
- It never scores, never goes to a coach or Automatos, is never pushed, and is on no board. A person who stepped back is not in the total.

- [ ] Neither the drinks a week nor the cost of one is in any request (the existing `drinks-privacy.test.ts` keeps holding)
- [ ] Turning it off deletes the server's figure in the same call; so do leaving, delete all and the next season
- [ ] A figure sent with `start` missing for a share that is off keeps nothing, as `PUT /v1/me/weight-share` does

**Contract**

- `PUT /v1/groups/current/goal?group=` `{ "title", "currency": "€" | "£" | "$", "target": null }` (`title` 1 to 40 by the forfeit's one-line rule; `target` null or a whole number 1 to 100,000) → `200 { "goal" }`. `403 owner_only`. `DELETE` → `204`, its figures with it.
- `GET /v1/groups/current`'s group gains `"goal": { "title", "currency", "target", "total", "adding" } | null`.
- `PUT /v1/me/goal-share?group=` `{ "amount": 54, "currency": "€", "start": true }` (whole number 0 to 100,000) → `200 { "amount" }`. `403 more_consent_required`; `409 no_goal`; `409 currency_differs`; `409 not_sharing`. `DELETE` → `204`. `GET /v1/me/sharing` gains `"goal": false`.
- Event lines `goal_set` `{ "title" }` and `goal_reached` `{ "title" }`.

**Data.** `group_goals` (group, season, title, currency, target); `goal_shares` (membership, season, amount). Gone with the goal, the season's end plus 30 days, leaving and delete all.

## 5. Part C: training

### US-411: Programmes from Trainer

Workouts gains **Programmes**: Trainer writes a plan of 4 to 6 weeks, set out as 1 to 4 sessions the person rotates through, with how each one steps up. The person picks weeks, sessions a week (their target by default), minutes, kit and focus, and may add a line. They read the draft, then keep it or ask again. A kept programme lives on the server like the book, so a new phone has it; at most 5 a person.

Following one, the week screen (US-401) offers its sessions as the week's types, and **Start** opens the existing player (`src/workouts/PlayerScreen.tsx`) on that session at its current step (US-412). Finishing offers the check-in as now (`src/workouts/finish.ts`).

**This is an agent turn**, through the draft path with a new shape. Programmes have their own routes, not the book's, so an older app's book never meets a kind it cannot read (it would drop the item anyway: `bookItemOf` in `src/book/schemas.ts`).

- [ ] A programme draft holds to the shape below, or is asked for once more, then `502 draft_failed`
- [ ] It names no weight to lift and no calories, as a workout may not (`docs/api.md`, Workouts)
- [ ] Each session passes the safety gate before it is shown, and the screen keeps "Stop if anything hurts."

**Contract**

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

`weeks` 4 to 6; `sessions` 1 to 4 workouts in the book's shape; `stepUp.reps` 0 to 3 and `stepUp.seconds` 0 to 30 per step, `extraRoundAt` up to 2 step numbers from 2 to `weeks`; `note` null or 1 to 200. At most 49,152 bytes as stored.

- `POST /v1/programmes/drafts` `{ "weeks": 4|5|6, "sessionsAWeek": 1..5, "minutes", "kit", "focus", "note" }` (the last four as a workout draft's) → `200 { "draft", "replyId" }`, by every rule of a draft.
- `GET /v1/programmes` → `{ "programmes": [{ "id", "content", "by", "createdAt" }] }`. `POST /v1/programmes` `{ "content", "by" }` → `201`, `by` checked by the receipt; `409 programmes_full`. `DELETE /v1/programmes/{id}` → `204`.

**Data.** `programmes`: person, content, `by`. Deleted on delete all; not a group's, so leaving leaves them.

### US-412: Stepping up, and the kilos

**Stepping up is worked out on the phone**, from the programme and the person's own record, kept in the encrypted store. Each session has a step, from 0. A session **hit** is one finished in the player with no move skipped and not ended early. A hit moves that session up one step, at most once a week, up to `weeks − 1`. At step S a move does `reps + S × stepUp.reps` (at most 100), or `seconds + S × stepUp.seconds` (at most 1,800), and each part gains a round at each step in `extraRoundAt` (at most 10). A session not hit stays where it is. A person can step a session back down by hand.

**The kilos.** The kilos lifted stay where they are, on the phone (`src/lifted/lifted.ts`). The store gains one more fact for each move: whether every round was done at the full reps last time. When it was, the move's field says "Last time: 20 kg, every rep. Try 22.5 kg if it felt easy." The step is 2.5 kg from 20 kg up and 1 kg under it, and it is offered, never filled in: the person types what they use. A move with no kilos says nothing.

- [ ] The step for every session, and the suggested kilos, are pure functions with tests
- [ ] No request, query key, cache entry or log line carries the kilos, a step or a hit (the existing `lifted-privacy.test.ts` and `request-bodies.test.ts` keep holding, with the new fields in them)
- [ ] Leaving the last group and delete all empty the store, as they do now (`src/session/leave.ts`)

### US-413: "Tom is training now"

When a person starts the player, their groups can be told, so someone can join in. Two switches:

- **Tell the group when I start a workout**, one for each group, in What the group sees. Off until turned on (unlike `tellOnCheckIn`, which starts on), because this one sends something new.
- **Friends training now**, in Notifications, on by default, as "Friends' check-ins" is (`friendsCheckIns`).

Starting the player with the first switch on sends one call. Each group where it is on gets one push to the others: "Tom is training now. Join in?", opening Today, where the plan card shows "Training now: Tom" for 90 minutes with "I'm in" for today. No timeline line, so the chat stays quiet. At most one a person in 3 hours.

- [ ] Not pushed about a person who keeps check-ins private, has stepped back or is blocked either way; not to a member who stepped back (`training_now` joins `RACE_KINDS`); mute, quiet hours and the 12 a day hold
- [ ] One start in a person's two groups is one push to a friend in both (PRD-003 US-301)

**Contract.** `POST /v1/training-now` (no body, no group: it goes to each group where the switch is on) → `204`. `GET` and `PUT /v1/me/sharing` gain `"tellOnStart": false`; left out of a `PUT`, it stays as it is, so an older app's `PUT` changes nothing. `GET` and `PUT /v1/me/notifications` gain `"friendsTrainingNow": true`, the same. `GET /v1/today` gains `"trainingNow": [member]`. Push `training_now`. **Data.** `members.tell_on_start`, the person's `friends_training_now`, and `training_now` (membership, started at), deleted after 2 hours.

### US-414: Pictures of the moves

The player shows a picture of a move, and its steps, when the app has an open one for it. They come from **wger**, an open exercise database. wger's README gives its exercise data as "Creative Commons (see individual entries)" (https://github.com/wger-project/wger, License), and each picture in its API carries its own licence: `license`, `license_author` and the rest (https://wger.de/api/v2/exerciseimage/). Its licences are CC-BY-SA 3, CC-BY-SA 4, CC-BY 4, CC0 and the ODbL (https://wger.de/api/v2/license/). Its API documentation says public endpoints need no sign-in, and reading is not limited (https://wger.readthedocs.io/en/latest/api/api.html). Section 16 lists what was not read.

**Where the app gets them: from Fourteen's server only** (FR-1). The server fetches each picture and its steps from wger, keeps a copy, and serves it to signed-in people. The phone never calls wger.

**How a move is matched.** By a list in the repository, `server/src/moves/wger-moves.json`: a move's name as Fourteen says it ("Goblet squat"), normalised as the kilos store keys moves (`src/lifted/lifted.ts`), to one wger exercise id. Each row is checked by eye: a wrong picture is worse than none. It started (18 Dec 2026) with ten: four moves of the workouts that come with the app and six common gym moves, the only ones whose picture was clearly open (`server/README.md`, "Who a picture is from"); the rest of those workouts' moves have none until an open picture is found. Trainer's draft words gain the list's names as "prefer these names", so drafts match more often. No guessing by similar names.

**What is used.** The one picture of the exercise that was looked at, named in the list by its wger uuid (never whatever wger makes the main picture later), its 400-pixel copy, and the English steps, as plain text with the markup taken out. A picture marked `is_ai_generated` is not used. Steps that trip the book's word rules (calories, body measure, a weight to lift) are not used.

**The credit, as the licence asks.** Under each picture: "Picture: {author}, {licence}" ("Picture: wger contributors, CC-BY-SA 4" when no author is named), and the same under the steps. A tap opens a sheet with the author, the licence's name and its address as text, and the source address, with nothing opened. The picture is shown whole, never cropped or drawn over, so it is not changed. About > Licences gains wger.

**With none.** A move with no match, or one whose picture has not been fetched, shows as it does today. Nothing waits on wger: a fetch that fails leaves the copy kept, and the server tries again the next week.

**The checked list is a workout's, not the only source.** The list above is still the one place a workout's picture of a move comes from. Since [PRD-006](PRD-006-THE-MOVES-LIBRARY.md), the moves library shows every move of Fourteen's own copy of wger, with pictures chosen by rule rather than looked at by eye (not made by a model, a licence on the list, the copy's own origin), each with its credit; and a workout's move whose name the library has links to its page there.

- [ ] Every picture and every steps text shown has its credit, and a test fails on a credit with no licence
- [ ] The phone makes no call outside Fourteen's server (`check:routes` and the existing outside-link rules)
- [ ] A new name in the list is a pull request, read by eye

**Contract.** `POST /v1/moves/lookup` `{ "names": ["Goblet squat"] }` (1 to 36 names, each 1 to 60) → `{ "moves": [{ "name", "picture": { "id", "width", "height" } | null, "steps": ["…"] | null, "credit": { "picture": { "author", "licence", "licenceUrl" } | null, "steps": { … } | null, "source" } }] }`, a name with no match left out. `GET /v1/moves/pictures/{id}` → the picture, with the same headers as `GET /v1/photos/{id}`. **Settings.** `WGER_BASE_URL` (default wger's own, https only). **Data.** `move_pictures` (wger's ids, the bytes, size, author, licence, source, when fetched) and `move_steps`. Nothing personal: delete all has nothing to remove here.

## 6. Part D: Chef and photos

### US-415: What can I cook from this?

A first-class button for Chef: **What can I cook from this?**, on Recipes and in Chef's thread. The person takes a photo of the fridge or the cupboard (the camera or the system picker, `src/photos/picker.ts`), picks how many it serves, the minutes and what to avoid, and Chef drafts a recipe from what it can see. It is a recipe draft like any other: read, keep or ask again.

It shows only while the server has photos to coaches on (`GET /v1/me` `capabilities.chefPhotos`, from `COACH_PHOTOS`: `server/src/settings.ts`, `server/src/photos/coach-picture.ts`). With it off, the button is not drawn.

The photo goes as a photo to Chef goes now: made small on the phone, its place and time taken out, uploaded (`POST /v1/photos`), then sent with that one draft turn as a picture (`server/src/automatos/calls.ts`, `PrivateTurn.picture`). Automatos keeps no bytes of it; the server keeps it for the person alone for 90 days, as a photo for Chef is kept now.

- [ ] Chef puts no number on the picture: no calories, no portion and no weight (the persona, and the draft's word rules)
- [ ] Only for Chef; with `COACH_PHOTOS` off, a draft that names a photo is `400 invalid_request`

**Contract.** `POST /v1/recipes/drafts` takes a third form, `{ "photoId", "serves": 1..12, "minutes": 15|30|45|60, "avoid": null }`. `403 photos_consent_required`; `404 photo_not_found`; `422 picture_refused`; otherwise as a draft. The photo is used (one photo, one place).

### US-416: Before `COACH_PHOTOS` goes on

The code is built and off. Gerard turns it on in the server's settings when each of these is true, and the list goes in `docs/release/README.md`:

1. **Chef's persona says what to do with a picture** (`docs/persona/chef.md`, outside the shared rules, so the digest stays): talk only about the food; say what is there in words; never a number from a picture (calories, portion, weight); if a person is in the picture, say nothing about them; if it is not food, say so.
2. **The private test prompts include pictures**, and Chef passes them, before the setting goes on (`docs/persona/README.md`, PRD-001 US-002).
3. **The service-provider question for photos is settled**: `docs/release/store-facts.md` owner decision 2, as the photos note in `docs/release/play-data-safety.md` says. Until it is, Play's "Shared: No" for photos holds only with the setting off.
4. **The words already say it.** The privacy policy names a food photo for Chef ("Who handles it for us", `server/src/legal/words.ts`), the consent wording `2027-02` names photos, and the store forms list it (`app-store-privacy.md`, `play-data-safety.md`, `store-facts.md` row 14). Each is read again, unchanged or fixed in the same change.
5. **The model Chef runs on reads pictures**: one real photo on the test phone gets a reply, not `422 picture_refused`.
6. **App Review can see it**: `docs/release/review-access.md` says where the button is, if the setting is on at review.

## 7. Part E: usage counts

The app has no analytics and keeps none (FR-23, `src/release/__tests__/sdk-telemetry.test.ts`). Gerard needs to know whether groups keep going: who opens the app, checks in, answers the dry question and talks to a coach, week by week, and where they drop off. This counts that **on Fourteen's own server, from calls it already gets**. No SDK, no device id, no new call from the app, nothing sent anywhere.

### US-417: Counting, on the server only

**What is marked.** For each current membership and week (the group's own Monday to Sunday), four yes-or-no marks:

| Mark          | Set when                                                                                                    |
| ------------- | ----------------------------------------------------------------------------------------------------------- |
| `opened`      | the person calls `GET /v1/today` (the app calls it on every open), marked in each of their groups           |
| `checkedIn`   | the person sends a check-in by hand or from the player's finish (`source` `manual`; section 17, decision 4) |
| `answeredDry` | the person sends a dry answer (that they answered, never what)                                              |
| `usedCoach`   | a coach turn, a draft or a pint press is taken                                                              |

**After the week, only totals.** When a group's week is final (Monday noon on its clock), a job adds its members' marks into totals and deletes the marks. The totals are kept by **cohort**: the Monday of the week the group was started, the group's size band (2 to 4, 5 to 9, 10 to 20) and the week number since it started. Each holds how many members there were and how many had each mark. No group id, no person, no name is in a total. So what links a mark to a membership lives at most eight days.

**Who is counted.** A person who has agreed to the wording `2027-05` (section 9) and has not turned off **Count me in Fourteen's totals** in Settings, which is on by default (section 17, decision 3). Someone not counted is in no mark and no total.

- [ ] No mark holds a time, a dry answer, a check-in's type or minutes, or what was said
- [ ] A week's marks are gone once its totals are written; leaving and delete all delete them before that
- [ ] A check-in read from Apple Health or Health Connect sets no mark (decision 4)
- [ ] A person with the switch off, or without `2027-05`, sets no mark (a test on every place a mark is set)

**Contract.** No route reads the counts. `GET /v1/me` gains `"counting": true`. `PUT /v1/me/counting` `{ "on": false }` → `204`. **Data.** `usage_marks` (membership, week, the four marks), deleted when the week's totals are written; `usage_totals` (cohort Monday, size band, week number, members and the four counts), kept as section 17, decision 5 says. `people.counting_off`.

### US-418: The owner's report

A server command, as the delete-request command is (`server/src/erase-cli.ts`, `npm run erase`): `npm run usage`, run from the deployed service's shell. Only someone who can open that shell can read it; there is no route for it, so there is nothing new to sign in to or to guard.

It prints, for each cohort week: the groups started, the people in them, then for week 1, 2, 3 and on, the share of members who opened the app, checked in, answered the dry question and used a coach. A last block gives all cohorts together by week number: the drop-off by week. `--weeks 12` limits how many. It prints no id and no name, and reads `DATABASE_URL` on one connection of its own, as `erase` does.

- [ ] It prints nothing but the totals table (a test over a seeded database)
- [ ] A cohort of one group is shown like any other: the report is Gerard's alone

## 8. What Automatos needs

**No change.** Everything here uses what Fourteen already calls (`server/src/automatos/calls.ts`): a private turn in a conversation of its own, with a picture and app context where needed, for the drafts (dinners, programmes, a fridge recipe), and the round-up's agent post with its facts in app context (US-406).

- **Playbooks.** Fourteen runs none today. The dinners and programmes could run as Automatos Playbooks rather than draft turns; this page builds them as draft turns, which exist. Section 17, decision 8.
- **Agent tools.** The coaches have no tools (`docs/persona/README.md`). Weather for an outdoor session, or a recipe search, would be a tool given to the agent in the Automatos workspace, not app code. This page needs none. Section 17, decision 8.
- **Personas.** Chef's gains the picture rules (US-416) and the dinners' shape is in the server's fixed words, not the persona. Trainer's draft words gain the list of move names (US-414). Neither changes the shared rules.

## 9. What changes in the privacy words and the store forms

**A new wording, `2027-05`**, that only adds to `2027-04`, so nobody who has agreed is stopped. `consent.current` stays `2027-03` (`server/src/consent/store.ts`), so an older app carries on. `GET /v1/me`'s `consent` gains `"more": true` once it is on record; a route that needs it answers `403 more_consent_required`, and the app shows the added lines, as for `2027-04` (`src/consent/HealthConsentStep.tsx`). A new person agrees to the whole wording at the start, and every switch is still off. A person already in sees the added lines once, on Today, with **Agree** and **Not now**; Not now leaves every new switch off and the person uncounted, and the lines are offered again at the first new switch.

The lines added, in the policy (`server/src/legal/words.ts`) and the consent step:

| Section of the policy | Line added                                                                                                                                                                                   |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What we keep          | The days you plan to train next week; a big night you tell a group about; Chef's dinners for your week; your programmes                                                                      |
| What we keep          | If you add your money kept to a group's goal: that one figure, while you add it. Never what you drink or what it costs                                                                       |
| What we keep          | Each week, whether you opened Fourteen, checked in by hand, answered the dry question and talked to a coach. After the week we keep only totals with no names. You can stop it in Settings   |
| What your group sees  | Your week plan and a big night you tell them about; the goal's total, if you add to it; that you started a workout, if you switch that on                                                    |
| What your group sees  | If your group is in a league and you say "Count me in": your score counts in the team's average, which the other groups see. They never see your name or your figures                        |
| What stays on phone   | A big night you keep to yourself; your shopping list's ticks; how far you have stepped up a programme; whether you did every rep                                                             |
| How long              | Week plans: a few days after each day. Big nights: two days after. Dinners: two weeks after their week. Goal figures: as a shared percent. Weekly marks: until the week's totals are written |

Pictures of the moves are not personal data and need no line. The wrapped card is drawn on the phone and sent by the person through the share sheet, as the invite card is: nothing is collected.

**The store forms** (`docs/release/store-facts.md`, `app-store-privacy.md`, `play-data-safety.md`), changed in the same pull request:

| What                                                                                | Apple                                                                                                                                        | Google Play                                                                                                                                       |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| The weekly marks (US-417)                                                           | **Usage Data: Product Interaction**: Collected Yes, Linked Yes (to the membership, for up to eight days), Tracking No, Purpose **Analytics** | **App activity: App interactions**: Collected Yes, Shared No, Processed ephemerally No, **Optional** (the Settings switch), Purpose **Analytics** |
| Dry answers and check-ins by hand, counted                                          | Health and Fitness gain the purpose **Analytics** beside App Functionality                                                                   | Health info and Fitness info gain the purpose **Analytics**                                                                                       |
| The goal's figure (US-410)                                                          | **Financial Info: Other Financial Info**: Collected Yes, Linked Yes, Tracking No, App Functionality                                          | **Financial info: Other financial info**: Collected Yes, Shared No, Optional, App functionality                                                   |
| Week plans, big nights told, dinners, programmes, the league switch, "training now" | Already declared: Other User Content and Fitness                                                                                             | Already declared: Other user-generated content and Fitness info                                                                                   |
| Team averages seen by other groups                                                  | Not a new type: the person's own week score, already Health and Fitness                                                                      | Not shared: a transfer the person starts and expects, by their own "Count me in" (as a post to their group is, `store-facts.md`)                  |

`store-facts.md` gains rows 20 (the weekly marks) and 21 (the goal's figure) and the mapping lines. `NSPrivacyTracking` stays `false`: nothing here is tracking, and no advertising id or SDK is added.

**Promises that change.** FR-23 ("No analytics, tracking or crash SDK") still holds: there is no SDK. `app-store-privacy.md` and `play-data-safety.md` say "No analytics; no taps, screens or launches are recorded": both change to the counts above. PRD-001 section 15 ("Counted by the server. There is no analytics SDK.") becomes true as written.

## 10. The native batch

One change, and it is not a module: **two entries in `app.json`'s privacy manifest** (`ios.privacyManifests.NSPrivacyCollectedDataTypes`):

- `NSPrivacyCollectedDataTypeProductInteraction`, linked, not tracking, purpose `NSPrivacyCollectedDataTypePurposeAnalytics`;
- `NSPrivacyCollectedDataTypeOtherFinancialInfo`, linked, not tracking, purpose `NSPrivacyCollectedDataTypePurposeAppFunctionality`;
- and `NSPrivacyCollectedDataTypePurposeAnalytics` added to the `Health` and `Fitness` entries.

Changing `app.json` moves the fingerprint, so the next build is native (CLAUDE.md, "Fingerprint = build quota"). Nothing on a phone waits for it: the app's part ships over the air on the merge, and the manifest rides the next build, which must come before any store submission. `docs/native-modules.md`, "Privacy manifest", changes with it, and the test that holds `app.json` to the store answers is updated in the same change.

**Not added**, and why: no store review prompt, no barcode scanning, no calendar, no lock-screen activity and no watch app; the picture is drawn with what is in (`react-native-view-shot`, `expo-sharing`), the reminders with `expo-notifications`, the charts with `react-native-svg` and the fridge photo with `expo-image-picker`. No new permission and no new usage key.

## 11. The older app against the new server

The build on phones today keeps working, and nothing it reads is taken away:

- **New routes** are new paths; it never calls them.
- **New fields** (`GET /v1/today`'s `bigNight` and `trainingNow`, `GET /v1/me`'s `counting` and `consent.more`, the sharing and notification fields, the group's `goal`) are ignored by its schemas.
- **New sharing and notification fields are left as they are by a `PUT` that does not carry them**, so its `PUT` changes nothing it does not know.
- **New event lines** (`week_planned`, `big_night`, `league`, `league_crown`, `goal_set`, `goal_reached`) are dropped by its timeline: `itemOf` returns null for a line it cannot read (`src/chat/schemas.ts`). Plans made from a week plan are ordinary `plan` lines it draws now.
- **New pushes** (`big_night`, `league_crown`, `training_now`) show on it as text, and a tap opens the app as it is (`docs/api.md`, Push).
- **Programmes are not in the book**, so its book never meets them.
- **Counting** needs nothing from it: an older app's `GET /v1/today` sets `opened` for a person who agreed to `2027-05` on a newer phone.

## 12. Data, in one place

Every migration is additive: new tables and new columns with defaults, nothing renamed or dropped.

| Table or column                         | Story | Goes with leaving             | Goes with delete all |
| --------------------------------------- | ----- | ----------------------------- | -------------------- |
| `week_plans`                            | 401   | Yes                           | Yes                  |
| `big_nights`                            | 403   | Yes                           | Yes                  |
| `dinner_weeks`                          | 404   | No (the person's)             | Yes                  |
| `leagues`, `league_teams`               | 408   | The team, when the group goes | Not personal         |
| `league_counts`                         | 408   | Yes                           | Yes                  |
| `group_goals`, `goal_shares`            | 410   | The share: yes                | The share: yes       |
| `programmes`                            | 411   | No (the person's)             | Yes                  |
| `members.tell_on_start`, `training_now` | 413   | Yes                           | Yes                  |
| the person's `friends_training_now`     | 413   | No                            | Yes                  |
| `move_pictures`, `move_steps`           | 414   | Not personal                  | Not personal         |
| `usage_marks`                           | 417   | Yes                           | Yes                  |
| `usage_totals`                          | 417   | No names in it                | No names in it       |
| `people.counting_off`                   | 417   | No                            | Yes                  |

## 13. The order of work

1. The wording `2027-05`, the policy lines and the consent step's added lines. Everything new sits behind it.
2. Part A, server then app: the week plan, then big nights, the dinners, the reminders, the round-up's facts.
3. Part B: the wrapped card, then leagues, then the goal.
4. Part C: programmes and stepping up, "training now", then the pictures (the list of moves read by eye).
5. Part D: the fridge button. US-416 is Gerard's list, not code.
6. Part E: the marks and the totals, then `npm run usage`.
7. The store forms and the privacy manifest, then one review of the whole, the fixes and the merge.
8. The server deploys on the merge; the over-the-air update follows on Gerard's word. The manifest rides the next build.

**Testing on the phone.** A week planned on Sunday and its plan lines arriving the day before; a big night told and kept private; a dinners draft with leftovers; reminders moving with the plan; the wrapped card with each sharing switch off in turn, shared to WhatsApp; a league between two groups on two phones on two clocks; a goal with one and with two people adding; a programme stepped up twice; "training now" between two phones; a move with a picture and its credit; and with `COACH_PHOTOS` on, the fridge button. Then `npm run usage` after a week is final.

## 14. What this page decides for itself

Each is my call until Gerard says otherwise.

1. The week's sessions are proposed by a rule, not a model, because a day picked from a target is sums (R7). Chef's dinners are a model's draft.
2. Plan lines from a week plan appear the day before, so the chat never gets a week of lines at once.
3. A big night kept to oneself stays on the phone.
4. The wrapped card shows only what the group sees, and never another member.
5. Owners join leagues; a member's score counts only once they say "Count me in".
6. A person in two teams of one league counts in both, and nothing says so.
7. The goal shows only the total and how many add to it.
8. Programmes step up on the phone; the server only keeps the programme.
9. A suggested weight is offered, never filled in, and only after every rep.
10. Pictures come through Fourteen's server; a picture made by a model is not used.
11. Usage counts keep marks for a week at most, then only totals with no names.
12. The report is a command, not a route.

## 15. Not on this page

- **Real trainers, and a shared library across all groups** (PRD-003 section 11): unchanged.
- **Sharing a dinners plan or a shopping list with a group** (a family's list): only on Gerard's word.
- **Group chat between teams in a league**: never, by the pick ("never another group's chat").
- **Anything that holds or moves money**: the goal is tracking only.

## 16. Not checked

- wger's terms of service page (https://wger.de/en/software/terms-of-service) was behind a browser check when read and could not be read. The licences above come from wger's README, its API documentation and its own licence list. To be read in a browser before the first picture is fetched. wger's `robots.txt` also refuses crawlers the path its API is on, while its README and API documentation offer it to other applications. The owner chose (18 Dec 2026) to read the API as documented. The terms page refuses this server (a bot check, then "Access Denied"), so the owner read it in a browser on 18 Dec: it is a privacy policy for wger's own users (last updated 22 August 2026), and says nothing on using the API from another application, on rate limits or automated access, or on copying or keeping pictures. Each picture's own licence, and its credit, is what governs that. Fourteen's server sends wger no one's data, only an exercise's number.
- Apple's rule 5.1.3 on health and fitness data used for analysis, and Health Connect's policy on the same: from memory, not read today. Decision 4 is the careful choice until they are read.
- Whether Play files a goal's money-kept figure under "Other financial info": its help page was not read today.
- That a PNG from the share sheet posts as a story on Instagram on both phones: a device check.

## 17. Owner decisions

Only the choices the picks leave open. My recommendation is first, and stands unless Gerard says otherwise.

| #   | Question                               | Options                                                                                                                                                                                                                                                               |
| --- | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **The league's team score**            | **(a) Recommended:** the mean of counted members' scores scaled to 14, two counted at least, a week with no score adds 0. (b) The mean of raw scores, no scaling. (c) The best five members' scaled scores                                                            |
| 2   | **Who proposes the week's sessions**   | **(a) Recommended:** the server's rule, no model, no turn spent. (b) A Trainer draft for each person each Sunday: a model turn per person a week, and it may not see who else is in (nothing of the group goes in a private turn)                                     |
| 3   | **Usage counts, on or off by default** | **(a) Recommended:** on for anyone who agreed to `2027-05`, with "Count me in Fourteen's totals" in Settings to stop. (b) Off until each person turns it on: honest, and the counts will be thin                                                                      |
| 4   | **What "checked in" counts**           | **(a) Recommended:** only check-ins made in the app, by hand or from the player; one read from Apple Health or Health Connect is never counted. (b) Every check-in, once Apple's 5.1.3 and Health Connect's policy are read and allow it                              |
| 5   | **How long the totals are kept**       | **(a) Recommended:** two years, then deleted by the server's job. (b) One year. (c) Until deleted by hand. The weekly marks go after a week whatever is chosen                                                                                                        |
| 6   | **Where the move pictures are kept**   | **(a) Recommended:** fetched by Fourteen's server and kept in its database, refreshed weekly. (b) A fixed set packed into the app's update: no server fetch, a bigger update, and new moves wait for the next update                                                  |
| 7   | **What the group sees of the goal**    | **(a) Recommended:** the total and how many add to it. (b) Also each person's figure, named                                                                                                                                                                           |
| 8   | **Playbooks and agent tools**          | **(a) Recommended:** draft turns as they work today, and no tools for the coaches. (b) Move the dinners and programmes to Automatos Playbooks, and give Chef or Trainer a tool (recipe search, weather): only once Gerard names the Playbook or tool in the workspace |
| 9   | **How the report is read**             | **(a) Recommended:** `npm run usage` from the service's shell. (b) A route behind a server key, read from a laptop: a new door to guard                                                                                                                               |
