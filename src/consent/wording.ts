// The consent wording as the person reads it: the sections in order, the coaches' line naming the
// AI companies when the list has any (and reading correctly when it has none), and the wording as
// one text, which the version guard hashes (__tests__/wording.test.ts). Pure.

import { listInWords } from '../lib/words';
import { AI_COMPANIES, CONSENT_COPY, type ConsentSection } from './strings';

export { listInWords };

/**
 * "Auto, Trainer and Chef are AI, run by Automatos AI." then, with companies, "…, on models from A
 * and B." Then what they read.
 */
export function coachesLine(companies: readonly string[]): string {
  const models = companies.length === 0 ? '' : ` on models from ${listInWords(companies)}`;
  return `${CONSENT_COPY.coachesRunBy}${models}. ${CONSENT_COPY.coachesRead}`;
}

/** The four sections, in the frame's order. */
export function consentSections(
  companies: readonly string[] = AI_COMPANIES,
): readonly ConsentSection[] {
  return Object.freeze([
    CONSENT_COPY.groupSees,
    CONSENT_COPY.serversKeep,
    Object.freeze({
      heading: CONSENT_COPY.coachesHeading,
      lines: Object.freeze([coachesLine(companies), CONSENT_COPY.messagesLine]),
    }),
    CONSENT_COPY.staysOnPhone,
  ]);
}

/** "Full detail in the Privacy policy.": drawn under the sections when the build has the page. */
export function policyLine(): string {
  return `${CONSENT_COPY.detailBefore} ${CONSENT_COPY.privacyPolicy}${CONSENT_COPY.detailAfter}`;
}

/**
 * Every word the person agrees under, as one text: the title, the sections, the policy line (it is
 * held whether or not a build draws it, so it can never change without a new version) and Agree.
 */
export function wordingText(companies: readonly string[] = AI_COMPANIES): string {
  const sections = consentSections(companies).map(
    (section) => `${section.heading}\n${section.lines.join('\n')}`,
  );
  return [CONSENT_COPY.title, ...sections, policyLine(), CONSENT_COPY.agree].join('\n\n');
}
