# Android release: Fourteen

The owner's steps that take Fourteen to Android phones, in order, and the checks only a phone can
make. Fourteen is the first app of its family released on Android: the profiles, workflows and
steps here are the ones the other apps copy. Menu names are written as Google and Expo showed them
when this page was written; where a name may have moved, the step says "check the name on screen".

Four destinations, each a workflow started by hand. Nothing builds or ships on a merge or a push
(`src/config/__tests__/eas-release.test.ts` holds every workflow's trigger):

| Destination               | Workflow                             | Build profile (`eas.json`) | What it makes                              | Update channel |
| ------------------------- | ------------------------------------ | -------------------------- | ------------------------------------------ | -------------- |
| (a) Testers, APK by link  | `.eas/workflows/android-apk.yml`     | `android-apk`              | an APK, internal distribution, no store    | `testflight`   |
| (c) Play internal testing | `.eas/workflows/play-internal.yml`   | `play-internal`            | an app bundle (AAB), track `internal`      | `testflight`   |
| Play closed testing       | `.eas/workflows/play-closed.yml`     | `play-closed`              | an AAB, track `alpha` (closed testing)     | `testflight`   |
| (d) Play production       | `.eas/workflows/play-production.yml` | `production`               | an AAB, track `production`, as a **draft** | `production`   |

Each one fingerprints the tree; when a build with that Android fingerprint exists it publishes an
over-the-air update instead of building (no build quota), otherwise it builds and, for Play,
uploads a **draft**: nobody gets it until a person rolls it out in Play Console, after the scan. The
version code is counted by EAS (`appVersionSource: remote`, `autoIncrement`), as the iOS build
number is.

(b) Push is not a destination: it is the steps that give Android builds a push token.

## What the code already does

| Claim a form or a check relies on                                                                       | Where it is made true                                                                                                                                                                      |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| No Firebase file, key or keystore in the repository                                                     | `plugins/build-environment.js` reads `GOOGLE_SERVICES_JSON` from the build's environment; `scripts/check-no-keys.mjs`                                                                      |
| A build without `google-services.json` still builds, with no push                                       | `plugins/build-environment.js`, `plugins/__tests__/build-environment.test.ts`; `src/push/native.ts` logs and carries on                                                                    |
| Notification channels with plain names, made before the ask and before the token                        | `src/push/channels.ts`, `src/reminders/native.ts`, `src/push/__tests__/channels.test.ts`                                                                                                   |
| Pushes name the channel the phone made, at high priority                                                | `server/src/push/expo.ts` (`PUSH_CHANNEL_ID`, `PUSH_PRIORITY`), `server/src/__tests__/push-android.test.ts`                                                                                |
| The small notification icon is a white silhouette of the mark; the adaptive icon has a monochrome layer | `assets/brand/SOURCES.md`, `scripts/draw-android-icons.mjs`, `src/config/__tests__/brand-assets.test.ts`                                                                                   |
| Health Connect's "privacy policy" link opens a privacy screen, not Today                                | `plugins/with-health-privacy.js`, `app/health-privacy.tsx`, `docs/release/health-declaration.md`                                                                                           |
| Sign out and Delete all my data leave no Clerk token behind on Android                                  | `package.json` `expo.autolinking.android.exclude`, `src/auth/__tests__/native-copy.test.ts`, `docs/native-modules.md` (Clerk on Android)                                                   |
| A half-typed message survives back and is forgotten on leaving                                          | `src/chat/drafts.ts`, `src/chat/use-draft.ts`, `src/session/leave.ts`                                                                                                                      |
| Invite links `https://<server>/j/{code}` open the app                                                   | `server/src/routes/app-links.ts` (`/.well-known/assetlinks.json`, `/.well-known/apple-app-site-association`); `app.config.js` (the filter; `applinks:` only with `IOS_ASSOCIATED_DOMAINS`) |
| An account can be deleted without the app                                                               | `GET /delete-account` (`server/src/legal/delete-account.ts`)                                                                                                                               |
| A store file holds no secret, no debug flag and only the permissions recorded                           | `node scripts/release/scan-apk.mjs`, `docs/release/android-permissions.json`                                                                                                               |

## Settings to add (names only)

- **EAS environment `preview` and `production`:** the four `EXPO_PUBLIC_*` names already listed in
  [eas-env.json](eas-env.json) (production takes a `pk_live_` key), and the file variable
  `GOOGLE_SERVICES_JSON` for push (step b3); later `IOS_ASSOCIATED_DOMAINS` = `true`, only once
  the App ID has Associated Domains (iPhone: universal links, below). No new environment: the Android testers' profiles use
  `preview`, as TestFlight does.
- **expo.dev credentials (Android, `com.automatos.fourteen`):** the upload keystore (step a1), the
  FCM V1 service account key (step b4), the Google Play service account key (step c6).
- **Fourteen's server:** `ANDROID_CERT_SHA256`, one to four SHA-256 certificate fingerprints,
  comma-separated (steps a5 and c8). Unset, `/.well-known/assetlinks.json` lists none and Android
  opens invite links in the browser.

## (a) An APK by link, with no push

1. **The upload keystore.** Run `npx eas-cli credentials --platform android`, pick the
   `android-apk` profile, then "Keystore: Manage everything needed to build your project", then
   "Set up a new keystore" (check the names on screen). EAS makes it and keeps it; it is also the
   upload key for Play later. Never download it into the repository.
2. **The EAS environment.** `preview` already holds the four `EXPO_PUBLIC_*` values TestFlight
   uses: nothing to add for an APK with no push.
3. **Build.** First the label `native-compile` on the pull request (or Actions, Native compile): it
   compiles the release build with R8 and scans the APK, at no cost. Then
   `npx eas-cli workflow:run .eas/workflows/android-apk.yml`. The first run builds (no
   Android build has this fingerprint yet).
4. **Scan.** Download the APK from the build's page on expo.dev. From a checkout of the same commit,
   run `node scripts/release/scan-apk.mjs <app.apk> --server-url <EXPO_PUBLIC_SERVER_URL's value>
   --publishable-key <EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY's value>`. It must say PASS; without the two
   values it cannot. A permission it does not know came with a library: block it in `app.json` or
   record it, with its reason, in [android-permissions.json](android-permissions.json). A "clerk key"
   in `index.android.bundle` is read by hand first: about one clean build in a hundred gives that alarm
   for nothing (`scripts/release/key-shapes.mjs` says why). If it is not a key and nothing else failed,
   the build goes on, and the pull request says what was read.
5. **Invite links on the APK (optional for testers).** The same `npx eas-cli credentials` screen
   shows the keystore's SHA-256 fingerprint. Put it in the server's `ANDROID_CERT_SHA256` and
   redeploy the server. Check `https://<server>/.well-known/assetlinks.json` lists it.
6. **Share.** The build's page on expo.dev has an "Install" button and a QR code (check the name
   on screen); send testers that link. Each tester lets their browser install unknown apps once
   (Android asks).
7. **Updates.** Run the same workflow again after a merge: with no native change it publishes an
   update for both platforms on channel `testflight`, which the APKs and the TestFlight builds pick
   up on their next launch. `testflight.yml` publishes to Android testers too.
8. **Google's developer verification.** From January 2027 Google starts checking that an app belongs
   to a verified developer: in seven stores first, then "over several months" in every country and
   for every way to install, an APK from a link included. It gives no date for links. Where the
   check applies, an app that is not registered installs only with adb, or after the phone's owner
   turns on "Allow apps from unverified developers", which takes a day. To be ready: step c2
   registers the app's name to the account, and the key this APK is signed with is added to it (Play
   Console, "Android developer verification", "Package names": the SHA-256 from step 5; check the
   names on screen). Google may ask for an APK signed with that key as proof, and does not say
   whether the upload key counts by itself.
   ([Announcement](https://developer.android.com/blog/posts/android-developer-verification-2027),
   [questions and answers](https://developer.android.com/developer-verification/guides/faq),
   [adding a key](https://support.google.com/googleplay/android-developer/answer/16762301), read 22
   December 2026.)

## (b) Push

1. **The Firebase project.** In the Firebase console, "Add project" (or "Create a project"), named
   for Fourteen. Google Analytics: off. Fourteen ships no Firebase SDK; the project is only the
   way Google delivers pushes.
2. **The Android app in it.** "Add app", Android, package name `com.automatos.fourteen`, nickname
   Fourteen; no SHA-1 is needed. Download `google-services.json`. Skip the SDK steps that follow.
3. **The file on EAS.** On expo.dev: the project, "Environment variables", "Add variable" (check
   the names on screen): name `GOOGLE_SERVICES_JSON`, type **File**, the downloaded file,
   environments `preview` and `production`, visibility "Sensitive". Then delete the local copy.
   `app.config.js` points `android.googleServicesFile` at the path EAS writes it to.
4. **The FCM V1 key.** Firebase console: the project's settings, "Service accounts", "Generate new
   private key". On expo.dev: the project, "Credentials", Android, `com.automatos.fourteen`, "FCM V1
   service account key", upload it (or `npx eas-cli credentials --platform android`, "Google
   Service Account", "Manage your Google Service Account Key for Push Notifications (FCM V1)").
   Delete the local copy. Expo's push service uses it to reach Android phones; the server needs no
   change (it already sends with `EXPO_ACCESS_TOKEN`).
5. **A new native build.** Adding the file changes the config, so the next run of each Android
   workflow builds. Builds made before this step never get a push token: install the new one.
6. **Check on a phone** (Device checks, Push, below).

## (c) Google Play internal testing

1. **The developer account: an organisation.** Google asks for one when an app is a health app, and
   counts fitness apps among those ([Play Console
   requirements](https://support.google.com/googleplay/android-developer/answer/10788890), 1.2, and
   [health app categories](https://support.google.com/googleplay/android-developer/answer/13996367),
   both read on 22 December 2026). It needs a D-U-N-S number, which a business gets free from Dun &
   Bradstreet and which can take up to 30 days: start there. A personal account can be turned into
   an organisation, and not back ([how](https://support.google.com/googleplay/android-developer/answer/16260648)):
   that needs the number and the organisation's website, then 72 hours before a new app is
   submitted. The closed test that a personal account made after November 2023 must run first (at
   least 12 testers for 14 days in a row) is not asked of an organisation: (d) is then a choice
   (check both on screen).
2. **Create the app.** "Create app": name as [store-listing.md](store-listing.md) decides, default
   language English (United Kingdom), App, Free; accept the declarations. The developer name shown
   must be "Automatos AI", as the server's `/delete-account` page says. Creating the app also
   registers `com.automatos.fourteen` to the account (a8).
3. **App content** ("Policy", "App content"; check the names on screen), each from its page:
   - Privacy policy: `https://<server>/privacy`.
   - App access: [review-access.md](review-access.md).
   - Ads: No.
   - Content rating and target audience (18 and over), and the AI-generated content answer:
     [content-rating.md](content-rating.md).
   - Data safety: [play-data-safety.md](play-data-safety.md). Its "Delete account URL" is
     `https://<server>/delete-account`.
   - Health apps and the Health Connect permissions: [health-declaration.md](health-declaration.md).
   - Government apps, financial features, news: No.
4. **The store listing.** "Grow", "Store presence", "Main store listing": the words and the list of
   graphics in [store-listing.md](store-listing.md).
5. **The first upload.** The workflow can make it (step 9), once the service account is in place
   (6): `eas submit` makes an app's first release itself, on the internal testing track ([Expo's
   page](https://docs.expo.dev/submit/android/), read 22 December 2026). By hand works too and needs
   no service account: run `npx eas-cli build --platform android --profile play-internal`, download
   the AAB from the build's page, scan it as in (a4) (`scan-apk.mjs` reads an AAB too; PASS), then
   in Play Console "Test and release", "Testing", "Internal testing", "Create new release", upload
   it. Play App Signing is on by default: Google keeps the app signing key and the EAS keystore
   stays the upload key.
6. **The service account for submissions.** In Google Cloud (the project Play Console links, or a
   new one): "IAM & Admin", "Service accounts", create one, then "Keys", "Add key", JSON. In Play
   Console "Users and permissions", invite the service account's address with access to Fourteen:
   "Release to production, exclude devices, and use Play App Signing" and "Release apps to testing
   tracks" (check the names on screen). Upload the key on expo.dev ("Credentials", Android,
   "Google Service Account Key for Play Store Submissions") or through
   `npx eas-cli credentials --platform android`. Delete the local copy.
7. **Testers.** "Internal testing", "Testers": an email list of the testers' Google accounts; send
   them the opt-in link shown there.
8. **Invite links from Play installs.** "Test and release", "Setup", "App signing" (check the name
   on screen): copy the **app signing key** certificate's SHA-256. Add it to the server's
   `ANDROID_CERT_SHA256`, after the upload key's from (a5), comma-separated; redeploy the server.
   Play Console's "Deep links" page then shows `https://<server>/j/` verified.
9. **From then on:** `npx eas-cli workflow:run .eas/workflows/play-internal.yml`. A native change
   builds an AAB and uploads it to the internal track as a draft. Scan it from the build's page
   (a4, PASS), then "Internal testing", the draft release, "Save and publish" (check the
   names on screen). Anything else is an update on channel `testflight`.

## (d) Production

1. **Closed testing first when Google asks for it** (step c1):
   `npx eas-cli workflow:run .eas/workflows/play-closed.yml`, or promote the internal release to
   "Closed testing" in Play Console, which spends no build. The workflow uploads a draft: scan it
   (a4, PASS) before it is rolled out. Then "Apply for production" on the dashboard (check the name on
   screen).
2. **The production environment.** `production` holds the four `EXPO_PUBLIC_*` values with a
   `pk_live_` key (the release check refuses a test key) and `GOOGLE_SERVICES_JSON`.
3. **Every App content item is complete and the health declaration approved** (step c3).
4. **Build and submit.** `npx eas-cli workflow:run .eas/workflows/play-production.yml`. It
   uploads the AAB to the production track as a **draft**: nobody gets it yet. Scan the AAB from
   the build's page (a4, PASS).
5. **Countries.** "Production", "Countries / regions" (check the name on screen): every country except
   mainland China ([store-listing.md](store-listing.md), Countries). Testing tracks have their own list.
6. **Release.** Play Console, "Production", the draft release: add the release notes, "Next",
   "Save", then "Send changes for review" on "Publishing overview" (check the names on screen). A
   staged rollout percentage can be set before rolling out.
7. **Updates after release.** `play-production.yml` again: with no native change it publishes an
   Android update on channel `production`. An iPhone production update belongs to an App Store
   workflow, which this repository does not have yet.

## iPhone: universal links for the same invite links

The server serves `/.well-known/apple-app-site-association` for the App ID
`KGVA9933BG.com.automatos.fourteen`, paths `/j/*`. The app claims the domain only when the build
setting `IOS_ASSOCIATED_DOMAINS` is `true`: until then no iOS build carries the entitlement, and
the iOS config and its fingerprint stay as they are. Set it **only after** the capability is
ticked, never before: an iOS build with the entitlement and no capability fails to sign, because
builds made with `EXPO_NO_CAPABILITY_SYNC=1` (README, Signing and capabilities) never tick it
themselves.

1. Apple Developer, "Certificates, Identifiers & Profiles", "Identifiers",
   `com.automatos.fourteen`: tick "Associated Domains", save.
2. Then, on expo.dev, the EAS variable `IOS_ASSOCIATED_DOMAINS` = `true` (plain text) in
   `preview` and `production`. `app.config.js` adds `applinks:<server host>`
   (`plugins/build-environment.js`, held by `src/config/__tests__/ios-associated-domains.test.ts`).
3. The next iOS build is native (the entitlement changed): run `testflight.yml`.

## Device checks

What only a phone can prove. Each on an Android phone with gesture navigation and one with the
three buttons where marked, in light and in dark, unless it says otherwise.

**Back and the keyboard**

- System back on every screen goes back one step; on the five places it leaves the app; the
  predictive back gesture shows the app behind (Android 14 and later, where the phone has it on).
- Back with a sheet open (Report this, the pint sheet, Block) closes the sheet only.
- Type in the group chat and in a coach's thread, go back, come back: the words are still there.
  Sign out: they are gone.
- Back in the middle of sign-up (the code screen), the targets and the join steps goes to the step
  before, never out of the app with the typed text lost silently.
- The keyboard never covers the message box or the sign-in code field, with both navigation
  modes.

**Edges, colour, type**

- Edge to edge: nothing drawn under the status bar or the navigation bar or its gesture handle;
  the tab bar sits above the three buttons.
- The status bar and navigation bar icons are dark on the light look and light on the dark look,
  on every screen and after switching the phone's theme while the app is open.
- Pressed states show on buttons, rows, pills and tabs (the primitives draw their pressed colour;
  there is no native ripple).
- Cards and sheets show their elevation; nothing has a hard black edge.
- At the phone's largest font size and display size (Settings, Display): every screen scrolls,
  no word is cut, buttons stay reachable. Inter Tight and Inter draw their weights (bold titles,
  not a faux bold).

**Phone features**

- The daily question's time moves in quarter hours in Settings (no system picker: the app has
  none) and keeps the time after the app is closed. The app has no haptics library, so nothing
  vibrates.
- Copy code puts the code on the clipboard (Android 13 and later shows its own copied notice).
- The invite card opens the share sheet with the picture.

**Notifications**

- The first ask for notifications comes when the person turns on the daily question or allows
  pushes, never at launch (Android 13 and later). Saying no leaves the app working.
- The phone's notification settings for Fourteen list three channels, "Dry today? question",
  "Your group" and "Training today", each switchable.
- The status bar shows the crown silhouette in white (tinted orange in the shade), not a grey
  square.
- The themed icon (Android 13 and later, "Themed icons" on) shows the crown; the launcher's mask
  never cuts the crown. The splash shows the crown on near black.

**After the first build shrunk by R8** (`docs/native-modules.md`, R8: what it breaks shows only here)

- The app opens, signs in and draws every tab; the drawings, charts and moving parts show.
- The daily question set before this build was installed still arrives after it, and one set on it
  arrives too.
- A workout from Health Connect is found; weight and steps read.
- Both home-screen widgets add, draw and refresh.
- A photo is chosen and sent; a file shared from the app opens.

**Push (after b)**

- The token reaches the server once the person allows notifications; a group push arrives (and is
  not shown while that chat is open); a tap opens the chat at its item; a muted group sends none;
  Sign out takes the token back. A build without `GOOGLE_SERVICES_JSON` runs, with no push.

**Health Connect**

- On a phone without Health Connect (Android 13 and earlier, where it is an app): the app says
  so; with an old Health Connect: the app says it needs an update (`src/health/native.android.ts`
  reads both from Health Connect's own status).
- The ask, then Health Connect's own screen; saying no leaves weight typed by hand working.
- In Health Connect, Fourteen's "Read privacy policy" link (and Settings, Privacy, "Permission
  usage" on Android 14 and later) opens "Your health data", not Today.
- A workout of 20 minutes or more is checked in once.
- On Me, each of steps, distance, sleep and resting heart rate has its own "Show ..." ask, then
  Health Connect's own screen for that one record type; saying no to one leaves the others as
  they were. Nothing from them reaches the server.

**Photos**

- "Take a photo" asks for the camera at that moment, with the app's words; refusing it says where
  to allow it and leaves "Choose one" working.
- "Choose one" opens Android's photo picker and asks for no permission; the app sees only the photo
  picked. Neither `READ_MEDIA_IMAGES` nor `READ_MEDIA_VIDEO` shows in the app's permissions.
- A photo reaches the group chat, or today's check-in, and "Delete photo" takes it back.

**Sign-in and leaving**

- Sign out, close the app from recents, open it: the sign-in screen shows, offline too.
- Delete all my data, then open the app: the first-run screen.

**Links**

- `https://<server>/j/<code>` tapped in a message opens Fourteen's join screen without a browser
  (after a5 for APKs, c8 for Play installs); `fourteen://join/<code>` too.

## Decisions taken here (the owner can overrule each)

1. **Testers share one update channel, `testflight`.** iPhone testers, the APK by link and both
   Play testing tracks run builds on channel `testflight`, and every testers' update publishes both
   platforms, so one change reaches every tester together. Each platform's bundle reaches only
   builds of its own fingerprint, so an update never lands on a build it does not fit. The channel
   keeps its first name because the TestFlight builds already installed listen on it; a new name
   would cut them off until their next native build. The other choice, a channel per destination,
   costs one update run per destination per change.
2. **Every Play upload is a draft**, as in Automatos Go. A person rolls it out in Play Console, after
   the scan; no workflow releases anything on its own.
3. **Play production updates are Android only.** No App Store production workflow exists yet.
4. **No native ripple.** The shared primitives draw the same pressed colour on both platforms.
5. **Clerk's native module is left out of the Android app** (`docs/native-modules.md`, Clerk on
   Android). Clerk's JavaScript sign-in is all Fourteen uses.
6. **Predictive back stays at Expo's default** (`android.predictiveBackGestureEnabled` unset).
