// Links from outside (rule 5.2): only the app's root opens, as home; every other link opens Lost and
// is never handed to the router as it came. The scheme and bundle id are read from the audits'
// identity settings, so a rename moves them in one place.

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { PRIVACY_PATH } from '../../../plugins/with-health-privacy';
import { APP_IDENTITY } from '../../release/__tests__/settings/identity';
import {
  APP_SCHEMES,
  LINK_MAX_LENGTH,
  OUTSIDE_LINK_LOST,
  PINT_SHEET_PATH,
  appPathForOutsideLink,
  isRootLink,
} from '../outside-links';
import { routes } from '../routes';
import { opensPintSheet } from '../../pint/link';
import { PINT_LINK, WEEK_LINK } from '../../widgets/names';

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

// Your health data has a row of its own (below): every other screen is Lost from outside.
const SCREENS = [...new Set(Object.values(routes))].filter(
  (route) => route !== '/+not-found' && route !== routes.healthPrivacy,
);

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

describe('an invite, the second row of the table (US-104)', () => {
  const HOST = 'fourteen.example.test';
  const invite = (link: string) => appPathForOutsideLink(link, false, HOST);

  it.each([
    `${SCHEME}://join/K7M2QX`,
    `${SCHEME}://join/k7m2qx`,
    `${SCHEME}:///join/K7M2QX/`,
    `${BUNDLE_ID}://join/K7M2QX`,
    `${SCHEME}://join/K7M2QX?from=message`,
    `${SCHEME.toUpperCase()}://join/K7M2QX`,
    '/join/K7M2QX',
    `https://${HOST}:443/j/K7M2QX`,
    `https://${HOST}/j/K7M2QX`,
    `https://${HOST.toUpperCase()}/j/k7m2qx`,
    `  https://${HOST}/j/K7M2QX/  `,
  ])('%s keeps the code, in capitals', (link) => {
    expect(invite(link)).toBe(`${routes.inviteLink}/K7M2QX`);
  });

  it.each([
    ['a code with a letter no code has', `${SCHEME}://join/K7M2Q0`],
    ['a short code', `${SCHEME}://join/K7M`],
    ['a long code', `${SCHEME}://join/K7M2QXA`],
    ['an encoded code', `${SCHEME}://join/%4B7M2QX`],
    ['a web invite with a bad code', `https://${HOST}/j/hello`],
  ])('%s opens "That link goes nowhere"', (_what, link) => {
    expect(invite(link)).toBe(routes.linkNowhere);
  });

  it.each([
    ['another site', 'https://elsewhere.example/j/K7M2QX'],
    ['plain http to the server', `http://${HOST}/j/K7M2QX`],
    ['another scheme', 'foo:join/K7M2QX'],
    ['another scheme, with slashes', 'foo://join/K7M2QX'],
    ['the development client scheme', `exp+${SCHEME}://join/K7M2QX`],
    ['the server on another port', `https://${HOST}:8443/j/K7M2QX`],
    ['a deeper path', `${SCHEME}://join/K7M2QX/more`],
    ['the server with no server in the build', `https://${HOST}/j/K7M2QX`],
  ])('%s is no invite: Lost', (what, link) => {
    const host = what.startsWith('the server with no server') ? '' : HOST;
    expect(appPathForOutsideLink(link, false, host)).toBe(OUTSIDE_LINK_LOST);
  });
});

describe('Your health data, the third row (Health Connect’s privacy link)', () => {
  it.each([
    `${SCHEME}://health-privacy`,
    `${SCHEME}://health-privacy/`,
    `${SCHEME}:///health-privacy`,
    `${BUNDLE_ID}://health-privacy`,
    `${SCHEME}://HEALTH-PRIVACY`,
  ])('%s opens its screen', (link) => {
    expect(open(link)).toBe(routes.healthPrivacy);
  });

  it.each([
    ['a bare path', routes.healthPrivacy],
    ['a web address', 'https://example.com/health-privacy'],
    ['more after it', `${SCHEME}://health-privacy/more`],
    ['another scheme', 'other://health-privacy'],
  ])('%s opens Lost', (_what, link) => {
    expect(open(link)).toBe(OUTSIDE_LINK_LOST);
  });

  it('is the link the Health Connect plugin’s activity sends', () => {
    expect(open(`${SCHEME}://${PRIVACY_PATH}`)).toBe(routes.healthPrivacy);
  });
});

describe('the pint sheet, the fourth row of the table (the Pint button widget, US-308)', () => {
  it.each([
    `${SCHEME}://pint`,
    `${SCHEME}://pint/`,
    `${SCHEME}:///pint`,
    `${SCHEME.toUpperCase()}://PINT`,
    `${BUNDLE_ID}://pint`,
    `${SCHEME}://pint?from=anywhere`,
  ])('opens Today with the sheet for %j, and nothing the link carried', (link) => {
    expect(open(link)).toBe(PINT_SHEET_PATH);
  });

  it('is Today with ?sheet=pint, which the pint bar reads', () => {
    expect(PINT_SHEET_PATH).toBe(`${routes.today}?sheet=pint`);
    expect(opensPintSheet({ sheet: 'pint' })).toBe(true);
    expect(opensPintSheet({ sheet: 'other' })).toBe(false);
    expect(opensPintSheet({})).toBe(false);
  });

  it('only in the app’s own schemes: never a bare path, never https, never more after it', () => {
    for (const link of [
      '/pint',
      'https://example.com/pint',
      `${SCHEME}://pint/more`,
      'other://pint',
    ]) {
      expect(open(link), link).toBe(OUTSIDE_LINK_LOST);
    }
  });

  it('is what the widgets open: the pint link, and the root for Your week', () => {
    expect(open(PINT_LINK)).toBe(PINT_SHEET_PATH);
    expect(open(WEEK_LINK)).toBe(routes.home);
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

describe("the app's own schemes", () => {
  it("are app.json's scheme and the bundle id iOS registers, and nothing else", () => {
    const app = JSON.parse(readFileSync(path.join(ROOT, 'app.json'), 'utf8')) as {
      expo: { scheme: string; ios: { bundleIdentifier: string } };
    };
    expect([...APP_SCHEMES]).toEqual([
      app.expo.scheme,
      app.expo.ios.bundleIdentifier.toLowerCase(),
    ]);
    expect([...APP_SCHEMES]).toEqual([SCHEME, BUNDLE_ID.toLowerCase()]);
  });
});
