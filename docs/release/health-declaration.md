# Health apps declaration and Health Connect permissions

The answers for Play Console > App content > **Health apps** (the declaration of the app's health
features) and the **Health Connect** permissions declaration (each permission the app declares, and
why). The facts are [store-facts.md](store-facts.md) rows 4 to 7 and 15 to 18. Play's form names and the list of
feature categories were not read here: check the names on screen and keep the answers. Google's
rules for what may be done with Health Connect data were read on Google's own pages on 16 December
2026: see "Google's rules for Health Connect data" below.

## The app's health features

| Feature                                  | What it does                                                                                                                                                                                                                                                                                           | Source                                                                      |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| Workouts check in by themselves (US-106) | Reads finished exercise sessions from Health Connect; one of 20 minutes or more on an open day becomes a check-in (kind, minutes, start), in each of the person's groups with a season running that day                                                                                                | `src/health/native.android.ts`, `qualify.ts`, `sync.ts`                     |
| Weight (US-109, US-303)                  | With weight set to "Only me" or "Share as percent", reads weight from Health Connect (or the person types it) and shows the change since the season began. The kilos stay on the phone. With "Share as percent", only the change as a percent is sent, and the group sees it on the Weight board       | `src/weight/weight.ts`, `read-health.ts`, `percent.ts`; `src/weight-share/` |
| Steps (US-210)                           | Reads the day's and the week's steps from Health Connect, only after the person chooses to see them, and shows them on the phone                                                                                                                                                                       | `src/health-more/android.ts`, `read.ts`, `memory.ts`                        |
| How far a session went (US-210)          | Reads the distance of a recent session (the last seven days) from Health Connect and shows it on the phone only                                                                                                                                                                                        | `src/health-more/android.ts`, `read.ts`                                     |
| Sleep (US-210)                           | Reads sleep sessions from Health Connect, shows last night's hours and the last week beside the two weeks before the season, on the phone                                                                                                                                                              | `src/health-more/android.ts`, `records.ts`, `since.ts`                      |
| Resting heart rate (US-210)              | Reads resting heart rate from Health Connect, shows the latest and the last week beside the two weeks before the season, on the phone                                                                                                                                                                  | `src/health-more/android.ts`, `read.ts`, `since.ts`                         |
| Let coaches see my week (US-305)         | Off until the person turns it on. Then each private message to Auto, Trainer, Physio or Sleep carries the week's averages of what the phone already reads (sessions and minutes, hours asleep a night, resting heart rate, steps a day), for that one reply. Never weight, never Chef, never the group | `src/coach-week/`; `server/src/chat/week.ts`                                |
| Dry days                                 | The person answers "Dry today?"; not from Health Connect                                                                                                                                                                                                                                               | `src/today/`                                                                |
| The coaches                              | Five AI coaches (Auto, Trainer, Chef, Physio, Sleep) give general training, food, moving and resting ideas; not medical advice, no diagnosis, no treatment. Physio and Sleep never name a condition, read a scan or suggest a medicine or supplement                                                   | `server/src/legal/words.ts` Terms; `docs/persona/`; `docs/safety.md`        |

**Categories to tick in the Health apps declaration** (check the names on screen; recommended first):
activity and fitness tracking (workouts as check-ins, steps and distance shown to the person); fitness coaching (the coaches, and the week they may be sent); weight management (weight on the phone, a percent on the group's board); sleep and resting heart rate (shown to the person, with no verdict); and,
if the form lists one, a category for alcohol or habit change (the dry days). Do not tick anything
medical: the app makes no diagnosis, gives no treatment, and is not a medical device (Terms, "It is
not medical advice"). Physio and Sleep are not medical and say so.

## Health Connect permissions

Declared in `app.json` `android.permissions` and in `docs/release/android-permissions.json`
(`allowed`), and nothing to write: the app never asks for a write permission
(`docs/native-modules.md`, "Android permissions"). The app asks in its own words first, then shows
Health Connect's own prompt: for workouts ("Let workouts check in by themselves",
`src/health/strings.ts` `HEALTH_ASK_COPY`), and for steps, distance, sleep and resting heart rate
each on its own, only when the person chooses to see it (`src/health-more/strings.ts` `KIND_COPY`).
"Let coaches see my week" asks Health Connect for nothing new: it uses only the kinds the person has
already allowed (`src/coach-week/read-week.ts`).

### `android.permission.health.READ_EXERCISE` (declared)

| Question (check the name on screen) | Answer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Data type                           | Exercise sessions (`ExerciseSession`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Why the app needs it                | So a workout the person already logs (on a watch, in another app) checks them in to their group's season by itself, instead of typing it by hand.                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| How it is used                      | While the app is open, it reads sessions that started in the days that still take a check-in (yesterday until noon, and today). It sends one a day, the longest of 20 minutes or more, as a check-in: its kind, its minutes and its start time. The person can say "That wasn't a workout" and it is taken back. With "Let coaches see my week" on, the last seven days' sessions are also counted on the phone: how many, and their minutes in all.                                                                                                                                                                           |
| Where it goes                       | The check-in goes to Fourteen's server, and each of the person's groups with a season running that day sees it unless the person switched "Check-ins" off there or stepped back. In a coach's group turn and the Sunday round-up, Anthropic (the coaches' model provider) is given a line such as "checked in: a run" (no minutes). With "Let coaches see my week" on, the week's count and minutes go with a private message to Auto, Trainer, Physio or Sleep: to Fourteen's server, Automatos AI and Anthropic, for that one reply. The raw session, its store id and anything else Health Connect holds stay on the phone. |
| Retention                           | The check-in is kept until the person deletes their data, or leaves the group (that group's copy). The week's count and minutes are not kept by the server or Automatos AI; a reply that mentions them is kept like every reply (up to 90 days). On the phone, the ids of sessions already sent (at most 200) are kept in the encrypted store so none is sent twice, until sign-out or delete all.                                                                                                                                                                                                                             |
| Background reading                  | None: `READ_HEALTH_DATA_IN_BACKGROUND` is not declared.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Source                              | `app.json`; `docs/release/android-permissions.json`; `src/health/native.android.ts`, `sync.ts` (`SENT_MOST`); `src/coach-week/week.ts` (`sessionsOf`); `docs/api.md` `POST /v1/check-ins`, A coach and your week; `server/src/chat/facts.ts`                                                                                                                                                                                                                                                                                                                                                                                   |

### `android.permission.health.READ_WEIGHT` (declared)

| Question (check the name on screen) | Answer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Data type                           | Weight (`Weight`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Why the app needs it                | So a person who switches weight on sees their own change since the season began without typing it, and, if they choose Share as percent, their group sees that change as a percent on the Weight board.                                                                                                                                                                                                                                                                                                      |
| How it is used                      | Asked only when the person switches weight on. Reads weight readings from two weeks before the season's first day to now, and works out the change as a percent on the phone.                                                                                                                                                                                                                                                                                                                                |
| Where it goes                       | Weight in kilos: nowhere. It is kept in the encrypted store on the phone; no request, cache entry or log line carries it. With Share as percent on for a group (off by default, after the person agrees to the wording `2027-03`), the phone sends one figure, the percent since the season's first day, in one request. The server works out the figure that counts (at most 1% down a week) and keeps only that; the group sees it on the Weight board. No coach, round-up, push or chat line is given it. |
| Retention                           | Kilos: on the phone until the person switches weight "Off", signs out or deletes their data. The figure that counts: until the person stops sharing, leaves the group or deletes their data, or the group's next season begins; at most 30 days after the season ends.                                                                                                                                                                                                                                       |
| Source                              | `src/weight/weight.ts`, `read-health.ts` (`START_LOOKBACK_DAYS`); `src/weight-share/`; `server/src/weight/`; `docs/api.md` Share as percent; `src/api/__tests__/request-bodies.test.ts`; `src/weight/__tests__/weight-privacy.test.ts`                                                                                                                                                                                                                                                                       |

Health Connect returns only data from 30 days before a permission was granted unless the app also
holds `READ_HEALTH_DATA_HISTORY`, which is not declared. A person who switches weight on deep into a
season may get no starting value from Health Connect and is asked to type one. Check this on a
device before the first submission.

### `android.permission.health.READ_STEPS` (declared)

| Question (check the name on screen) | Answer                                                                                                                                                                                                                                                                                                                            |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data type                           | Steps (`Steps`)                                                                                                                                                                                                                                                                                                                   |
| Why the app needs it                | So a person who chooses to see their steps today and this week sees them without typing anything.                                                                                                                                                                                                                                 |
| How it is used                      | Asked only when the person taps "Show my steps". Reads Health Connect's total for each day of the last seven days (so a phone and a watch counting the same walk count it once) and adds them up on the phone. With "Let coaches see my week" on, the phone also works out the steps a day, on average, over the last seven days. |
| Where it goes                       | A day's steps: shown only to the person on the phone, never sent. With "Let coaches see my week" on, the average a day goes with a private message to Auto, Trainer, Physio or Sleep: to Fourteen's server, Automatos AI and Anthropic, for that one reply. Never to the group or Chef.                                           |
| Retention                           | The phone keeps no reading: read when the card opens and held on screen; it keeps only that the person said yes, until sign-out or delete all. The average is not kept by the server or Automatos AI; a reply that mentions it is kept like every reply.                                                                          |
| Source                              | `app.json`; `docs/release/android-permissions.json`; `src/health-more/android.ts` (`stepsOn`), `read.ts`, `memory.ts`; `src/coach-week/`; `src/health-more/__tests__/health-more-privacy.test.ts`                                                                                                                                 |

### `android.permission.health.READ_DISTANCE` (declared)

| Question (check the name on screen) | Answer                                                                                                                                                                                              |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data type                           | Distance (`Distance`)                                                                                                                                                                               |
| Why the app needs it                | So a person who chooses to see how far a run, walk, ride or swim went sees it.                                                                                                                      |
| How it is used                      | Asked only when the person taps "Show distances". Reads Health Connect's distance total across one session that started in the last seven days, and shows it in kilometres on the phone.            |
| Where it goes                       | Nowhere: shown only to the person on the phone. The check-in sent to the server still holds only the kind, the minutes and the start time, and the week a coach may be sent has no distance.        |
| Retention                           | Not kept: read when the card opens and held on screen. The phone keeps only that the person said yes, until sign-out or delete all.                                                                 |
| Source                              | `app.json`; `docs/release/android-permissions.json`; `src/health-more/android.ts` (`sessionDistance`), `read.ts`; `src/coach-week/week.ts`; `src/health-more/__tests__/health-more-privacy.test.ts` |

### `android.permission.health.READ_SLEEP` (declared)

| Question (check the name on screen) | Answer                                                                                                                                                                                                                                                                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Data type                           | Sleep (`SleepSession`)                                                                                                                                                                                                                                                                                                               |
| Why the app needs it                | So a person who chooses to see their sleep sees the hours they slept, and the last week beside the two weeks before the season began.                                                                                                                                                                                                |
| How it is used                      | Asked only when the person taps "Show my sleep". Reads sleep sessions from the two weeks before the season began to now, works out the hours asleep and the averages on the phone, and shows them with no verdict.                                                                                                                   |
| Where it goes                       | A night's sleep: shown only to the person on the phone, never sent. With "Let coaches see my week" on, the hours asleep a night, on average over the last seven days, go with a private message to Auto, Trainer, Physio or Sleep: to Fourteen's server, Automatos AI and Anthropic, for that one reply. Never to the group or Chef. |
| Retention                           | The phone keeps no reading: read when the card opens and held on screen; it keeps only that the person said yes, and the first day of the latest season, until sign-out or delete all. The average is not kept by the server or Automatos AI; a reply that mentions it is kept like every reply.                                     |
| Source                              | `app.json`; `docs/release/android-permissions.json`; `src/health-more/android.ts` (`sleepSpans`), `records.ts`, `since.ts`, `memory.ts`; `src/coach-week/`; `src/health-more/__tests__/health-more-privacy.test.ts`                                                                                                                  |

### `android.permission.health.READ_RESTING_HEART_RATE` (declared)

| Question (check the name on screen) | Answer                                                                                                                                                                                                                                                                                                                                                    |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data type                           | Resting heart rate (`RestingHeartRate`)                                                                                                                                                                                                                                                                                                                   |
| Why the app needs it                | So a person who chooses to see their resting heart rate sees the latest figure, and the last week beside the two weeks before the season began.                                                                                                                                                                                                           |
| How it is used                      | Asked only when the person taps "Show my resting heart rate". Reads the readings from the two weeks before the season began to now, averages each day on the phone, and shows them with no verdict.                                                                                                                                                       |
| Where it goes                       | A reading: shown only to the person on the phone, never sent, and in no event line (`docs/api.md`, event lines). With "Let coaches see my week" on, the average over the last seven days goes with a private message to Auto, Trainer, Physio or Sleep: to Fourteen's server, Automatos AI and Anthropic, for that one reply. Never to the group or Chef. |
| Retention                           | The phone keeps no reading: read when the card opens and held on screen; it keeps only that the person said yes, until sign-out or delete all. The average is not kept by the server or Automatos AI; a reply that mentions it is kept like every reply.                                                                                                  |
| Source                              | `app.json`; `docs/release/android-permissions.json`; `src/health-more/android.ts` (`restingHeart`), `read.ts`, `since.ts`; `src/coach-week/`; `src/health-more/__tests__/health-more-privacy.test.ts`                                                                                                                                                     |

None of the six permissions is read in the background. The same 30-day limit applies to all of them
unless `READ_HEALTH_DATA_HISTORY` is held, which it is not: the two weeks before a season are read
only as far as Health Connect returns them, and a card says so calmly when there is not enough
(`src/health-more/since.ts`, `SINCE_COPY.notYet`). Check this on a device before the first
submission.

## Google's rules for Health Connect data

Read on 16 December 2026, on these pages:

- Play Console Help, "Permissions and APIs that Access Sensitive Information", its Health Connect
  part (Appropriate Access to and Use of Health Connect, Limited Use, Minimum Scope, Transparent and
  Accurate Notice and Control): https://support.google.com/googleplay/android-developer/answer/9888170
- Play Console Help, "Android Health Permissions: Guidance and FAQs":
  https://support.google.com/googleplay/android-developer/answer/12991134
- Play Console Help, "User Data": https://support.google.com/googleplay/android-developer/answer/10144311

What they say, as it bears on Fourteen:

| Rule (the page's words, in short)                                                                                                                                                                                                          | How Fourteen stands                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Approved use cases include "fitness and wellness, rewards, fitness coaching, corporate wellness" (9888170)                                                                                                                                 | Fitness and wellness, and fitness coaching.                                                                                                                                                                                                                                                                       |
| "Data use should be limited to providing or improving the appropriate use case or features visible in the application's user interface" (9888170, Limited Use)                                                                             | Each use is a feature the person sees: the check-in, their own cards, the Weight board, a coach's reply.                                                                                                                                                                                                          |
| "User data may only be transferred to third parties with explicit user consent: for security purposes …, to comply with applicable laws or regulations, or as part of mergers/acquisitions" (9888170, Limited Use)                         | No exception for service providers is written. Anthropic receives a check-in line (kind only) in group turns, and, with "Let coaches see my week" on, the week's averages. See owner decisions 2 and 3.                                                                                                           |
| "Human access to user data is restricted unless explicit user consent is obtained, for security purposes, to comply with laws, or when aggregated for internal operations …" (9888170)                                                     | No one at Fourteen reads Health Connect data. A report the person makes on a coach's private reply goes to Automatos AI and may hold a figure the reply mentioned: the person chose to send it.                                                                                                                   |
| "All other transfers, uses, or sale of Health Connect data is prohibited", including advertising platforms, data brokers, ads, credit-worthiness or lending, medical devices without clearance, and Protected Health Information (9888170) | None of these. No ads, no sale, not a medical device.                                                                                                                                                                                                                                                             |
| Prohibited: "Sharing health data with third parties without explicit, informed user consent" and "Publicly displaying or socially sharing sensitive data without explicit user consent" (12991134)                                         | The weight percent reaches the group only after the person turns on Share as percent for that group, sees the row as the group will see it, and agrees to the wording `2027-03`. The week's averages go only after the person turns on "Let coaches see my week", sees the real figures, and agrees to `2027-03`. |
| The privacy policy must say what health data is collected and accessed, how it is used, stored and shared, retention and deletion, and security (12991134; 9888170 Transparent and Accurate Notice)                                        | The privacy policy names each (`server/src/legal/words.ts`). Owner decision 1 is about a Limited Use statement.                                                                                                                                                                                                   |
| The User Data policy lets data go "as necessary to service providers", and says its requirements "also apply to third-party AI integrations" (10144311)                                                                                    | This is the Data safety form's footing for "Shared: No" ([play-data-safety.md](play-data-safety.md)). It is not written into Health Connect's Limited Use.                                                                                                                                                        |

None of the three pages says anything about training AI models on Health Connect data, or names AI
services beyond the two lines above and the FAQ's advice that AI agents use the Matchmaking API
before asking for access.

## The privacy policy and the rationale screen

- **Privacy policy:** `https://<server>/privacy`. It says what is read from Health Connect and what is
  sent: "Your workouts as Apple Health or Health Connect holds them. Fourteen reads the kind, the
  length and the time to make a check-in, and sends only that." and "Your weight in kilos. It is
  never sent to us. If you choose to share it with a group as a percent, your phone works out the
  change since the season began and sends only that." (`server/src/legal/words.ts`, "What stays on
  your phone"). It names steps, the distance of a session, hours asleep and resting heart rate under
  the same heading: each asked for on its own, read on the phone and shown only to the person, and
  sent only as averages if the person lets the coaches see their week. "Who handles it for us" says
  where the week's averages go: Automatos AI and Anthropic, for that one reply.
- **The rationale screen.** Health Connect opens the app with
  `androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE`, and opens the `ViewPermissionUsageActivity`
  alias from its settings. `plugins/with-health-privacy.js` moves both off the main activity onto
  a small activity of their own, `HealthPrivacyActivity`, which opens the app at
  `fourteen://health-privacy`: the screen "Your health data"
  (`app/health-privacy.tsx`, words in `src/health/privacy/strings.ts`: workouts, weight and the
  percent, steps, distance, sleep and resting heart rate, and the week's averages for the coaches),
  with a link to the full privacy policy. Held by `plugins/__tests__/with-health-privacy.test.ts` and
  `src/config/__tests__/app-config.test.ts`. Check on a device that Health Connect's "Read privacy
  policy" link opens that screen, not Today (docs/release/android.md, Device checks).

## Owner decisions

1. **Limited Use statement.** None of the pages read on 16 December 2026 asks the privacy policy to
   state that Health Connect data is used under Limited Use, and the policy does not say so today.
   Recommended: read the text in Play Console's declaration and add a line to `words.ts` if it asks
   for one. Otherwise: submit as is and add it if Play asks.
2. **Exercise-derived check-ins reaching Anthropic.** A check-in line (kind only) is part of the
   context a coach gets in the group. Health Connect's Limited Use writes no service-provider
   exception, so this is a transfer to a third party that needs the person's explicit consent. The
   consent step names Anthropic and says the coaches read "your numbers", but it is not a consent to
   Health Connect data in particular. Recommended: before the first Android release, either add a
   line to the consent wording that names a check-in from Health Connect going to the coaches'
   model company, or send only hand-typed check-ins' kinds to the coaches; then say it in the
   declaration's "how it is used" as above.
3. **The week's averages reaching Anthropic (open before any Android release).** "Let coaches see
   my week" is off by default, shows the real figures before it is turned on, and needs the wording
   `2027-03`, which names the averages and that they go to the coaches. That is the person's
   explicit consent, which Health Connect's Limited Use asks for. Two points are not settled by
   what Google wrote:
   - The Limited Use line reads "with explicit user consent:" followed by security, law and
     mergers. Read one way, consent is one ground among those. Read the other way, those three are
     the only purposes a transfer may serve, even with consent, and sending the averages to an AI
     company to write a reply is not allowed. The FAQ's "without explicit, informed user consent"
     supports the first reading; the policy text does not say which.
   - A reply that mentions a figure is kept up to 90 days at Automatos AI, and the words of private
     chats also go to OpenRouter and Google to pick out memories. The consent line says "a reply may
     mention them"; it does not say that such a reply goes to those two companies.
     Recommended: before the first Android release, ask Google through Play Console's policy support
     whether a transfer of Health Connect data to an AI service provider to answer the person, with
     their explicit consent, is allowed, and state in the declaration that the averages go to the
     coaches' model company for one reply, and add to the `2027-03` lines that a reply that mentions
     a figure is read like any other reply. Until Google answers, the switch can be kept off on
     Android (a code change, not built). Otherwise: submit with the declaration as written and change
     it if Play refuses. None of this touches the iPhone build.
