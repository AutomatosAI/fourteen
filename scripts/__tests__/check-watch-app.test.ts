// scripts/check-watch-app.mjs: what it says about the four Info.plists of a built app. Reading them
// (plutil) is macOS's, and runs in native-compile.yml.

import { describe, expect, it } from 'vitest';

import { BUNDLES, problems } from '../check-watch-app.mjs';

type Name = 'app' | 'widget' | 'watch' | 'face';
type Plists = Record<Name, Record<string, unknown>>;

const bundle = (name: Name, more: Record<string, unknown> = {}) => ({
  CFBundleIdentifier: BUNDLES[name].id,
  CFBundleShortVersionString: '1.0.0',
  CFBundleVersion: '4242',
  ...more,
});

const right: Plists = {
  app: bundle('app', { UIDeviceFamily: [1, 2] }),
  widget: bundle('widget'),
  watch: bundle('watch', {
    MinimumOSVersion: '10.0',
    NSHealthShareUsageDescription: 'Fourteen shows your heart rate.',
    NSHealthUpdateUsageDescription: 'Fourteen saves your workouts.',
    UIBackgroundModes: ['audio'],
    WKApplication: true,
    WKBackgroundModes: ['workout-processing'],
    WKCompanionAppBundleIdentifier: BUNDLES.app.id,
  }),
  face: bundle('face', { MinimumOSVersion: '10.0' }),
};
const withOne = (name: Name, more: Record<string, unknown>): Plists => ({
  ...right,
  [name]: { ...right[name], ...more },
});

describe('check-watch-app', () => {
  it('finds nothing wrong in an app that agrees with itself', () => {
    expect(problems(right, '4242')).toEqual([]);
    expect(problems(right)).toEqual([]);
  });

  it.each([
    ['watch', { CFBundleVersion: '1' }, 'watch: CFBundleVersion is "1", not "4242"'],
    ['face', { CFBundleShortVersionString: '1.0' }, 'face: CFBundleShortVersionString is "1.0"'],
    ['watch', { CFBundleIdentifier: 'com.example.watch' }, 'watch: CFBundleIdentifier'],
    ['watch', { WKCompanionAppBundleIdentifier: undefined }, 'WKCompanionAppBundleIdentifier'],
    ['watch', { UIBackgroundModes: undefined }, 'watch: UIBackgroundModes'],
    ['watch', { NSHealthUpdateUsageDescription: ' ' }, 'no NSHealthUpdateUsageDescription'],
    ['face', { MinimumOSVersion: '26.0' }, 'face: MinimumOSVersion'],
    ['app', { UIDeviceFamily: [1] }, 'app: UIDeviceFamily'],
  ] as const)('says what is wrong in the %s bundle: %j', (name, more, line) => {
    const found = problems(withOne(name, more), '4242');
    expect(found).toHaveLength(1);
    expect(found[0]).toContain(line);
  });

  it('says when no bundle carries the number the build was given', () => {
    expect(problems(right, '7')).toEqual(['app: CFBundleVersion is "4242", not "7"']);
  });
});
