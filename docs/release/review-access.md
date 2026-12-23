# Review access: Play's App access and Apple's App Review Information

How a reviewer at Google Play and at Apple signs in and reaches every feature, from the same facts.
Play: Play Console > App content > App access ("All or some functionality in my app is
restricted"). Apple: App Store Connect > the version > App Review Information (Sign-in information,
Contact information, Notes). The Play and Apple Notes blocks below are pasted as they are, after
the angle-bracket values are filled in **in the console only**: no reviewer address, code, invite
code or phone number ever goes in this repository.

## How sign-in works, and what a reviewer needs

Sign-in is by email code only: a person types an email address, Clerk sends a six-digit code that
works for 10 minutes, and a new address makes an account while a known one signs in, on the same two
screens (`src/auth/sign-up-machine.ts`; `src/auth/strings.ts` "We’ll send you a six-digit code. No
password, no social sign-in." and ". It works for 10 minutes."). There is no password and no second
way in. So a reviewer needs an address whose code they can get, at whatever hour they review.

**Owner decision: how the reviewer gets a code.** Options, recommendation first:

1. **Recommended: a Clerk test address.** Clerk treats an address with the `+clerk_test`
   subaddress (for example `review+clerk_test@<a domain you own>`) as a test address: it sends no
   email, and the address is verified with Clerk's fixed test code. Clerk turns this on by default
   in a development instance; in a production instance it is a setting, "test mode" (check in
   Clerk's dashboard, under the production instance's settings, that it exists and what it is
   called). Works at any hour and needs nothing from the owner during review. The cost: while test
   mode is on in production, anyone who knows or guesses a `+clerk_test` address can sign in to it
   with the public code, and anyone can make unverified test accounts. Keep the review account in a
   group of made-up people only, turn test mode on just before submitting and off once the review
   is done, and check the Clerk dashboard for stray `+clerk_test` accounts afterwards.
2. **A reviewer mailbox the reviewer can open.** A mailbox kept for review, whose webmail sign-in
   goes in the console with the address. Works at any hour, but the mail provider may ask the
   reviewer for a second step or a captcha from an unknown device, which fails the review.
3. **A shared mailbox the owner reads during review.** The reviewer types the address, the owner
   reads the code and passes it on. Not workable on its own: the code lasts 10 minutes, the
   reviewer cannot reach the owner in that time, and reviews run in other time zones.

The other options (a password for one review account, a review-only sign-in) are new code and are
not proposed.

## The review group (owner setup)

So that a reviewer sees the boards, the chat and the round-up with something in them:

1. A group named for review (for example "Review crew"), made with two or three made-up accounts
   (made-up names, no real person), in a running season, with some check-ins, dry days, posts and a
   coach reply in the chat.
2. A fresh invite code for it, made within 7 days of submitting (an invite "Works for 7 days":
   `src/group/strings.ts`). A group holds 20 people at most.
3. The reviewer's own account is not made beforehand: with option 1, the reviewer's first sign-in
   makes it, so they go through consent, their name and joining by code, as a new person does.
4. Before each submission: sign in on an iPhone and an Android phone with a different test address,
   join with the code, and check that Today, Group, Boards, Coaches and Me open. Then leave the
   group (Group settings > Leave the group) so the review group stays as set up.

## Play: App access

| Field (check the name on screen) | Value                                                           |
| -------------------------------- | --------------------------------------------------------------- |
| Instruction name                 | Email code sign-in                                              |
| Username                         | `<reviewer address: in Play Console only>`                      |
| Password                         | `<None: the code is in the instructions: in Play Console only>` |

Any other information (its limit was not read here; the block is about 2,200 characters: check on screen):

```text
Sign-in is by email code only; there is no password. On the first screen tap "Get started", then "Continue". Type the address above and tap "Send code". Type the code <code: in Play Console only> and tap "Continue". "What goes where" lists what leaves the phone and the AI companies; tap "Agree and continue". Type a name. Tap "I have a code" and type <invite code: in Play Console only> to join a review group of made-up people (if the code has expired, tap "Start a group" instead). Set your targets. Health Connect: the app asks next; you may tap "Not now". Photos: in the Group chat tap "Add a photo", then "Take a photo" (the camera asks first) or "Choose one" (the system photo picker, which asks for nothing). A photo can also go on a check-in. It goes to a coach only if the server's photo-to-coach setting is on. More from Health Connect (steps, distance, sleep, resting heart rate) is on Me, each asked for on its own and shown only to you. Weight "Share as percent" (Me, the weight row) is off until you turn it on, after its own consent: the group sees only the percent, on Boards > Weight. Nothing read from Health Connect goes to the AI coaches. The week ahead: Today > "Plan my week" (days, "Mark a big night" and the group's week); Coaches > Recipes > "Plan my dinners" (Chef writes a week and a shopping list) and Coaches > Workouts > "Ask Trainer for a programme". Dinners you keep can be shared: "Share with a group", one list everyone ticks. Under Start on a workout, "Train together" opens a room the group sees on Today; it needs a second account to join. Boards > League: groups play as teams by average score. Group settings > The goal: a tally of money not spent on drink; the app holds and moves no money. To delete the account: Me > Settings > the last row, "Delete all my data", then type delete. The account and its data go at once; a report keeps what was reported for up to 90 days. App updates: JavaScript updates come over the air through Expo; they fix and improve what is here and never change what the app is for. Fourteen sells nothing and shows no ads. It is for adults, 18 and over; where Google Play's Age Signals says under 18, the app stops before sign-up.
```

## Apple: App Review Information

| Field                                       | Value                                           |
| ------------------------------------------- | ----------------------------------------------- |
| Sign-in required                            | Yes                                             |
| User name                                   | `<reviewer address: in App Store Connect only>` |
| Password                                    | `<the code: in App Store Connect only>`         |
| Contact first name, last name, phone, email | `<in App Store Connect only>`                   |

Notes (under App Store Connect's 4,000-character limit):

```text
Sign-in is by email code only; there is no password. The "Password" field holds the code. On the first screen tap "Get started", then "Continue", type the user name, tap "Send code", type the code, tap "Continue".

Age: on iOS 26 and later the app asks Apple's Declared Age Range once, before sign-up; the sheet is Apple's and may be declined. Under 18 stops there. The answer stays on the phone.

Consent: "What goes where" says what leaves the phone, what stays on it, and that the coaches are AI, run by Automatos AI on models from Anthropic, Google and OpenRouter. Nothing is sent to them before "Agree and continue".

Then type a name, tap "I have a code" and type <invite code: in App Store Connect only> to join a review group of made-up people. If it has expired, tap "Start a group".

Where things are:
- Today: "Dry today?", "Check in by hand", the pint button "Thinking about a drink?" (Just Auto, or Tell the group), and "Plan my week": your days, "Mark a big night", and the group's week.
- Group: the group chat, live. Type @ to ask a coach. Group settings is in the chat's header, with "Start or join another group" (up to five groups; with two or more, tap the group's name at the top to switch).
- Boards: the week, the season and the crown; "Weight" only while someone shares a percent. "League": groups play as teams; other groups see a team's name and average, never a person.
- Coaches: Auto, Trainer, Chef, Physio and Sleep, one to one (Physio and Sleep are not medical). "What Auto knows about me": what they remember; each can be forgotten. Recipes > "Plan my dinners" (once kept, "Share with a group") and Workouts > "Ask Trainer for a programme" are written by AI and kept only if you say so. Under Start on a workout: "Train together".
- Me: the month, the weight row, "Share your week so far" (a picture for the share sheet). Settings (from Me): notifications, Health (with "Let coaches see my week"), What the group sees, Step back, Blocked people, Sign out, About, and Delete all my data.
- The goal (Group settings): a tally of money not spent on drink. Fourteen holds and moves no money.
- Home screen: two widgets, "Your week" and "Pint button": no dry answer, message or weight.

AI: every coach message says "Written by AI". Long-press a coach's message for "Report this", a friend's for "Report" and "Block". Reports go to us, not to the group. Messages are screened on the phone before sending (crisis words, things that need a doctor now, alcohol withdrawal) and coach replies before showing; a held reply shows "That reply was held back."

Apple Health: after Your targets the app explains what it reads (workouts: the type, how long and when; weight only if switched on) before the system's prompt. You may tap "Not now". Kilos stay on the phone; with "Share as percent" on, only the change since the season began goes, as a percent. On Me, steps, distance, sleep and resting heart rate are each asked for on their own; a group sees a week's steps and distance only if the person shares them. With "Let coaches see my week" on, the week's averages go with each private message to Auto, Trainer, Physio or Sleep, for that reply only; never weight. These switches are off by default and ask for consent first.

Photos: in the Group chat tap "Add a photo", then "Take a photo" (the camera asks first) or "Choose one" (the system picker: the app sees only that photo). A photo can also go on a check-in, and, only if the server's photo-to-coach setting is on, to Chef. Long-press a friend's photo for "Report", your own for "Delete photo". Photos are kept 90 days at most.

Deleting an account: Me > Settings > the last row, "Delete all my data", then type delete. It all goes at once; a report keeps what was reported for up to 90 days.

Updates: JavaScript updates come over the air through Expo. They never change what the app is for.

Fourteen is not medical advice and sells nothing. It is for adults, 18 and over, in private groups joined by invite.
```

## Where each feature is (both stores)

| Feature                               | How to reach it                                                                                                                                                                                                                                                        | Source                                                                              |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Consent                               | After the first sign-in, before anything else; "Agree and continue"                                                                                                                                                                                                    | `src/onboarding/gate.ts`; `src/consent/strings.ts`                                  |
| Start a group                         | Start or join > Start a group (three steps: name, season and forfeit, targets), then the invite                                                                                                                                                                        | `src/group/strings.ts`; `app/(app)/start/`                                          |
| Join by code                          | Start or join > I have a code (six characters)                                                                                                                                                                                                                         | `src/group/strings.ts`; `app/(app)/join.tsx`                                        |
| The coaches                           | The Coaches place; in the group, @ a coach                                                                                                                                                                                                                             | `src/coaches/strings.ts`; `src/chat/strings.ts`                                     |
| Report this                           | Long-press a coach's message (private thread or group): "Report this"; a friend's message: "Report", "Block {Name}"                                                                                                                                                    | `src/coaches/ThreadScreen.tsx`; `src/chat/actions.ts`; `src/reports/`               |
| The pint button                       | Today: "Thinking about a drink?"                                                                                                                                                                                                                                       | `src/pint/strings.ts`                                                               |
| Delete all my data                    | Me > Settings > Delete all my data (last row), type `delete`                                                                                                                                                                                                           | `src/erase/strings.ts`; `server/src/legal/delete-account.ts`                        |
| Photos                                | The Group chat: "Add a photo" > "Take a photo" or "Choose one"; Today's check-in: "Add to check-in"; Chef's thread only while the server setting is on                                                                                                                 | `src/photos/strings.ts`; `src/chat/ChatScreen.tsx`; `src/today/CheckInPhotoRow.tsx` |
| More from Health                      | Me: "From Health Connect" or "From Apple Health", each of steps, distance, sleep and resting heart rate with its own "Show ..." button, then the system prompt                                                                                                         | `src/health-more/strings.ts`; `src/health-more/HealthMoreCards.tsx`                 |
| The Health ask                        | After Your targets the first time; later from Today's card or Settings > Health                                                                                                                                                                                        | `app/(app)/health.tsx`; `src/health/strings.ts`                                     |
| Notifications ask                     | Today: "Ask me each evening?" or "Hear from your group?", then the system prompt                                                                                                                                                                                       | `src/reminders/strings.ts`                                                          |
| The AI notice                         | "Written by AI · {time}" under every coach message; the Coaches place: "Five AI coaches, one to one." (as many as the server has: three until Physio's and Sleep's agents are set)                                                                                     | `src/coaches/strings.ts`; TEMPLATE.md rule 9.1                                      |
| The safety gate                       | Before a message is sent (crisis, urgent, withdrawal) and before a coach reply is shown                                                                                                                                                                                | `docs/safety.md`                                                                    |
| More than one group                   | Group settings: "Start or join another group"; with two or more, the group's name at the top of Today, Group and Boards switches                                                                                                                                       | `docs/api.md` Which group a route means; PRD-003 US-301                             |
| Step back                             | Me > Settings > Step back (one switch for each group); Boards then says "You've stepped back" with "Come back"                                                                                                                                                         | `src/sharing/strings.ts` `STEP_BACK_COPY`; `src/sharing/StepBackRow.tsx`            |
| Share as percent and the Weight board | Me or Your targets: the weight row, "Share as percent"; the consent lines first, then the row as the group will see it; Boards > Weight while someone shares                                                                                                           | `src/weight-share/strings.ts`; `src/boards/strings.ts`                              |
| Let coaches see my week               | iPhone only. Me > Settings > Health; the consent lines first, then the real figures; a private thread then shows "Sees your week"                                                                                                                                      | `src/coach-week/strings.ts`; `src/health/HealthSection.tsx`                         |
| The way-out card                      | Under Auto's reply in the private thread only, from fixed phrase lists: Step back, Leave the group, Not now                                                                                                                                                            | `src/way-out/`                                                                      |
| The age signal                        | Once, before sign-up (again at each open after an under-18 answer, until it is 18 or over); iOS 26 and later (Apple's sheet), Android from Google Play                                                                                                                 | `src/age/strings.ts`; PRD-003 US-309                                                |
| Widgets                               | The phone's widget gallery: "Your week" (small, medium) and "Pint button" (small)                                                                                                                                                                                      | `src/widgets/strings.ts`                                                            |
| Plan my week                          | Today: "Plan my week" (or "See my week"): a suggested week to keep or change, then the group's week with "Me too"                                                                                                                                                      | `src/week-plan/strings.ts`                                                          |
| A big night                           | The week screen or the pint sheet: "Mark a big night"; "Just me" stays on the phone, "Tell the group" asks for consent the first time                                                                                                                                  | `src/big-nights/strings.ts`                                                         |
| Dinners and the shopping list         | Coaches > Recipes > "Plan my dinners"; the answers go to Chef, the draft is read before it is kept, "Report this" is on it                                                                                                                                             | `src/dinners/strings.ts`                                                            |
| Programmes                            | Coaches > Workouts > "Ask Trainer for a programme"; consent the first time; steps are kept on the phone only                                                                                                                                                           | `src/programmes/strings.ts`                                                         |
| Training now                          | Me > Settings > What the group sees: "Tell the group when I start a workout", off by default; then Today: "Training now: {names}"                                                                                                                                      | `src/training-now/strings.ts`                                                       |
| What can I cook from this?            | Coaches > Recipes, only while the server's photo-to-coach setting is on                                                                                                                                                                                                | `src/book/strings.ts`                                                               |
| The week's picture                    | Today when a week has ended: "See it"; Me: "Share your week so far". It opens the phone's share sheet; nothing is sent to the server                                                                                                                                   | `src/wrapped/strings.ts`                                                            |
| How to do a move                      | A workout's page: the button beside a move, for the moves that have a picture or steps; the author and the licence are under them                                                                                                                                      | `src/moves/strings.ts`                                                              |
| The moves library                     | Coaches > Workouts > "Browse the moves": wger's moves by name, muscle and kit; no AI. The author and the licence are under each picture and its steps                                                                                                                  | `src/library/strings.ts`                                                            |
| The recipes and workouts library      | The end of Coaches > Recipes and of Coaches > Workouts: written once by Chef and Trainer, with "Written by AI" over the list and on each page, and "Report this" on a coach's page                                                                                     | `src/book/library/strings.ts`                                                       |
| The league                            | Boards > League (also Group settings > League). An owner starts one or joins with a code; each person counts in only after "Count me in"                                                                                                                               | `src/league/strings.ts`                                                             |
| The group's goal                      | Group settings > The goal (the owner); What the group sees: "Add my money kept", off by default. A tally: no payment, no money held                                                                                                                                    | `src/goal/strings.ts`                                                               |
| Train together                        | A saved or library workout's page, under Start: "Train together · {group}"; consent the first time. The others join from Today's card "Training together" with a second account; "Start for everyone" begins it, and "Report this" is on the room                      | `src/together/strings.ts`                                                           |
| A group's dinners                     | Coaches > Recipes > "Plan my dinners", keep the week, then "Share with a group"; consent the first time. The group opens it from the chat's line, the card over the chat or Today; the list is ticked and added to by everyone, with "Report this" on another person's | `src/group-dinners/strings.ts`                                                      |
| Pictures on recipes and workouts      | The rows of Coaches > Recipes and Workouts, and across a recipe's page; under a recipe's picture, "Picture made with AI"                                                                                                                                               | `src/book/pictures/`                                                                |
| The voice in a workout                | A workout in the player: the speaker button, off until pressed. Me > Settings has the voices, the speed and a sample                                                                                                                                                   | `src/voice/`, `src/workouts/voice/`                                                 |
| iPad                                  | The same places, at the side of a wide screen, in two columns where there is room                                                                                                                                                                                      | `src/layout/`                                                                       |

## Android differences for Play's reviewer

- **Health Connect.** On Android 14 and later it is part of the system; on Android 9 to 13 it is an
  app from Google Play. Steps, distance, sleep and resting heart rate are four more reads, each with
  its own prompt. Without it the app says "Health Connect isn’t on this phone" and offers the
  check-in by hand (`src/health/strings.ts` `HEALTH_MISSING_COPY`). The app needs Android 8.0 (API 26) or later (`app.json` `minSdkVersion`).
- **The coaches and Health Connect.** Nothing read from Health Connect goes to a coach, so "Let
  coaches see my week" is not in Settings on Android ([health-declaration.md](health-declaration.md),
  "What a coach is given on Android").
- **Camera.** "Take a photo" asks for the camera permission at that moment. "Choose one" opens
  Android's photo picker and asks for nothing (`READ_MEDIA_IMAGES` is blocked).
- **Notifications** need Android 13's permission; the app asks in its own words first. Group pushes
  on Android also need the Firebase credentials still owed (TEMPLATE.md); the daily question
  and the reminders of planned days are local and work without them.

## Risks to know before Apple's review

- **Guideline 1.2 (user-generated content).** Apple asks an app with user content for a way to
  filter objectionable material, to report it, to block abusive users, and for published contact
  information. Fourteen has Report, Block, the owner's Remove a person, the Terms' group rules, and
  private groups of at most 20 joined by invite. Its safety gate screens for crisis words, things
  that need a doctor now and withdrawal, not abuse, and a group post that trips it is still sent
  (`docs/safety.md`). Recommended:
  submit as is, with the Notes above; if Apple asks for a filter, add one to the group's send path.
  A support address is still owed (TEMPLATE.md), and Apple wants one.
- **Guideline 5.1.2(i) (personal data to a third-party AI).** The consent step names the AI
  companies before anything is sent (`src/consent/wording.ts`), and the release check refuses a
  production build while `src/consent/ai-companies.json` is empty. The week's averages from Apple
  Health go to the coaches' model company only after the person turns on "Let coaches see my week",
  sees the figures and agrees to the `2027-03` lines.
- **Guideline 5.1.3(i) (health data).** It bars using or disclosing health data to third parties
  "for advertising, marketing, or other use-based data mining purposes other than improving health
  management … and then only with permission" (App Review Guidelines, read 16 December 2026). The
  week's averages go to an AI company for one reply to the person, with permission, and for nothing
  else; nothing is sold or used for ads.

## The rest of Play's App content

| Section                              | Answer                                                       | Where it is written                              |
| ------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------ |
| Privacy policy                       | `https://<server>/privacy`                                   | `server/src/legal/words.ts`                      |
| Ads                                  | No ads                                                       | `src/release/__tests__/dependency-audit.test.ts` |
| App access                           | Above                                                        | This page                                        |
| Content rating                       | The IARC questionnaire                                       | [content-rating.md](content-rating.md)           |
| Target audience and content          | 18 and over only; not designed to appeal to children         | [content-rating.md](content-rating.md)           |
| Data safety                          | The form's answers                                           | [play-data-safety.md](play-data-safety.md)       |
| Health apps, Health Connect          | The declaration                                              | [health-declaration.md](health-declaration.md)   |
| Advertising ID                       | No, once the APK scan shows no `AD_ID`                       | [play-data-safety.md](play-data-safety.md)       |
| Financial features, government, news | None: the group's goal is a tally; no money is held or moved | `src/goal/strings.ts`                            |
| Store listing                        | The text and graphics                                        | [store-listing.md](store-listing.md)             |
