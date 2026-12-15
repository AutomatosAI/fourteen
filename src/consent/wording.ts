// The consent wording as the person reads it: the sections in order, the coaches' line naming the
// AI companies when the list has any (and reading correctly when it has none), and the wording as
// one text, which the version guard hashes (__tests__/wording.test.ts). Pure.

import { listInWords } from '../lib/words';
import {
  AI_COMPANIES,
  CONSENT_COPY,
  PHOTO_LINES,
  type AddedLines,
  type ConsentSection,
} from './strings';

export { listInWords };

/**
 * "Auto, Trainer and Chef are AI, run by Automatos AI." then, with companies, "…, on models from A
 * and B." Then what they read.
 */
export function coachesLine(companies: readonly string[]): string {
  const models = companies.length === 0 ? '' : ` on models from ${listInWords(companies)}`;
  return `${CONSENT_COPY.coachesRunBy}${models}. ${CONSENT_COPY.coachesRead}`;
}

const withLines = (section: ConsentSection, added: readonly string[]): ConsentSection =>
  added.length === 0 ? section : Object.freeze({ ...section, lines: [...section.lines, ...added] });

/**
 * The four sections, in the frame's order, with what later versions added at the end of each
 * (`added`: the photo lines of "2027-02" by default; NOTHING_ADDED gives "2027-01"'s wording).
 */
export function consentSections(
  companies: readonly string[] = AI_COMPANIES,
  added: AddedLines = PHOTO_LINES,
): readonly ConsentSection[] {
  const coaches = Object.freeze({
    heading: CONSENT_COPY.coachesHeading,
    lines: Object.freeze([coachesLine(companies), CONSENT_COPY.messagesLine]),
  });
  return Object.freeze([
    withLines(CONSENT_COPY.groupSees, added.groupSees),
    withLines(CONSENT_COPY.serversKeep, added.serversKeep),
    withLines(coaches, added.coachesRead),
    CONSENT_COPY.staysOnPhone,
  ]);
}

/** Only what "2027-02" added, under its sections' headings: what a person who agreed before sees. */
export function addedSections(added: AddedLines = PHOTO_LINES): readonly ConsentSection[] {
  return Object.freeze(
    [
      { heading: CONSENT_COPY.groupSees.heading, lines: added.groupSees },
      { heading: CONSENT_COPY.serversKeep.heading, lines: added.serversKeep },
      { heading: CONSENT_COPY.coachesHeading, lines: added.coachesRead },
    ].filter((section) => section.lines.length > 0),
  );
}

/** "Full detail in the Privacy policy.": drawn under the sections when the build has the page. */
export function policyLine(): string {
  return `${CONSENT_COPY.detailBefore} ${CONSENT_COPY.privacyPolicy}${CONSENT_COPY.detailAfter}`;
}

/**
 * Every word the person agrees under, as one text: the title, the sections, the policy line (it is
 * held whether or not a build draws it, so it can never change without a new version) and Agree.
 */
export function wordingText(
  companies: readonly string[] = AI_COMPANIES,
  added: AddedLines = PHOTO_LINES,
): string {
  const sections = consentSections(companies, added).map(
    (section) => `${section.heading}\n${section.lines.join('\n')}`,
  );
  return [CONSENT_COPY.title, ...sections, policyLine(), CONSENT_COPY.agree].join('\n\n');
}
