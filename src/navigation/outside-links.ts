// Links from outside the app (the app standard's rule 5.2): the one table every link the phone
// hands the app goes through before expo-router sees it (app/+native-intent.tsx).
//
// What the app claims: one scheme (app.json "scheme"), the bundle id, which iOS registers as a
// scheme too, and the server's invite path, https://<the server's host>/j/..., as an Android App
// Link and an iOS universal link when the build has the server's address (app.config.js,
// plugins/build-environment.js; the server proves the claim with its association files). The
// table has four rows. The app's root opens home. Your health data, `fourteen://health-privacy`,
// opens its screen (Health Connect's privacy link, plugins/with-health-privacy.js). The pint
// sheet, `fourteen://pint` (the Pint button widget, src/widgets), opens Today with the sheet open;
// it carries nothing and sends nothing. An invite (US-104), `fourteen://join/{code}` (the
// app's own schemes only) or the server's own page for it, `https://<the server's host>/j/{code}`
// (docs/api.md; `:443` names the same host), opens
// /invite/{CODE}, which keeps the code for Join (pending-invite.ts); a code that cannot be one
// opens "That link goes nowhere". The phone hands the https link over only when the server's host
// is verified for this build's signing key; otherwise it opens the server's page, whose button
// carries the fourteen:// link. The template's table
// also mapped Studio's web links and the pairing link, which went with those features.
//
// Every other link opens Lost (app/+not-found.tsx), never the link as it came: left to the router, a
// link from a web page, a message or another app could open any screen with any query.
//
// expo-router calls this on every ordinary launch too, with the app's own root address
// (Linking.createURL('/')), so the root must always open home. A query on the root is dropped.
// Only a development build lets a link the table cannot map go on as it came: its client opens the
// app by addresses of its own. Nothing is decoded, nothing longer than LINK_MAX_LENGTH is read, and
// nothing here throws: expo-router crashes the app when this does. Pure.

import { isInviteCode, normaliseCode } from '../group/invite-code';
import { env } from '../lib/env';
import { routes } from './routes';

/** A link longer than this is not one anyone built: never read. */
export const LINK_MAX_LENGTH = 2048;

/** Where a link the table cannot map opens: no screen file serves it, so the router shows Lost. */
export const OUTSIDE_LINK_LOST = '/link-not-in-this-app';

/** A development build (Metro's __DEV__): its client opens the app by addresses of its own. */
const DEVELOPMENT_BUILD = typeof __DEV__ !== 'undefined' && __DEV__;

/** "<scheme>:" at the start of a link, whichever scheme it is. */
const SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const LEADING_SLASHES = /^\/+/;
const QUERY_OR_FRAGMENT = /[?#]/;

/**
 * What a link names once its scheme, the slashes after it, and its query and fragment are taken
 * away, as written: never decoded, so an encoded slash or dot stays what it is. Empty for the
 * app's root ("scheme://", "scheme:///", "/", "scheme://?any=query").
 */
function namedBy(link: string): string {
  const afterScheme = link.replace(SCHEME, '').replace(LEADING_SLASHES, '');
  const end = afterScheme.search(QUERY_OR_FRAGMENT);
  return end < 0 ? afterScheme : afterScheme.slice(0, end);
}

/** The server's host (docs/api.md: the invite link is its /j/{code}); empty with no server. */
function hostOf(address: string): string {
  try {
    return address === '' ? '' : new URL(address).host;
  } catch {
    return '';
  }
}

const SERVER_HOST = hostOf(env.serverUrl);
const HTTPS_SCHEME = /^https:\/\//i;
/**
 * The app's own schemes (app.json "scheme", and the bundle id iOS registers as one; held to app.json
 * by outside-links.test.ts). Only these, or no scheme at all, can carry an invite.
 */
export const APP_SCHEMES: readonly string[] = Object.freeze(['fourteen', 'com.automatos.fourteen']);
/** The scheme a link starts with, if it has one. */
const SCHEME_NAME = /^([a-z][a-z0-9+.-]*):/i;
/** https's own port, which names the same host as none. */
const DEFAULT_HTTPS_PORT = /:443$/;
/** What the app's own scheme names for an invite: join/{code}, with at most one slash after. */
const SCHEME_INVITE = /^join\/([^/]+)\/?$/i;
/**
 * What the app's own scheme names for Your health data: health-privacy, at most one slash after.
 * Health Connect's privacy link opens it (plugins/with-health-privacy.js writes the activity that
 * sends it).
 */
const SCHEME_HEALTH_PRIVACY = /^health-privacy\/?$/i;
/** What the app's own scheme names for the pint sheet (the Pint button widget): pint, one slash. */
const SCHEME_PINT = /^pint\/?$/i;
/** Today's query that opens the pint sheet (src/pint/PintBar.tsx reads it, then takes it away). */
export const PINT_SHEET_PARAM = 'sheet';
export const PINT_SHEET_VALUE = 'pint';
/** Where the Pint button widget's link opens: Today, with the pint sheet open on it. */
export const PINT_SHEET_PATH = `${routes.today}?${PINT_SHEET_PARAM}=${PINT_SHEET_VALUE}`;
/** What the server's invite page names: {host}/j/{code}. */
const WEB_INVITE = /^([^/]+)\/j\/([^/]+)\/?$/;

/** True for a link in one of the app's own schemes, or with none (a path in the app). */
function isOwnLink(link: string): boolean {
  const scheme = SCHEME_NAME.exec(link)?.[1]?.toLowerCase();
  return scheme === undefined || APP_SCHEMES.includes(scheme);
}

/** fourteen://health-privacy in one of the app's own schemes (never a bare path, never https). */
function isHealthPrivacyLink(link: string): boolean {
  return SCHEME_NAME.test(link) && isOwnLink(link) && SCHEME_HEALTH_PRIVACY.test(namedBy(link));
}

/** fourteen://pint in one of the app's own schemes (never a bare path, never https). */
function isPintLink(link: string): boolean {
  return SCHEME_NAME.test(link) && isOwnLink(link) && SCHEME_PINT.test(namedBy(link));
}

/** The code the server's invite page carries; null for any other https link. */
function webInviteIn(named: string, inviteHost: string): string | null {
  const web = WEB_INVITE.exec(named);
  if (!web || inviteHost === '') return null;
  const host = (web[1] ?? '').toLowerCase().replace(DEFAULT_HTTPS_PORT, '');
  return host === inviteHost ? (web[2] ?? '') : null;
}

/** The code an invite link carries, as written; null when the link is no invite. */
function inviteIn(link: string, inviteHost: string): string | null {
  const named = namedBy(link);
  if (HTTPS_SCHEME.test(link)) return webInviteIn(named, inviteHost);
  return isOwnLink(link) ? (SCHEME_INVITE.exec(named)?.[1] ?? null) : null;
}

/** Where an invite opens: its code, kept by /invite/{CODE}, or "That link goes nowhere". */
function inviteRoute(code: string): string {
  const normal = normaliseCode(code);
  return isInviteCode(normal) ? `${routes.inviteLink}/${normal}` : routes.linkNowhere;
}

/** True for a link to the app's root and nothing else. */
export function isRootLink(link: string): boolean {
  return namedBy(link.trim()) === '';
}

/**
 * Where a link the phone hands the app opens (expo-router's redirectSystemPath): home for the
 * app's root, with any query dropped; /invite/{CODE} for an invite; Lost for everything else. No
 * link is ever passed on as it came, except in a development build. `inviteHost` is the server's
 * host unless a test gives another. Never throws.
 */
export function appPathForOutsideLink(
  link: unknown,
  development: boolean = DEVELOPMENT_BUILD,
  inviteHost: string = SERVER_HOST,
): string {
  // nothing was handed over: an ordinary launch
  if (typeof link !== 'string') return routes.home;
  if (link.length > LINK_MAX_LENGTH) return OUTSIDE_LINK_LOST;
  const trimmed = link.trim();
  if (isRootLink(trimmed)) return routes.home;
  const invite = inviteIn(trimmed, inviteHost.toLowerCase());
  if (invite !== null) return inviteRoute(invite);
  if (isHealthPrivacyLink(trimmed)) return routes.healthPrivacy;
  if (isPintLink(trimmed)) return PINT_SHEET_PATH;
  return development ? link : OUTSIDE_LINK_LOST;
}
