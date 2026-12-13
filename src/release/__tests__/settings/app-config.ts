// The store rules app.json is held to, shared by app-privacy.test.ts and the evaluated-config
// suite in app-config.test.ts (src/config/__tests__): the usage keys the binary needs and the ones
// it must not carry, the Android permissions it declares and blocks, and the data types its
// privacy manifest collects. The rules themselves (a usage string's length, its notice, tracking
// off) stay in those tests.

// ITMS-90683: App Store processing bounces a binary that references a privacy framework
// without its usage string, even when the app never asks. docs/native-modules.md 'Symbols and
// usage keys' maps each key to the modules that reference it. Fourteen asks for no permission, so
// every key it carries is a notice.
export const USED_KEYS: readonly string[] = Object.freeze([]);
export const REFERENCED_ONLY_KEYS: readonly string[] = Object.freeze([
  'NSPhotoLibraryUsageDescription',
  'NSFaceIDUsageDescription',
  'NSMotionUsageDescription',
]);
export const REQUIRED_KEYS: readonly string[] = Object.freeze([
  ...USED_KEYS,
  ...REFERENCED_ONLY_KEYS,
]);
// Checked against every bundled module and referenced by none, so a notice would be untrue. The
// first five were the template's, for modules that left with their features (camera, voice,
// photo attachments, a server on the home network).
export const UNREFERENCED_KEYS: readonly string[] = Object.freeze([
  'NSCameraUsageDescription',
  'NSMicrophoneUsageDescription',
  'NSSpeechRecognitionUsageDescription',
  'NSPhotoLibraryAddUsageDescription',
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

export const ANDROID_PERMISSIONS: readonly string[] = permissions([
  'INTERNET',
  'ACCESS_NETWORK_STATE',
]);

export const ANDROID_BLOCKED: readonly string[] = permissions([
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
]);

// ITMS-91053: the privacy manifest. What Fourteen collects today is the sign-in account (Clerk):
// the email address, the name and the user id, linked to the person, for the app to work.
/** The manifest's full names for the data types listed by their suffixes, frozen. */
const dataTypes = (names: readonly string[]): readonly string[] =>
  Object.freeze(names.map((name) => `NSPrivacyCollectedDataType${name}`));

export const LINKED_TYPES: readonly string[] = dataTypes(['EmailAddress', 'Name', 'UserID']);
export const NOT_LINKED_TYPES: readonly string[] = dataTypes([]);
// No analytics, no performance tracing, no location and no crash reporting: the app collects none.
export const NEVER_DECLARED: readonly string[] = dataTypes([
  'ProductInteraction',
  'PerformanceData',
  'PreciseLocation',
  'CoarseLocation',
  'CrashData',
]);
