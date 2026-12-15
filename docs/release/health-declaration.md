# Health apps declaration and Health Connect permissions

The answers for Play Console > App content > **Health apps** (the declaration of the app's health
features) and the **Health Connect** permissions declaration (each permission the app declares, and
why). The facts are [store-facts.md](store-facts.md) rows 4 to 7, 15 and 16. Play's form names and the list of
feature categories were not read here: check the names on screen and keep the answers.

## The app's health features

| Feature                                  | What it does                                                                                                                                           | Source                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| Workouts check in by themselves (US-106) | Reads finished exercise sessions from Health Connect; one of 20 minutes or more on an open day becomes a check-in (kind, minutes, start)               | `src/health/native.android.ts`, `qualify.ts`, `sync.ts` |
| Weight, private (US-109)                 | With weight set to "Only me", reads weight from Health Connect (or the person types it) and shows the change since the season began, on the phone only | `src/weight/weight.ts`, `read-health.ts`, `percent.ts`  |
| Steps, private (US-210)                  | Reads the day's and the week's steps from Health Connect, only after the person chooses to see them, and shows them on the phone only                  | `src/health-more/android.ts`, `read.ts`, `memory.ts`    |
| How far a session went (US-210)          | Reads the distance of a recent session (the last seven days) from Health Connect and shows it on the phone only                                        | `src/health-more/android.ts`, `read.ts`                 |
| Sleep, private (US-210)                  | Reads sleep sessions from Health Connect, shows last night's hours and the last week beside the two weeks before the season, on the phone only         | `src/health-more/android.ts`, `records.ts`, `since.ts`  |
| Resting heart rate, private (US-210)     | Reads resting heart rate from Health Connect, shows the latest and the last week beside the two weeks before the season, on the phone only             | `src/health-more/android.ts`, `read.ts`, `since.ts`     |
| Dry days                                 | The person answers "Dry today?"; not from Health Connect                                                                                               | `src/today/`                                            |
| The coaches                              | AI coaches give general training and food ideas; not medical advice, no diagnosis, no treatment                                                        | `server/src/legal/words.ts` Terms; `docs/safety.md`     |

**Categories to tick in the Health apps declaration** (check the names on screen; recommended first):
activity and fitness tracking (workouts as check-ins, steps and distance shown to the person); weight management (weight on the phone); sleep and resting heart rate (shown to the person, with no verdict); and,
if the form lists one, a category for alcohol or habit change (the dry days). Do not tick anything
medical: the app makes no diagnosis, gives no treatment, and is not a medical device (Terms, "It is
not medical advice").

## Health Connect permissions

Declared in `app.json` `android.permissions` and in `docs/release/android-permissions.json`
(`allowed`), and nothing to write: the app never asks for a write permission
(`docs/native-modules.md`, "Android permissions"). The app asks in its own words first, then shows
Health Connect's own prompt: for workouts ("Let workouts check in by themselves",
`src/health/strings.ts` `HEALTH_ASK_COPY`), and for steps, distance, sleep and resting heart rate
each on its own, only when the person chooses to see it (`src/health-more/strings.ts` `KIND_COPY`).

### `android.permission.health.READ_EXERCISE` (declared)

| Question (check the name on screen) | Answer                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data type                           | Exercise sessions (`ExerciseSession`)                                                                                                                                                                                                                                                                                                                |
| Why the app needs it                | So a workout the person already logs (on a watch, in another app) checks them in to their group's season by itself, instead of typing it by hand.                                                                                                                                                                                                    |
| How it is used                      | While the app is open, it reads sessions that started in the days that still take a check-in (yesterday until noon, and today). It sends one a day, the longest of 20 minutes or more, as a check-in: its kind, its minutes and its start time. The person can say "That wasn't a workout" and it is taken back.                                     |
| Where it goes                       | The check-in goes to Fourteen's server, and the group sees it unless the person switched "Check-ins" off. In a coach's group turn and the Sunday round-up, Anthropic (the coaches' model provider) is given a line such as "checked in: a run" (no minutes). The raw session, its store id and anything else Health Connect holds stay on the phone. |
| Retention                           | The check-in is kept until the person deletes their data or leaves the group. On the phone, the ids of sessions already sent (at most 200) are kept in the encrypted store so none is sent twice, until sign-out or delete all.                                                                                                                      |
| Background reading                  | None: `READ_HEALTH_DATA_IN_BACKGROUND` is not declared.                                                                                                                                                                                                                                                                                              |
| Source                              | `app.json`; `docs/release/android-permissions.json`; `src/health/native.android.ts`, `sync.ts` (`SENT_MOST`); `docs/api.md` `POST /v1/check-ins`; `server/src/chat/facts.ts`                                                                                                                                                                         |

### `android.permission.health.READ_WEIGHT` (declared)

| Question (check the name on screen) | Answer                                                                                                                                                                                                     |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data type                           | Weight (`Weight`)                                                                                                                                                                                          |
| Why the app needs it                | So a person who switches weight to "Only me" sees their own change since the season began without typing it.                                                                                               |
| How it is used                      | Asked only when the person switches weight on. Reads weight readings from two weeks before the season's first day to now, and works out the change as a percent on the phone.                              |
| Where it goes                       | Nowhere: kept in the encrypted store on the phone. No request, cache entry or log line carries it, in kilos or as a percent; the group never sees it.                                                      |
| Retention                           | On the phone until the person switches weight "Off", signs out or deletes their data.                                                                                                                      |
| Source                              | `src/weight/weight.ts`, `read-health.ts` (`START_LOOKBACK_DAYS`); `docs/api.md` ("No request carries a weight"); `src/api/__tests__/request-bodies.test.ts`; `src/weight/__tests__/weight-privacy.test.ts` |

Health Connect returns only data from 30 days before a permission was granted unless the app also
holds `READ_HEALTH_DATA_HISTORY`, which is not declared. A person who switches weight on deep into a
season may get no starting value from Health Connect and is asked to type one. Check this on a
device before the first submission.

### `android.permission.health.READ_STEPS` (declared)

| Question (check the name on screen) | Answer                                                                                                                                                                                                         |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data type                           | Steps (`Steps`)                                                                                                                                                                                                |
| Why the app needs it                | So a person who chooses to see their steps today and this week sees them without typing anything.                                                                                                              |
| How it is used                      | Asked only when the person taps "Show my steps". Reads Health Connect's total for each day of the last seven days (so a phone and a watch counting the same walk count it once) and adds them up on the phone. |
| Where it goes                       | Nowhere: shown only to the person on the phone. No request, cache entry or log line carries it; not sent to the group, the server or the coaches.                                                              |
| Retention                           | Not kept: read when the card opens and held on screen. The phone keeps only that the person said yes, until sign-out or delete all.                                                                            |
| Source                              | `app.json`; `docs/release/android-permissions.json`; `src/health-more/android.ts` (`stepsOn`), `read.ts`, `memory.ts`; `src/health-more/__tests__/health-more-privacy.test.ts`                                 |

### `android.permission.health.READ_DISTANCE` (declared)

| Question (check the name on screen) | Answer                                                                                                                                                                                   |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data type                           | Distance (`Distance`)                                                                                                                                                                    |
| Why the app needs it                | So a person who chooses to see how far a run, walk, ride or swim went sees it.                                                                                                           |
| How it is used                      | Asked only when the person taps "Show distances". Reads Health Connect's distance total across one session that started in the last seven days, and shows it in kilometres on the phone. |
| Where it goes                       | Nowhere: shown only to the person on the phone. The check-in sent to the server still holds only the kind, the minutes and the start time.                                               |
| Retention                           | Not kept: read when the card opens and held on screen. The phone keeps only that the person said yes, until sign-out or delete all.                                                      |
| Source                              | `app.json`; `docs/release/android-permissions.json`; `src/health-more/android.ts` (`sessionDistance`), `read.ts`; `src/health-more/__tests__/health-more-privacy.test.ts`                |

### `android.permission.health.READ_SLEEP` (declared)

| Question (check the name on screen) | Answer                                                                                                                                                                                                             |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Data type                           | Sleep (`SleepSession`)                                                                                                                                                                                             |
| Why the app needs it                | So a person who chooses to see their sleep sees the hours they slept, and the last week beside the two weeks before the season began.                                                                              |
| How it is used                      | Asked only when the person taps "Show my sleep". Reads sleep sessions from the two weeks before the season began to now, works out the hours asleep and the averages on the phone, and shows them with no verdict. |
| Where it goes                       | Nowhere: shown only to the person on the phone. Not sent to the group, the server or the coaches.                                                                                                                  |
| Retention                           | Not kept: read when the card opens and held on screen. The phone keeps only that the person said yes, and the first day of the latest season, until sign-out or delete all.                                        |
| Source                              | `app.json`; `docs/release/android-permissions.json`; `src/health-more/android.ts` (`sleepSpans`), `records.ts`, `since.ts`, `memory.ts`; `src/health-more/__tests__/health-more-privacy.test.ts`                   |

### `android.permission.health.READ_RESTING_HEART_RATE` (declared)

| Question (check the name on screen) | Answer                                                                                                                                                                                              |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Data type                           | Resting heart rate (`RestingHeartRate`)                                                                                                                                                             |
| Why the app needs it                | So a person who chooses to see their resting heart rate sees the latest figure, and the last week beside the two weeks before the season began.                                                     |
| How it is used                      | Asked only when the person taps "Show my resting heart rate". Reads the readings from the two weeks before the season began to now, averages each day on the phone, and shows them with no verdict. |
| Where it goes                       | Nowhere: shown only to the person on the phone. Not sent to the group, the server or the coaches. No heart rate is in any request or event line (`docs/api.md`, event lines).                       |
| Retention                           | Not kept: read when the card opens and held on screen. The phone keeps only that the person said yes, until sign-out or delete all.                                                                 |
| Source                              | `app.json`; `docs/release/android-permissions.json`; `src/health-more/android.ts` (`restingHeart`), `read.ts`, `since.ts`; `src/health-more/__tests__/health-more-privacy.test.ts`                  |

None of the six permissions is read in the background. The same 30-day limit applies to all of them
unless `READ_HEALTH_DATA_HISTORY` is held, which it is not: the two weeks before a season are read
only as far as Health Connect returns them, and a card says so calmly when there is not enough
(`src/health-more/since.ts`, `SINCE_COPY.notYet`). Check this on a device before the first
submission.

## The privacy policy and the rationale screen

- **Privacy policy:** `https://<server>/privacy`. It says what is read from Health Connect and what is
  sent: "Your workouts as Apple Health or Health Connect holds them. Fourteen reads the kind, the
  length and the time to make a check-in, and sends only that." and "Your weight. It is never sent to
  us." (`server/src/legal/words.ts`, "What stays on your phone"). It names steps,
  the distance of a session, hours asleep and resting heart rate under the same heading: each asked for
  on its own, read on the phone and shown only to the person.
- **The rationale screen.** Health Connect opens the app with
  `androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE`, and opens the `ViewPermissionUsageActivity`
  alias from its settings. `plugins/with-health-privacy.js` moves both off the main activity onto
  a small activity of their own, `HealthPrivacyActivity`, which opens the app at
  `fourteen://health-privacy`: the screen "Your health data"
  (`app/health-privacy.tsx`, words in `src/health/privacy/strings.ts`: workouts, weight, steps, distance,
  sleep and resting heart rate), with a link to the full privacy policy. Held by `plugins/__tests__/with-health-privacy.test.ts` and
  `src/config/__tests__/app-config.test.ts`. Check on a device that Health Connect's "Read privacy
  policy" link opens that screen, not Today (docs/release/android.md, Device checks).

## Owner decisions

1. **Limited Use statement.** Google's Health Connect policy may ask the privacy policy to state that
   data from Health Connect is used under its Limited Use requirements. The policy does not say so
   today. Recommended: read the policy's current text in Play Console's declaration and add a line
   to `words.ts` if it asks for one. Otherwise: submit as is and add it if Play asks.
2. **Exercise-derived check-ins reaching Anthropic.** A check-in line (kind only) is part of the
   context a coach gets in the group. That serves a feature the person sees (the coaches in their
   group), which Health Connect's policy allows; check that the declaration's wording for transfers
   to third parties accepts it. Recommended: say it in the declaration's "how it is used" as above.
