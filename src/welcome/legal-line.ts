// The first screen's line about the Terms and the privacy policy (C-01), worked out from the pages
// this build has (src/navigation/links-out.ts): both, one, or none. A page with no address is
// never drawn, so a build without them shows no dead link. Pure.

import type { OutsidePage, OutsidePages } from '../navigation/links-out';
import { WELCOME_COPY } from './strings';

export type LegalPart =
  | Readonly<{ kind: 'words'; text: string }>
  | Readonly<{ kind: 'link'; text: string; page: OutsidePage }>;

const words = (text: string): LegalPart => ({ kind: 'words', text });
const link = (page: OutsidePage): LegalPart => ({
  kind: 'link',
  page,
  text: page === 'terms' ? WELCOME_COPY.terms : WELCOME_COPY.privacy,
});

/** The parts of the line, in order; empty when the build has neither page. */
export function legalLine(pages: OutsidePages): readonly LegalPart[] {
  const shown = (['terms', 'privacy'] as const).filter((page) => pages[page] !== null);
  if (shown.length === 0) return [];
  const [first, second] = shown;
  const middle = second ? [words(` ${WELCOME_COPY.and} `), link(second)] : [];
  return [
    words(`${WELCOME_COPY.agreeBefore} `),
    link(first ?? 'terms'),
    ...middle,
    words(WELCOME_COPY.end),
  ];
}
