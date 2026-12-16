// Pages outside the app (the app standard's rule 7.1): the one table of links the app opens, each
// in the phone's own browser, never in the app (no web view). Today: the privacy policy and the
// Terms, from the build's values (src/lib/env.ts). A page the build has no address for is null,
// and every screen draws no link to it: a build without them shows no dead link. And the one
// address from the server the app opens, a store page (the offer card, PRD-003 US-306), checked
// here: https, on the phone's own store's host and nowhere else, with nothing but a path and a
// query. Pure: the opening itself is open-page.ts.

import { env, type Env } from '../lib/env';

export type OutsidePage = 'privacy' | 'terms';

export type OutsidePages = Readonly<Record<OutsidePage, string | null>>;

/** The table from build values: blank is null. */
export function outsidePagesFrom(values: Pick<Env, 'privacyUrl' | 'termsUrl'>): OutsidePages {
  return Object.freeze({
    privacy: values.privacyUrl === '' ? null : values.privacyUrl,
    terms: values.termsUrl === '' ? null : values.termsUrl,
  });
}

/** This build's pages. */
export const OUTSIDE_PAGES: OutsidePages = outsidePagesFrom(env);

/** Both the Terms and the privacy policy: the first screen's "By continuing" line needs both. */
export function legalPagesShown(pages: OutsidePages = OUTSIDE_PAGES): boolean {
  return pages.privacy !== null && pages.terms !== null;
}

/** The store each kind of phone opens a page of, and that store's one host. */
const STORE_HOSTS = Object.freeze({ ios: 'apps.apple.com', android: 'play.google.com' } as const);
const STORE_PAGE_MOST = 500;
/** After the host: a path, then a query, of plain URL characters only (no "@", ":", "#" or space). */
const STORE_PATH = /^\/[A-Za-z0-9\-._~/?=&%+]*$/;

/**
 * A store page this phone may open: the address as given when it is https on that phone's store's
 * host (apps.apple.com on iPhone, play.google.com on Android) with a plain path; null otherwise.
 */
export function storePageOf(
  address: string | null,
  phone: keyof typeof STORE_HOSTS,
): string | null {
  if (address === null || address.length > STORE_PAGE_MOST) return null;
  const origin = `https://${STORE_HOSTS[phone]}`;
  if (!address.startsWith(origin)) return null;
  return STORE_PATH.test(address.slice(origin.length)) ? address : null;
}
