// The Apple Watch app and its face (PRD-009): what targets/watch and targets/watch-widgets tell
// Xcode. Ids, the lowest watchOS, the App Group they share, the entitlements and the background
// modes each cost a paid build, or a store refusal, when wrong. Where they land in the Xcode project
// is plugins/__tests__/with-watch-app.test.ts's.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { expo, pluginOptions, PROJECT_ROOT, requireFromRoot, type PluginEntry } from './app-json';
import { APP_IDENTITY } from '../../release/__tests__/settings/identity';
import { APP_NAME } from '../../brand/strings';

type Target = {
  type: string;
  name: string;
  displayName: string;
  bundleIdentifier: string;
  deploymentTarget: string;
  icon?: string;
  entitlements: Record<string, unknown>;
};

const TARGETS = path.join(PROJECT_ROOT, 'targets');
const load = (folder: string): Target =>
  (requireFromRoot(path.join(TARGETS, folder, 'expo-target.config.js')) as () => Target)();
const plist = (folder: string) => readFileSync(path.join(TARGETS, folder, 'Info.plist'), 'utf8');
/** The text after a key in an XML plist, up to the next key. */
const after = (xml: string, key: string) => xml.split(`<key>${key}</key>`)[1]?.split('<key>')[0];
const strings = (xml = '') =>
  [...xml.matchAll(/<string>([^<]*)<\/string>/g)].map(([, text]) => text);

const watch = load('watch');
const face = load('watch-widgets');
const WATCH_GROUP = `group.${APP_IDENTITY.bundleId}.watch`;
const GROUPS = 'com.apple.security.application-groups';

describe('the watch targets', () => {
  // The order is the library's: it takes the folders in this one, and its mods run last first. The
  // watch app must be made before its face, or the face goes inside the iPhone app instead.
  it('lists every folder under targets/, the watch app last', () => {
    const options = pluginOptions(expo.plugins as readonly PluginEntry[], '@bacons/apple-targets');
    expect(options).toEqual({ match: '{widget,watch-widgets,watch}' });
    const folders = readdirSync(TARGETS).filter((folder) =>
      existsSync(path.join(TARGETS, folder, 'expo-target.config.js')),
    );
    expect(folders.sort()).toEqual(['watch', 'watch-widgets', 'widget']);
  });

  it('are a watch app and a watch face, for watchOS 10 (it goes with iOS 17)', () => {
    expect([watch.type, face.type]).toEqual(['watch', 'watch-widget']);
    expect([watch.deploymentTarget, face.deploymentTarget]).toEqual(['10.0', '10.0']);
    expect([watch.displayName, face.displayName]).toEqual([APP_NAME, APP_NAME]);
  });

  it('take ids under the iPhone app’s, the face’s under the watch app’s', () => {
    expect(watch.bundleIdentifier).toBe(`${APP_IDENTITY.bundleId}.watchkitapp`);
    expect(face.bundleIdentifier).toBe(`${watch.bundleIdentifier}.widgets`);
  });

  it('ask for HealthKit in the app only, and share one App Group of their own', () => {
    expect(watch.entitlements).toEqual({
      'com.apple.developer.healthkit': true,
      [GROUPS]: [WATCH_GROUP],
    });
    expect(face.entitlements).toEqual({ [GROUPS]: [WATCH_GROUP] });
  });

  it('the watch app has an icon that is there', () => {
    expect(existsSync(path.join(TARGETS, 'watch', String(watch.icon)))).toBe(true);
  });
});

describe('the watch app’s Info.plist', () => {
  const xml = plist('watch');

  // Sound is UIBackgroundModes on a watch too: WKBackgroundModes has no value for it.
  it('runs in the background for a workout and its sound, and for nothing else', () => {
    expect(strings(after(xml, 'WKBackgroundModes'))).toEqual(['workout-processing']);
    expect(strings(after(xml, 'UIBackgroundModes'))).toEqual(['audio']);
    expect(plist('watch-widgets')).not.toContain('BackgroundModes');
  });

  it('says why it reads and why it writes Apple Health, the writing in the iPhone app’s words', () => {
    const [reads] = strings(after(xml, 'NSHealthShareUsageDescription'));
    const [writes] = strings(after(xml, 'NSHealthUpdateUsageDescription'));
    expect(reads).toContain(APP_NAME);
    expect(reads).toContain('heart rate');
    expect(writes).toBe(expo.ios.infoPlist.NSHealthUpdateUsageDescription);
  });

  // Nothing is generated beside them (with-watch-app), so a key left out is a key the bundle lacks.
  it.each(['widget', 'watch', 'watch-widgets'])(
    'targets/%s holds every key a bundle needs',
    (folder) => {
      const value = (key: string) => strings(after(plist(folder), key));
      expect(value('CFBundleDisplayName')).toEqual([APP_NAME]);
      expect(value('CFBundleIdentifier')).toEqual(['$(PRODUCT_BUNDLE_IDENTIFIER)']);
      expect(value('CFBundleExecutable')).toEqual(['$(EXECUTABLE_NAME)']);
      expect(value('CFBundleName')).toEqual(['$(PRODUCT_NAME)']);
      expect(value('CFBundlePackageType')).toEqual(['$(PRODUCT_BUNDLE_PACKAGE_TYPE)']);
      expect(value('CFBundleInfoDictionaryVersion')).toEqual(['6.0']);
      // app.json's version, which prebuild sets; the number is the cloud builder's to replace
      expect(value('CFBundleShortVersionString')).toEqual(['$(MARKETING_VERSION)']);
      expect(value('CFBundleVersion')).toEqual(['1']);
    },
  );

  // Xcode writes this into the watch app it generates a plist for: without it some iPads refuse to
  // install an app that holds a watch app.
  it('lets an iPad install the app it is inside', () => {
    expect(strings(after(xml, 'MinimumOSVersion~ipad'))).toEqual(['9.0']);
  });

  it('names the iPhone app it goes with', () => {
    expect(strings(after(xml, 'WKCompanionAppBundleIdentifier'))).toEqual([APP_IDENTITY.bundleId]);
  });
});

describe('the watch’s own words', () => {
  it('Core has the app’s name as src/brand has it', () => {
    const file = path.join(TARGETS, 'watch/Core/Sources/FourteenCore/AppName.swift');
    expect(readFileSync(file, 'utf8')).toContain(`static let text = "${APP_NAME}"`);
  });

  // `swift test` runs on Linux, where none of these exists: a fast answer here, before the CI job.
  it('Core reaches for no screen, sensor or link', () => {
    const core = path.join(TARGETS, 'watch/Core/Sources');
    const files = readdirSync(core, { recursive: true, encoding: 'utf8' }).filter((file) =>
      file.endsWith('.swift'),
    );
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(readFileSync(path.join(core, file), 'utf8'), file).not.toMatch(
        /^\s*import (SwiftUI|WatchKit|HealthKit|WatchConnectivity|WidgetKit|AVFoundation|UIKit)\b/m,
      );
    }
  });
});
