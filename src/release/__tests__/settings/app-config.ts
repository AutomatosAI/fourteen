// The store rules app.json is held to, shared by app-privacy.test.ts and the evaluated-config
// suite in app-config.test.ts (src/config/__tests__): the usage keys the binary needs and the ones
// it must not carry, the Android permissions it declares and blocks, and the data types its
// privacy manifest collects. The rules themselves (a usage string's length, its notice, tracking
// off) stay in those tests.

// ITMS-90683: App Store processing bounces a binary that references a privacy framework
// without its usage string, even when the app never asks. docs/native-modules.md 'Symbols and
// usage keys' maps each key to the modules that reference it. Fourteen asks to read Apple Health
// (workouts, and weight when it is on: US-105, US-109; steps, distance, sleep and resting heart
// rate, each on its own: US-210) and uses the camera when the person chooses to take a photo
// (US-209, expo-image-picker). Its Apple Watch app saves the workouts done with it to Apple Health
// (PRD-009), so writing is used, no longer a notice; the phone itself still asks only to read. Every
// other key it carries is a notice: the photo library (a
// photo is chosen in the system picker, which needs no library access), saving to it (the
// picker's write-only requester, never called) and the microphone (the picker's capture class
// serves sound too; nothing records any, and Android's RECORD_AUDIO is blocked).
export const USED_KEYS: readonly string[] = Object.freeze([
  'NSHealthShareUsageDescription',
  'NSHealthUpdateUsageDescription',
  'NSCameraUsageDescription',
]);
export const REFERENCED_ONLY_KEYS: readonly string[] = Object.freeze([
  'NSPhotoLibraryUsageDescription',
  'NSPhotoLibraryAddUsageDescription',
  'NSMicrophoneUsageDescription',
  'NSFaceIDUsageDescription',
  'NSMotionUsageDescription',
]);
export const REQUIRED_KEYS: readonly string[] = Object.freeze([
  ...USED_KEYS,
  ...REFERENCED_ONLY_KEYS,
]);
// Checked against every bundled module and referenced by none, so a notice would be untrue. The
// first two were the template's, for modules that left with their features (voice, a server on
// the home network).
export const UNREFERENCED_KEYS: readonly string[] = Object.freeze([
  'NSSpeechRecognitionUsageDescription',
  'NSLocalNetworkUsageDescription',
  'NSLocationWhenInUseUsageDescription',
  'NSLocationAlwaysAndWhenInUseUsageDescription',
  'NSContactsUsageDescription',
  'NSCalendarsUsageDescription',
  'NSCalendarsFullAccessUsageDescription',
  'NSRemindersUsageDescription',
  'NSAppleMusicUsageDescription',
  'NSBluetoothAlwaysUsageDescription',
  'NSUserTrackingUsageDescription',
]);

/** Android's full names for the permissions listed by their short ones, frozen. */
const permissions = (names: readonly string[]): readonly string[] =>
  Object.freeze(names.map((name) => `android.permission.${name}`));

export const ANDROID_PERMISSIONS: readonly string[] = Object.freeze([
  ...permissions([
    'INTERNET',
    'ACCESS_NETWORK_STATE',
    // Health Connect, read only (US-106): workouts, and weight when it is on (US-109)
    'health.READ_EXERCISE',
    'health.READ_WEIGHT',
    // Health Connect, read only and shown to the person only (US-210), each asked for on its own
    'health.READ_STEPS',
    'health.READ_DISTANCE',
    'health.READ_SLEEP',
    'health.READ_RESTING_HEART_RATE',
    // the camera, when the person chooses to take a photo for the group or Chef (US-209):
    // expo-image-picker's own manifest declares it; asked for at that moment
    'CAMERA',
    // expo-notifications' own manifest declares both; listed here so the app's manifest says so:
    // the daily dry question (US-108), kept through a restart
    'POST_NOTIFICATIONS',
    'RECEIVE_BOOT_COMPLETED',
    // firebase-messaging, through expo-notifications: the group's pushes (US-116)
    'WAKE_LOCK',
  ]),
  'com.google.android.c2dm.permission.RECEIVE',
]);

export const ANDROID_BLOCKED: readonly string[] = Object.freeze([
  ...permissions([
    'SYSTEM_ALERT_WINDOW',
    'FOREGROUND_SERVICE',
    'READ_EXTERNAL_STORAGE',
    'READ_MEDIA_IMAGES',
    'READ_MEDIA_VIDEO',
    'READ_MEDIA_AUDIO',
    'ACCESS_FINE_LOCATION',
    'ACCESS_COARSE_LOCATION',
    'ACCESS_BACKGROUND_LOCATION',
    'READ_CONTACTS',
    'WRITE_CONTACTS',
    // no background audio; kept blocked so a module added later cannot bring it unseen
    'FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    // androidx.test:core reaches the release merge with it; nothing moves tasks
    'REORDER_TASKS',
    // expo-file-system's library manifest and the Expo template declare it; Fourteen writes nothing
    // to shared storage
    'WRITE_EXTERNAL_STORAGE',
    // the Expo template declares it; Fourteen has no haptics
    'VIBRATE',
    // expo-image-picker's plugin adds it with any microphone string; Fourteen records no sound and
    // takes no video, so it is blocked
    'RECORD_AUDIO',
    // ShortcutBadger, through expo-notifications: Fourteen draws no count on its icon
    'READ_APP_BADGE',
  ]),
  'com.anddoes.launcher.permission.UPDATE_COUNT',
  'com.htc.launcher.permission.READ_SETTINGS',
  'com.htc.launcher.permission.UPDATE_SHORTCUT',
  'com.huawei.android.launcher.permission.CHANGE_BADGE',
  'com.huawei.android.launcher.permission.READ_SETTINGS',
  'com.huawei.android.launcher.permission.WRITE_SETTINGS',
  'com.majeur.launcher.permission.UPDATE_BADGE',
  'com.oppo.launcher.permission.READ_SETTINGS',
  'com.oppo.launcher.permission.WRITE_SETTINGS',
  'com.sec.android.provider.badge.permission.READ',
  'com.sec.android.provider.badge.permission.WRITE',
  'com.sonyericsson.home.permission.BROADCAST_BADGE',
  'com.sonymobile.home.permission.PROVIDER_INSERT_BADGE',
  'me.everything.badger.permission.BADGE_COUNT_READ',
  'me.everything.badger.permission.BADGE_COUNT_WRITE',
  // androidx.biometric, through expo-secure-store: Fourteen asks for no fingerprint or face
  'android.permission.USE_BIOMETRIC',
  'android.permission.USE_FINGERPRINT',
  // Google Play's install referrer, through expo-application: never asked for
  'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE',
]);

// ITMS-91053: the privacy manifest. What Fourteen collects is the sign-in account (Clerk: the
// email address, the name and the user id) and the person's check-ins: a workout's type, length
// and start (Fitness), read from Apple Health or Health Connect when the person allows it (Health),
// and what the person writes to the coaches and the group (OtherUserContent: private turns, group
// posts, the pint button's press), and the photos the person chooses to add (US-209: to the group,
// a check-in or Chef; redrawn without metadata, kept at most 90 days), all linked to the person,
// for the app to work. Weight never leaves the phone: not collected. Since PRD-004: the money kept
// that a person adds to a group's goal (OtherFinancialInfo) and the weekly marks, a count of what
// is used (ProductInteraction).
/** The manifest's full names for the data types listed by their suffixes, frozen. */
const dataTypes = (names: readonly string[]): readonly string[] =>
  Object.freeze(names.map((name) => `NSPrivacyCollectedDataType${name}`));

export const LINKED_TYPES: readonly string[] = dataTypes([
  'EmailAddress',
  'Name',
  'UserID',
  'Fitness',
  'Health',
  'OtherUserContent',
  'PhotosorVideos',
  // The phone's push address, kept with the person. The update check's random install id
  // ('EAS-Client-ID', expo-updates) is the same type and goes to Expo without the account; a type is
  // declared once, so as linked.
  'DeviceID',
  'OtherFinancialInfo',
  'ProductInteraction',
]);
export const NOT_LINKED_TYPES: readonly string[] = dataTypes([]);

const APP_FUNCTIONALITY = 'NSPrivacyCollectedDataTypePurposeAppFunctionality';
const ANALYTICS = 'NSPrivacyCollectedDataTypePurposeAnalytics';
/** Every type is for App Functionality only, but for these. */
export const DEFAULT_PURPOSES: readonly string[] = Object.freeze([APP_FUNCTIONALITY]);
/**
 * The weekly marks (PRD-004 US-416, US-417) are Analytics, and so is what they count: a check-in by
 * hand and the dry question answered.
 */
export const PURPOSES_BY_TYPE: ReadonlyMap<string, readonly string[]> = new Map([
  ['NSPrivacyCollectedDataTypeFitness', Object.freeze([APP_FUNCTIONALITY, ANALYTICS])],
  ['NSPrivacyCollectedDataTypeHealth', Object.freeze([APP_FUNCTIONALITY, ANALYTICS])],
  ['NSPrivacyCollectedDataTypeProductInteraction', Object.freeze([ANALYTICS])],
]);
// No performance tracing, no location and no crash reporting: the app collects none.
export const NEVER_DECLARED: readonly string[] = dataTypes([
  'PerformanceData',
  'PreciseLocation',
  'CoarseLocation',
  'CrashData',
]);

/**
 * ITMS-91053: accessed-API reasons the app's own code needs, beside the union of every
 * PrivacyInfo.xcprivacy under node_modules (app-privacy.test.ts). Each names the file and why.
 */
export const OWN_ACCESSED_API_REASONS: readonly Readonly<{
  reason: string;
  file: string;
  why: string;
}>[] = Object.freeze([
  {
    reason: 'NSPrivacyAccessedAPICategoryUserDefaults 1C8F.1',
    file: 'src/widgets/shelf.ts',
    why:
      'The app leaves the widget note in the App Group it shares with its own widget extension ' +
      '(targets/widget, PRD-003 US-308) through @bacons/apple-targets’ ExtensionStorage, which ' +
      'writes UserDefaults(suiteName:) and ships no privacy manifest of its own. The extension ' +
      'declares the same reason in targets/widget/PrivacyInfo.xcprivacy.',
  },
]);
