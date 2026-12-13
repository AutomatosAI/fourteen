// Links from outside the app (the app standard's rule 5.2): the one table every link the phone
// hands the app goes through before expo-router sees it (app/+native-intent.tsx).
//
// What the app claims: one scheme (app.json "scheme"), the bundle id, which iOS registers as a
// scheme too, and no web address (no universal links or App Links yet). What the app needs from a
// link: nothing yet. So the table has one row: the app's root opens home. The template's table also
// mapped Studio's web links and the pairing link, which went with those features.
//
// Every other link opens Lost (app/+not-found.tsx), never the link as it came: left to the router, a
// link from a web page, a message or another app could open any screen with any query.
//
// expo-router calls this on every ordinary launch too, with the app's own root address
// (Linking.createURL('/')), so the root must always open home. A query on the root is dropped.
// Only a development build lets a link the table cannot map go on as it came: its client opens the
// app by addresses of its own. Nothing is decoded, nothing longer than LINK_MAX_LENGTH is read, and
// nothing here throws: expo-router crashes the app when this does. Pure.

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

/** True for a link to the app's root and nothing else. */
export function isRootLink(link: string): boolean {
  return namedBy(link.trim()) === '';
}

/**
 * Where a link the phone hands the app opens (expo-router's redirectSystemPath): home for the
 * app's root, with any query dropped; Lost for everything else. No link is ever passed on as it
 * came, except in a development build. Never throws.
 */
export function appPathForOutsideLink(
  link: unknown,
  development: boolean = DEVELOPMENT_BUILD,
): string {
  // nothing was handed over: an ordinary launch
  if (typeof link !== 'string') return routes.home;
  if (link.length > LINK_MAX_LENGTH) return OUTSIDE_LINK_LOST;
  if (isRootLink(link)) return routes.home;
  return development ? link : OUTSIDE_LINK_LOST;
}
