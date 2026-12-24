# Native modules

Every native module Fourteen's first build carries, why it is there, and what each one makes the
binary need from Apple and Google. Fourteen was copied from Automatos Go
(https://github.com/AutomatosAI/automatos-go) at the commit TEMPLATE.md names, and kept only the
modules its kept features use: the template's voice chat, camera, the pickers, video, the template's push module, local
authentication, crash reporting and the other styles' modules were removed with those features
(TEMPLATE.md). Fourteen's own pushes use `expo-notifications`, and the voice in its player
`expo-speech`, both below.

A native change (a native dependency, a config plugin, `app.json`) moves the fingerprint and costs a
native build, so modules are added in batches, each with its row here.

## Modules

| Need                                            | Package                                                                                                 | Version (lock)                    | Config plugin                                                                                                                                       | iOS frameworks / usage keys                                                                                                                                                                                                                     |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sign-in                                         | `@clerk/expo`                                                                                           | 3.2.16 (`~3.2.16`)                | ships one; deliberately not wired (CLAUDE.md, Traps). Its native module is linked on neither phone ([Clerk's native module](#clerks-native-module)) | none                                                                                                                                                                                                                                            |
| Passkeys                                        | `@clerk/expo-passkeys`                                                                                  | 2.1.1 (exact)                     | none; needs a `webcredentials` associated domain, owed (see [Passkeys](#passkeys))                                                                  | none (AuthenticationServices needs no key)                                                                                                                                                                                                      |
| Sign-in storage, the store's key                | `expo-secure-store`                                                                                     | 15.0.8 (`~15.0.8`)                | `expo-secure-store`                                                                                                                                 | `LAContext` → `NSFaceIDUsageDescription` (notice)                                                                                                                                                                                               |
| Sign-in helpers (optional peers of Clerk)       | `expo-auth-session`, `expo-web-browser`, `expo-crypto`                                                  | 7.0.11, 15.0.11, 15.0.9           | none wired                                                                                                                                          | none                                                                                                                                                                                                                                            |
| Files (through `expo`)                          | `expo-file-system`                                                                                      | 19.0.x (with `expo`)              | applied by prebuild without an entry                                                                                                                | `PHAsset`, `PHPhotoLibrary` → `NSPhotoLibraryUsageDescription` (notice)                                                                                                                                                                         |
| The screen kept on during a workout (PRD-002)   | `expo-keep-awake` (through `expo`)                                                                      | 15.0.8 (with `expo`)              | none                                                                                                                                                | none                                                                                                                                                                                                                                            |
| Encrypted query cache                           | `react-native-mmkv`                                                                                     | 4.3.2 (exact)                     | none                                                                                                                                                | none (the MMKVCore pod)                                                                                                                                                                                                                         |
| MMKV 4 runtime                                  | `react-native-nitro-modules`                                                                            | 0.37.1 (exact)                    | none                                                                                                                                                | none                                                                                                                                                                                                                                            |
| Screens and navigation                          | `expo-router`, `react-native-screens`, `react-native-safe-area-context`, `react-native-gesture-handler` | 6.0.24, 4.16.0, 5.6.2, 2.28.0     | `expo-router`                                                                                                                                       | none                                                                                                                                                                                                                                            |
| Animation                                       | `react-native-reanimated`, `react-native-worklets`                                                      | 4.1.7, 0.5.1                      | none                                                                                                                                                | `CMMotionManager` → `NSMotionUsageDescription` (notice)                                                                                                                                                                                         |
| Icons and marks                                 | `react-native-svg`, `lucide-react-native`                                                               | 15.12.1, 1.60.0 (JavaScript)      | none                                                                                                                                                | none                                                                                                                                                                                                                                            |
| Fonts                                           | `expo-font`                                                                                             | 14.0.12 (`~14.0.12`)              | `expo-font`, the 16 font files embedded                                                                                                             | none                                                                                                                                                                                                                                            |
| Splash                                          | `expo-splash-screen`                                                                                    | 31.0.13 (`~31.0.13`)              | `expo-splash-screen` (image, grounds)                                                                                                               | none                                                                                                                                                                                                                                            |
| Light and dark on Android                       | `expo-system-ui`                                                                                        | 6.0.9 (`~6.0.9`)                  | `expo-system-ui`                                                                                                                                    | none                                                                                                                                                                                                                                            |
| Build settings                                  | `expo-build-properties`                                                                                 | 1.0.10 (`~1.0.10`)                | `expo-build-properties` (see [Minimum OS versions](#minimum-os-versions))                                                                           | none (config only)                                                                                                                                                                                                                              |
| The `development` profile                       | `expo-dev-client`                                                                                       | 6.0.21 (`~6.0.21`)                | applied by prebuild without an entry                                                                                                                | none                                                                                                                                                                                                                                            |
| Updates                                         | `expo-updates`                                                                                          | 29.0.20 (`~29.0.20`)              | applied by prebuild without an entry; the update URL is `updates.url`                                                                               | none                                                                                                                                                                                                                                            |
| App identity, links, status bar                 | `expo-constants`, `expo-linking`, `expo-status-bar`                                                     | 18.0.14, 8.0.12, 3.0.9            | none                                                                                                                                                | none                                                                                                                                                                                                                                            |
| Workouts and weight on iPhone (US-105, US-109)  | `@kingstinct/react-native-healthkit` (with `@react-native-healthkit/core`)                              | 16.2.0 (exact)                    | `@kingstinct/react-native-healthkit` (`background: false`)                                                                                          | `HKHealthStore` → `NSHealthShareUsageDescription` (used), `NSHealthUpdateUsageDescription` (used, by the watch app)                                                                                                                             |
| Workouts and weight on Android (US-106, US-109) | `react-native-health-connect`                                                                           | 5.2.0 (exact)                     | `react-native-health-connect`                                                                                                                       | none (Android only)                                                                                                                                                                                                                             |
| The daily dry question (US-108)                 | `expo-notifications` (brings `expo-application`, `badgin`)                                              | 0.32.17 (`~0.32.17`)              | `expo-notifications`                                                                                                                                | none (UserNotifications needs no key)                                                                                                                                                                                                           |
| Copy code                                       | `expo-clipboard`                                                                                        | 8.0.8 (`~8.0.8`)                  | none                                                                                                                                                | none                                                                                                                                                                                                                                            |
| The invite card as a picture (C-19)             | `react-native-view-shot`, `expo-sharing`                                                                | 4.0.3 (exact), 14.0.8 (`~14.0.8`) | none                                                                                                                                                | none                                                                                                                                                                                                                                            |
| Photos: take or choose one (US-209)             | `expo-image-picker` (brings `expo-image-loader`)                                                        | 17.0.11 (`~17.0.11`), 6.0.0       | `expo-image-picker` (the camera's words, the microphone's notice)                                                                                   | `AVCaptureDevice` → `NSCameraUsageDescription` (used), `NSMicrophoneUsageDescription` (notice); `PHPhotoLibrary`, `PHAsset` → `NSPhotoLibraryUsageDescription` (notice); `PHAccessLevel.addOnly` → `NSPhotoLibraryAddUsageDescription` (notice) |
| Photos: the redraw before upload (US-209)       | `expo-image-manipulator`                                                                                | 14.0.8 (`~14.0.8`)                | none                                                                                                                                                | `PHAsset` → `NSPhotoLibraryUsageDescription` (notice)                                                                                                                                                                                           |
| The store's age signal (PRD-003 US-309)         | `expo-age-range`                                                                                        | 0.2.1 (exact)                     | none; `app.json` carries the `com.apple.developer.declared-age-range` entitlement                                                                   | DeclaredAgeRange (iOS 26 SDK; asked only on iOS 26 and later): no usage key, the entitlement                                                                                                                                                    |
| Home-screen widgets on iPhone (PRD-003 US-308)  | `@bacons/apple-targets`                                                                                 | 4.0.7 (exact)                     | `@bacons/apple-targets` (links `targets/widget`, a WidgetKit extension)                                                                             | WidgetKit (the `ExtensionStorage` module and the extension): no usage key; the App Group entitlement                                                                                                                                            |
| Home-screen widgets on Android (PRD-003 US-308) | `react-native-android-widget`                                                                           | 0.26.1 (exact)                    | `react-native-android-widget` (the two widgets)                                                                                                     | none (Android only)                                                                                                                                                                                                                             |
| A voice in the player (PRD-009)                 | `expo-speech`                                                                                           | 14.0.8 (`~14.0.8`)                | none                                                                                                                                                | none (AVFAudio's `AVSpeechSynthesizer` needs no key)                                                                                                                                                                                            |
| The link to the Apple Watch (PRD-009)           | `react-native-watch-connectivity`                                                                       | 3.0.1 (exact)                     | none                                                                                                                                                | none (WatchConnectivity needs no key)                                                                                                                                                                                                           |
| The Apple Watch app and its face (PRD-009)      | `@bacons/apple-targets`, as above                                                                       | 4.0.7 (exact)                     | `@bacons/apple-targets` (`targets/watch`, `targets/watch-widgets`) and `./plugins/with-watch-app`                                                   | HealthKit, in the watch app: its own two sentences in `targets/watch/Info.plist`                                                                                                                                                                |

## Clerk's native module

`@clerk/expo` 3.2.16 links a native module, `ClerkExpo`, into the Android app. Its `configure()`
writes the session's token into the app's own SharedPreferences (`clerk_preferences`, key
`DEVICE_TOKEN`), outside the keychain registry (`src/storage/secure-registry.ts`), and Sign out
does not clear it. `ClerkProvider` reads the native session back and makes it active, so a copy left
after an offline sign-out could sign the person back in. Fourteen uses Clerk's JavaScript sign-in
only, and the JavaScript asks for the module with `TurboModuleRegistry.get` (null when absent), so
`package.json` leaves it out of the Android app:

```json
"expo": { "autolinking": { "android": { "exclude": ["@clerk/expo"] }, "ios": { "exclude": ["@clerk/expo"] } } }
```

On iOS the module is an Expo module (`expo-module.config.json`, platform `apple`; the `apple`
platform reads the `ios` options) and kept its own copy too, through ClerkKit's keychain
(`ClerkViewFactory.swift`). PRD-003 US-311 leaves it out there as well, so neither phone keeps a
copy of the token outside the registry. The JavaScript Fourteen runs on iOS (`dist/index.js`,
resolved as Metro resolves it for iOS) asks for the module in exactly three files, each with
`TurboModuleRegistry.get` and each call guarded: `ClerkProvider` calls `configure`, `getSession`,
`getClientToken` and `signOut` only when the module is there, `useNativeAuthEvents` returns at
once without it, and the spec file only declares it. Nothing asks with `getEnforcing`,
`requireNativeModule` or `requireNativeComponent`. With the module gone, its `ClerkGoogleSignIn` pod
goes too, and with it the only podspec in `node_modules` that pulled Google Sign-In
(`GoogleSignIn ~> 9.0`): `GoogleUtilities` and `RecaptchaInterop` were in `expo-build-properties`'
`ios.extraPods` only for those pods, so they are gone.

`@clerk/expo-passkeys` stays linked on both phones. `src/auth/__tests__/native-copy.test.ts` holds
all of it, reading what autolinking resolves for each phone and walking the iOS JavaScript.

## Clerk passkeys and React 19.1.0

Every published `@clerk/expo-passkeys` line from 1.0.0 to 2.1.1 peers
`react "^18.0.0 || ~19.0.3 || ~19.1.4 || ~19.2.3 || ~19.3.0-0"`; none accepts the 19.1.0 that React
Native 0.81.5's renderer requires exactly. 2.1.1 is kept because its `dist/` imports no `react`, its
`@clerk/shared` is the copy `@clerk/expo` 3.2.16 already installs, and the mismatch is the one
`@clerk/react` 6.x already carries, which `.npmrc`'s `legacy-peer-deps=true` covers.

## MMKV

`react-native-mmkv` 4.3.2 is a Nitro module, so `react-native-nitro-modules` 0.37.1 is installed
beside it. The query cache is encrypted with a key kept in the keychain
(`src/storage/secure-registry.ts`).

## Wave 1's native batch

One fingerprint change for the whole wave (CLAUDE.md, Traps): Health on both phones, weight on the
phone, the local evening question, Copy code and the invite card.

- **`@kingstinct/react-native-healthkit` 16.2.0**, the latest release: it peers `react >=19`,
  `react-native >=0.79` and `react-native-nitro-modules >=0.35`, all of which this app already
  has (Nitro 0.37.1 for MMKV), and it is iOS only (no Android sources). Read only: the app asks for
  `HKWorkoutTypeIdentifier`, and `HKQuantityTypeIdentifierBodyMass` only when weight is on. Its
  plugin is wired with `background: false`, so there is no background-delivery entitlement; it
  keeps the usage strings `app.json` already sets.
- **`react-native-health-connect` 5.2.0**: 6.0.0 needs React Native 0.89, so 5.2.0 is the newest
  that fits 0.81.5. Android only (no podspec). Its plugin adds the
  `androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE` intent filter on the main activity and the
  `ViewPermissionUsageActivity` alias Health Connect opens from its settings, which
  `./plugins/with-health-privacy` moves onto a privacy screen of their own; its library manifest
  adds a `<queries>` entry for the Health Connect app. Its client library needs `minSdkVersion` 26.
  `app.json` declares the two read permissions, and nothing to write.
- **`expo-notifications` 0.32.17** (the SDK 54 version): the daily question is scheduled on the phone
  (a daily trigger, one identifier, cancelled on Sign out). Pushes (US-116, `src/push/`): with the
  person's notification permission, the one ask the daily question makes, the phone's Expo push
  token is asked for and sent to Fourteen's server (`PUT /v1/me/push-token`), and taken back on
  leaving. The token is made for the EAS project's id (`app.json`). Its plugin adds
  `aps-environment` (`development`) to the entitlements, which needs the Push Notifications capability on the App ID (TEMPLATE.md, owed).
  Pushes add no entitlement, usage key or permission: they use the ones listed here. Its library
  manifest declares `POST_NOTIFICATIONS` and `RECEIVE_BOOT_COMPLETED`; through Gradle it brings
  ShortcutBadger, whose launcher badge permissions are blocked (the app draws no count), and
  `firebase-messaging`, which needs `WAKE_LOCK` and `c2dm.permission.RECEIVE`.
- **`expo-clipboard` 8.0.8**: Copy code. No plugin; its manifest adds a file provider.
- **`expo-keep-awake` 15.0.8**, through `expo` (a dependency of `expo` 54, autolinked with it, as
  `expo-file-system` is; not in `package.json`, so the fingerprint did not move): the workout
  player keeps the screen on while a workout runs and is not paused (PRD-002 US-204). No plugin,
  no usage key, no permission (its Android manifest is empty; iOS sets the idle timer only), no
  privacy manifest of its own, so `docs/release/android-permissions.json` and
  `docs/release/ios-usage-keys.json` do not change.
- **The invite card: `react-native-view-shot` 4.0.3 and `expo-sharing` 14.0.8**, the smallest pair
  that shares a picture on both phones: view-shot draws the card's view into a PNG in the app's
  temporary folder, and expo-sharing hands that file to the system share sheet. React Native's own
  `Share` sends text only on Android, so it cannot carry the picture. Neither has a plugin; both
  are the SDK 54 versions. view-shot's `html2canvas` dependency is for the web only.

None brings an analytics or crash SDK (`dependency-audit.test.ts`, `sdk-telemetry.test.ts`).

## Photos (US-209)

Two SDK 54 modules, one native build:

- **`expo-image-picker` 17.0.11**: the camera (asked for when the person first chooses Take a
  photo, in `app.json`'s words) and the system's own picker (iOS's PHPicker, Android's photo
  picker), which hands over the one photo the person picks and needs no library permission. The
  app passes `exif: false`, one photo, no editing (`src/photos/picker.ts`, the only file that
  imports it; `permissions.test.ts` holds that). Its plugin is given the camera's words and the
  microphone's notice: its capture class serves sound too, so Apple wants the microphone key, but
  nothing records sound and `RECORD_AUDIO` is blocked. No photo library string is given to the
  plugin, so `app.json`'s notice stays. Its iOS code also holds a write-only library requester
  (`PHAccessLevel.addOnly`), never called, so the add-only key is a notice too. Its Android manifest
  declares `CAMERA` (kept) and `READ_EXTERNAL_STORAGE`/`WRITE_EXTERNAL_STORAGE` (blocked).
- **`expo-image-manipulator` 14.0.8**: every photo is drawn afresh as a new JPEG (long side at most
  1,600 px, quality 0.8) before anything is sent, which drops EXIF and the place
  (`src/photos/prepare.ts`; the upload audit holds it as the one redraw). No plugin, no permission.

Neither adds a privacy manifest file. Both bring `expo-image-loader` 6.0.0 (no plugin, an empty
Android manifest). Photos read back from the server are drawn from memory and never written to disk.

## PRD-003's native batch

One fingerprint change: the home-screen widgets (US-308), the store's age signal (US-309) and
Clerk's module out on iOS (US-311, above). `.github/workflows/native-compile.yml` (US-310) compiles
both phones from this tree, unsigned and by hand (Run workflow, or the label `native-compile` put on
a pull request), and scans the APK, before a paid build is spent on it.

- **`expo-age-range` 0.2.1**, exact, not the 0.2.21 that `~0.2.1` resolves to: 0.2.1's changelog
  carries "[ios] fix compilation on sdk-54 projects", and 0.2.21 changed that Swift again. On iOS
  it asks Apple's Declared Age Range (`AgeRangeService`, iOS 26) for a range with 18 as the one
  threshold; the app asks only on iOS 26 and later (`src/age/read.ts`), and earlier the module
  answers nothing. Apple's pages disagree on the upper bound for a person under 18 (the gate itself,
  18, or the age below it, 17), so `src/age/read.ts` reads both as under 18. Its Swift imports `DeclaredAgeRange` whatever the OS, so the build needs the
  iOS 26 SDK (Xcode 26: the SDK 54 build image has 26.0). It needs the
  `com.apple.developer.declared-age-range` entitlement, which `app.json` carries (no plugin), and so
  the Declared Age Range capability on the App ID. On Android it asks Google Play's Age Signals
  (`com.google.android.play:age-signals` 0.0.2, through Gradle); its own manifest is empty, and
  what Play's library declares is read by the APK scan of the first build. The answer is read on
  the phone, never sent and never logged; the phone keeps only "under 18"
  (`automatos.under-18` in the encrypted store, `src/age/mark.ts`), until the store says 18 or over.
- **`@bacons/apple-targets` 4.0.7**, exact: a config plugin that links `targets/widget` (Swift,
  `expo-target.config.js`, `Info.plist`, `PrivacyInfo.xcprivacy`) into the Xcode project as a
  WidgetKit extension, `com.automatos.fourteen.widget`, iOS 17, with the App Group
  `group.com.automatos.fourteen` as its one entitlement; it writes the extension into
  `extra.eas.build.experimental.ios.appExtensions` so EAS signs it. Its JavaScript module,
  `ExtensionStorage` (an Expo module, iOS only), writes the widget note into that App Group's
  shared defaults and asks WidgetKit to redraw (`src/widgets/shelf.ts`, the only importer). Its
  colours and words are `targets/widget/Generated.swift`, written from the app's tokens and
  strings by `scripts/generate-widget-theme.ts` (a test fails when it is stale). The plugin warns
  that `ios.appleTeamId` is not set; EAS sets the team when it signs.
- **`react-native-android-widget` 0.26.1**, exact: the Android widgets are drawn from JavaScript
  (`src/widgets/draw.android.tsx`) by a headless task registered at the app's entry (`index.ts`,
  `src/widgets/register.android.ts`), which reads the note from the encrypted store. Only
  `.android` files import it: its module is asked for with `getEnforcing` and throws on an iPhone.
  Its plugin adds two receivers (`exported="false"`, the system delivers to them), the
  `RNWidgetCollectionService` (bound only with `BIND_REMOTEVIEWS`), the widget sizes and an
  update every 30 minutes for "Your week" (so a note from yesterday turns to "Open Fourteen" soon
  after midnight). Its library manifest adds `RNWidgetImageProvider`, exported and read-only, which
  serves only the widget images it wrote, under random names; Fourteen's widgets draw no image.
  Through Gradle it brings `androidx.work:work-runtime` 2.12.0, whose manifest asks for
  `WAKE_LOCK`, `ACCESS_NETWORK_STATE` and `RECEIVE_BOOT_COMPLETED` (already declared) and
  `FOREGROUND_SERVICE` (already blocked; nothing here runs a foreground service).

The widgets read a note the app leaves (`src/widgets/note.ts`): the group's name, the person's
own week score and sessions, how many trained today, the group's two bars and who holds the crown,
the day it is for and when it was read. Never a dry answer, a drink, money, a weight, a message or
anything of another member beyond the count and the crown holder's name. Sign out, an ended
session, delete all and leaving a group take it away and redraw ("Open Fourteen"). The widgets
make no call of their own and hold no sign-in.

## PRD-009's native batch

One fingerprint change, made before the features that use it: a voice in the player, the link to the
watch, the Apple Watch app and its face (the next section), and the iPad. Since then the voice, the iPad's
screens and all of the watch have been built.

- **`expo-speech` 14.0.8** (the SDK 54 version): the phone's own voice says the words
  (`AVSpeechSynthesizer` on iOS, the system's text to speech on Android). It speaks and never listens,
  so there is no microphone, no usage key and no permission. Its Android manifest adds one `<queries>`
  entry, to find the speech engine. No config plugin.
- **`react-native-watch-connectivity` 3.0.1**, exact: Apple's WatchConnectivity for the iPhone's
  side, imported by `src/watch/native.ts` alone, through `index.ts`, so it is loaded at the app's entry.
  iOS only: its Android half is an empty module. No config plugin, no usage key, no privacy manifest. What it does with the app closed, and how big a message may be, is under
  [Apple Watch](#apple-watch).
- **iPad:** `ios.supportsTablet` is `true`. `orientation` stays `portrait`, which holds the iPhone
  upright; Expo then gives the iPad all four ways up (`UISupportedInterfaceOrientations~ipad`), which
  Apple asks of an app that shares the screen. `UIRequiresFullScreen` stays false. An iPad now installs
  the iPad app, no longer the iPhone's in a frame, and Apple does not let an app that has supported the
  iPad stop.
- **Health sentences:** `NSHealthUpdateUsageDescription` is no longer a notice: the watch app saves the
  workouts done with it. The phone still asks only to read. `NSHealthShareUsageDescription` says "this
  device" where it said "this phone", because an iPad reads Apple Health too.

## Apple Watch

Two targets beside the iPhone's widget extension, linked by `@bacons/apple-targets` at prebuild:

| Folder                  | What it is                                   | Id                                           | Entitlements                                              |
| ----------------------- | -------------------------------------------- | -------------------------------------------- | --------------------------------------------------------- |
| `targets/watch`         | the watch app (SwiftUI), inside the iPhone's | `com.automatos.fourteen.watchkitapp`         | HealthKit; App Group `group.com.automatos.fourteen.watch` |
| `targets/watch-widgets` | the face and Smart Stack, inside the watch's | `com.automatos.fourteen.watchkitapp.widgets` | the same App Group                                        |

- **The App Group is the watch's own.** An App Group never crosses between two devices, so nothing in
  it reaches the iPhone. What crosses goes through WatchConnectivity. Every message is in
  [watch-link.md](watch-link.md).
- **Health.** The watch app asks to save workouts and to read the heart rate, and for nothing else. Beside
  a workout it writes two marks, `com.automatos.fourteen.minutes` and `com.automatos.fourteen.type`, which
  `src/health/records.ts` reads back. The iPhone opens the watch app with `startWatchApp` of
  `@kingstinct/react-native-healthkit` (`src/health/watch-start.ts`), with the kind of activity and
  nothing else, once for a workout begun there.
- **Lowest version:** watchOS 10, which goes with iOS 17.
- **Background modes**, the watch app's only: `workout-processing` (`WKBackgroundModes`) keeps a workout
  running with the wrist down, and `audio` (`UIBackgroundModes`: a watch has no other key for it) lets
  its voice and taps through then. The iPhone app has none.
- **The order of the targets matters.** `app.json` gives the plugin
  `match: "{widget,watch-widgets,watch}"`. The last folder is made first, and the face goes inside the
  watch app only when the watch app is already there; otherwise it lands in the iPhone app. A new folder
  under `targets/` is added to that list, before `watch` (`watch-targets.test.ts`).
- **`targets/watch/Core`** is a Swift package: the watch's logic with no screen, sensor or link in it,
  tested by `swift test` on Linux (`watch.yml` on every push that touches the watch, and
  `native-compile.yml`, job `watch-core`). `Core/Tests/FourteenCoreTests/Link` holds symlinks to files of
  `targets/watch/Link`, so the tests run the app's own link and holder. Its sources are compiled into
  the watch app itself, so the app never writes `import FourteenCore`. Xcode skips a folder with a
  `Package.swift` in it, so `./plugins/with-watch-app` gives the app `Core/Sources` as a folder of its
  own; a new file there needs nothing more.
- **It compiles.** `native-compile.yml` built the app, the widget, the watch app and its face on
  22 December 2026, unsigned, with empty screens. It has not been run since the link, the workout session,
  the screens and the face went in (`watch.yml` tests and type-checks them), and no build has signed any of it.
- **Colours and words** are written into Swift by `npx tsx scripts/generate-watch-theme.ts` from
  `src/styles/tokens/watch.ts` and `src/watch/look/`: `targets/watch/Look/Generated.swift`,
  `Core/Sources/FourteenCore/Words.swift` and `targets/watch-widgets/Generated.swift`. No colour and no
  sentence is typed into the watch's Swift (`scripts/__tests__/watch-theme.test.ts`).
- **Versions.** Apple refuses a watch app whose version or build number is not the iPhone app's.
  Prebuild writes `app.json`'s version on every target, and the cloud builder writes the build number
  into each target's Info.plist. `@bacons/apple-targets` has Xcode generate a plist beside that file, and
  what is generated wins, always with number 1. So `./plugins/with-watch-app` turns generating off for
  all three targets (the iPhone's widget had 1 too, which Apple only warns about), and each
  `targets/*/Info.plist` holds every key: a new target needs them all. `native-compile.yml` numbers the
  build as the cloud builder does, with a made-up number, and `scripts/check-watch-app.mjs` reads it
  back from all four bundles, with their ids and where they sit.
- **A watch simulator, even for a real build.** Xcode 26.0.1 on GitHub's Mac would not compile the watch's
  icon, for a real watch or for the simulator, until a watchOS simulator of its own age was installed
  (22 Dec 2026). The cloud builder's SDK 54 image has Xcode 26.0; whether it has that simulator is not
  known. `scripts/watch-simulator.sh` asks Xcode first and fetches it only when it is missing; it runs in
  `native-compile.yml` and on the cloud builder, as `package.json`'s `eas-build-post-install`.
- **Usage keys and privacy manifests.** The watch app is its own bundle: its Health sentences are in
  `targets/watch/Info.plist` and each target has its own `PrivacyInfo.xcprivacy` (no tracking, nothing
  collected, `UserDefaults` 1C8F.1 for the App Group). React Native's `pod install` adds the iPhone's
  manifest to every app target whose resources name none, which stops the build with two of them, so
  `./plugins/with-watch-app` names the watch's own there. `scan-ipa.mjs` reads one app at a time, so it is
  run on the watch app too ([release/README.md](release/README.md)).
- **Pictures.** `.github/workflows/watch-pictures.yml` opens every screen of the watch app in a simulator at
  40 mm and 49 mm, with the wrist down and with the largest words too, and a few at the sizes between, and
  keeps the pictures for a week.
  What they show is made up, in `targets/watch/Screens/Pictures.swift`, which only that build is compiled
  with. By hand only: Run workflow, or the label `watch-pictures`.

**The link with the iPhone app closed.** Read in `react-native-watch-connectivity` 3.0.1's
`ios/WatchConnectivity.mm` and Apple's WCSession pages, not yet seen on a device:

- A live message (`sendMessage`) from the watch wakes the iPhone app in the background. One from the
  iPhone does not wake the watch app.
- What is queued (`transferUserInfo`, `transferFile`, the application context) waits and arrives the next
  time the app runs.
- The library opens the session when its module is made, and holds what arrives until JavaScript listens
  (up to 1,000 events). The module is made when it is first imported, so the import belongs at the app's
  entry, not on a screen.
- That hold is in memory only. If iOS ends the app before JavaScript has kept an item, it is gone, so
  anything that must not be lost carries an id and is sent again until the other side says it has it.
- A received file is kept under its own name: two with one name overwrite.

**How big.** Apple gives no figure, only the error `payloadTooLarge`. Developers have measured 65,536
bytes for a message and for `transferUserInfo`, and 262,144 for the application context. Stay far below, check the
size before sending, and send anything large as a file.

## What is not installed

- `react-native-webview`: never, not even transitively.
- `expo-apple-authentication`: no Sign in with Apple.
- `@react-native-async-storage/async-storage`: MMKV is the store.

## Config plugins

`app.json` `plugins`, in order:

| Plugin                               | Options                                                                                                                                                                                                                                                                          | Why                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `expo-router`                        | none                                                                                                                                                                                                                                                                             | the screens                                                                                                                                                                                                                                                                                                            |
| `expo-secure-store`                  | none                                                                                                                                                                                                                                                                             | sign-in storage                                                                                                                                                                                                                                                                                                        |
| `expo-system-ui`                     | none                                                                                                                                                                                                                                                                             | carries `userInterfaceStyle: automatic` to Android                                                                                                                                                                                                                                                                     |
| `expo-splash-screen`                 | image, `imageWidth` 220, `backgroundColor` and `dark.backgroundColor` `#0a0a0b`                                                                                                                                                                                                  | the splash (assets/brand/SOURCES.md)                                                                                                                                                                                                                                                                                   |
| `expo-font`                          | the 16 embedded font files                                                                                                                                                                                                                                                       | the type (assets/fonts/SOURCES.md)                                                                                                                                                                                                                                                                                     |
| `expo-build-properties`              | iOS `deploymentTarget: '17.0'`; Android `compileSdkVersion: 36`, `targetSdkVersion: 36`, `buildToolsVersion: '36.0.0'`, `minSdkVersion: 26`, `packagingOptions.exclude`, `enableMinifyInReleaseBuilds: true`, `enableShrinkResourcesInReleaseBuilds: true`, `extraProguardRules` | CLAUDE.md, Traps; [Minimum OS versions](#minimum-os-versions); [R8](#r8)                                                                                                                                                                                                                                               |
| `@kingstinct/react-native-healthkit` | `background: false`                                                                                                                                                                                                                                                              | the HealthKit entitlement, no background delivery; the usage strings stay `app.json`'s                                                                                                                                                                                                                                 |
| `./plugins/with-health-privacy`      | none                                                                                                                                                                                                                                                                             | moves the rationale filter and the usage alias onto `HealthPrivacyActivity`, which opens `fourteen://health-privacy`; listed before `react-native-health-connect` because a plugin listed earlier runs later                                                                                                           |
| `react-native-health-connect`        | none                                                                                                                                                                                                                                                                             | the permissions rationale filter and the usage alias                                                                                                                                                                                                                                                                   |
| `expo-notifications`                 | `icon: ./assets/brand/notification-icon.png`, `color: #FF5F1F`                                                                                                                                                                                                                   | the daily question; adds `aps-environment`; Android's small icon, a white silhouette of the mark (assets/brand/SOURCES.md)                                                                                                                                                                                             |
| `expo-image-picker`                  | `cameraPermission` and `microphonePermission`: `app.json`'s own camera words and microphone notice                                                                                                                                                                               | the camera (US-209); see [Photos](#photos-us-209)                                                                                                                                                                                                                                                                      |
| `./plugins/with-watch-app`           | none                                                                                                                                                                                                                                                                             | compiles Core's sources into the watch app and leaves its manifest and tests out; keeps the watch's own privacy manifest; has every target take its Info.plist, and so its build number, as written; listed before `@bacons/apple-targets` because a plugin listed earlier runs later; see [Apple Watch](#apple-watch) |
| `@bacons/apple-targets`              | `match: "{widget,watch-widgets,watch}"`, the order they are made in, last first (each `targets/*/expo-target.config.js` is the target's own)                                                                                                                                     | the iPhone's widget extension, `targets/widget` (US-308), and the watch app and its face; see [PRD-003's native batch](#prd-003s-native-batch)                                                                                                                                                                         |
| `react-native-android-widget`        | `widgets`: `FourteenWeek` and `FourteenPint`, their names and descriptions from `src/widgets/strings.ts`, sizes, and a 30-minute update for the week                                                                                                                             | the Android widgets (US-308)                                                                                                                                                                                                                                                                                           |
| `./plugins/with-gradle-memory`       | none                                                                                                                                                                                                                                                                             | [Gradle memory](#gradle-memory)                                                                                                                                                                                                                                                                                        |

`app.config.js` then adds what comes from the build's environment (`plugins/build-environment.js`,
tested in `plugins/__tests__/build-environment.test.ts`); `app.json` stays the source:

- `android.googleServicesFile` from the EAS file variable `GOOGLE_SERVICES_JSON` (the path EAS
  writes the file to). Without it the build still builds, and Android gives the phone no push
  token: no push. The file is the owner's; none is in the repository.
- From `EXPO_PUBLIC_SERVER_URL`, when it is a plain https host: an auto-verified Android intent
  filter for `https://<host>/j/` (App Links). An IP address, a port or no address adds none.
- `ios.associatedDomains` `applinks:<host>` (universal links) only when `IOS_ASSOCIATED_DOMAINS`
  is `true` as well. It needs the Associated Domains capability on the App ID, which the owner
  ticks first (`docs/release/android.md`, iPhone: universal links); until then the iOS config is
  `app.json`'s.

Prebuild applies some plugins without an entry (`expo config --type introspect` lists them in
`_internal.pluginHistory`): `expo-dev-client`, `expo-file-system`, `expo-updates` and the SDK's own.
Not wired, on purpose: `@clerk/expo` (CLAUDE.md, Traps) and `expo-web-browser` (its plugin acts only
on Android `experimentalLauncherActivity`).

## Symbols and usage keys

App Store processing bounces a binary that references a privacy framework without its
`NS…UsageDescription` (ITMS-90683), even when the app never asks. So every key a bundled module
references is in `ios.infoPlist`. Fourteen asks for two permissions, to read Apple Health
(`NSHealthShareUsageDescription`: what is read and why) and the camera when the person chooses to
take a photo (`NSCameraUsageDescription`, US-209). Its watch app also saves the workouts done with it
(`NSHealthUpdateUsageDescription`, PRD-009). Every other key is a notice: "Fourteen does not
…; a bundled library references it, so Apple requires this notice; the app never asks for access." `docs/release/ios-usage-keys.json` holds the same keys as data, and
`scripts/release/usage-symbols.json` the classes the IPA scan looks for.

| Framework: class                        | Referenced by                                                                      | Key                                 | The app                                                                                                                                                                                                                         |
| --------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Photos: `PHAsset`, `PHPhotoLibrary`     | `expo-file-system` (through `expo`), `expo-image-picker`, `expo-image-manipulator` | `NSPhotoLibraryUsageDescription`    | does not: notice (a photo is chosen in the system picker, which needs no library access)                                                                                                                                        |
| Photos: `PHAccessLevel.addOnly`         | `expo-image-picker` (its write-only requester, never called)                       | `NSPhotoLibraryAddUsageDescription` | does not save: notice                                                                                                                                                                                                           |
| AVFoundation: `AVCaptureDevice`         | `expo-image-picker`                                                                | `NSCameraUsageDescription`          | takes a photo when the person chooses to, for the group, a check-in or Chef (US-209)                                                                                                                                            |
| AVFoundation: `AVCaptureDevice` (sound) | the same                                                                           | `NSMicrophoneUsageDescription`      | does not: notice (no sound, no video)                                                                                                                                                                                           |
| LocalAuthentication: `LAContext`        | `expo-secure-store`                                                                | `NSFaceIDUsageDescription`          | does not: notice                                                                                                                                                                                                                |
| CoreMotion: `CMMotionManager`           | `react-native-reanimated` (only `useAnimatedSensor`, never called)                 | `NSMotionUsageDescription`          | does not: notice                                                                                                                                                                                                                |
| HealthKit: `HKHealthStore`              | `@kingstinct/react-native-healthkit` (`@react-native-healthkit/core`)              | `NSHealthShareUsageDescription`     | reads workouts, and weight when it is on; steps, a session's distance, sleep and resting heart rate, each when allowed, shown to the person only (US-210), their week's averages to a coach only if the person lets it (US-305) |
| HealthKit: `HKHealthStore` (writing)    | the same                                                                           | `NSHealthUpdateUsageDescription`    | the watch app saves the workouts done with it (PRD-009); the phone does not write                                                                                                                                               |

Checked and referenced by no bundled module, so there is no key (a notice would be untrue);
`app-config.test.ts` asserts each is absent:

- `requestRecordPermission` (AVAudioSession), `AVAudioApplication`, `SFSpeechRecognizer`
  (`NSSpeechRecognitionUsageDescription`): the voice and video modules were removed.
- `CLLocationManager` (`NSLocation…UsageDescription`): CoreLocation appears only as React Native's
  `RCTConvert+CoreLocation` data-type converters.
- `CNContactStore` (`NSContactsUsageDescription`), `EKEventStore` (`NSCalendars…`),
  `MPMediaLibrary` (`NSAppleMusicUsageDescription`), `CBCentralManager` / `CBPeripheralManager`
  (`NSBluetoothAlwaysUsageDescription`),
  `NFCNDEFReaderSession`, `NWBrowser` / `NSNetServiceBrowser` (`NSLocalNetworkUsageDescription`),
  `CMPedometer`, `CMMotionActivityManager`: no reference at all.
- `ATTrackingManager` (`NSUserTrackingUsageDescription`): no module imports AppTrackingTransparency.

How it was checked (13 Dec 2026, again for Wave 1's batch; 15 Dec 2026 for the photo modules): `grep -rlE` for each class above over
the iOS sources (`.swift`, `.m`, `.mm`, `.h`, `.cpp`) of every `node_modules` directory that holds a
podspec. Of the batch, only the HealthKit library references one (`HKHealthStore`); of the photo
modules, `expo-image-picker` references `AVCaptureDevice`, `PHPhotoLibrary`, `PHAsset` and
`PHAccessLevel.addOnly`, and `expo-image-manipulator` `PHAsset`.

PRD-003's batch adds no key: `expo-age-range` references `AgeRangeService` (DeclaredAgeRange),
which takes an entitlement and no usage string, and the widget extension and `ExtensionStorage`
reference WidgetKit (and the extension links ActivityKit and AppIntents, the plugin's defaults for
a widget), none of which has one. Checked 16 Dec 2026 with the same `grep` over their iOS sources
and `targets/widget`.

PRD-009's batch adds none: `expo-speech` references `AVSpeechSynthesizer` and
`react-native-watch-connectivity` `WCSession`, and neither has a usage string. Checked 22 Dec 2026 with
the same `grep` over their iOS sources.

Not checkable here, because `pod install` fetches them as binaries: MMKVCore and hermes-engine.
Google Sign-In is no longer installed (`@clerk/expo`'s module is not linked on iOS). Before the
first submit of every native build, `node scripts/release/scan-ipa.mjs <ipa>` reads the binary for
the classes above ([release/README.md](release/README.md)); a hit means a key here and a new build.

## Privacy manifest

`ios.privacyManifests` in `app.json` is the app's own `PrivacyInfo.xcprivacy`; prebuild merges it
into the file and adds it to the Xcode project, so the first upload is not bounced (ITMS-91053).

**Tracking:** `NSPrivacyTracking` false, `NSPrivacyTrackingDomains` empty.

**Collected data types:** `EmailAddress`, `Name` and `UserID` (the sign-in account), `Fitness` (a
check-in's type, length and start), `Health` (the same, read from Apple Health when the person
allows it), `OtherUserContent` (what the person writes to the coaches and the group: private
turns, group posts and the pint button's press, sent through Fourteen's server to Automatos) and
`DeviceID` (the phone's push address, kept with the person; the random install id the update check
sends Expo, `EAS-Client-ID`, is the same type and goes without the account) and `PhotosorVideos`
(the photos the person chooses to add to the group, a check-in or Chef, US-209: redrawn without
metadata, kept privately at most 90 days), `OtherFinancialInfo` (the money kept, as one figure, that
a person adds to their group's goal, PRD-004 US-410) and `ProductInteraction` (the weekly marks: what
was used that week, PRD-004 US-416, US-417), each linked to the person and not used for tracking. Each is
for app functionality only, but for three: `ProductInteraction` is for analytics, and `Fitness` and
`Health` are for both, because the marks count check-ins and dry answers. PRD-009 adds no type: a workout
saved by the watch reaches the server only as a check-in, and its heart rate never does. Weight in kilos is never
collected: it stays on the phone. Under Health and Fitness, two things more since PRD-003, each only
after the person turns it on: the weight percent shared with a group, and the week's averages sent
with a private message to a coach. No crash data (no crash reporting). A feature that collects more adds its type here and
in `app.json` in its own PR, and costs a build.

**App Store Connect's App Privacy answers** are set by hand in App Store Connect; the repository
holds no file of them. They must say what this manifest says. US-209 adds one answer: **Photos or
Videos**, collected, linked to the person, not used for tracking, for App Functionality. US-210
adds none. PRD-003 adds none either: the weight percent and the week's averages (sessions and
minutes, sleep, resting heart rate, steps) are Health and Fitness, both declared already. PRD-004 adds two:
**Other Financial Info** (App Functionality) and **Product Interaction** (Analytics), and the purpose
Analytics on Health and Fitness (`docs/release/app-store-privacy.md`).

**Accessed API types** are the union of every `PrivacyInfo.xcprivacy` under `node_modules`
(13 Dec 2026), de-duplicated by category with every reason kept:

| File                                                                | Category: reasons                                         |
| ------------------------------------------------------------------- | --------------------------------------------------------- |
| `expo-application/ios/PrivacyInfo.xcprivacy`                        | FileTimestamp: C617.1                                     |
| `expo-constants/ios/PrivacyInfo.xcprivacy`                          | UserDefaults: CA92.1                                      |
| `expo-file-system/ios/PrivacyInfo.xcprivacy`                        | FileTimestamp: 0A2A.1, 3B52.1 · DiskSpace: E174.1, 85F4.1 |
| `expo-notifications/ios/PrivacyInfo.xcprivacy`                      | UserDefaults: CA92.1                                      |
| `expo-system-ui/ios/PrivacyInfo.xcprivacy`                          | UserDefaults: CA92.1                                      |
| `react-native/React/Resources/PrivacyInfo.xcprivacy`                | FileTimestamp: C617.1 · UserDefaults: CA92.1              |
| `react-native/ReactCommon/cxxreact/PrivacyInfo.xcprivacy`           | FileTimestamp: C617.1                                     |
| `react-native/third-party-podspecs/RCT-Folly/PrivacyInfo.xcprivacy` | FileTimestamp: C617.1                                     |
| `react-native/third-party-podspecs/boost/PrivacyInfo.xcprivacy`     | FileTimestamp: C617.1 · SystemBootTime: 35F9.1            |
| `react-native/third-party-podspecs/glog/PrivacyInfo.xcprivacy`      | FileTimestamp: C617.1                                     |

The resulting list (`NSPrivacyAccessedAPICategory…`):

- `DiskSpace`: 85F4.1, E174.1
- `FileTimestamp`: 0A2A.1, 3B52.1, C617.1
- `SystemBootTime`: 35F9.1
- `UserDefaults`: 1C8F.1, CA92.1

1C8F.1 is the app's own, not a library's: the app writes the widget note into the App Group it
shares with its widget extension (`src/widgets/shelf.ts`, through `@bacons/apple-targets`'
`ExtensionStorage`, which ships no privacy manifest). It is listed with its file and reason in
`src/release/__tests__/settings/app-config.ts` (`OWN_ACCESSED_API_REASONS`). The widget extension
is its own bundle with its own manifest, `targets/widget/PrivacyInfo.xcprivacy`: no tracking,
nothing collected, `UserDefaults` 1C8F.1 (it reads the same App Group). The watch app and its face have
one each that says the same (`targets/watch`, `targets/watch-widgets`).

`app-privacy.test.ts` re-reads every `PrivacyInfo.xcprivacy` under `node_modules` and fails when the
declared reasons are not exactly this union and the app's own, so a dependency bump that adds a
reason shows up in CI.

## App Transport Security and cleartext

- iOS: `ios.infoPlist.NSAppTransportSecurity` is `{ NSAllowsLocalNetworking: true }`. Expo merges
  `ios.infoPlist` one level deep, so this replaces the Expo template's whole ATS dictionary: no
  `NSAllowsArbitraryLoads` (introspection showed it before this was set). Every other host needs
  HTTPS. `NSAllowsLocalNetworking` stays: a development build needs it to reach a server on this
  machine or the local network over http. A release build never sends http whatever ATS allows:
  `src/lib/env.ts` and the API client (`src/api/client.ts`) take an https address only.
- Android: no cleartext. `usesCleartextTraffic` is not set, so Android's default (off from API 28)
  holds; the server is reached over HTTPS.

## Android permissions

`android.permissions` lists what the final manifest keeps; `android.blockedPermissions` gets
`tools:node="remove"`, which also strips the permission from a library's manifest at merge time.
`docs/release/android-permissions.json` holds the same lists as data, with a reason for each.

| Declared                                     | Why                                                                                       |
| -------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `INTERNET`                                   | the server and Clerk                                                                      |
| `ACCESS_NETWORK_STATE`                       | connectivity checks in `expo-updates` and React Native                                    |
| `health.READ_EXERCISE`                       | Health Connect: finished workouts, to check in (US-106); never told to a coach            |
| `health.READ_WEIGHT`                         | Health Connect: weight, only with weight on (US-109); the kilos stay on the phone         |
| `health.READ_STEPS`                          | Health Connect: steps today and this week, shown to the person (US-210), never to a coach |
| `health.READ_DISTANCE`                       | Health Connect: how far a session went, shown to the person only (US-210)                 |
| `health.READ_SLEEP`                          | Health Connect: hours asleep, shown to the person (US-210), never to a coach              |
| `health.READ_RESTING_HEART_RATE`             | Health Connect: resting heart rate, shown to the person (US-210), never to a coach        |
| `POST_NOTIFICATIONS`                         | the daily question (US-108); `expo-notifications` declares it too                         |
| `RECEIVE_BOOT_COMPLETED`                     | keeps the daily question through a restart; `expo-notifications` declares it too          |
| `CAMERA`                                     | Take a photo, when the person chooses it (US-209); `expo-image-picker` declares it too    |
| `WAKE_LOCK`                                  | wakes the phone to receive a push (US-116); `firebase-messaging`                          |
| `com.google.android.c2dm.permission.RECEIVE` | receives the group's pushes (US-116); `firebase-messaging`                                |

Health Connect's write permissions are not declared, and the app never asks for them. US-210's four (steps, distance, sleep, resting heart rate) are asked for one at a time, each after the app's own words on Me (`src/health-more`); what they read is shown only to the person. A single day or session never leaves the phone: with Steps or Distance on for a group, one total a week does (`src/activity-share`). Sleep and resting heart rate never leave it, and nothing read from Health Connect goes to a coach (`src/coach-week/week.ts` `weekOffered`). Health Connect lets an app read only the 30 days before the person granted it access, so on Android "Since you stopped" shows nothing when access was granted more than 30 days after the two weeks before the season.

Blocked: `SYSTEM_ALERT_WINDOW`, `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MEDIA_PLAYBACK`,
`READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`,
`READ_MEDIA_AUDIO`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `ACCESS_BACKGROUND_LOCATION`,
`READ_CONTACTS`, `WRITE_CONTACTS`, `REORDER_TASKS`, `VIBRATE` and `RECORD_AUDIO`: the app uses
none of them. Nineteen more were found by `scripts/release/scan-apk.mjs` in the first APK (15 December
2026), brought by Gradle dependencies, and are blocked too: sixteen icon-badge permissions
(ShortcutBadger), `USE_BIOMETRIC` and `USE_FINGERPRINT` (androidx.biometric, through
`expo-secure-store`) and Google Play's install referrer (through `expo-application`). A photo chosen from the phone comes through the system photo picker, which
needs no `READ_MEDIA_*` or storage permission.

`android.allowBackup` is `false`: Android's auto backup takes none of the app's data.

## Minimum OS versions

iOS `deploymentTarget` is `17.0`, the app's and its widget extension's (SwiftUI's
`containerBackground` for widgets is iOS 17; it was first raised for `@clerk/expo`'s
`ClerkExpo.podspec`, which is no longer linked); passkeys need iOS 16 at
run time. The watch app and its face need watchOS 10. Android `compileSdkVersion` is 36, `buildToolsVersion` 36.0.0 and `targetSdkVersion` 36:
React Native 0.81.5's own levels, and the most any Android library here asks for (Health Connect's
client and Clerk's `navigation3` ask 36). The template compiles against 37; an EAS worker cannot: its
SDK manager installs that platform as `android-37.0`, and React Native 0.81.5's Android Gradle plugin
(8.11) looks for `android-37` (the first Android build, 15 December 2026, stopped there).
`minSdkVersion` is 26 (Android 8.0), which Health Connect's client library needs (React Native
0.81.5's default is 24).

## R8

The Android release build is minified by R8 and its unused resources are left out
(`enableMinifyInReleaseBuilds` and `enableShrinkResourcesInReleaseBuilds`, which
`expo-build-properties` writes to `gradle.properties` and the prebuilt `app/build.gradle` reads).
Debug and development builds are not shrunk.

R8 removes and renames what it cannot see used. What a library reaches by name, from JavaScript,
C++ or its own reflection, needs a keep rule, and a library's rules reach the app only when its
`build.gradle` exports them (`consumerProguardFiles`) or its AAR holds a `proguard.txt`. Read in the
installed versions:

- **Export their own rules:** `react-native`, `expo`, `expo-modules-core` (every module, record,
  shared object and `@DoNotStrip` member of every Expo module), `expo-updates`,
  `react-native-reanimated`, `react-native-worklets`, `react-native-svg` and
  `react-native-health-connect` (its record classes, which it makes by reflection). The Gradle
  libraries that need rules carry them: Health Connect's client, WorkManager, Room, Glide, MMKV,
  ShortcutBadger and `credentials-play-services-auth`.
- **Need none:** `react-native-nitro-modules` and `react-native-mmkv` (what C++ calls is annotated,
  and React Native's rules keep the annotations), `react-native-gesture-handler`,
  `react-native-screens`, `react-native-safe-area-context`, `react-native-view-shot`,
  `react-native-android-widget` (its providers are in the manifest, which keeps their names),
  `expo-age-range`, `react-native-watch-connectivity` (an empty module on Android), `expo-speech` (an
  Expo module, which `expo-modules-core`'s rules keep), `@clerk/expo-passkeys`, `expo-secure-store`, `expo-image-manipulator` and
  `expo-image-picker` (its one use of reflection styles the crop screen, which the app never opens).
- **One rule of ours, `extraProguardRules`:** `-keep class expo.modules.notifications.** { *; }`.
  `expo-notifications` keeps what it has scheduled with Java serialization, which finds classes and
  private members by name, and has this rule in its `proguard-rules.pro`; its `build.gradle` does not
  export it, so it never reaches the app. `src/config/__tests__/app-config.test.ts` fails the day it
  does, and ours can go.

A new native module is read the same way before it is added. A class R8 cannot find stops the build:
`.github/workflows/native-compile.yml` shows it before a paid build does, and the same job then
scans the APK it made (`scripts/release/scan-apk.mjs`). What R8 breaks at run time shows only on a
phone (`docs/release/android.md`, Device checks).

## Passkeys

Clerk's Expo passkeys guide asks for an iOS `webcredentials:<Frontend API>` associated domain and,
on Android, an auto-verified `https://<Frontend API>` intent filter. Fourteen has its own Clerk
application, whose Frontend API host is not set yet, so neither is wired: passkeys do not work on a
device until they are (TEMPLATE.md, "Owed before a device build"). Email code and password sign-in
need neither.

## Gradle memory

`plugins/with-gradle-memory.js` sets `-Xmx4096m -XX:MaxMetaspaceSize=1536m
-XX:+HeapDumpOnOutOfMemoryError` on `org.gradle.jvmargs` (the Expo template's 512m Metaspace ran out
in a local release build of the template) and keeps any other flag. It is for local builds: an EAS
Android worker passes its own `org.gradle.jvmargs`. If an EAS Android build runs out of Metaspace,
set `GRADLE_OPTS` in the build profile's `env` in `eas.json`.

## expo-doctor

`npx expo-doctor` runs in CI (`expo-doctor · iOS bundle`); no `expo.doctor` exclusion exists.
