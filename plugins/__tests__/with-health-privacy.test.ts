// Health Connect's privacy link opens Your health data (with-health-privacy.js): the rationale
// action and the usage alias move from the main activity to the app's own small activity, which
// opens fourteen://health-privacy.

import { describe, expect, it } from 'vitest';

import {
  ACTIVITY,
  PRIVACY_PATH,
  RATIONALE_ACTION,
  activitySource,
  moveRationale,
} from '../with-health-privacy';

type Filter = { action?: { $: Record<string, string> }[] };

/** The manifest as react-native-health-connect's plugin leaves it. */
function libraryManifest() {
  return {
    manifest: {
      $: {},
      application: [
        {
          $: { 'android:name': '.MainApplication' },
          activity: [
            {
              $: { 'android:name': '.MainActivity' },
              'intent-filter': [
                { action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }] },
                { action: [{ $: { 'android:name': RATIONALE_ACTION } }] },
              ],
            },
          ],
          'activity-alias': [
            {
              $: {
                'android:name': 'ViewPermissionUsageActivity',
                'android:targetActivity': '.MainActivity',
                'android:permission': 'android.permission.START_VIEW_PERMISSION_USAGE',
              },
            },
          ],
        },
      ],
    },
  };
}

const actionsOf = (filters: Filter[] = []) =>
  filters.flatMap((filter) => (filter.action ?? []).map((action) => action.$['android:name']));

describe('moveRationale', () => {
  const moved = moveRationale(libraryManifest());
  const application = moved.manifest.application[0];
  const [main, own] = application.activity;

  it('takes the rationale action off the main activity, and keeps its other filters', () => {
    expect(actionsOf(main['intent-filter'])).toEqual(['android.intent.action.MAIN']);
  });

  it('gives it to the app’s own activity, exported, out of recents', () => {
    expect(own.$).toMatchObject({
      'android:name': `.${ACTIVITY}`,
      'android:exported': 'true',
      'android:noHistory': 'true',
      'android:excludeFromRecents': 'true',
    });
    expect(actionsOf(own['intent-filter'])).toEqual([RATIONALE_ACTION]);
  });

  it('points the Android 14 usage alias at it, keeping its permission', () => {
    expect(application['activity-alias'][0].$).toEqual({
      'android:name': 'ViewPermissionUsageActivity',
      'android:targetActivity': `.${ACTIVITY}`,
      'android:permission': 'android.permission.START_VIEW_PERMISSION_USAGE',
    });
  });

  it('gives the same manifest when run twice, and never changes its input', () => {
    const input = libraryManifest();
    const before = JSON.stringify(input);
    expect(moveRationale(moveRationale(input))).toEqual(moveRationale(input));
    expect(JSON.stringify(input)).toBe(before);
  });
});

describe('activitySource', () => {
  const source = activitySource('com.automatos.fourteen', `fourteen://${PRIVACY_PATH}`);

  it('is the app’s package and opens the app at the health privacy link, then closes', () => {
    expect(source).toContain('package com.automatos.fourteen');
    expect(source).toContain(`class ${ACTIVITY} : Activity()`);
    expect(source).toContain('Uri.parse("fourteen://health-privacy")).setPackage(packageName)');
    expect(source).toContain('finish()');
  });
});
