// Pages outside the app (the app standard's rule 7.1): the one table of links the app opens, each
// in the phone's own browser, never in the app (no web view). Today: the privacy policy and the
// Terms, from the build's values (src/lib/env.ts). A page the build has no address for is null,
// and every screen draws no link to it: a build without them shows no dead link. Pure: the opening
// itself is open-page.ts.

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
