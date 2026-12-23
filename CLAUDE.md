# CLAUDE.md — Fourteen

Fourteen: get fit with your mates. An app (iPhone, iPad and Android) for a small group's season of
training and dry days, Powered by Automatos AI. Native Expo app, no WebView. Copied from Automatos
Go (https://github.com/AutomatosAI/automatos-go) at the commit `TEMPLATE.md` names, which also
lists what was kept, removed and changed, and where the app differs from the app standard.

The source is public to be read; all rights reserved (`package.json` `"license": "UNLICENSED"`).
No Apache wording: the template's licence does not apply here.

Wave 0 was the foundation: five places (Today, Group, Boards, Coaches, Me) and Settings with Sign out
and About. Wave 1 is being built. Its first slice: the first run (C-01, C-02), sign-up and sign-in by
email code (US-101), consent (US-102), the person's name, start a group and its invite (US-103, the
first box of US-111), join by code or link (US-104), the Group place and Group settings. Its second
slice, part 1: your targets (C-07), Today with the dry question and a check-in by hand (C-08,
C-13), the boards and the crown (C-12), Me's month (C-15) and the season's end (C-20). Part 2,
the native batch: workouts read from Apple Health and Health Connect and checked in (US-105,
US-106, C-06, C-13), weight kept on the phone (US-109), the daily dry question as a local
notification (US-108, C-18), Copy code and the invite card (C-19). Slice C: the coaches and the
private threads (C-14, US-113), the pint button (C-09, US-115), the group chat with mentions and the
round-up (C-10, C-11, US-112, US-114), the banter level, What Auto knows (C-17, US-118) and the
safety gate (US-121, `docs/safety.md`). Slice D: push (US-116, C-21: the token sent with the
person's permission, the one ask shared with the daily question, a tap opening the chat at its
item), what the group sees (C-16, US-117), mute and the notification settings (C-18), leaving a
group and removing a person (US-119, US-120), report and block (C-10, US-120: Report this on every
coach message, rule 9.2) and delete all my data (US-119).

PRD-002 added every day: workouts and recipes, the player, the challenge, cheers, plans, drinks not
had, photos, and steps, sleep and heart rate. PRD-003 is the full app: up to five groups a person
(`?group=` on every route about one), Step back, the weight percent, Physio and Sleep, the week a
coach may see, the way-out card, the chat live, the widgets and the store's age signal. PRD-004 is the
week ahead: the week plan and the group's week, big nights, Chef's dinners and shopping list, Trainer's
programmes, training now, how to do a move, the week's picture, leagues between groups, the group's
goal, and the weekly marks (a count of what is used, with no person in it). PRD-005 is the catalogue
(Fourteen's own copy of wger, the coaches reading it, calories per dish); PRD-006 the moves library;
PRD-007 the recipes and workouts library (written once by Chef and Trainer, data on the server);
PRD-008 depth: keys that stand up, wells that are sunk, lamps that light (drawing only). PRD-009's
Release 1 is built: pictures on workouts and on each library recipe, train
together, and a group's dinners with one shopping list. Its Release 2 has a voice in the player, the iPad, and the
Apple Watch app with its face.
Anything past it (real trainers first) only on the owner's word.

## The rule

CI is the gate. Nothing runs on this machine except pure-Node checks: `npm ci --ignore-scripts`,
`npm run typecheck`, `npm run lint`, `npx vitest run`, `npm run test:coverage`, `npm run check:core`,
`npm run check:routes`, `npm run check:bundle`, `npm run check:bundle:android`, `npx expo-doctor`,
`npx expo config --type introspect`. Never `expo start`, `expo run:*`, `expo prebuild`, `eas *`, a
simulator, an emulator, Metro's dev server or any server; device checks are the owner's.

## Stack

Expo SDK 54 · React Native 0.81.5 · React 19.1 · TypeScript 5.9 strict · expo-router 6 ·
`@clerk/expo` ~3.2.16 with `@clerk/expo-passkeys` · TanStack Query with an encrypted MMKV persister ·
zod · vitest (node environment, no React renderer). Node 22 (`.nvmrc`).

`server/` is its own package (`fourteen-server`: Node 22, Express, Postgres) with its own
`package.json`, lockfile, README and CI workflow (`.github/workflows/server.yml`). The
app talks to it and to nothing else; the server holds the Automatos key and is the only thing that
talks to Automatos. Read `server/README.md` before working there.

## Commands

| Command                                         | What it does                                                                                                                                                                       |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci --ignore-scripts`                       | install from the committed lockfile (lifecycle scripts off)                                                                                                                        |
| `npm run typecheck`                             | `tsc --noEmit`                                                                                                                                                                     |
| `npm run lint`                                  | `eslint .`: the guards in `eslint.config.js`, proved by `scripts/__tests__/eslint-rules*.test.ts`                                                                                  |
| `npx vitest run` / `npm run test:coverage`      | tests; coverage gate on `src/core/*.ts`, `src/api/**`, `src/auth/**` (`vitest.config.ts`)                                                                                          |
| `npm run check:core`                            | `src/core/web`, `src/core/frozen` and `src/core/route-manifest.json` match `core.lock.json`                                                                                        |
| `npm run check:routes`                          | every app route (`src/**/routes.ts`) sits under `/v1/`, none is an Automatos route, and each is in `server/route-manifest.json`                                                    |
| `npm run check:bundle` / `check:bundle:android` | `expo export` for iOS / Android: compiles the JS bundle, no native build                                                                                                           |
| `npx expo-doctor`                               | Expo's project checks                                                                                                                                                              |
| `node scripts/check-no-keys.mjs`                | no Automatos key, Clerk secret key or webhook signing secret in the repository (CI: `key-scan.yml`)                                                                                |
| `node scripts/generate-licences.mjs`            | rewrites `src/about/licences.json` after a dependency change                                                                                                                       |
| `npx tsx scripts/generate-widget-theme.ts`      | rewrites `targets/widget/Generated.swift` after a change to the looks or the widgets' words (a test fails when it is stale)                                                        |
| `npx tsx scripts/generate-watch-theme.ts`       | rewrites the watch's Generated.swift files and Core's Words.swift after a change to the looks or to `src/watch/look/` (a test fails when they are stale)                           |
| `npx tsx src/watch/cases/write.ts`              | rewrites `src/watch/cases/player.json` after a change to the workout player (a test fails when it is stale); the watch's Swift tests then say whether its player has to change too |

CI (`.github/workflows/ci.yml`): jobs `typecheck · lint · test` and `expo-doctor · iOS bundle`
(names are read by branch protection: do not rename). `key-scan.yml` runs the key scan;
`server.yml` is the server's; `native-compile.yml` compiles both phones natively, the iPhone's with the watch app in it, unsigned, by hand only
(Run workflow, or the label `native-compile` put on a pull request), and scans the APK it made;
`watch.yml` tests the watch's logic (`swift test`) and checks the types of all its Swift on every push
that touches it;
`store-scan.yml` reads the app against the App Store's and Google Play's rules on every pull request
(`docs/release/store-scan.md`: how to answer a finding);
`malware-scan.yml` is never edited. Actions are pinned by SHA
(`src/config/__tests__/workflow-pins.test.ts`).

## Environment

Build-time `EXPO_PUBLIC_*` values from the EAS environment of the build profile. There is no
`.env.example` (the workspace's secrets hook blocks `*.env.*` files): this list, README.md,
`scripts/check-release-env.js` and `docs/release/eas-env.json` are the record, and a new name goes
in all four. `src/lib/env.ts` parses them with zod (blank = "not configured").

- `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`: the publishable key of Fourteen's own Clerk application;
  `pk_live_` in production. Never hardcoded; CI uses an obvious placeholder.
- `EXPO_PUBLIC_SERVER_URL`: the https address of Fourteen's server, nothing more (http only in a
  development build).
- `EXPO_PUBLIC_PRIVACY_URL`, `EXPO_PUBLIC_TERMS_URL`: the https addresses of the privacy policy and
  the Terms (`src/navigation/links-out.ts`). Blank in a build = no link drawn; the release check
  refuses a production or TestFlight build without both. The server serves them: `/privacy` and
  `/terms` (`server/src/legal/words.ts`).

The release check also refuses a production or testers' build (TestFlight, the Android APK, Play
internal or closed) while `src/consent/ai-companies.json` (the AI companies the consent step names)
is empty.

Two build settings are not `EXPO_PUBLIC_*` and are optional. `GOOGLE_SERVICES_JSON` is an EAS **file**
variable holding Firebase's `google-services.json` for Android push. `app.config.js`
(`plugins/build-environment.js`) sets `android.googleServicesFile` from it; without it an Android
build builds with no push. The same file adds the invite-link App Links filter from
`EXPO_PUBLIC_SERVER_URL`, and `applinks:` on iOS only when `IOS_ASSOCIATED_DOMAINS` is `true`
(set once the App ID has Associated Domains: a build with the entitlement and no capability fails
to sign). `app.json` stays the source (`docs/release/android.md`).

No Automatos address, key, token or workspace id is ever in the app.

## Layout

```
app/                  expo-router screens: (auth)/{welcome,who-its-for,sign-up}, (app)/{consent,your-name,start,join,your-targets,health},
                      (app)/(tabs)/{today,group,boards,coaches,me}, coaches/[coach], coaches/memories,
                      coaches/{workouts,recipes}/{index,ask}, coaches/book/[id], coaches/moves/{index,[id]}, (app)/workout (the player),
                      (app)/together (the room), group/dinners (the group's week and a night of it),
                      group/settings, me/settings, invite/[code], health-privacy (Health Connect's privacy link)
src/api/              the one API client: the bearer, the error taxonomy, the one retry after a 401 (reauth.ts)
src/auth/             AuthRoot (ClerkProvider), the sign-up/sign-in screens and machine, providers/ (the seam, Clerk)
src/welcome/          the first run: Welcome and Who it's for (the alcohol line, the group rules)
src/consent/          the consent step, its wording, version and AI-company list
src/onboarding/       the onboarding gate over GET /v1/me, the name step, the flow frame
src/group/            start, join (a taken name renamed in place), the invite, Group settings and the banter level
src/chat/             the group chat (the Group place): the timeline and its merge, the poll, posts and mentions, the round-up card
src/coaches/          the Coaches place, the private threads (kept per person and coach in the encrypted store), the one reply reducer
src/pint/             the pint button on Today, its sheet and the next morning's follow-up
src/memories/         What Auto knows: the person's memories, forget one or all
src/book/             workouts and recipes (PRD-002): the content schema, the book, drafts from Trainer and Chef; pictures/ is the picture, or the
                      drawn stand-in, on each recipe's and workout's row and across a recipe's page (PRD-009), a recipe's
                      held in memory only; library/ is the recipes and
                      workouts library (PRD-007), the same for everyone, its items the server's data (server/README.md)
src/workouts/         the workout player: a pure reducer over kept times, kept in the encrypted store, the finish's check-in
src/workouts/voice/   what the voice says in the player (cues.ts, pure), who wrote the workout, and the player's speaker button
src/voice/            the phone's own voice (US-905), copied from Go and cut down: speaker.ts alone imports expo-speech; its part of
                      Settings; one device speaks at a time (one-device.ts)
src/lifted/           the kilos lifted on a move, private: kept in the encrypted store only
src/challenge/        the week's challenge card on Today, and its swap
src/plans/            who's training: Today's "Training today?" card and the plan calls
src/week-plan/        the week ahead (PRD-004): the suggested week, changing it, the group's week and Me too
src/big-nights/       a big night marked (kept on the phone, or told to a group), the day's words and the morning after
src/dinners/          Chef's week of dinners and its shopping list (ticks kept on the phone)
src/group-dinners/    a group's shared week of dinners and its one list (PRD-009 US-904): ticks kept on the phone and sent later
src/programmes/       Trainer's programmes: the sessions in turn, the steps kept on the phone only, the next session
src/training-now/     "Training now" on Today, and telling the group when a workout starts (off until turned on)
src/together/         train together (PRD-009 US-903): the group's room, its live stream, progress sent from the player's state (the
                      player knows no rooms), the player's line, who did it and Today's card
src/moves/            how to do a move: its picture and steps from the server, with who made them; the small square beside each move
                      of a workout, asked for only near the screen (near.ts, LazyPicture.tsx)
src/library/          the moves library (PRD-006): every move in Fourteen's copy of wger, searched by name, muscle and kit, each with its credit
src/recipe-figures/   a recipe's calories and protein a portion (PRD-005), worked out by the server; Show calories on recipes, kept on the phone
src/wrapped/          the week's picture for the share sheet, from what the group already sees
src/league/           leagues between groups: the League view on Boards, its code, Count me in
src/goal/             the group's goal: a tally of money kept; one figure worked out on the phone, never a payment
src/counting/         "Count me in Fourteen's totals" in Settings: the switch over the server's weekly marks
src/cheers/           cheers on a friend's event line in the group chat
src/drinks/           drinks not had and money kept, private: kept in the encrypted store only (the goal is sent one figure, if the person adds it)
src/safety/           the safety gate: checkBeforeSend, checkBeforeShow, the phrase lists and help content as data (docs/safety.md)
src/way-out/          the card under Auto's reply (PRD-003 US-306): step back, or the other app; its phrase lists as data, kept on the phone only
src/app-state/        the signed-in gate, the session's client, the persisted cache
src/session/          leaving (leave.ts: the one clearing), the reinstall check
src/storage/          the encrypted key-value store and the one keychain registry
src/places/           the places' shared words
src/today/            Today: the dry question and its offline outbox, the week, the group, check in by hand
src/boards/           the boards, the crown and the season's end; the season race and the week split over them
src/me/               Me: the month, the tiles, your weeks and your bests
src/charts/           the charts (react-native-svg): pure geometry (geometry.ts, model.ts), thin components, tokens only
src/targets/          Your targets (sessions a week, the dry days switch, the weight row)
src/health/           Apple Health and Health Connect behind one port (native.ts, native.android.ts), the ask, workouts sent as check-ins;
                      watch-start opens the watch app when a workout begins on the iPhone
src/weight/           weight, private: kept in the encrypted store only, the percent worked out on the phone
src/weight-share/     Share as percent (US-303): the percent alone is sent, with its own consent; never kilos, never a coach
src/activity-share/   steps and distance shared with a group: one total a week, its own consent (2027-04); never scored, never a coach
src/coach-week/       Let coaches see my week (US-305): the week's averages with a private turn, with its own consent; never weight; iPhone and iPad only (nothing from Health Connect reaches a coach)
src/reminders/        the daily dry question and the planned days' reminders, local notifications (expo-notifications), in Settings
src/push/             push: the token sent with permission, a tap opening the chat, mute and the settings
src/sharing/          what the group sees: the sharing switches, the preview and the "Who sees this" lines
src/leaving/          leaving a group, removing a person, and the phone told it is no longer in one
src/reports/          Report and Report this: the ReportSheet and its state machine
src/blocks/           block and unblock: the BlockSheet and the Blocked people list
src/erase/            delete all my data: the confirm, the deleting screen and the gate that clears the phone after
src/settings/         the Settings screen; app/(app)/(tabs)/me/settings only mounts it
src/age/              the store's age signal before sign-up (US-309): read on the phone, never sent; "Fourteen is for 18 and over"
src/widgets/          the home-screen widgets (US-308): the note Today leaves, the iPhone's App Group port, Android's drawing and task
src/watch/            the link to the Apple Watch (PRD-009, docs/watch-link.md): the note, the workouts, facts, Asks and every clear,
                      behind one port; contract/ is the examples both the app's tests and the watch's Swift read; cases/ is what
                      the phone's player answers, written by a script for the watch's Swift to match
src/about/            About and Licences (licences.json written by scripts/generate-licences.mjs)
src/brand/            APP_NAME, POWERED_BY and the "Powered by Automatos AI" caption
src/styles/, src/ui/  the fourteen palette, depth (tokens/depth*.ts), type and primitives (tokens only, no colour literals); every key
                      goes through ui/KeyPress, the bar at the foot is ui/Foot
src/layout/           the iPad frame (US-906): the window's width class, the places' rail, two columns, a list beside what it
                      opens, reading widths, sheets as cards, and the device's own word (phone or iPad); pure sums with thin hooks
src/shell/            the Tabs shell
src/navigation/       every app route, outside link (in and out) and the invite kept from a link
src/core/             vendored from Automatos at a pinned commit (check:core); never edited by hand
src/config/           tests only: app.json, the icons and splash, eas.json, the workflows
src/release/__tests__ the release audits; what differs by app lives in settings/ (rule 14.2)
plugins/              config plugins: build-environment (app.config.js), with-health-privacy, with-gradle-memory, with-watch-app
                      (Core compiled into the watch app, its own privacy manifest, each Info.plist taken as written)
targets/widget/       the iPhone's WidgetKit extension (Swift), linked by @bacons/apple-targets; Generated.swift is written by
                      scripts/generate-widget-theme.ts and held by a test
targets/watch-widgets/ the watch face's extension (US-910): it reads the one note the watch app leaves (the day, the look, the
                      week) and nothing else; Generated.swift is written, as the watch app's are
targets/watch/        the Apple Watch app (Swift): Core/ is its logic, a package of its own that `swift test` runs; Link/ is its end of
                      the link (WatchSession.swift alone holds WCSession; WatchHolder.swift is the one object the screens read);
                      Look/ is the five templates (watch standard), Screens/ each screen, on one of them; Screens/Pictures.swift
                      is for the pictures alone;
                      Workout/ is its workout session (HealthKitDoor.swift alone holds HealthKit's store)
index.ts              the entry (package.json "main"): expo-router's, then the widgets' task
scripts/              release-env guard, key scan, sync-core, check-routes, licences, the Android icons; release/ (first release, state check, IPA and APK scans)
server/               Fourteen's server, its own package; server/site/ is the public website it serves at /
```

Code rules: HTTP only through `src/api/`; zod at every boundary; files 200–400 lines (never over
800), functions under 50 lines; immutable updates; no hardcoded URLs or keys; tokens only, never
colour literals; copy in one `strings.ts` per feature.

## Release

- The audits in `src/release/__tests__/` and `scripts/__tests__/release-*.test.ts` are store
  requirements, read from the whole product tree. Never weaken, skip or delete one to make a change
  pass: fix the change, or add an entry to that audit's allowed list in
  `src/release/__tests__/settings/` with the file, the exact text and the reason.
- `src/release/__tests__/app-record.test.ts` holds `TEMPLATE.md` (`settings/record.ts` role `copy`):
  both tables, and only rule numbers in `support/standard-rules.json`.
- Delivery (`.eas/workflows/testflight.yml`, and for Android `android-apk.yml`, `play-internal.yml`,
  `play-closed.yml`, `play-production.yml`) starts only by hand, on the owner's word: nothing builds
  or ships on a merge, and `src/config/__tests__/eas-release.test.ts` holds every trigger. Never add
  a push trigger to a workflow that builds, submits or publishes. Android steps:
  `docs/release/android.md`.
- The release steps are `docs/release/README.md` (First release, Signing and capabilities, EAS
  environment, State check) and `scripts/release/`, copied whole from the template (rule 14.7).
- `docs/native-modules.md` records every native module, the usage keys a bundled library makes
  Apple require (ITMS-90683), the privacy manifest and the Android permissions. A change to any of
  them changes that page and its JSON twin in `docs/release/` in the same PR.

## Traps

- **A 401 is not the person leaving.** A token can be refused because it was minted just before it
  expired, or by a server clock a second ahead. The client asks the provider once for a fresh token
  (Clerk's `getToken({ skipCache: true })`) and sends the same call again; only a 401 on the fresh
  token, or no fresh token, ends the session, through the one leave path (`src/session/leave.ts`),
  and only the session the call was made in (`src/api/reauth.ts`). A 429, a 5xx or a network
  failure never ends a session. Never add a second path that signs a person out on a 401.
- **An ended session always leaves.** The person's own Sign out stops if Clerk cannot sign them
  out (nothing gone but the cache, and they are told). An ended session (the server or Clerk
  refusing it) clears the whole phone whatever Clerk answers: the store and the keychain items go
  even when Clerk's sign-out throws (offline, or the session revoked elsewhere), the failure is
  logged by its class only, and the gate shows sign-in for that session (`AuthSession.endHere`).
  Ending a session is single-flight (`src/session/leave.ts`): two refusals never run two clearings.
- **Clerk needs react-dom shims.** `@clerk/expo` imports `react-dom`; `metro.config.js` maps
  `react-dom` and `react-dom/client` to no-op shims in `shims/react-dom/`.
- **Clerk ships `import.meta`.** `babel.config.js` keeps `unstable_transformImportMeta: true` and
  `react-native-worklets/plugin`.
- **Clerk's native module is linked on neither phone, and iOS stays 17.** `package.json`
  `expo.autolinking.{android,ios}.exclude` leaves `@clerk/expo`'s module out (it kept its own copy
  of the token; `src/auth/__tests__/native-copy.test.ts`), so its Google Sign-In pods and the
  `ios.extraPods` they needed are gone. `ios.deploymentTarget: "17.0"` stays, the app's and its
  widget's minimum. Clerk's own config plugin is not wired (it adds Sign in with Apple and Clerk's
  native UI packages).
- **Xcode 26.** `expo-age-range` imports `DeclaredAgeRange`, which only the iOS 26 SDK has: an
  iOS build needs Xcode 26 (the SDK 54 build image has it). `.github/workflows/native-compile.yml`
  compiles both phones by hand, unsigned, before a paid build (Commands, above).
- **Only `.android` files import `react-native-android-widget`**: its module throws when asked
  for on an iPhone (`src/widgets/__tests__/widget-wiring.test.ts`).
- **R8 shrinks the Android release build** (`app.json`, `expo-build-properties`). A library whose
  classes are reached by name needs a keep rule that reaches the app: read a new native module's
  `build.gradle` for `consumerProguardFiles` first (`docs/native-modules.md`, R8).
- **ITMS-90683.** App Store Connect bounces a binary that references a privacy framework without
  its usage string, even if the app never asks. Every referenced framework has an honest notice
  naming Fourteen (`docs/native-modules.md`, Symbols and usage keys).
- **legacy-peer-deps.** `.npmrc` sets it: the SDK 54 peer graph does not resolve strictly. The
  lockfile is generated with it under Node 22.
- **Fingerprint = build quota.** `runtimeVersion.policy: fingerprint`: any change to `app.json`,
  `eas.json`, `package.json` scripts or a config plugin makes the next build native. Batch native
  changes per PR.
- **The `preview` EAS environment holds only public `EXPO_PUBLIC_*` values.** A PR branch's config
  plugins run in it.
- **The EAS link.** `app.json` names `@gerard161/fourteen` (owner, `extra.eas.projectId`,
  `updates.url`) and `eas.json` the App Store Connect app (`ascAppId`), both pinned by
  `src/release/__tests__/settings/identity.ts`.
- **Reading the cache alone.** To draw what another query holds, use `useCached` (`src/api/use-cached.ts`), never
  `useQuery` with `skipToken`: that takes the place of the query's own function, and from then on refreshing
  it asks the server nothing (`src/api/__tests__/cached.test.ts`).
- **expo-doctor and `@clerk/expo`.** Never add `expo-modules-core` as a direct dependency.
- **Storage names.** The keychain and store keys keep the template's `automatos.*` names
  (`src/storage/secure-registry.ts`): they never leave the phone, and renaming them is a migration.

## Terms

| Term           | Meaning                                                 |
| -------------- | ------------------------------------------------------- |
| **Place**      | One of the five tabs: Today, Group, Boards, Coaches, Me |
| **Season**     | A group's run of training and dry days                  |
| **The server** | Fourteen's own server (`server/`), never Automatos      |

## Never

- No WebView. Links open the system browser.
- No secrets: no Clerk secret key, no Automatos key or token, in any file. `EXPO_PUBLIC_*` values
  come from the EAS environment.
- No local paths, partner names or private repositories' internals in this public repository.
- No committed `ios/` or `android/`; no `expo prebuild`.
