// The iOS associated domain for invite links (applinks:<server host>) is opt-in. Every iOS tester
// and store build has a server address, the App ID has no Associated Domains capability yet, and
// builds run with EXPO_NO_CAPABILITY_SYNC=1, so an entitlement added by the server address alone
// would fail signing and change the iOS fingerprint with no new setting. It is added only when
// IOS_ASSOCIATED_DOMAINS=true, which the owner sets after ticking the capability
// (docs/release/android.md, iPhone: universal links). The Android filter is not gated.
// Read through `expo config` (app.config.js applied), as EAS reads it.

import { execFileSync } from 'node:child_process';

import { describe, expect, it } from 'vitest';

import { withBuildEnvironment } from '../../../plugins/build-environment';
import { expo, PROJECT_ROOT, requireFromRoot } from './app-json';

const HOST = 'fourteen.example';
const SERVER = { EXPO_PUBLIC_SERVER_URL: `https://${HOST}` };

type Evaluated = {
  ios?: Record<string, unknown> & { entitlements?: Record<string, unknown> };
  android?: { intentFilters?: unknown[] };
};

/** `expo config` in the given build environment; `introspect` evaluates the plugins' mods too. */
function evaluated(extra: Record<string, string | undefined>, type: 'public' | 'introspect') {
  const cli = requireFromRoot.resolve('expo/bin/cli');
  const env = {
    ...process.env,
    GOOGLE_SERVICES_JSON: undefined,
    IOS_ASSOCIATED_DOMAINS: undefined,
    ...SERVER,
    ...extra,
  };
  const json = execFileSync(process.execPath, [cli, 'config', '--type', type, '--json'], {
    env,
    cwd: PROJECT_ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  return JSON.parse(json) as Evaluated;
}

describe('withBuildEnvironment: the iOS associated domain is opt-in', () => {
  it('leaves app.json’s ios exactly as it is with a server address and no setting', () => {
    expect(withBuildEnvironment(expo, SERVER).ios).toBe(expo.ios);
    expect(withBuildEnvironment(expo, { ...SERVER, IOS_ASSOCIATED_DOMAINS: '' }).ios).toBe(
      expo.ios,
    );
    expect(withBuildEnvironment(expo, { ...SERVER, IOS_ASSOCIATED_DOMAINS: 'yes' }).ios).toBe(
      expo.ios,
    );
  });

  it('adds applinks:<server host> only when IOS_ASSOCIATED_DOMAINS is true', () => {
    const out = withBuildEnvironment(expo, { ...SERVER, IOS_ASSOCIATED_DOMAINS: 'true' });
    expect(out.ios).toEqual({ ...expo.ios, associatedDomains: [`applinks:${HOST}`] });
  });

  it('adds nothing with the setting on but no plain https server host', () => {
    const noHost = { EXPO_PUBLIC_SERVER_URL: 'https://10.0.0.2', IOS_ASSOCIATED_DOMAINS: 'true' };
    expect(withBuildEnvironment(expo, noHost).ios).toBe(expo.ios);
  });

  it('keeps the Android filter on the server address alone', () => {
    expect(withBuildEnvironment(expo, SERVER).android.intentFilters).toHaveLength(1);
  });
});

// The resolved config, as eas-cli and the fingerprint read it. Each read starts Expo's CLI, which
// takes seconds on a busy machine: these tests get a longer limit than the 5 s default.
const CLI_LIMIT = { timeout: 60_000 };

describe('expo config: IOS_ASSOCIATED_DOMAINS absent, then present', CLI_LIMIT, () => {
  const absent = evaluated({}, 'public');
  const present = evaluated({ IOS_ASSOCIATED_DOMAINS: 'true' }, 'public');

  it('absent: the resolved ios is the same as with no server address at all (main’s)', () => {
    expect(absent.ios).toEqual(evaluated({ EXPO_PUBLIC_SERVER_URL: undefined }, 'public').ios);
    expect(absent.ios).not.toHaveProperty('associatedDomains');
    expect(absent.ios?.bundleIdentifier).toBe(expo.ios.bundleIdentifier);
    expect(absent.android?.intentFilters).toHaveLength(1);
  });

  it('present: the only change to ios is the associated domain', () => {
    expect(present.ios?.associatedDomains).toEqual([`applinks:${HOST}`]);
    const { associatedDomains: _added, ...rest } = present.ios ?? {};
    expect(rest).toEqual(absent.ios);
    expect(present.android).toEqual(absent.android);
  });

  it('present: the entitlements carry it (introspect)', () => {
    const entitlements = evaluated({ IOS_ASSOCIATED_DOMAINS: 'true' }, 'introspect').ios
      ?.entitlements;
    expect(entitlements?.['com.apple.developer.associated-domains']).toEqual([`applinks:${HOST}`]);
  });
});
