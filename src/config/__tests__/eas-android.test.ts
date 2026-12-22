// The Android deliveries: eas.json's Android build and submit profiles and the four workflows that
// use them (.eas/workflows/android-apk.yml, play-internal.yml, play-closed.yml,
// play-production.yml). Each mirrors testflight.yml: a fingerprint, a lookup, then an update when
// a build with that fingerprint exists, or a build (and, for Play, a submit) when none does. The
// head check's behaviour is proved once, on testflight.yml, in eas-release.test.ts, which also
// pins each delivery's head check to that same text and its trigger to "by hand only".

import { describe, expect, it } from 'vitest';

import {
  checkConsentNames,
  checkReleaseEnv,
  TESTER_PROFILES,
} from '../../../scripts/check-release-env';
import easJson from '../../../eas.json';
import { BY_HAND_ONLY, readWorkflow } from './eas-workflow';

const ANDROID_HASH = '${{ needs.fingerprint.outputs.android_fingerprint_hash }}';
const FOUND = '${{ needs.get_android_build.outputs.build_id }}';
const NOT_FOUND = '${{ !needs.get_android_build.outputs.build_id }}';
const BUILT = '${{ needs.build_android.outputs.build_id }}';

type BuildProfile = {
  readonly extends?: string;
  readonly channel?: string;
  readonly environment?: string;
  readonly distribution?: string;
  readonly autoIncrement?: boolean;
  readonly android?: { readonly buildType?: string };
};

const BUILD = easJson.build as Record<string, BuildProfile>;
const SUBMIT = easJson.submit as Record<string, { android?: Record<string, unknown> }>;

/** A profile with what it extends folded in, as eas-cli reads it (the later one wins). */
function resolved(name: string): BuildProfile {
  const own = BUILD[name];
  if (!own) throw new Error(`eas.json has no build profile "${name}"`);
  if (!own.extends) return own;
  const base = resolved(own.extends);
  return { ...base, ...own, android: { ...base.android, ...own.android } };
}

const DELIVERIES = [
  { file: 'android-apk.yml', profile: 'android-apk', submit: null, platform: 'all' },
  {
    file: 'play-internal.yml',
    profile: 'play-internal',
    submit: 'submit_play_internal',
    platform: 'all',
  },
  {
    file: 'play-closed.yml',
    profile: 'play-closed',
    submit: 'submit_play_closed',
    platform: 'all',
  },
  {
    file: 'play-production.yml',
    profile: 'production',
    submit: 'submit_play_production',
    platform: 'android',
  },
] as const;

describe('eas.json: the Android profiles', () => {
  it('the testers get an APK by link: internal distribution, on the testers channel', () => {
    expect(resolved('android-apk')).toMatchObject({
      distribution: 'internal',
      channel: 'testflight',
      environment: 'preview',
      autoIncrement: true,
      android: { buildType: 'apk' },
    });
  });

  // Same version rules as iOS: the remote version source, and every store build counts up.
  it.each(['play-internal', 'play-closed', 'production'])(
    '%s is a store app bundle that counts its version code up',
    (name) => {
      const profile = resolved(name);
      expect(profile).not.toHaveProperty('distribution');
      expect(profile).toMatchObject({ autoIncrement: true, android: { buildType: 'app-bundle' } });
    },
  );

  it('keeps the app version source remote, as for iOS', () => {
    expect(easJson.cli.appVersionSource).toBe('remote');
  });

  // One update reaches every tester: TestFlight, the APK and the two Play testing tracks share the
  // channel and environment; production keeps its own.
  it("the testers' profiles share the testflight channel and the preview environment", () => {
    TESTER_PROFILES.forEach((name) =>
      expect(resolved(name), name).toMatchObject({ channel: 'testflight', environment: 'preview' }),
    );
    expect(resolved('production')).toMatchObject({
      channel: 'production',
      environment: 'production',
    });
  });

  // A person rolls each one out, once the built file has been scanned. Until the app has been
  // published once, Google takes nothing but drafts from EAS.
  it('submits to each Play track as a draft', () => {
    expect(SUBMIT['play-internal']?.android).toEqual({ track: 'internal', releaseStatus: 'draft' });
    expect(SUBMIT['play-closed']?.android).toEqual({ track: 'alpha', releaseStatus: 'draft' });
    expect(SUBMIT.production?.android).toEqual({ track: 'production', releaseStatus: 'draft' });
  });

  // The Google service account key lives on expo.dev; a path in eas.json would mean a key file
  // beside the code.
  it('names no service account key file', () => {
    expect(JSON.stringify(easJson)).not.toMatch(/serviceAccountKeyPath|\.json"/);
  });

  // The release check is a store requirement: every profile that builds for people is checked,
  // and every one that reaches people requires the pages and the AI companies.
  it.each(Object.keys(BUILD).filter((name) => name !== 'development' && name !== 'preview'))(
    'the release check holds the %s profile to the pages and the AI companies',
    (name) => {
      expect(checkReleaseEnv({}, name).errors.join('\n')).toContain('EXPO_PUBLIC_PRIVACY_URL');
      expect(checkConsentNames(name, []).errors).toHaveLength(1);
    },
  );
});

describe.each(DELIVERIES)('.eas/workflows/$file', ({ file, profile, submit, platform }) => {
  const workflow = readWorkflow(file);
  const { jobs } = workflow;
  const build = resolved(profile);

  it('starts only by hand and never cancels a running delivery', () => {
    expect(workflow.on).toEqual(BY_HAND_ONLY);
    expect(workflow.concurrency.cancel_in_progress).toBe(false);
  });

  it("fingerprints in the build profile's environment, so the hash matches the build", () => {
    expect(jobs.fingerprint).toMatchObject({ type: 'fingerprint', environment: build.environment });
  });

  it(`looks up a ${profile} Android build with that fingerprint, waiting for one in progress`, () => {
    expect(jobs.get_android_build).toMatchObject({
      type: 'get-build',
      needs: ['fingerprint'],
      params: {
        platform: 'android',
        profile,
        fingerprint_hash: ANDROID_HASH,
        wait_for_in_progress: true,
      },
    });
  });

  it(`found: publishes an update (${platform}) on the build's channel, in its environment`, () => {
    expect(jobs.publish_update).toMatchObject({
      type: 'update',
      needs: ['get_android_build'],
      if: FOUND,
      environment: build.environment,
      params: { channel: build.channel, platform, upload_sentry_sourcemaps: false },
    });
  });

  it(`not found: builds Android with the ${profile} profile`, () => {
    expect(jobs.build_android).toMatchObject({
      type: 'build',
      needs: ['get_android_build'],
      if: NOT_FOUND,
      params: { platform: 'android', profile },
    });
  });

  it(
    submit ? 'sends that build to its Play track' : 'submits nothing: testers install by link',
    () => {
      const expected = ['build_android', 'fingerprint', 'get_android_build', 'publish_update'];
      expect(Object.keys(jobs).sort()).toEqual(submit ? [...expected, submit].sort() : expected);
      if (!submit) return;
      expect(jobs[submit]).toMatchObject({
        needs: ['build_android'],
        type: 'submit',
        params: { build_id: BUILT, profile },
      });
      expect(SUBMIT[profile]?.android).toBeDefined();
    },
  );
});
