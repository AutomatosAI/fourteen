# Release record: Fourteen

The steps that take Fourteen from a merge to a phone, copied whole from the template, Automatos Go
(https://github.com/AutomatosAI/automatos-go), at the commit TEMPLATE.md names (app standard,
rule 14.7). The scripts are `scripts/release/`; their tests are `scripts/__tests__/release-*.test.ts`.

Fourteen's EAS project is `@gerard161/fourteen` (`app.json`) and its App Store Connect app is
"Fourteen Fitness" (`eas.json`, `ascAppId`), made by hand. So the first release is "An app App Store
Connect already has" below, then `first-release.mjs`.

Before the first submit of every native build, download its IPA and run
`node scripts/release/scan-ipa.mjs <ipa>`: it must say PASS (ITMS-90683; the symbols it looks for are
`scripts/release/usage-symbols.json`, the keys `docs/native-modules.md`, "Symbols and usage keys"). It
reads the iPhone app only, so run it once more on the watch app inside: unzip the IPA, then
`node scripts/release/scan-ipa.mjs <folder>/Payload/Fourteen.app/Watch/FourteenWatch.app`.

Android has its own runbook, [android.md](android.md): Firebase, Play Console, the keys, the four
hand-started workflows and the device checks. Before the first upload of every native Android
build, run `node scripts/release/scan-apk.mjs <app.apk|app.aab>`: it must say PASS.

Every pull request is read against both stores' written rules before any of this:
[store-scan.md](store-scan.md).

What only a real iPhone, iPad and Apple Watch can show for PRD-009, in the order to try it, is
[DEVICE-CHECKS-PRD-009.md](DEVICE-CHECKS-PRD-009.md).

## Store record

What each store form is answered with, and the files that make each answer true:

- [store-facts.md](store-facts.md): what Fourteen collects, where it goes and why; both stores'
  forms rest on it.
- [play-data-safety.md](play-data-safety.md) (Play, Data safety) and
  [app-store-privacy.md](app-store-privacy.md) (App Store Connect, App Privacy).
- [review-access.md](review-access.md): Play's App access and Apple's App Review Information.
- [content-rating.md](content-rating.md): the IARC questionnaire, target audience (18 and over), the
  AI-generated content answer and Apple's age rating.
- [health-declaration.md](health-declaration.md): Play's health apps declaration and the Health
  Connect permissions.
- [store-listing.md](store-listing.md): names, descriptions, categories, countries and the graphics to make.
- [testflight-external.md](testflight-external.md): external TestFlight testers: the group, the beta
  description, what to test, the review and the order of the steps.
- [delete-requests.md](delete-requests.md): carrying out a delete request sent by email, the one
  way `/delete-account` offers without the app.

## Before `COACH_PHOTOS` goes on

`COACH_PHOTOS` is a setting of the server (`server/README.md`), off unless it is set to `on`. On, a food
photo can go to Chef: in the private thread, for a recipe ("What can I cook from this?", PRD-004
US-415) and with a group post that mentions a coach. The code is built. The owner turns it on when each
of these is true:

1. **Chef's persona says what to do with a picture**: [chef.md](../persona/chef.md), "When a picture
   comes", and that text is in Chef's instructions in Automatos, not only in this repository.
2. **The private test prompts include pictures**, and Chef passes them: a fridge, a plate, a label with
   words on it, a picture with a person in it, and one with no food. No calories, no portion and no weight
   in any answer ([the personas' README](../persona/README.md)).
3. **The service-provider question for photos is settled**: [store-facts.md](store-facts.md), owner
   decision 2, as the photos note in [play-data-safety.md](play-data-safety.md) says. Until it is, Play's
   "Shared: No" for photos holds only with the setting off.
4. **The words already say it.** The privacy policy names a food photo for Chef ("Who handles it for us",
   `server/src/legal/words.ts`), the consent wording `2027-02` names photos, and the store forms list it
   ([app-store-privacy.md](app-store-privacy.md), [play-data-safety.md](play-data-safety.md), and
   [store-facts.md](store-facts.md) row 14). Each is read again, then left as it is or fixed in the same
   change.
5. **The model Chef runs on reads pictures**: with the setting on, one real photo from the test phone gets
   a recipe, not `422 picture_refused`. If it does not, the setting goes off again.
6. **App Review can see it**: [review-access.md](review-access.md) says where the button is, if the
   setting is on at review.

To turn it on: set `COACH_PHOTOS=on` on the server and restart it. `GET /v1/me` then says
`capabilities.chefPhotos: true`, and the app draws the buttons the next time it reads it. To turn it
off: take the setting away. A photo already sent to Chef stays the person's for its 90 days.

## First release

A build reaches testers only through a TestFlight group. The one the delivery relies on is an
internal group with automatic distribution: App Store Connect adds every build the delivery uploads
to it, and its testers get the build in the TestFlight app. An upload with no such group succeeds
and reaches no one.

What eas-cli does about the group (read in eas-cli 27.10.0, `submit/ios/AppProduce` and
`submit/ios/ensureTestFlightSetup`, on 16 Nov 2026):

- **A new app.** With no `ascAppId` in the submit profile, `eas submit` creates the app in App
  Store Connect, signed in as the Apple ID on its prompt, then creates the group "Team (Expo)",
  internal, with automatic distribution, and invites the team's Admin users to it.
- **An app App Store Connect already has.** With an `ascAppId`, `eas submit` tries the same group
  (on by default; `--no-auto-testflight-setup` turns it off). eas-cli 22.0.0 added this for an
  interactive submit, and 27.10.0's code runs it in a non-interactive one too. It gives up,
  printing "skipping TestFlight setup" or "Skipping TestFlight group setup", and the upload goes on
  when:
  - it cannot sign in to App Store Connect. With any `EXPO_ASC_*` variable set, it needs
    `EXPO_ASC_API_KEY_PATH`, `EXPO_ASC_KEY_ID` and `EXPO_APPLE_TEAM_ID` together. With none set,
    it uses the App Store Connect API key stored on EAS for the app, and there must be one;
  - the app has any TestFlight group at all, even one without automatic distribution or without
    testers;
  - anything else fails: the group setup never stops an upload.
- **The delivery's `submit` job** (`.eas/workflows/testflight.yml`) runs on Expo's servers.
  Nothing in eas-cli shows whether it runs that group setup, so the release never relies on it.

So the first release is a step of its own, `scripts/release/first-release.mjs`:

```bash
node scripts/release/first-release.mjs
node scripts/release/first-release.mjs --apply
```

- It reads the app's `ascAppId` from `eas.json` (`submit.testflight.ios`, or `--profile <name>`)
  and the bundle id from `app.json`. It stops when App Store Connect's app has another bundle id.
- It needs a team App Store Connect API key, named by the three variables eas-cli reads:
  `EXPO_ASC_API_KEY_PATH` (the `.p8` file), `EXPO_ASC_KEY_ID` and `EXPO_ASC_ISSUER_ID`. An
  individual key, which has no issuer id, is not supported. The key stays outside the repository,
  and the script prints nothing of it: not the file, not the key's id, not the issuer, not the
  token.
- Without `--apply` it prints what it found and what it would do. With `--apply`, when the app has
  no internal group with automatic distribution, it creates one named "Team (Expo)" (or
  `--group <name>`), the name eas-cli uses. It never changes or deletes a group. Apple's API cannot
  turn automatic distribution on for a group that exists, so a group of that name without it stops
  the script, which names the step in App Store Connect.
- It says how many testers the group has. An internal group's testers are App Store Connect users,
  and adding them is a step in App Store Connect (TestFlight, the group, Testers). A group with no
  testers delivers to no one.
- It is safe to run again at any time: when the group is there, it changes nothing.

**A new app.** Let the first `eas submit` create the app, so its group comes with it: build, then
`npx eas-cli submit -p ios --profile testflight` with no `ascAppId` in `eas.json`, signed in as the
Apple ID on the prompt. Then commit the new `ascAppId` in `eas.json` (a native change: `eas.json`
moves the fingerprint) and run `first-release.mjs`, which finds the group and counts its testers.
Never give eas an Apple ID password through a variable or a script: scripted sign-ins lock the
Apple ID.

**External testers** are another group, with Apple's review before the first build:
[testflight-external.md](testflight-external.md).

## Signing and capabilities

- **A capability Apple's API cannot set.** On every build that signs in to Apple, eas-cli makes the
  identifier's capabilities match the app's entitlements, and turns off any it does not find there
  (`credentials/ios/appstore/bundleIdCapabilities`). Some capabilities have no value in Apple's
  API: Time Sensitive Notifications fails with "USERNOTIFICATIONS_TIMESENSITIVE is not a valid
  value for capabilityType". An app that uses one ticks it by hand on the identifier in the Apple
  developer portal (Certificates, Identifiers & Profiles, Identifiers, the bundle id). It then runs
  `credentials:configure-build` and every `eas build` with `EXPO_NO_CAPABILITY_SYNC=1`, so eas-cli
  neither sets nor clears a capability. Fourteen has no Time Sensitive entitlement, so it
  needs none of this.

```bash
EXPO_NO_CAPABILITY_SYNC=1 npx eas-cli credentials:configure-build -p ios -e testflight
EXPO_NO_CAPABILITY_SYNC=1 npx eas-cli build -p ios --profile testflight
```

- **PRD-003's capabilities, set before the first build that carries them** (done 16 December 2026).
  Builds run with `EXPO_NO_CAPABILITY_SYNC=1`, so eas-cli sets no capability. The App Store Connect
  key can register an App ID and tick App Groups and Associated Domains through Apple's API;
  creating the App Group, choosing it on an App ID, and ticking Declared Age Range are done by hand
  in the Apple developer portal (Certificates, Identifiers & Profiles). The app now has two targets, the
  app and its widget extension (`targets/widget`, US-308), and two new entitlements
  (`docs/native-modules.md`, PRD-003's native batch). In this order:
  1. **The App Group.** Identifiers, App Groups, register `group.com.automatos.fourteen`. Without
     it neither identifier can be given the group, and signing fails for both targets.
  2. **App Groups on `com.automatos.fourteen`**, with that group assigned. Without it the app's
     profile lacks `com.apple.security.application-groups` and the app fails to sign.
  3. **Declared Age Range on `com.automatos.fourteen`** (US-309). Without it the app's profile
     lacks `com.apple.developer.declared-age-range` and the app fails to sign.
  4. **A new App ID, `com.automatos.fourteen.widget`** (an explicit App ID, the widget extension),
     with App Groups ticked and the same group assigned. Without it eas-cli cannot make the
     extension's provisioning profile and the build stops at signing.

  Then make the profiles again, so each carries the new entitlements (a profile made before a
  capability was ticked does not have it): `credentials:configure-build` for the profile, with
  `EXPO_NO_CAPABILITY_SYNC=1` as above, answering for both targets (eas-cli reads the extension
  from `extra.eas.build.experimental.ios.appExtensions`, which `@bacons/apple-targets` writes).
  Before paying for the build, run `.github/workflows/native-compile.yml` by hand: put the label
  `native-compile` on the pull request, or Actions, Native compile, Run workflow, the branch (GitHub
  offers that button once the file is on `main`). It compiles both phones unsigned and scans the
  APK, so a signing failure is then the only kind left. `@bacons/apple-targets` warns that `ios.appleTeamId` is not set; EAS
  sets the team when it signs, so the warning is expected.

- **PRD-009's identifiers, for the Apple Watch** (made 22 December 2026: the watch's App Group, its two
  App IDs, and a store profile for each of the four targets). No build has used them yet, so none of
  them is proved; a build without them stops at signing. The steps, to check them or make them again:
  steps 1 to 3 are by hand, by the Account Holder or an Admin, on
  [developer.apple.com/account](https://developer.apple.com/account), Certificates, Identifiers &
  Profiles, Identifiers. The two App IDs of the iPhone app and its widget are not touched, so their
  profiles stay valid, and the iPad needs nothing. The names are the ones Apple's help pages give
  (22 December 2026); if one reads differently, stop and look. In this order, because an App ID can only
  be given a group that exists:
  1. **The watch's App Group.** The add button (+) at the top left, App Groups, Continue. Description
     `Fourteen Watch`, identifier `group.com.automatos.fourteen.watch`. Continue, Register.
  2. **The watch app's App ID.** The add button, App IDs, Continue, App, Continue. Description
     `Fourteen Watch app`. Bundle ID: Explicit, `com.automatos.fourteen.watchkitapp`. Under Capabilities
     tick **App Groups** and **HealthKit**, and nothing else (leave HealthKit's own extras off).
     Continue, Register. Then open it in the list, press Configure beside App Groups, tick
     `group.com.automatos.fourteen.watch` only, Continue, Assign, Done.
  3. **The watch face's App ID.** The same, with description `Fourteen Watch face`, Bundle ID
     `com.automatos.fourteen.watchkitapp.widgets`, and **App Groups** only. Register, open it, and give it
     the same group.
  4. **The profiles**, in a terminal, from a clean checkout of the branch the build is made from, after
     `npm ci --ignore-scripts`: `credentials:configure-build` as in the block above, with
     `EXPO_NO_CAPABILITY_SYNC=1`. It signs in with a team App Store Connect API key, named by the three
     `EXPO_ASC_*` variables; this command does not use a key stored on EAS. `EXPO_APPLE_TEAM_ID` and
     `EXPO_APPLE_TEAM_TYPE` (`COMPANY_OR_ORGANIZATION`) answer its two questions about the team. It then
     goes through the four targets. For each of the two new ones, `FourteenWatch` and
     `FourteenWatchWidgets`, it asks "Reuse this distribution certificate?" and "Generate a new Apple
     Provisioning Profile?": yes to both. "Do you want to log in to your Apple account?" means the key was
     not found: answer no, stop it, and set the variables.

  Before paying for the build, `native-compile.yml` must have passed on the same commit. A build that
  then stops at signing names the identifier and what it lacks: fix that one above and run step 4 again.

- **The push key is attached on expo.dev.** In eas-cli 27.10.0, `eas credentials`, Push
  Notifications, "Set up" and "Use an existing push key" both answer "Only user authentication is
  supported" and ask for the Apple ID: an App Store Connect API key cannot attach one. Attach the
  team's existing push key on expo.dev instead: the project, Credentials, iOS, the bundle id.
- **eas needs the app's `node_modules`.** eas evaluates `app.json`'s plugins before every project
  command, so in an app folder without `node_modules` every eas command fails. The project
  commands that need only the EAS link (`env:*`, `account:usage`, `workflow:*`) run from a folder
  that holds only the link: an `app.json` with `owner`, `slug` and `extra.eas.projectId` and no
  plugins, and a `package.json`. The state check makes one for each run. `eas build` runs from a
  clean worktree of `main` after `npm ci --ignore-scripts`.
- **Driving an eas prompt with `expect`.** `(?i)` is ignored by expect's gate: use `-nocase` and
  lower-case patterns. "2fa" can appear inside a certificate's serial number, so match the whole
  prompt line. Answer only after "(y/n)" is drawn. A select menu is drawn twice: read the last copy
  before moving. Never script an Apple ID sign-in.

## EAS environment

The names each EAS environment must hold are committed in [eas-env.json](eas-env.json), names only,
per environment. `scripts/__tests__/release-state.test.ts` holds them to the names `src/lib/env.ts`
reads, so a new `EXPO_PUBLIC_*` name is added there too. The values live on EAS only: what each one
is, per environment, is in CLAUDE.md, Environment.

- **Setting a value.** `eas env:set` creates or updates one; `eas env:create` is deprecated (eas-cli
  27.10.0 hides it and says to use `env:set`).

```bash
npx eas-cli env:set --environment preview --name EXPO_PUBLIC_SERVER_URL --value <the address>
```

- **Reading the names.** `eas env:list` has neither `--non-interactive` nor `--json`, and it prints
  each variable as `NAME=value`, a plain value in the clear. Give it `--environment` (without one
  it asks) and close its input (`< /dev/null`). Read the names off it, and never paste its output
  anywhere.
- **Both scopes.** A build reads the project's variables and the account's. The state check reads
  both (`--scope project` and `--scope account`).
- **The `preview` environment holds public values only** (CLAUDE.md, Traps).

## Over the air, without a build

A change to the app's JavaScript alone reaches the phones that have a build with the same
fingerprint. `eas workflow:run testflight.yml` needs the EAS project linked to GitHub; until it is,
it answers "No repository found for appId". These commands need no link and can never start a build.
Run them on the owner's word, from a clean checkout of `origin/main`, fetched just before
(an older one would replace a newer update), after `npm ci --ignore-scripts`:

```bash
export EXPO_NO_CAPABILITY_SYNC=1
npx eas-cli fingerprint:generate -p ios -e preview --json --non-interactive
npx eas-cli env:exec preview "node scripts/check-release-env.js testflight" --non-interactive &&
  npx eas-cli update --channel testflight --environment preview --platform ios --message "<what changed>" --non-interactive
```

Publish only when the fingerprint is the one of the build on the phones (`eas build:list`): an
update for another fingerprint reaches nobody. They publish for the iPhone only. The app downloads an update when it opens and runs it
the next time it is opened from closed. Settings, About then shows the update's id.

## State check

`scripts/release/state.mjs` reads the state of the release and changes nothing. It prints one line
per check, `<check>: ok: …`, `<check>: FAIL: …` or `<check>: not checked: <why>`, and exits 1 when
any line says FAIL.

```bash
node scripts/release/state.mjs --server https://<server>
```

| Check                                                         | What it reads                                                                                                           | FAIL when                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `testflight-group`                                            | App Store Connect: the app's TestFlight groups                                                                          | No internal group with automatic distribution, or no `ascAppId` in `eas.json`                                                                                                                                                                                                                                                     |
| `testflight-testers`                                          | That group's testers                                                                                                    | It has none                                                                                                                                                                                                                                                                                                                       |
| `testflight-build`                                            | The app's newest build, then its TestFlight state for internal testers (`buildBetaDetail`)                              | There is none, it expired or failed processing, or its state keeps testers from it (waiting for export compliance, among others)                                                                                                                                                                                                  |
| `eas-env:<name>`                                              | `eas env:list` for that environment, both scopes, names only                                                            | A name [eas-env.json](eas-env.json) lists is missing                                                                                                                                                                                                                                                                              |
| `workflow-run`                                                | The latest runs of `.eas/workflows/testflight.yml` (`eas workflow:runs`, then `workflow:view` for a failed one)         | It failed to start, failed, or waits for an approval, or there is none. A cancelled run is said as "cancelled (by a newer run or by hand)", never as a merge that shipped nothing, and the run before it that was not cancelled gives the verdict. A failed run whose jobs cannot be read says it is not known whether it started |
| `build-quota`                                                 | `eas account:usage <owner> --json`: iOS builds this cycle                                                               | None is left                                                                                                                                                                                                                                                                                                                      |
| `cicd-minutes`                                                | The same answer's CI/CD minutes, when it has them                                                                       | They are spent                                                                                                                                                                                                                                                                                                                    |
| `server-commit`                                               | The server's `GET /healthz` `commit` (the host's `RAILWAY_GIT_COMMIT_SHA`), then `git ls-remote origin refs/heads/main` | The server runs another commit than `main`'s head. Not checked with no address (`--server`, else `EXPO_PUBLIC_SERVER_URL`, https only), when the server cannot be asked or names no commit, or when git cannot name `main`                                                                                                        |
| `play-app`, `play-internal`, `play-closed`, `play-production` | Nothing yet                                                                                                             | Never: each says not checked while there is no Google Play account to ask ([android.md](android.md), (c))                                                                                                                                                                                                                         |

- **The group takes every build.** A build is not added to a group with automatic distribution one
  by one: the group has access to all of them, and eas-cli's own build steps skip assigning a build
  to such a group for that reason. So the check does not look for the build in the group: it reads
  the build's TestFlight state, `READY_FOR_BETA_TESTING` or `IN_BETA_TESTING` when testers can
  install it. Apple answers `hasAccessToAllBuilds` with null for some groups. Only `true` counts
  as automatic distribution, and an internal group answered with null stops `first-release.mjs`
  and fails `testflight-group`, naming the group to check in App Store Connect: no second group is
  made beside it.
- **Credentials.** The App Store Connect lines need the key in the three variables (First release,
  above). The EAS lines need eas-cli signed in: `npx eas-cli login`, or `EXPO_TOKEN`. Without them a
  line says "not checked" and why, and never passes. The script runs eas-cli 27.10.0 through
  `npx --yes`, in a folder that holds only the EAS link (Signing and capabilities, above), with its
  input closed, and prints nothing eas-cli printed but the first line of an error, and never one
  from `env:list`. eas gets an allowed list of variables (the path, home, temporary folders, user,
  shell, locale, `EXPO_TOKEN`, other `EAS_*` and `EXPO_*` settings, npm's settings, proxies and
  certificate files, `CI`), never `EXPO_ASC_*` or `EXPO_APPLE_*`. Each eas command runs in its own
  process group: after 120 seconds the group gets SIGTERM, then SIGKILL, and every EAS line says
  "not checked: eas timed out".
- **In GitHub CI** the repository holds no Expo token and no App Store Connect key (app standard,
  rule 14.4), so every line would say not checked. CI runs the scripts' tests instead.
- **A merge can ship nothing without a red mark anywhere.** The Expo free plan has a monthly pool of
  CI/CD minutes, apart from the build credits. When it is spent, every EAS Workflows job fails to
  start ("Free plan CI/CD and Simulator 60 minute limit reached"), the PR check and the delivery
  alike, and nothing in GitHub turns red. eas-cli 27.10.0's `account:usage --json` reports the pool
  in its `simulator` block (`simulator.minutes.plan`, with `byJobType.workflows`) when the account
  has that block. When it has not, the `workflow-run` line is the only sign. Read it before saying
  a merge shipped.
- **A server's deployed commit.** A hosting service can keep rebuilding an old commit while `main`
  moves on. An app whose product runs a server of its own adds a check that the deployed commit is
  `main`'s head. Fourteen runs one (`server/`): `server-commit` (`scripts/release/state-server.mjs`)
  reads `/healthz`, which says the commit the host built (`RAILWAY_GIT_COMMIT_SHA`, or `null` where
  the host does not set it), and compares it with `main` on the remote. It sends nothing but a
  plain `GET`, follows no redirect and prints only the two short commits. A server from before
  `/healthz` named its commit says not checked, never ok.
- **Google Play.** Fourteen has no Play account yet, so its four lines say not checked and why.
  They become real checks with the account ([android.md](android.md), (c)).
- **What a copy changes.** Nothing in the scripts: they read the app's `app.json`, `eas.json` and
  [eas-env.json](eas-env.json) from their own folder. A copy lists its own names in `eas-env.json`,
  and passes `--profile`, `--workflow` or `--group` where its names differ from these.

## Delete everything, proved for real

Run once before any store release, on the test phone with the newest build, against the production
server, by one person with a second phone (or a second person) as "the friend". It proves on the
real services what the server's tests prove on fakes: that Delete all my data does what
[docs/api.md](../api.md) ("Delete all my data") and the server's `/delete-account` page promise.
Each step says what it must show; any other result stops the release until it is understood.

**Set up** (a throwaway account, never a real person's):

1. Sign up on the test phone with a throwaway email address you can read. Agree, give a name.
   Must show: Today.
2. Start group A and invite the friend (the friend joins on their phone). Start or join a second
   group, B, also with the friend. Must show: both groups on both phones.
3. In group A: check in a workout with a photo on it, and post a photo in the chat. Post a message
   in the chat that mentions a coach. Must show: the photo on the check-in line and in the chat on
   the friend's phone, and the coach's reply.
4. Save a recipe to your book and share it with group A. Must show: the friend sees it in the
   group's book.
5. Turn on sharing your weight as a percent and log a weight. Must show: the friend sees your
   percent, never kilos.
6. Talk to all five coaches in their private threads (Auto, Trainer, Chef, Physio, Sleep), one
   message each, and check that What Auto knows lists at least one memory. Must show: a reply from
   each.
7. Plan a week and mark a big night for group A ("Tell the group"), keep a week of Chef's dinners and
   one of Trainer's programmes, and, where group A is in a league or has a goal, turn on "Count me in
   the league" and "Add my money kept". Must show: the friend sees your days, the big night's line,
   and the team's score and the goal's total move.
8. Write down the account's Clerk user id (the Clerk dashboard, "Users", the throwaway address):
   step 10 needs it.

**Delete:**

9. Me, Settings, Delete all my data, and confirm. Must show: "Deleting your data", then the phone
   back at Welcome, signed out.

**Check:**

10. On the server's service shell (as [delete-requests.md](delete-requests.md), step 2):
    `npm run erase -- status USER_ID`. Must show `erase status: deleted: …` within the first hour, or
    `erase status: none: …` after it. Never `not deleting` or `deleting` once the phone said done.
11. The friend opens group A's chat and waits a minute (the live chat, or the poll, brings it).
    Must show: each message you wrote says "This message was removed."; every line of yours is
    gone (check-ins and their pictures, the photo line, the joined line, and no `left` line either:
    delete all takes that too); your shared recipe is gone from the group's book (a copy the friend
    saved stays); your percent is gone; you are off the boards; your days and
    your big night are gone from the group's week, and your score and your figure are out of the team's
    average and the goal's total. Group B shows the same. What the
    friend and the coaches wrote stays.
12. In the Clerk dashboard, search for the throwaway address. Must show: no user.
13. The server's log for the hour: `erase.step` lines (`begun`, `automatos`, `clerk`) and
    `erase.done` for the person's id, no `erase.failed` left unanswered, and no line holding the
    name, the email address or a word of a message.
14. On the test phone, enter the throwaway address on the sign-in screen. Must show: a new
    sign-up, not a sign-in (Clerk deleted the account): the consent step asks again, and the new
    account has nothing from before: no group, no book, no memories in What Auto knows, empty
    coach threads. Delete this new account the same way when done.

Write the date, the build, the server's commit (`server-commit` from the state check) and the result
in the release's notes. A failed step is a bug to fix before the release, never a step to skip.
