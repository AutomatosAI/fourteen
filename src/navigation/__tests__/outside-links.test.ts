// Links from outside (rule 5.2): only the app's root opens, as home; every other link opens Lost and
// is never handed to the router as it came. The scheme and bundle id are read from the audits'
// identity settings, so a rename moves them in one place.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { APP_IDENTITY } from '../../release/__tests__/settings/identity';
import {
  LINK_MAX_LENGTH,
  OUTSIDE_LINK_LOST,
  appPathForOutsideLink,
  isRootLink,
} from '../outside-links';
import { routes } from '../routes';

const ROOT = path.resolve(__dirname, '..', '..', '..');
const SCHEME = APP_IDENTITY.scheme;
const BUNDLE_ID = APP_IDENTITY.bundleId;

/** In a release build. */
const open = (link: unknown) => appPathForOutsideLink(link, false);

const ROOT_LINKS = [
  `${SCHEME}://`,
  `${SCHEME}:///`,
  `${SCHEME}:////`,
  `${SCHEME.toUpperCase()}://`,
  `${BUNDLE_ID}://`,
  `  ${SCHEME}://  `,
  '/',
  '',
];

const SCREENS = [...new Set(Object.values(routes))].filter((route) => route !== '/+not-found');

describe("the app's root, the one row of the table", () => {
  it.each(ROOT_LINKS)('opens home for %j', (link) => {
    expect(isRootLink(link)).toBe(true);
    expect(open(link)).toBe(routes.home);
  });

  it('opens home on an ordinary launch, when nothing was handed over', () => {
    expect(open(undefined)).toBe(routes.home);
    expect(open(null)).toBe(routes.home);
  });

  it('drops a query or a fragment on the root: home, and nothing with it', () => {
    expect(open(`${SCHEME}://?from=elsewhere`)).toBe(routes.home);
    expect(open(`${SCHEME}:///?a=b#x`)).toBe(routes.home);
    expect(open('/?a=b')).toBe(routes.home);
  });
});

describe('every other link opens Lost', () => {
  it.each(SCREENS)('a link to %s, however it is written', (route) => {
    const name = route.slice(1);
    for (const link of [
      `${SCHEME}://${name}`,
      `${SCHEME}:///${name}`,
      `${BUNDLE_ID}://${name}`,
      route,
    ]) {
      expect(open(link), link).toBe(OUTSIDE_LINK_LOST);
    }
  });

  it.each([
    ['the development client address', `${SCHEME}://expo-development-client/?url=x`],
    ['the development client scheme', `exp+${SCHEME}://expo-development-client/?url=x`],
    ['a web address', 'https://example.com/today'],
    ['another scheme', 'javascript://today'],
    ['an encoded slash', `${SCHEME}://%2F`],
    ['a way up', `${SCHEME}://../me`],
    ['a backslash', `${SCHEME}://\\me`],
    ['a screen that does not exist', `${SCHEME}://nowhere`],
  ])('%s', (_what, link) => {
    expect(open(link)).toBe(OUTSIDE_LINK_LOST);
  });

  it('never reads a link longer than the cap, even one that starts as the root', () => {
    expect(open(`${SCHEME}://?${'a'.repeat(LINK_MAX_LENGTH)}`)).toBe(OUTSIDE_LINK_LOST);
  });

  it('in a release build never hands a link on as it came', () => {
    for (const link of [...SCREENS, 'x', '?', '#', '//', '%', '\u0000']) {
      expect([routes.home, OUTSIDE_LINK_LOST]).toContain(open(link));
    }
  });

  it('is not a screen: no route is declared for it and no file serves it', () => {
    expect(Object.values(routes) as string[]).not.toContain(OUTSIDE_LINK_LOST);
    expect(existsSync(path.join(ROOT, 'app', `${OUTSIDE_LINK_LOST.slice(1)}.tsx`))).toBe(false);
    expect(existsSync(path.join(ROOT, 'app', '+not-found.tsx'))).toBe(true);
  });
});

describe('a development build', () => {
  it("lets its client's own address through as it came, and still opens home for the root", () => {
    const client = `exp+${SCHEME}://expo-development-client/?url=x`;
    expect(appPathForOutsideLink(client, true)).toBe(client);
    expect(appPathForOutsideLink(`${SCHEME}://`, true)).toBe(routes.home);
  });

  it('is not what the tests or a release build run as', () => {
    expect(appPathForOutsideLink(`${SCHEME}://me`)).toBe(OUTSIDE_LINK_LOST);
  });
});

describe("the router's hook", () => {
  it('hands every link to the table and adds nothing', () => {
    const source = readFileSync(path.join(ROOT, 'app', '+native-intent.tsx'), 'utf8');
    expect(source).toMatch(/export const redirectSystemPath/);
    expect(source).toMatch(/=> *\n? *appPathForOutsideLink\(path\)/);
    expect(source).not.toMatch(/useRouter|Linking\.|router\.(?:push|replace|navigate)/);
  });
});
