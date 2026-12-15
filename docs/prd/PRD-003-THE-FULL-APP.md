# PRD-003: The full app

| Field    | Value                                                                                                                                                                           |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Status   | Written 16 December 2026. **Spec only: nothing on this page is built.** Gerard: "I want to build the full app so I can test when I am ready", and "just build the spec for now" |
| Extends  | [PRD-001](PRD-001-FOURTEEN.md) and [PRD-002](PRD-002-EVERY-DAY.md). Their decisions and rules stand. Where this page changes one, section 8 says so                             |
| Contract | Each story's routes are below. The build moves them into [docs/api.md](../api.md), which is the page the app and the server are held to                                         |
| Delivery | One branch, one pull request, one merge, then **one iPhone build**. Nothing reaches a phone in between. An Android build only when Gerard asks                                  |
| Needs    | No change in Automatos (section 7). Two new agents in the workspace, four clicks in Apple's developer portal before the build (section 9)                                       |

## 1. What is still missing

PRD-001 planned the app in waves and PRD-002 added the everyday features. Both are live, apart from these.

| #   | Story                                  | Part | Where it was promised     |
| --- | -------------------------------------- | ---- | ------------------------- |
| 1   | More than one group                    | A    | PRD-001 Wave 2            |
| 2   | Step back                              | A    | PRD-001 6.10, Wave 2      |
| 3   | The weight board, and Share as percent | A    | PRD-001 R4, D11, Wave 2   |
| 4   | Physio and Sleep                       | B    | PRD-001 Wave 3            |
| 5   | Let a coach see your week              | B    | PRD-001 6.6, 6.12         |
| 6   | A way out, offered kindly              | B    | PRD-001 D7, 6.10, Wave 3  |
| 7   | The chat, live                         | C    | PRD-001 C6, Wave 3        |
| 8   | Home-screen widgets                    | C    | PRD-001 Wave 2            |
| 9   | The store's age signal                 | C    | PRD-001 FR-19, section 14 |
| 10  | Loose ends                             | D    | TEMPLATE.md, "Owed"       |

After this, every wave in PRD-001 is built except the store releases themselves. Section 11 lists what stays out, and why.

## 2. Rules that hold for all of it

PRD-002 section 3 holds for every story here. Five more:

- **Kilos never leave the phone.** The percent is the one thing about weight that can, only from US-303's switch, and only in that story's one request.
- **Every switch that sends something new is off until the person turns it on**, and shows them exactly what will go before it does.
- **Nothing here scores.** The week stays out of 14.
- **With one group, the app looks as it does today.** The one addition is "Start or join another group" in Group settings.
- **Leaving a group and "Delete all my data" cover every new column and table** in the change that adds it.

## 3. Part A: the group

### US-301: More than one group

A person can be in up to five groups: the five-a-side lot, the family, work.

**What counts everywhere, and what belongs to one group**

| What                                                                    | Where it goes                                                                                                 |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| A check-in, by hand or from Health                                      | Every group of theirs with a season running on that day. One session, done once, counts in each               |
| The dry answer                                                          | The same: asked once, answered once                                                                           |
| Their targets (sessions a week, dry days on or off)                     | The same in every group. Joining another group carries them over, so "Your targets" is not asked again        |
| "I'm in" for training today or tomorrow                                 | Every group                                                                                                   |
| A photo on a check-in                                                   | **One group**, named on the sheet: the one on screen, changed with a tap. A picture for mates is not for work |
| The pint button's "Tell the group"                                      | **One group**, named on the button: the one on screen, changed with a tap                                     |
| Sharing switches, Step back, the weight switch, mute                    | Each group has its own                                                                                        |
| Season, boards, crown, challenge, forfeit, chat, round-up, banter level | Each group has its own                                                                                        |
| Name                                                                    | One name. It must be free in all their groups; a clash on joining offers a rename, as it does now             |
| Private threads, What Auto knows, their own book                        | The person's. No group sees them. A workout or recipe can be shared into more than one group's book           |

A day is worked out on each group's own clock. A session at 23:30 in Lisbon lands on the next day in a group on Madrid time. A group where that day is not open is passed over quietly.

**On screen.** Today, Group and Boards are about one group at a time. With two or more, its name at the top carries a small arrow, and tapping it lists the groups, each with a dot when its chat has something new, then "Start another group" and "Join with a code". The phone remembers the last one picked. A push opens the group it is about. Me shows the month of the group on screen.

**Pushes.** A friend who shares two groups with you is one push, not two. The 12 a day is for the person, across all groups. Mute is per group, and quiet hours go by the clock of the group the push is about.

- [ ] One check-in, one dry answer and one plan show in every group with a season that day, and taking one back takes it back in all of them
- [ ] A group's members never learn that a person is in another group: no answer, push, line or coach context names one
- [ ] Leaving or being removed from one group changes nothing in the others
- [ ] Two people who share two groups get one push for one check-in
- [ ] A sixth group is refused, whether started or joined, also by two requests at once
- [ ] With one group, every screen but Group settings is as it is now (the existing screen tests pass unchanged)
- [ ] Nothing kept on the phone for one group is ever drawn for another (every group-scoped cache key carries the group; a test holds the list)

**Contract**

- Every route about a group takes `?group={groupId}`: `GET /v1/today`, `/v1/boards`, `/v1/me/days`, `GET` and `PUT /v1/me/sharing`, `/v1/me/notifications` (for `muted`), `/v1/book` and its `share`, `/v1/pint`, `/v1/check-ins/{date}/photo` and everything under `/v1/groups/current`. A group the caller is not in now is `404 no_group`, as one that does not exist.
- Left out with one group, it means that group. Left out with several, a read answers for the group joined first, and a write that belongs to one group is `400 group_needed`: the server never guesses where to post.
- `GET /v1/me` gains `"groups": [{ "id", "name", "role", "mark" }]`, oldest joined first. `mark` is an opaque string that changes when the group's chat does; the phone keeps the last one it saw and draws the dot from the difference. `group` stays and is the first of them.
- `POST /v1/check-ins`, `DELETE /v1/check-ins/{date}`, `PUT /v1/dry-days/{date}`, `PUT` and `DELETE /v1/plans/{date}` and `PUT /v1/me/targets` write to every group that takes them, in one transaction. They need no group. The app may still send the one on screen: when no group takes the write, that group's refusal is the one given.
- `GET /v1/today`'s `dry` and `checkInDays` say what is open in any of the person's groups.
- `POST /v1/groups` and `POST /v1/invites/{code}/join`: `409 already_in_group` now means **that** group. `409 too_many_groups` for a sixth.

**Data.** `members_one_current_group` goes. In its place: one current membership for each person and group, and a trigger that takes the person's row lock and counts to five, as `members_cap` does for a group's 20. Check-ins, dry days and targets stay on the membership, one row in each group, so leaving one group deletes that group's copy and no other. `book_items.shared_member_id` becomes a `book_shares` table, its rows carried over.

### US-302: Step back

For someone who wants out of the race but not out of the group. Settings gains **Step back**, one switch for each group: "Off the boards, still in the chat. Nobody is told."

While it is on, in that group:

- The person is on no board, holds no crown, is never "last place", is not counted in "3 of 5 have trained today" and is in neither the round-up's table nor Auto's words.
- Their check-ins, plans and challenge lines are on nobody else's timeline, and nobody is pushed about them.
- They are not pushed about the race: no check-ins, no plans, no 18:00 nudge, no new challenge. Mentions, messages, the pint button and the round-up still reach them.
- Their own Today, week, streak and month carry on as before. Boards says "You've stepped back" with "Come back" beside it.

**Nobody can tell.** To everyone else, a person who has stepped back reads exactly like one who keeps their check-ins and dry days private (US-117): the same words, the same empty figures. The group's target does not move either, because a drop would give it away.

Coming back restores everything, past weeks included, and the person's own sharing switches are as they left them.

- [ ] Every answer another member can read is byte for byte the same for a person who stepped back and one with both sharing switches off (one test over all of them)
- [ ] No line, push, round-up or coach context says that anyone stepped back or came back
- [ ] If they led the week, the crown passes to the next person at once

**Contract.** `GET` and `PUT /v1/me/sharing` gain `"steppedBack": false`. Left out of a `PUT`, it stays as it is. **Data.** `members.stepped_back_at`. Each reader of the two sharing switches reads them through one function that also looks at this.

### US-303: The weight board, and Share as percent

Weight is "Off" or "Only me" today. This adds **Share as percent**, for each group.

- **What goes.** The phone works out the change since the season's first day and sends that one figure: "−1.8%". The kilos stay on the phone, as they always have.
- **Before it is on**, the sheet shows the row as the group will see it, and says: "Your group sees the percent. Nobody sees your weight, and we never hold it."
- **The board.** Boards gains **Weight**, shown only while someone shares. It lists those people, the biggest drop first. Everyone else is simply not there.
- **At most 1% a week counts** (R4). The board shows the figure that counts. The person sees both: "−2.4% since 1 May. On the board: −1.6%. At most 1% a week counts."
- It never scores. There is no crown, "most improved", push, chat line, round-up mention or coach comment for it, ever.

How it counts. Each week, the figure can go down by at most 1.0 from where the last shared week left it. A gain counts at once, in full. A week with nothing sent adds nothing to spend later. Counting starts at 0 in the week the person starts sharing.

| Week | The phone sends | The board shows | Why                         |
| ---- | --------------- | --------------- | --------------------------- |
| 1    | −0.6            | −0.6            |                             |
| 2    | −2.4            | −1.6            | At most 1.0 below last week |
| 3    | nothing         | −1.6            |                             |
| 4    | −2.4            | −2.4            | It could have gone to −2.6  |
| 5    | −1.9            | −1.9            | A gain counts in full       |

Nothing past −5% counts in a season, so there is never a reason to push on.

- [ ] The example above, and a switch turned off and on again, which starts from 0 and so gains nothing
- [ ] No request, cache entry or log line carries kilos, and the percent is in one request only (tests on the request bodies)
- [ ] Turning it off deletes the server's figure in the same call. So do leaving and delete all. The rest go 30 days after the season ends
- [ ] No text a coach or the round-up is given holds a weight, a percent or the fact that someone shares one

**Contract**

- `PUT /v1/me/weight-share?group=` `{ "percent": -2.4 }` (one decimal, −30 to 30) → `200 { "percent": -2.4, "counts": -1.6 }`. `403 health_consent_required` (section 8). `409 not_in_season` unless a season is running. `DELETE` → `204`.
- `GET /v1/boards` gains `"weight": { "people": [{ "member", "counts", "rank" }] } | null`.

**Data.** `weight_shares`: the membership, the season, the figure that counts, where last week left it, and the week. The figure the phone sent is used to work those out and not kept.

## 4. Part B: the coaches

### US-304: Physio and Sleep

Two more coaches, each with a private thread and a place in the group's chat where it answers when mentioned, as the others do.

- **Physio**: warming up, mobility, easing back in after a layoff, what to do instead when something is sore.
- **Sleep**: winding down, getting up at the same time, training and late nights, sleep in the first weeks without a drink.

Neither is medical, and both say so. They never name a condition the person might have, never read a scan, never suggest a medicine or a supplement, and say when to see a professional. In the group they keep to general advice: anything about one person's injury or nights gets "Ask me on your own about that."

**The safety gate gains `urgent`.** A sore knee is for Physio. Chest pain is not. Before a message is sent, a short exact list (`send-urgent.json`) catches first-person words for a few things that need a doctor now: chest pain or fainting when training, a limb that is numb or will not take weight, and back pain with numbness or loss of bladder control. The card says to get medical help now, with the region's emergency number. Each line is checked against an official health service page and dated in [docs/safety.md](../safety.md), as the help numbers were.

- [ ] Each has a persona under `docs/persona/` with the shared rules word for word, held by the digest test, and is tried against the private test prompts before it is switched on
- [ ] Each has its own colour and mark in all four looks, light and dark, and passes the contrast tests
- [ ] Report, the AI caption, forget, the turn limits and delete all cover both
- [ ] With an agent's id not set on the server, that coach is nowhere in the app
- [ ] Groups that already have a room gain both at the next post, with nobody doing anything

**Contract.** `physio` and `sleep` join the fixed coach names in every route that takes or returns one. `GET /v1/me`'s `capabilities` gains `"coaches": ["auto", "trainer", "chef", "physio", "sleep"]`: the ones this server has. **Settings.** `AUTOMATOS_AGENT_PHYSIO_ID` and `AUTOMATOS_AGENT_SLEEP_ID`, both optional. **Data.** The checks that name the three coaches (`coach_threads`, `reports`) name five. A new member's name can no longer be one of the five coaches' names: none is refused today, so a person could post as "Trainer". A name already held stays.

### US-305: Let a coach see your week

A private turn can carry the person's last seven days, worked out on the phone from Health. Settings, Health: **"Let coaches see my week"**. Off until turned on.

- **What goes**, each only if the phone already reads it: sessions and minutes, hours asleep a night, resting heart rate, steps a day. Averages for the week, never a single reading, a time or a place. **Never weight.**
- **Who gets it.** Auto, Trainer, Physio and Sleep, in private threads only. Not Chef, not the pint button, never the group.
- **Before it is on**, the screen lists the real figures: "This is what they would get today." While it is on, the thread's bar says "Sees your week", and tapping it shows the same list and the switch.
- **How long.** The server passes it on with that one message and keeps none of it. Automatos uses it for that reply only: it is not saved with the message, in the history or in what Auto knows. **What a coach says back is kept**, as every reply is, and may mention a figure. The screen says so.

The phone sends numbers, not a sentence: there is no field a weight could go in, and the server writes the words, so nothing typed can pass itself off as the app's.

- [ ] With the switch off, the turn's request is exactly what it is today
- [ ] No log line, error or table holds any of the figures
- [ ] Turning a Health kind off on the phone drops its figure from the next turn
- [ ] The personas say what to do with it: use it lightly, never read a figure as good, bad or a sign of illness

**Contract.** `POST /v1/coaches/{coach}/turns` gains an optional `"week": { "sessions": { "count", "minutes" } | null, "sleepMinutes": null, "restingHeartRate": null, "steps": null }`, strict and with ranges. `400 invalid_request` for Chef. `403 health_consent_required`.

### US-306: A way out, offered kindly

Sometimes a group of mates is the wrong place to be. In the private thread with Auto, and nowhere else, the app draws a card under the reply:

| When                                       | The card                                                                                                                                                                                           |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The person says they want out of the group | "You can step back instead: off the boards, still in the chat, and nobody is told." **Step back** · **Leave the group** · **Not now**                                                              |
| The pint button, three times in seven days | "Some weeks need more than a group chat. {The other app} is a quieter app from the same people, made for hard days. It's separate: nothing from here goes with you." **Have a look** · **Not now** |
| The person tells Auto about a slip         | The same card                                                                                                                                                                                      |

- The words are fixed and reviewed, not a model's, so the card carries no AI caption. "Says they want out" and "a slip" come from short exact phrase lists on the phone, built and tested as the safety gate's are.
- The card that names the other app shows at most once in 30 days, and "Not now" rests it for 90. It never shows with a safety card: the safety card wins.
- "Have a look" opens that app's store page in the phone's browser or store. Nothing about the person is in the link, and no other member ever knows.
- The other app has no store page yet. Until the server's settings name one, its card is never drawn, and the first card works without it.

- [ ] Nothing on the server records that a card was shown, pressed or passed over
- [ ] No coach names the other app; the persona says only that a person can step back
- [ ] With the settings empty, the other app appears nowhere

**Contract.** `GET /v1/me` gains `"offer": { "name", "iosUrl", "androidUrl" } | null`. `GET /v1/today`'s `pint` gains `"lastSevenDays": 0`, counted across the person's groups. **Settings.** `OFFER_APP_NAME`, `OFFER_APP_IOS_URL` and `OFFER_APP_ANDROID_URL`. An address that is not on `apps.apple.com` or `play.google.com` is refused when the server starts.

## 5. Part C: live, and outside the app

### US-307: The chat, live

The open chat asks for news every five seconds today. With this, a message shows as it lands, and everyone sees "Chef is answering…" while a coach writes, not only the person who asked.

While the chat is on screen, the phone holds one stream open to the server. The stream says only "something changed" or "a coach is answering"; the phone then reads the timeline as it does now. So everything that decides who sees what (blocks, sharing, Step back, the safety screen) stays in the one place it already is, and no message text goes down the stream.

This was planned as a change in Automatos (PRD-001, C6). It does not need one: every write to a group's room goes through this server, so it already knows.

- [ ] A message, a cheer, a photo or a check-in shows on another open phone within a second or so
- [ ] With the stream down or refused, the chat works exactly as today: a read every five seconds. With it up, a read once a minute as a net
- [ ] The stream closes when the chat leaves the screen, the app goes to the back, the person leaves, is removed, signs out or starts delete all
- [ ] A server restart brings the phones back spread over a few seconds, not all at once

**Contract.** `GET /v1/groups/current/chat/live` → `text/event-stream`: `changed` with no data, `answering` with `{ "coach", "on" }`, and a comment every 20 seconds to keep the line open. The server ends it after 15 minutes and the app opens another, so a stream never outlives its sign-in by long. Two a person at most; a third closes the oldest. **Data.** Triggers on the chat's tables send Postgres `NOTIFY` with the group's id and nothing else. Each server listens on one connection of its own, so this works with more than one server.

### US-308: Home-screen widgets

Two, on iPhone and Android:

- **Your week** (small and medium): the group's name, "10 of 14", sessions against target and how many have trained today. Medium adds who holds the crown and the group's two bars.
- **Pint button** (small): one tap opens the pint sheet. Nothing is sent until the person chooses there.

Rules:

- A home screen is seen by whoever is beside you. The widget never shows a dry answer, a slip, a streak, a message, a weight or the pint button's history. The person adds "Pint button" themselves, and the gallery shows what it looks like first.
- It makes no call of its own and holds no sign-in. The app leaves it a small note each time it reads Today, so it says when: "as of 18:04". On a new day it says "Open Fourteen" in place of yesterday's figures.
- It wears the look the person picked, light or dark with the phone. The colours are generated from the app's tokens, and a test holds the two together.
- With several groups it shows the one last on screen.
- Signing out, leaving the group and delete all clear it at once.

**How.** iPhone: a SwiftUI widget extension added with `@bacons/apple-targets` 4.0.7, reading the note from an App Group. Android: `react-native-android-widget` 0.26.1, reading it from the app's own store. Both fit Expo SDK 54 on paper. Expo's own `expo-widgets` needs SDK 55. US-310's compile check proves them before a build is paid for.

- [ ] A test lists every field the note may hold, and fails on a new one
- [ ] After sign out, the widget shows nothing about the person or the group
- [ ] `fourteen://today` and `fourteen://pint` are the only new rows in the table of links that open the app, and neither does anything on its own

### US-309: The store's age signal

Fourteen is for people of 18 and over, and it never asks an age. Where the phone's store can say, the app listens: Apple's Declared Age Range (iOS 26 and later) and Google's Play Age Signals.

- It is read once, after "Who it's for" and before sign-up, so before anything about the person is kept.
- **Under 18:** "Fourteen is for 18 and over", and the app goes no further. It reads again at the next open, in case it was wrong.
- **18 and over, declined, or no answer:** carry on as today. Not knowing is never treated as a no.
- The answer stays on the phone, as "under 18" or nothing. It is never sent, not to this server either.

On iOS 26 the system shows its own sheet, and the person can decline. That sheet is Apple's, not a question from the app.

**How.** `expo-age-range`, the version Expo pins for SDK 54 (`~0.2.1`). On iPhones before iOS 26 it makes up the answer "18", so the app checks the system's version first and counts those as no answer.

- [ ] Under 18, 18 and over, declined, failed, too old a phone and an app not installed from Play each have a test
- [ ] No request carries the signal (a test on the request bodies)

## 6. Part D: loose ends

### US-310: Compile before paying for a build

A workflow, started by hand, that makes the native projects and compiles the iPhone and Android apps on GitHub's own machines, with no signing and nothing uploaded. Standard GitHub runners cost nothing for a public repository. The first Android build was lost to a compile setting this would have caught.

- [ ] It starts only by hand, holds no secret, and uploads nothing
- [ ] It is green on the branch before the one iPhone build is started

### US-311: Sign out leaves no copy behind on iPhone

`@clerk/expo`'s native module keeps its own copy of the session's token, which Sign out and delete all do not remove (TEMPLATE.md, rule 15.1). Android already leaves that module out. iPhone does the same: the sign-in this app uses is the JavaScript one, and it looks for the module in a way that copes with it missing.

- [ ] The test that holds this for Android holds it for both, and passkeys stay linked
- [ ] Sign-up, sign-in and sign-out work on the phone

### US-312: Answer an emailed delete request without SQL

`docs/release/delete-requests.md` has a person type SQL at the live database. A server command replaces that: `erase status <clerk user id>` and `erase start <clerk user id> --yes`. It sets the same mark as the app's button and the same job does the work. It deletes nothing itself and prints no name or email.

- [ ] Starting one twice, or one that is already running, changes nothing and says so

### US-313: What is live, in one command

The state check gains the commit the server is running (from `/healthz`, set by the host) beside `main`'s, and lines for Google Play that say "not checked" until there is a Play account to ask.

### US-314: Delete everything, proved for real

Run once on the test phone with a throwaway account: two groups, a photo, a shared recipe, a shared percent, all five coaches talked to, then Delete all my data. Afterwards the server's `erase status`, the group's chat as another member sees it, and sign-in with the old account show what `docs/api.md` promises. It is a checklist in `docs/release/README.md`, run before any store release.

## 7. What Automatos needs

**No change.** C1 to C5 of PRD-001 are live, and C6 is not needed (US-307). The two new agents are made in the workspace like the first three: lean, no tools, no skills. A private turn's app context, which US-305 uses, is there already, for one reply and kept nowhere.

## 8. What changes in the privacy words

Two things can leave the phone that could not before: the percent and the week's averages. Both are health data, so each has its own switch, and a new wording, **`2027-03`**, comes before either.

- `2027-03` only adds to `2027-02`, so nobody who has agreed is stopped. The first time a person turns on either switch they see the added lines and agree to them. `GET /v1/me`'s `consent` gains `"health": true` once that is on record, as `photos` works today. A new person agrees to the whole wording at the start, and both switches are still off.
- The lines added: the group sees a weight percent if you share one; a coach can be sent your week's averages if you let it; Physio and Sleep are AI too, run the same way.
- **Promises in the app that stop being true as written:** "Your weight never leaves this phone" becomes "Your weight in kilos never leaves this phone", and the sleep, heart rate and steps cards say "Only on this phone, unless you let coaches see your week". PRD-002's US-210 said no coach is told: that now holds until the person's own switch says otherwise.
- **Changed in the same pull request:** PRD-001 6.12's table, `docs/api.md` (it says no request carries a percent), the privacy policy and the delete page the server shows, `app-store-privacy.md`, `play-data-safety.md`, `health-declaration.md`, `content-rating.md` if two health coaches change an answer, `store-facts.md`, `docs/native-modules.md` and its JSON twins.

## 9. Before the one build

**The order of work**

1. Several groups, server then app. Everything else sits on it.
2. Step back, the weight board, the two coaches, the week, the offer.
3. The live chat.
4. Everything native together: widgets, age signal, the Clerk module. One change, one new build number.
5. One review of the whole, the fixes, US-310's compile check, then the merge.
6. The server deploys on the merge.
7. One iPhone build to TestFlight. Once it is on the phone, the new agents' ids go in the server's settings: the older build does not know Physio and Sleep.

The build on the phone today keeps working against the new server: nothing it reads is taken away.

**Gerard's clicks, once, before step 7.** In Apple's developer portal, Certificates, Identifiers & Profiles, Identifiers. The build is signed with an App Store Connect key, and Apple does not let a key do these.

1. Add an **App Group**: `group.com.automatos.fourteen`.
2. Add an **App ID**: `com.automatos.fourteen.widget`, with App Groups ticked and that group chosen.
3. On `com.automatos.fourteen`: tick **App Groups** and choose the group.
4. On `com.automatos.fourteen`: tick **Declared Age Range**.

Two more are owed from before, and are best done in the same visit: **Associated Domains** on `com.automatos.fourteen`, so an invite link opens the app, and the push key attached on expo.dev, so pushes arrive.

**Testing on the phone.** Besides each story's checks: two groups on two clocks; Step back seen from a second account; the weight board with two people sharing; each new coach, private and mentioned; the chat open on two phones; both widgets in each look; and everything again with one group only, which must feel like the app of today.

## 10. What this page decides for itself

Each is my call until Gerard says otherwise.

1. Five groups at most for one person.
2. One check-in counts in every group. A group that should not see it has its sharing switch off.
3. Stepping back looks the same as keeping things private, and the group's target does not move.
4. The weight board shows the figure that counts, not the raw one, and stops at −5% a season.
5. Everyone in the group sees the weight board while someone shares, not only those who share.
6. Physio and Sleep can be mentioned in the group, as the others can, and keep to general advice there.
7. The week's averages go as numbers, to four coaches, never to Chef and never with a weight.
8. The offer of the other app is the app's fixed card, not a coach's words, and is off until that app has a store page.
9. The live stream carries no text.
10. The widget shows the week score, and never a dry answer.
11. An age the store cannot give is not held against anyone.

## 11. Not on this page

- **Real trainers, with paid one-to-ones (D8).** A second kind of person in the app, money, and advice from someone qualified. It needs its own design with Gerard first.
- **Recipes and workouts shared across all groups (D6).** Strangers' content, so it needs checking before it shows, and someone to do the checking.
- **Personal data for training models (D6).** Only with its own consent, and only once designed.
- **The store releases.** They need the production sign-in application, the store accounts and Gerard's yes. Nothing on this page waits for them.

## 12. Not checked

- `@bacons/apple-targets` 4.0.7 and `react-native-android-widget` 0.26.1 have not been compiled with this app. US-310 settles it.
- Whether EAS makes the widget's signing profile by itself with the key and no questions asked. If it does not, the build stops at signing, and a profile made by hand in the portal fixes it.
- The exact name of Declared Age Range in Apple's portal. I read Apple's documentation, not the portal page.
- Google's rules on Health Connect figures going to an AI service with the person's permission. To be read on Google's own page while writing the declaration. It does not affect the iPhone build.
- What the new American age laws ask of an app like this. It matters at a store release there, not for TestFlight.
