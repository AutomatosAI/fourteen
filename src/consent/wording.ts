// The consent wording as the person reads it: the sections in order, the coaches' line naming the
// AI companies when the list has any (and reading correctly when it has none), and the wording as
// one text, which the version guard hashes (__tests__/wording.test.ts). Each version is "2027-01"
// with the lines later versions added (addedFor), so a person who agreed to an older one is shown
// only what is new to them (addedSince). Android's words differ in one line (forStore). Pure.

import type { HealthSource } from '../health/types';
import { listInWords } from '../lib/words';
import {
  ACTIVITY_LINES,
  ACTIVITY_VERSION,
  AI_COMPANIES,
  BEFORE_PHOTOS_VERSION,
  CONSENT_COPY,
  CONSENT_VERSION,
  HEALTH_CONNECT_LINE,
  HEALTH_LINES,
  MORE_LINES,
  MORE_VERSION,
  NOTHING_ADDED,
  PHOTO_LINES,
  PHOTOS_VERSION,
  SHARED_LINES,
  SHARED_VERSION,
  STAYS_BEFORE_HEALTH,
  STAYS_SINCE_HEALTH,
  WEEK_AVERAGES_LINE,
  type AddedLines,
  type ConsentSection,
} from './strings';

export { listInWords };

const joined = (first: AddedLines, second: AddedLines): AddedLines =>
  Object.freeze({
    groupSees: Object.freeze([...first.groupSees, ...second.groupSees]),
    serversKeep: Object.freeze([...first.serversKeep, ...second.serversKeep]),
    coachesRead: Object.freeze([...first.coachesRead, ...second.coachesRead]),
    stays: Object.freeze([...(first.stays ?? []), ...(second.stays ?? [])]),
  });

/** Everything "2027-03" adds to "2027-01": the photo lines, then the health lines. */
export const ALL_ADDED: AddedLines = joined(PHOTO_LINES, HEALTH_LINES);

/** Everything "2027-04" adds to "2027-01": "2027-03"'s lines, then the steps and distance lines. */
export const ACTIVITY_ADDED: AddedLines = joined(ALL_ADDED, ACTIVITY_LINES);

/** Everything "2027-05" adds to "2027-01": "2027-04"'s lines, then the week ahead's. */
export const MORE_ADDED: AddedLines = joined(ACTIVITY_ADDED, MORE_LINES);

/** Everything "2027-06" adds to "2027-01": "2027-05"'s lines, then what people do together. */
export const SHARED_ADDED: AddedLines = joined(MORE_ADDED, SHARED_LINES);

const ADDED_BY_VERSION: Readonly<Record<string, AddedLines>> = Object.freeze({
  [BEFORE_PHOTOS_VERSION]: NOTHING_ADDED,
  [PHOTOS_VERSION]: PHOTO_LINES,
  [CONSENT_VERSION]: ALL_ADDED,
  [ACTIVITY_VERSION]: ACTIVITY_ADDED,
  [MORE_VERSION]: MORE_ADDED,
  [SHARED_VERSION]: SHARED_ADDED,
});

/** The versions this app holds the words of, oldest first. */
export const KNOWN_VERSIONS: readonly string[] = Object.freeze(Object.keys(ADDED_BY_VERSION));

/** The lines a version adds to "2027-01"; null for a version this app does not know. */
export function addedFor(version: string): AddedLines | null {
  return ADDED_BY_VERSION[version] ?? null;
}

/**
 * A version's lines as this phone shows them: on Android the week's averages are not offered, so
 * that one line says instead that nothing read from Health Connect goes to a coach. An iPhone's are
 * the lines as they are.
 */
export function forStore(added: AddedLines, store: HealthSource): AddedLines {
  if (store === 'apple') return added;
  const coachesRead = added.coachesRead.map((line) =>
    line === WEEK_AVERAGES_LINE ? HEALTH_CONNECT_LINE : line,
  );
  return Object.freeze({ ...added, coachesRead: Object.freeze(coachesRead) });
}

const notIn = (lines: readonly string[], had: readonly string[]) =>
  Object.freeze(lines.filter((line) => !had.includes(line)));

/**
 * The lines in `to` that a person who agreed to `agreed` has not seen: for "2027-02", the health
 * lines; for "2027-01", the photo lines and the health lines. Nothing for a version this app does
 * not know (a newer one) or for the same version.
 */
export function addedSince(agreed: string | null, to: string = CONSENT_VERSION): AddedLines {
  const had = agreed === null ? null : addedFor(agreed);
  const wanted = addedFor(to);
  if (had === null || wanted === null) return NOTHING_ADDED;
  return Object.freeze({
    groupSees: notIn(wanted.groupSees, had.groupSees),
    serversKeep: notIn(wanted.serversKeep, had.serversKeep),
    coachesRead: notIn(wanted.coachesRead, had.coachesRead),
    stays: notIn(wanted.stays ?? [], had.stays ?? []),
  });
}

/** " on models from A and B", or nothing while the list is empty. */
export const onModelsFrom = (companies: readonly string[]): string =>
  companies.length === 0 ? '' : ` on models from ${listInWords(companies)}`;

/**
 * "Auto, Trainer and Chef are AI, run by Automatos AI." then, with companies, "…, on models from A
 * and B." Then what they read.
 */
export function coachesLine(companies: readonly string[]): string {
  return `${CONSENT_COPY.coachesRunBy}${onModelsFrom(companies)}. ${CONSENT_COPY.coachesRead}`;
}

/** What stays on the phone, in the words of the version that added `added`. */
const staysLines = (added: AddedLines): readonly string[] => {
  const health = HEALTH_LINES.groupSees.every((line) => added.groupSees.includes(line));
  return Object.freeze([
    ...(health ? STAYS_SINCE_HEALTH : STAYS_BEFORE_HEALTH),
    ...(added.stays ?? []),
  ]);
};

const withLines = (section: ConsentSection, added: readonly string[]): ConsentSection =>
  added.length === 0 ? section : Object.freeze({ ...section, lines: [...section.lines, ...added] });

/**
 * The four sections, in the frame's order, with what later versions added at the end of each
 * (`added`: every line "2027-03" adds by default; addedFor gives each version's).
 */
export function consentSections(
  companies: readonly string[] = AI_COMPANIES,
  added: AddedLines = ALL_ADDED,
): readonly ConsentSection[] {
  const coaches = Object.freeze({
    heading: CONSENT_COPY.coachesHeading,
    lines: Object.freeze([coachesLine(companies), CONSENT_COPY.messagesLine]),
  });
  return Object.freeze([
    withLines(CONSENT_COPY.groupSees, added.groupSees),
    withLines(CONSENT_COPY.serversKeep, added.serversKeep),
    withLines(coaches, added.coachesRead),
    Object.freeze({ heading: CONSENT_COPY.staysHeading, lines: staysLines(added) }),
  ]);
}

/** Only the lines given, under their sections' headings: what a person who agreed before sees. */
export function addedSections(added: AddedLines): readonly ConsentSection[] {
  return Object.freeze(
    [
      { heading: CONSENT_COPY.groupSees.heading, lines: added.groupSees },
      { heading: CONSENT_COPY.serversKeep.heading, lines: added.serversKeep },
      { heading: CONSENT_COPY.coachesHeading, lines: added.coachesRead },
      { heading: CONSENT_COPY.staysHeading, lines: added.stays ?? [] },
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
  added: AddedLines = ALL_ADDED,
): string {
  const sections = consentSections(companies, added).map(
    (section) => `${section.heading}\n${section.lines.join('\n')}`,
  );
  return [CONSENT_COPY.title, ...sections, policyLine(), CONSENT_COPY.agree].join('\n\n');
}
