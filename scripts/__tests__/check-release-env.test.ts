import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { ENV_NAMES, isServerAddress as appIsServerAddress } from '../../src/lib/env';
import { checkReleaseEnv, isServerAddress } from '../check-release-env';

const COMPLETE = {
  EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_live_abc',
  EXPO_PUBLIC_SERVER_URL: 'https://api.example.test',
};

describe('checkReleaseEnv', () => {
  it('passes a complete production env with no warnings', () => {
    expect(checkReleaseEnv(COMPLETE, 'production')).toEqual({ errors: [], warnings: [] });
  });

  it('fails production when the server address is missing or blank', () => {
    for (const value of [undefined, '  ']) {
      const { errors } = checkReleaseEnv(
        { ...COMPLETE, EXPO_PUBLIC_SERVER_URL: value },
        'production',
      );
      expect(errors).toEqual([expect.stringContaining('EXPO_PUBLIC_SERVER_URL')]);
    }
  });

  it('fails production when the Clerk key is missing', () => {
    const { errors } = checkReleaseEnv(
      { ...COMPLETE, EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: '' },
      'production',
    );
    expect(errors).toEqual([expect.stringContaining('EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY')]);
  });

  it('fails production on a Clerk test key', () => {
    const { errors } = checkReleaseEnv(
      { ...COMPLETE, EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_abc' },
      'production',
    );
    expect(errors).toEqual([expect.stringContaining('pk_live_')]);
  });

  it('only warns for preview, and accepts a test key there', () => {
    const result = checkReleaseEnv({ EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'pk_test_abc' }, 'preview');
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([expect.stringContaining('EXPO_PUBLIC_SERVER_URL')]);
    expect(result.warnings.join('\n')).not.toContain('pk_live_');
  });

  it('only warns for testflight, even with nothing set: one warning per must-have', () => {
    const result = checkReleaseEnv({}, 'testflight');
    expect(result.errors).toEqual([]);
    expect(result.warnings).toHaveLength(2);
  });

  // a secret in an EXPO_PUBLIC_ value fails these too: check-release-env-secrets.test.ts
  it('skips development and local builds, but for a secret', () => {
    expect(checkReleaseEnv({}, 'development')).toEqual({ errors: [], warnings: [] });
    expect(checkReleaseEnv({}, '')).toEqual({ errors: [], warnings: [] });
  });

  it('asks for no Sentry, Studio or Automatos value: the template had them, Fourteen has not', () => {
    const { warnings } = checkReleaseEnv({}, 'preview');
    expect(warnings.join('\n')).not.toMatch(/SENTRY|WEB_URL|API_URL|Studio|Automatos/);
    expect(warnings.join('\n')).not.toMatch(/create an account|sign up/i);
  });
});

describe('docs/release/eas-env.json', () => {
  const list = JSON.parse(
    readFileSync(path.resolve(__dirname, '../../docs/release/eas-env.json'), 'utf8'),
  ) as { environments: Record<string, string[]> };
  const names = [...Object.values(ENV_NAMES)].sort();

  it('names the preview and the production environment', () => {
    expect(Object.keys(list.environments).sort()).toEqual(['preview', 'production']);
  });

  it.each(['preview', 'production'])(
    '%s lists exactly the names src/lib/env.ts reads',
    (environment) => {
      expect([...(list.environments[environment] ?? [])].sort()).toEqual(names);
    },
  );

  it('the build hook checks every one of them in a store build', () => {
    const { errors } = checkReleaseEnv({}, 'production');
    for (const name of names) expect(errors.join('\n')).toContain(name);
  });
});

/** Addresses the build hook and the app must judge alike (src/lib/env.ts isServerAddress). */
const ADDRESS_CASES = [
  'https://api.example.test',
  'https://api.example.test/',
  'https://api.example.test:8443',
  'HTTPS://API.EXAMPLE.TEST',
  'https:api.example.test',
  'https://api.exam\tple.test',
  'https://%61pi.example.test',
  'https://api.example.test:443',
  'https://api.example.test/.',
  'http://api.example.test',
  'http://192.168.1.20:8000',
  'https://user:secret@api.example.test',
  'https://user@api.example.test',
  'https://api.example.test/api',
  'https://api.example.test/?next=x',
  'https://api.example.test/#x',
  'https://api.example.test\\@elsewhere.test',
  'javascript:alert(1)',
  'https://',
  'not a url',
  'https://bücher.example',
  'https://１２７.０.０.１',
  'https://0x7f.0.0.1',
  'https://2130706433',
  'https://[::1]:8443',
  'https://api.example.test.',
];

describe('a server address the app would refuse at launch', () => {
  const RELEASE = false;
  const BAD = 'https://alice:secret@api.example.test/api';

  it.each(ADDRESS_CASES)('the build hook and the app judge %s alike', (value) => {
    expect(isServerAddress(value)).toBe(appIsServerAddress(value, RELEASE));
  });

  it('accepts the bare https address and refuses the rest of the cases', () => {
    const accepted = ADDRESS_CASES.filter((value) => isServerAddress(value));
    expect(accepted).toEqual([
      'https://api.example.test',
      'https://api.example.test/',
      'https://api.example.test:8443',
      'https://[::1]:8443',
    ]);
  });

  it.each(['production', 'preview', 'testflight'])(
    'fails a %s build, naming the variable and never the value',
    (profile) => {
      const { errors } = checkReleaseEnv({ ...COMPLETE, EXPO_PUBLIC_SERVER_URL: BAD }, profile);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('EXPO_PUBLIC_SERVER_URL');
      expect(errors[0]).not.toContain('secret');
      expect(errors[0]).not.toContain('alice');
      expect(errors[0]).not.toContain('example.test');
    },
  );

  it('refuses plain http in a release build', () => {
    const env = { ...COMPLETE, EXPO_PUBLIC_SERVER_URL: 'http://api.example.test' };
    const { errors } = checkReleaseEnv(env, 'testflight');
    expect(errors.map((message) => message.split(' ')[0])).toEqual(['EXPO_PUBLIC_SERVER_URL']);
  });

  it('says nothing for a good address, an unset one, or a profile it does not check', () => {
    expect(checkReleaseEnv(COMPLETE, 'testflight').errors).toEqual([]);
    expect(checkReleaseEnv({ ...COMPLETE, EXPO_PUBLIC_SERVER_URL: '' }, 'preview').errors).toEqual(
      [],
    );
    expect(checkReleaseEnv({ ...COMPLETE, EXPO_PUBLIC_SERVER_URL: BAD }, 'development')).toEqual({
      errors: [],
      warnings: [],
    });
  });
});
