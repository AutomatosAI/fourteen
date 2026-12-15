// What a build takes from its EAS environment (build-environment.js, through app.config.js): the
// Firebase file for Android push and the invite links' claim on the server's host, each only when
// the environment has it, so a build without them still builds.

import { describe, expect, it } from 'vitest';

import {
  INVITE_PATH_PREFIX,
  appLinkFilter,
  associatedDomainsOn,
  googleServicesPath,
  inviteLinkHost,
  withBuildEnvironment,
} from '../build-environment';
import appJson from '../../app.json';

const SERVER = { EXPO_PUBLIC_SERVER_URL: 'https://fourteen.example' };
const FILE = { GOOGLE_SERVICES_JSON: '/build/secrets/google-services.json' };

describe('the host invite links are claimed on', () => {
  it('is the server address’s host', () => {
    expect(inviteLinkHost(SERVER)).toBe('fourteen.example');
    expect(inviteLinkHost({ EXPO_PUBLIC_SERVER_URL: ' https://API.Fourteen.example/ ' })).toBe(
      'api.fourteen.example',
    );
  });

  it.each([
    ['no address', {}],
    ['a blank one', { EXPO_PUBLIC_SERVER_URL: '  ' }],
    ['http (a development build)', { EXPO_PUBLIC_SERVER_URL: 'http://192.168.1.4:8080' }],
    [
      'a port: App Links verify the default port only',
      { EXPO_PUBLIC_SERVER_URL: 'https://a.example:8443' },
    ],
    ['a user name', { EXPO_PUBLIC_SERVER_URL: 'https://me@a.example' }],
    ['a single-label host', { EXPO_PUBLIC_SERVER_URL: 'https://localhost' }],
    ['an address', { EXPO_PUBLIC_SERVER_URL: 'https://10.0.0.2' }],
    ['not an address', { EXPO_PUBLIC_SERVER_URL: 'fourteen' }],
  ])('is none for %s', (_what, environment) => {
    expect(inviteLinkHost(environment)).toBeNull();
  });
});

describe('the Firebase file', () => {
  it('is the EAS file variable’s path, or none', () => {
    expect(googleServicesPath(FILE)).toBe(FILE.GOOGLE_SERVICES_JSON);
    expect(googleServicesPath({})).toBeNull();
    expect(googleServicesPath({ GOOGLE_SERVICES_JSON: '' })).toBeNull();
  });
});

describe('withBuildEnvironment', () => {
  const config = appJson.expo;

  it('adds nothing for a build with neither: it builds, with no push and no verified links', () => {
    const out = withBuildEnvironment(config, {});
    expect(out.android).not.toHaveProperty('googleServicesFile');
    expect(out.android).not.toHaveProperty('intentFilters');
    expect(out.ios).toBe(config.ios);
  });

  it('adds the Firebase file on Android only', () => {
    const out = withBuildEnvironment(config, FILE);
    expect(out.android.googleServicesFile).toBe(FILE.GOOGLE_SERVICES_JSON);
    expect(out.ios).not.toHaveProperty('googleServicesFile');
  });

  it('claims https://<host>/j/ on Android from the server address alone', () => {
    const out = withBuildEnvironment(config, SERVER);
    expect(out.android.intentFilters).toEqual([appLinkFilter('fourteen.example')]);
    expect(out.android.intentFilters[0]).toMatchObject({
      autoVerify: true,
      data: [{ scheme: 'https', host: 'fourteen.example', pathPrefix: INVITE_PATH_PREFIX }],
    });
    expect(out.ios).toBe(config.ios);
  });

  // The entitlement needs the Associated Domains capability on the App ID: the owner turns it on
  // after ticking that (ios-associated-domains.test.ts reads the resolved config).
  it('claims it on iOS only with IOS_ASSOCIATED_DOMAINS=true', () => {
    expect(associatedDomainsOn({ IOS_ASSOCIATED_DOMAINS: ' TRUE ' })).toBe(true);
    ['', '1', 'yes', 'false'].forEach((value) =>
      expect(associatedDomainsOn({ IOS_ASSOCIATED_DOMAINS: value }), value).toBe(false),
    );
    const out = withBuildEnvironment(config, { ...SERVER, IOS_ASSOCIATED_DOMAINS: 'true' });
    expect(out.ios.associatedDomains).toEqual(['applinks:fourteen.example']);
  });

  it('keeps everything else app.json says, and changes no input', () => {
    const before = JSON.stringify(config);
    const out = withBuildEnvironment(config, { ...SERVER, ...FILE });
    expect(JSON.stringify(config)).toBe(before);
    expect(out.android.package).toBe(config.android.package);
    expect(out.android.permissions).toEqual(config.android.permissions);
    expect(out.ios.infoPlist).toEqual(config.ios.infoPlist);
    expect(out.plugins).toEqual(config.plugins);
  });

  it('the path matches the server’s invite page (GET /j/:code)', () => {
    expect(INVITE_PATH_PREFIX).toBe('/j/');
  });
});
