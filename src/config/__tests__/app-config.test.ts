// app.json is the native identity of the build: a wrong value here costs an iOS
// build (fingerprint policy) or a store rejection, so every value is pinned.
// The usage strings, the privacy manifest and the permissions are in app-privacy.test.ts.

import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  expo,
  infoPlist,
  privacy,
  PROJECT_ROOT,
  pluginNames,
  pluginOptions,
  requireFromRoot,
  type PluginEntry,
} from './app-json';
import {
  ANDROID_BLOCKED,
  ANDROID_PERMISSIONS,
  REQUIRED_KEYS,
} from '../../release/__tests__/settings/app-config';
import { APP_IDENTITY } from '../../release/__tests__/settings/identity';
import { RUNTIME_FONT_FILES } from '../../styles/fonts';
import { FOURTEEN_DARK_SOURCE } from '../../styles/tokens/fourteen-source';
import { RATIONALE_ACTION } from '../../../plugins/with-health-privacy';

const { name: appName, slug, scheme, version, bundleId } = APP_IDENTITY;

describe('app.json identity (D-IDENTITY)', () => {
  it(`names the app ${appName} with its slug, scheme and version`, () => {
    expect(expo.name).toBe(appName);
    expect(expo.slug).toBe(slug);
    expect(expo.scheme).toBe(scheme);
    expect(expo.version).toBe(version);
  });

  it('is portrait, follows the system appearance and runs the new architecture', () => {
    expect(expo.orientation).toBe('portrait');
    expect(expo.userInterfaceStyle).toBe('automatic');
    expect(expo.newArchEnabled).toBe(true);
  });

  // PRD-009 (iPad, "Every inch") changed this rule: Fourteen was an iPhone app only, and is now one
  // app for the iPhone and the iPad.
  it(`is an iPhone and iPad app with bundle id ${bundleId}`, () => {
    expect(expo.ios.supportsTablet).toBe(true);
    expect(expo.ios.bundleIdentifier).toBe(bundleId);
  });

  it('declares no non-exempt encryption (no export-compliance prompt)', () => {
    expect(expo.ios.infoPlist.ITSAppUsesNonExemptEncryption).toBe(false);
  });

  it(`uses package ${bundleId} on Android`, () => {
    expect(expo.android.package).toBe(bundleId);
  });

  it('versions the runtime by fingerprint, not app version (D46)', () => {
    expect(expo.runtimeVersion).toEqual({ policy: 'fingerprint' });
  });
});

describe('app.json plugins', () => {
  const plugins = expo.plugins as readonly PluginEntry[];

  it('wires expo-router, expo-secure-store and expo-build-properties', () => {
    expect(pluginNames(plugins)).toEqual(
      expect.arrayContaining(['expo-router', 'expo-secure-store', 'expo-build-properties']),
    );
  });

  // PRD-003 US-311 changed this rule: @clerk/expo's native module is linked on neither phone
  // (src/auth/__tests__/native-copy.test.ts), so its ClerkGoogleSignIn pod and Google Sign-In's
  // GoogleUtilities and RecaptchaInterop are not installed, and no extraPods are needed for them.
  it('carries no extraPods: nothing the iOS app links needs Google Sign-In’s pods', () => {
    const options = pluginOptions(plugins, 'expo-build-properties') as { ios?: object };
    expect(options.ios).not.toHaveProperty('extraPods');
  });

  // iOS 17.0 was raised for @clerk/expo's ClerkExpo pod; it stays the minimum for the app and its
  // widget (targets/widget: SwiftUI's containerBackground is iOS 17). The duplicate META-INF entry
  // comes from clerk-android, a Gradle dependency of @clerk/expo. Clerk's own config plugin would
  // set both but also adds Sign in with Apple (D-SIGNIN), so expo-build-properties carries them.
  it('keeps iOS at 17.0, the minimum of the app and its widget', () => {
    expect(pluginOptions(plugins, 'expo-build-properties')).toMatchObject({
      ios: { deploymentTarget: '17.0' },
    });
  });

  it("excludes clerk-android's duplicate META-INF manifest from the APK", () => {
    expect(pluginOptions(plugins, 'expo-build-properties')).toMatchObject({
      android: { packagingOptions: { exclude: ['META-INF/versions/9/OSGI-INF/MANIFEST.MF'] } },
    });
  });

  it('does not wire the @clerk/expo plugin (it adds Sign in with Apple by default)', () => {
    expect(pluginNames(plugins)).not.toContain('@clerk/expo');
  });
});

// Expo resolves a plugin name to '<name>/app.plugin.js' first, then to the package entry;
// a './' name is a plugin file in this repository.
function resolvePlugin(name: string): string {
  if (name.startsWith('./')) return requireFromRoot.resolve(path.join(PROJECT_ROOT, name));
  try {
    return requireFromRoot.resolve(`${name}/app.plugin.js`);
  } catch {
    return requireFromRoot.resolve(name);
  }
}

describe('app.json plugins: every native module wired in the first build (US-002b, D-NATIVE-ONCE)', () => {
  const plugins = expo.plugins as readonly PluginEntry[];
  const options = (name: string) => pluginOptions(plugins, name);

  it.each(pluginNames(plugins))('%s resolves from node_modules or the repo', (name) => {
    expect(resolvePlugin(name)).toMatch(/\.(c?js)$/);
  });

  it('lists each plugin once', () => {
    const names = pluginNames(plugins);
    expect(new Set(names).size).toBe(names.length);
  });

  // The template's camera, picker, speech, call, video, crash-report and language modules left
  // with their features; what is wired is what Fourteen's code and fonts use. Wave 1's native
  // batch adds Apple Health, Health Connect and the local notification; photos (US-209) add
  // expo-image-picker; the home-screen widgets (PRD-003 US-308) add @bacons/apple-targets (the
  // iPhone's widget extension, targets/widget) and react-native-android-widget
  // (docs/native-modules.md). PRD-009's watch app is @bacons/apple-targets' too, and brings our own
  // with-watch-core, listed before it for the same reason as the Health privacy plugin below.
  // In order: the Health privacy plugin comes before react-native-health-connect because a manifest
  // mod listed earlier runs later, and it must see the library's rationale filter to move it.
  it('wires every module that ships a config plugin, and nothing else', () => {
    expect(pluginNames(plugins)).toEqual([
      'expo-router',
      'expo-secure-store',
      'expo-system-ui',
      'expo-splash-screen',
      'expo-font',
      'expo-build-properties',
      '@kingstinct/react-native-healthkit',
      './plugins/with-health-privacy',
      'react-native-health-connect',
      'expo-notifications',
      'expo-image-picker',
      './plugins/with-watch-core',
      '@bacons/apple-targets',
      'react-native-android-widget',
      './plugins/with-gradle-memory',
    ]);
  });

  // The plugin is given app.json's own words: the camera's, and the microphone's notice (its
  // capture class serves sound too, so Apple wants the key; nothing records any, and app.json
  // blocks the RECORD_AUDIO a microphone string makes the plugin add). No photo library string:
  // the system picker needs no library access, and app.json keeps its notice.
  it('wires expo-image-picker with the camera words and the microphone notice, no library ask', () => {
    expect(options('expo-image-picker')).toEqual({
      cameraPermission: infoPlist.NSCameraUsageDescription,
      microphonePermission: infoPlist.NSMicrophoneUsageDescription,
    });
  });

  // The phone reads only, in the foreground: no background delivery entitlement. The one that writes
  // to Apple Health is the watch app, by itself (PRD-009, targets/watch). Both usage strings live in
  // app.json's infoPlist with the others (the plugin keeps a string already there), where the
  // release audit reads them.
  it('wires HealthKit for the phone, with no background delivery', () => {
    expect(options('@kingstinct/react-native-healthkit')).toEqual({ background: false });
  });

  // Android draws a notification's small icon from its alpha only: the brand mark's white
  // silhouette (assets/brand/SOURCES.md), tinted with the crown's colour. No sound of its own.
  it('wires expo-notifications with the white silhouette icon and the crown’s colour', () => {
    expect(options('expo-notifications')).toEqual({
      icon: './assets/brand/notification-icon.png',
      color: FOURTEEN_DARK_SOURCE['dot-lit'],
    });
  });

  it('never wires Sign in with Apple or a WebView (D-SIGNIN, D-NO-WEBVIEW)', () => {
    expect(pluginNames(plugins)).not.toContain('expo-apple-authentication');
    expect(pluginNames(plugins)).not.toContain('react-native-webview');
  });

  // Health Connect's client library needs API 26 (Android 8.0); React Native's default is 24.
  it('raises Android minSdkVersion to 26 for Health Connect, and no further', () => {
    expect(options('expo-build-properties')).toMatchObject({ android: { minSdkVersion: 26 } });
  });

  // React Native 0.81.5's own levels. An EAS worker installs platform 37 as "android-37.0", which its
  // Android Gradle plugin (8.11) cannot find: docs/native-modules.md, "Minimum OS versions".
  it('compiles Android against the level React Native pins', () => {
    const pinned = readFileSync('node_modules/react-native/gradle/libs.versions.toml', 'utf8');
    const level = Number(/^compileSdk = "(\d+)"$/m.exec(pinned)?.[1]);
    expect(options('expo-build-properties')).toMatchObject({
      android: {
        compileSdkVersion: level,
        targetSdkVersion: level,
        buildToolsVersion: `${level}.0.0`,
      },
    });
  });

  // R8 (docs/native-modules.md, "R8"): the release build is minified and its unused resources are
  // left out. The two go together: Gradle shrinks resources only in a build that is minified.
  it('shrinks the Android release build with R8, code and resources', () => {
    expect(options('expo-build-properties')).toMatchObject({
      android: { enableMinifyInReleaseBuilds: true, enableShrinkResourcesInReleaseBuilds: true },
    });
  });

  // The one rule R8 needs from us. expo-notifications keeps the notifications it has scheduled with
  // Java serialization (Base64Serialization, SharedPreferencesNotificationsStore), which finds a
  // class and its private members by name: renamed or removed, a question scheduled before an update
  // is not read after it. The package has the rule in its own proguard-rules.pro, but its
  // build.gradle does not export it (no consumerProguardFiles), so it never reaches the app.
  it('keeps the one package whose own R8 rule never reaches the app: expo-notifications', () => {
    const rule = '-keep class expo.modules.notifications.** { *; }';
    expect(options('expo-build-properties')).toMatchObject({
      android: { extraProguardRules: rule },
    });
    const android = 'node_modules/expo-notifications/android';
    const own = readFileSync(`${android}/proguard-rules.pro`, 'utf8');
    expect(own).toContain('-keep class expo.modules.notifications.** {*;}');
    // the day the package exports it, ours has no reason left: take it out
    expect(readFileSync(`${android}/build.gradle`, 'utf8')).not.toContain('consumerProguardFiles');
  });
});

const FONTS_DIR = 'assets/fonts';

// Every TTF under assets/fonts/<family>/, as the './'-relative path app.json uses.
/** The TTFs the native build embeds: all under assets/fonts but fonts.ts's load: 'runtime' faces. */
function fontFilesOnDisk(): string[] {
  const runtime = new Set(RUNTIME_FONT_FILES);
  return readdirSync(path.join(PROJECT_ROOT, FONTS_DIR), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.ttf'))
    .filter((file) => !runtime.has(file.split(path.sep).join('/')))
    .map((file) => `./${FONTS_DIR}/${file.split(path.sep).join('/')}`)
    .sort();
}

describe('app.json embeds every bundled font (US-002d, K6)', () => {
  const fonts = (pluginOptions(expo.plugins as readonly PluginEntry[], 'expo-font') ?? {}) as {
    fonts?: string[];
  };

  it('the expo-font plugin lists exactly the embedded TTFs on disk', () => {
    expect(fontFilesOnDisk()).toHaveLength(16);
    expect([...(fonts.fonts ?? [])].sort()).toEqual(fontFilesOnDisk());
  });

  it('lists no runtime-loaded face (a new embedded font would cost a native build)', () => {
    expect(RUNTIME_FONT_FILES).toEqual([]);
    const listed = (fonts.fonts ?? []).map((file) => file.replace(`./${FONTS_DIR}/`, ''));
    expect(listed.filter((file) => RUNTIME_FONT_FILES.includes(file))).toEqual([]);
  });

  it('lists each font once and only by its shared fonts list (same files on iOS and Android)', () => {
    expect(new Set(fonts.fonts).size).toBe(fonts.fonts?.length);
    expect(Object.keys(fonts)).toEqual(['fonts']);
  });
});

// Fourteen has no site yet, so it claims no universal links or App Links; its passkey domain
// (webcredentials) is owed with its Clerk application's domain (TEMPLATE.md). It has no push yet,
// so no background mode.
describe('app.json links and background modes', () => {
  it('claims no associated domain', () => {
    expect(expo.ios).not.toHaveProperty('associatedDomains');
  });

  it('verifies no Android app link', () => {
    expect(expo.android).not.toHaveProperty('intentFilters');
  });

  // The watch app has its own, in its own Info.plist (watch-targets.test.ts).
  it('declares no background mode on the phone', () => {
    expect(expo.ios.infoPlist).not.toHaveProperty('UIBackgroundModes');
  });
});

type ManifestFilter = {
  $?: Record<string, string>;
  data?: { $: Record<string, string> }[];
};

type Introspected = {
  owner?: string;
  runtimeVersion?: unknown;
  updates?: { url?: string };
  ios: { privacyManifests?: unknown };
  _internal: {
    modResults: {
      ios: {
        infoPlist: Record<string, unknown>;
        entitlements: Record<string, unknown>;
        expoPlist: Record<string, unknown>;
      };
      android: {
        manifest: {
          manifest: {
            'uses-permission': { $: Record<string, string> }[];
            application: {
              $: Record<string, string>;
              activity: { 'intent-filter': ManifestFilter[] }[];
            }[];
          };
        };
        gradleProperties: { type: string; key?: string; value?: string }[];
      };
    };
  };
};

// `expo config --type introspect` evaluates every plugin's mods without writing ios/ or
// android/: these are the values prebuild would write into the native project.
// With a server address to claim invite links on and no Firebase file (app.config.js).
const INVITE_HOST = 'fourteen.example';

function introspect(): Introspected {
  const cli = requireFromRoot.resolve('expo/bin/cli');
  const env = {
    ...process.env,
    GOOGLE_SERVICES_JSON: undefined,
    IOS_ASSOCIATED_DOMAINS: undefined,
    EXPO_PUBLIC_SERVER_URL: `https://${INVITE_HOST}`,
  };
  const json = execFileSync(process.execPath, [cli, 'config', '--type', 'introspect', '--json'], {
    env,
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  return JSON.parse(json) as Introspected;
}

const EAS_UPDATES_URL = `https://u.expo.dev/${APP_IDENTITY.eas.projectId}`;

describe('the evaluated native config (expo config --type introspect)', () => {
  const evaluated = introspect();
  const { ios, android } = evaluated._internal.modResults;

  // Prebuild's withPrivacyInfo writes PrivacyInfo.xcprivacy from the evaluated config's
  // ios.privacyManifests, so no plugin may drop or change it.
  it('keeps the privacy manifest exactly as app.json declares it', () => {
    expect(evaluated.ios.privacyManifests).toEqual(privacy);
  });

  it('resolves the EAS owner, the update URL and the fingerprint runtime policy', () => {
    expect(evaluated.owner).toBe(APP_IDENTITY.eas.owner);
    expect(evaluated.updates?.url).toBe(EAS_UPDATES_URL);
    expect(evaluated.runtimeVersion).toEqual({ policy: 'fingerprint' });
  });

  // What expo-updates bakes into the binary: without EXUpdatesURL a build never asks for an
  // update, and every later publish reaches nobody.
  it('Expo.plist turns updates on against the EAS update URL, runtime from the fingerprint', () => {
    expect(ios.expoPlist).toMatchObject({
      EXUpdatesEnabled: true,
      EXUpdatesURL: EAS_UPDATES_URL,
      EXUpdatesRuntimeVersion: 'file:fingerprint',
    });
  });

  it('the Android application sets allowBackup false', () => {
    expect(android.manifest.manifest.application[0].$['android:allowBackup']).toBe('false');
  });

  // What the prebuilt app/build.gradle reads for the release build.
  it('gradle.properties turns R8 and resource shrinking on for release builds', () => {
    const value = (key: string) =>
      android.gradleProperties.find((entry) => entry.type === 'property' && entry.key === key)
        ?.value;
    expect(value('android.enableMinifyInReleaseBuilds')).toBe('true');
    expect(value('android.enableShrinkResourcesInReleaseBuilds')).toBe('true');
  });

  it('Info.plist ends with no background mode', () => {
    expect(ios.infoPlist).not.toHaveProperty('UIBackgroundModes');
  });

  // Apple wants all four on an iPad app that shares the screen (ITMS-90474). The iPhone stays upright.
  it('turns every way on an iPad, stays upright on an iPhone, and shares the iPad’s screen', () => {
    const ways = (names: string[]) => names.map((name) => `UIInterfaceOrientation${name}`).sort();
    expect(
      [...(ios.infoPlist['UISupportedInterfaceOrientations~ipad'] as string[])].sort(),
    ).toEqual(ways(['Portrait', 'PortraitUpsideDown', 'LandscapeLeft', 'LandscapeRight']));
    expect(ios.infoPlist.UISupportedInterfaceOrientations).toEqual(
      ways(['Portrait', 'PortraitUpsideDown']),
    );
    expect(ios.infoPlist.UIRequiresFullScreen).not.toBe(true);
  });

  // HealthKit (read, no background delivery), expo-notifications' push environment, and PRD-003's
  // two: the App Group the app shares with its widget (US-308) and the Declared Age Range the
  // store's age signal needs (US-309). A server address alone adds no associated domain
  // (ios-associated-domains.test.ts).
  it('the entitlements are exactly HealthKit, the push environment, the App Group and Age Range', () => {
    expect(ios.entitlements).toEqual({
      'aps-environment': 'development',
      'com.apple.developer.healthkit': true,
      'com.apple.security.application-groups': [`group.${APP_IDENTITY.bundleId}`],
      'com.apple.developer.declared-age-range': true,
    });
  });

  // Health Connect's privacy link opens Your health data, never the first screen: the rationale
  // and the Android 14 alias reach the plugin's own activity (plugins/with-health-privacy.js).
  it('Health Connect’s rationale and usage alias open the Health privacy activity only', () => {
    const application = android.manifest.manifest.application[0] as unknown as {
      activity: {
        $: Record<string, string>;
        'intent-filter'?: { action?: { $: Record<string, string> }[] }[];
      }[];
      'activity-alias'?: { $: Record<string, string> }[];
    };
    const takes = application.activity
      .filter((activity) =>
        (activity['intent-filter'] ?? []).some((filter) =>
          (filter.action ?? []).some((action) => action.$['android:name'] === RATIONALE_ACTION),
        ),
      )
      .map((activity) => activity.$['android:name']);
    expect(takes).toEqual(['.HealthPrivacyActivity']);
    const aliases = (application['activity-alias'] ?? []).map((alias) => alias.$);
    expect(aliases.map((alias) => alias['android:name'])).toEqual(['ViewPermissionUsageActivity']);
    expect(aliases[0]?.['android:targetActivity']).toBe('.HealthPrivacyActivity');
  });

  // One auto-verified filter: the invite page's path on the server's host, which the server's
  // assetlinks.json proves (server/src/routes/app-links.ts). No other https link opens the app.
  it('the Android manifest auto-verifies exactly https://<server>/j/ for invite links', () => {
    const filters = android.manifest.manifest.application[0].activity[0]['intent-filter'];
    const verified = filters.filter((filter) => filter.$?.['android:autoVerify'] === 'true');
    expect(verified).toHaveLength(1);
    expect(verified[0]?.data?.map((data) => data.$)).toEqual([
      { 'android:scheme': 'https', 'android:host': INVITE_HOST, 'android:pathPrefix': '/j/' },
    ]);
  });

  it.each(REQUIRED_KEYS)('Info.plist keeps the app.json string for %s', (key) => {
    expect(ios.infoPlist[key]).toBe(infoPlist[key]);
  });

  it('no usage string is left at a plugin default ("Allow $(PRODUCT_NAME) …")', () => {
    const defaults = Object.entries(ios.infoPlist).filter(
      ([key, value]) =>
        key.endsWith('UsageDescription') && String(value).includes('$(PRODUCT_NAME)'),
    );
    expect(defaults).toEqual([]);
  });

  it('Info.plist UIAppFonts registers every bundled TTF (expo-font)', () => {
    const files = fontFilesOnDisk().map((file) => path.posix.basename(file));
    expect([...(ios.infoPlist.UIAppFonts as string[])].sort()).toEqual(files.sort());
  });

  it('Info.plist App Transport Security is exactly NSAllowsLocalNetworking', () => {
    expect(ios.infoPlist.NSAppTransportSecurity).toEqual({ NSAllowsLocalNetworking: true });
  });

  it('the Android manifest keeps the declared permissions and removes every blocked one', () => {
    const entries = android.manifest.manifest['uses-permission'].map((entry) => entry.$);
    const isRemoved = (entry: Record<string, string>) => entry['tools:node'] === 'remove';
    const removed = entries.filter(isRemoved).map((entry) => entry['android:name']);
    const kept = entries.filter((entry) => !isRemoved(entry)).map((entry) => entry['android:name']);
    expect(removed).toEqual(ANDROID_BLOCKED);
    expect([...kept].sort()).toEqual([...ANDROID_PERMISSIONS].sort());
  });

  // The template allowed it for a self-hosted server on a home network; Fourteen's one server is
  // https (src/lib/env.ts), so a release build sends nothing in clear.
  it('the Android application does not allow cleartext traffic', () => {
    expect(android.manifest.manifest.application[0].$).not.toHaveProperty(
      'android:usesCleartextTraffic',
    );
  });
});
