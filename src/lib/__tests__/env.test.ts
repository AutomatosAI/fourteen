import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ENV_NAMES,
  PAGE_ADDRESS_FAULT,
  SERVER_ADDRESS_FAULT,
  env,
  isPageAddress,
  isServerAddress,
  parseEnv,
} from '../env';

const NO_PAGES = { privacyUrl: '', termsUrl: '' };

describe('parseEnv', () => {
  it('turns missing values into empty strings', () => {
    expect(parseEnv({})).toEqual({ clerkPublishableKey: '', serverUrl: '', ...NO_PAGES });
  });

  it('accepts empty values', () => {
    expect(parseEnv({ serverUrl: '', clerkPublishableKey: '' })).toEqual({
      clerkPublishableKey: '',
      serverUrl: '',
      ...NO_PAGES,
    });
  });

  it('keeps well-formed values, trimmed', () => {
    const parsed = parseEnv({
      clerkPublishableKey: ' pk_test_abc ',
      serverUrl: 'https://api.example.test ',
    });
    expect(parsed).toEqual({
      clerkPublishableKey: 'pk_test_abc',
      serverUrl: 'https://api.example.test',
      ...NO_PAGES,
    });
  });

  it('accepts an http address in a development build only (a server on the same network)', () => {
    const local = 'http://192.168.1.20:8000';
    expect(parseEnv({ serverUrl: local }, true).serverUrl).toBe(local);
    expect(() => parseEnv({ serverUrl: local }, false)).toThrow(ENV_NAMES.serverUrl);
    expect(() => parseEnv({ serverUrl: local })).toThrow(ENV_NAMES.serverUrl); // a test run is no dev build
  });

  it('rejects a malformed URL, naming the variable', () => {
    expect(() => parseEnv({ serverUrl: 'not a url' })).toThrow(ENV_NAMES.serverUrl);
  });

  it('rejects a non-http scheme', () => {
    expect(() => parseEnv({ serverUrl: 'javascript:alert(1)' })).toThrow(ENV_NAMES.serverUrl);
  });

  it('rejects a Clerk key that is not a publishable key, without echoing it', () => {
    let message = '';
    try {
      parseEnv({ clerkPublishableKey: 'sk_live_secret' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain(ENV_NAMES.clerkPublishableKey);
    expect(message).not.toContain('sk_live_secret');
  });

  it('names every malformed variable at once', () => {
    expect(() => parseEnv({ serverUrl: 'nope', clerkPublishableKey: 'nope' })).toThrow(
      /EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY.*EXPO_PUBLIC_SERVER_URL/,
    );
  });

  it('reads exactly four public values: the Clerk key, the server and the two pages', () => {
    expect(ENV_NAMES).toEqual({
      clerkPublishableKey: 'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY',
      serverUrl: 'EXPO_PUBLIC_SERVER_URL',
      privacyUrl: 'EXPO_PUBLIC_PRIVACY_URL',
      termsUrl: 'EXPO_PUBLIC_TERMS_URL',
    });
  });

  it('keeps the privacy policy and the Terms as given, trimmed', () => {
    const parsed = parseEnv({
      privacyUrl: ' https://fourteen.example.test/privacy ',
      termsUrl: 'https://fourteen.example.test/terms?v=1',
    });
    expect(parsed.privacyUrl).toBe('https://fourteen.example.test/privacy');
    expect(parsed.termsUrl).toBe('https://fourteen.example.test/terms?v=1');
  });

  it('refuses a page address that is not one, naming the variable and never the value', () => {
    const value = 'https://user:secret@fourteen.example.test/privacy';
    const refused = () => parseEnv({ privacyUrl: value });
    expect(refused).toThrow(`${ENV_NAMES.privacyUrl} ${PAGE_ADDRESS_FAULT}`);
    expect(refused).not.toThrow(/secret/);
    expect(() => parseEnv({ termsUrl: 'http://fourteen.example.test/terms' })).toThrow(
      ENV_NAMES.termsUrl,
    );
  });

  it('returns a frozen object', () => {
    expect(Object.isFrozen(parseEnv({}))).toBe(true);
  });
});

describe('env', () => {
  it('is parsed and frozen at import', () => {
    expect(Object.isFrozen(env)).toBe(true);
    expect(Object.keys(env).sort()).toEqual(Object.keys(ENV_NAMES).sort());
  });
});

describe('the pages a build links to', () => {
  it.each([
    'https://fourteen.example.test/privacy',
    'https://fourteen.example.test',
    'https://fourteen.example.test/legal/terms#section-2',
  ])('accepts %s', (value) => {
    expect(isPageAddress(value)).toBe(true);
  });

  it.each([
    ['plain http', 'http://fourteen.example.test/privacy'],
    ['a user name', 'https://user@fourteen.example.test/privacy'],
    ['a backslash', 'https://fourteen.example.test\\@elsewhere.test'],
    ['a space', 'https://fourteen.example.test/privacy policy'],
    ['another scheme', 'javascript:alert(1)'],
    ['no slashes', 'https:fourteen.example.test'],
    ['a non-ASCII host', 'https://b\u00fccher.example/privacy'],
    ['words', 'the privacy policy'],
  ])('refuses %s', (_what, value) => {
    expect(isPageAddress(value)).toBe(false);
  });
});

describe('the addresses a build is given', () => {
  const RELEASE = false;
  const DEVELOPMENT = true;

  it.each([
    'https://api.example.test',
    'https://api.example.test/',
    'https://api.example.test:8443',
    'https://fourteen.example.test',
    'https://[::1]:8443',
  ])('accepts %s', (value) => {
    expect(isServerAddress(value, RELEASE)).toBe(true);
    expect(isServerAddress(value, DEVELOPMENT)).toBe(true);
  });

  it.each([
    ['a user name and password', 'https://user:secret@api.example.test'],
    ['a user name alone', 'https://user@api.example.test'],
    ['a path', 'https://api.example.test/api'],
    ['a query', 'https://api.example.test/?next=https://elsewhere.test'],
    ['a fragment', 'https://api.example.test/#x'],
    ['a backslash', 'https://api.example.test\\@elsewhere.test'],
    ['another scheme', 'javascript:alert(1)'],
    ['a file', 'file:///etc/hosts'],
    ['no host', 'https://'],
    ['words', 'not a url'],
    ['no slashes after the scheme', 'https:api.example.test'],
    ['one slash after the scheme', 'https:/api.example.test'],
    ['capitals', 'HTTPS://API.EXAMPLE.TEST'],
    ['a tab in the host', 'https://api.exam\tple.test'],
    ['a control character before it', '\u0001https://api.example.test'],
    ['a host in percent signs', 'https://%61pi.example.test'],
    ['a short form of an IP address', 'https://127.1'],
    ['a non-ASCII host', 'https://b\u00fccher.example'],
    ['an IPv4 address in hex', 'https://0x7f.0.0.1'],
    ['the default port written out', 'https://api.example.test:443'],
    ['a dot path', 'https://api.example.test/.'],
    ['two slashes at the end', 'https://api.example.test//'],
  ])('refuses %s, in a release build and in a development one', (_what, value) => {
    expect(isServerAddress(value, RELEASE)).toBe(false);
    expect(isServerAddress(value, DEVELOPMENT)).toBe(false);
  });

  // A phone's URL is Expo's, with no Unicode: it keeps a host as it is written, so the parser's own
  // origin cannot be the only check there (parser differential, security review 16 Nov).
  describe('with a URL that keeps the host as written, as the one on a phone does', () => {
    class KeepsTheHost {
      readonly protocol: string;
      readonly hostname: string;
      readonly pathname: string;
      readonly origin: string;
      constructor(value: string) {
        const match = /^(https?:)\/\/(\[[^\]]*\]|[^/:]*)(:\d+)?(\/.*)?$/.exec(value);
        if (!match) throw new TypeError('Invalid URL');
        this.protocol = match[1] ?? '';
        this.hostname = match[2] ?? '';
        this.pathname = match[4] ?? '/';
        this.origin = `${this.protocol}//${this.hostname}${match[3] ?? ''}`;
      }
    }

    beforeEach(() => vi.stubGlobal('URL', KeepsTheHost));
    afterEach(() => vi.unstubAllGlobals());

    it.each([
      ['a full-width address', 'https://\uff11\uff12\uff17.\uff10.\uff10.\uff11'],
      ['a non-ASCII name', 'https://b\u00fccher.example'],
      ['capitals', 'https://API.example.test'],
      ['an IPv4 address in hex', 'https://0x7f.0.0.1'],
      ['an IPv4 address in fewer parts', 'https://127.1'],
    ])('refuses %s, which that URL would let through', (_what, value) => {
      expect(isServerAddress(value, RELEASE)).toBe(false);
    });

    it('still takes a plain name, a dotted quad in development and an IPv6 literal', () => {
      expect(isServerAddress('https://api.example.test', RELEASE)).toBe(true);
      expect(isServerAddress('http://192.168.1.20:8000', DEVELOPMENT)).toBe(true);
      expect(isServerAddress('https://[::1]:8443', RELEASE)).toBe(true);
    });
  });

  it('accepts plain http in a development build only', () => {
    expect(isServerAddress('http://192.168.1.20:8000', DEVELOPMENT)).toBe(true);
    expect(isServerAddress('http://192.168.1.20:8000', RELEASE)).toBe(false);
    expect(isServerAddress('http://localhost:8000', RELEASE)).toBe(false);
  });

  it('holds development http to this machine and a home network, never a public name', () => {
    for (const value of [
      'http://192.168.1.20:8000',
      'http://10.0.0.2:8000',
      'http://172.16.4.1',
      'http://fourteen.local:8000',
      'http://localhost:8000',
      'http://127.0.0.1:8000',
      'http://[::1]:8000',
    ]) {
      expect(isServerAddress(value, DEVELOPMENT), value).toBe(true);
    }
    for (const value of [
      'http://api.example.test',
      'http://52.95.110.1:8000',
      'http://100.64.1.1:8000',
      'http://169.254.169.254',
      'http://nas',
      'http://[2600::1]:8000',
    ]) {
      expect(isServerAddress(value, DEVELOPMENT), value).toBe(false);
    }
  });

  it('names the variable and the rule, never the value', () => {
    const value = 'https://user:secret@api.example.test';
    const refused = () => parseEnv({ serverUrl: value }, RELEASE);
    expect(refused).toThrow(`${ENV_NAMES.serverUrl} ${SERVER_ADDRESS_FAULT}`);
    expect(refused).not.toThrow(/secret/);
  });
});
