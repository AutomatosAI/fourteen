// The week ahead's lines on Today (more-lines.ts): shown to a person already in, only while the
// server has what they name and they have not agreed; never from an older server, never to a person
// who agreed, and never again after Not now. The lines are "2027-05"'s own for a person on
// "2027-04", and every line missed for a person further back; the card's words promise no switch.

import { describe, expect, it } from 'vitest';

import { ME_READY } from '../../onboarding/__tests__/fake-server';
import { MeSchema } from '../../onboarding/me';
import {
  MORE_LINES_DECLINED,
  MORE_LINES_FIRST,
  MoreLinesMemorySchema,
  showsMoreLines,
} from '../more-lines';
import {
  ACTIVITY_LINES,
  ACTIVITY_VERSION,
  CONSENT_VERSION,
  HEALTH_CONSENT_COPY,
  MORE_CARD_COPY,
  MORE_LINES,
  MORE_VERSION,
} from '../strings';
import { addedSections, addedSince } from '../wording';

const consent = (fields: Record<string, unknown>) =>
  MeSchema.parse({
    ...ME_READY,
    consent: { agreed: true, version: ACTIVITY_VERSION, current: CONSENT_VERSION, ...fields },
  }).consent;

describe('whether Today shows the lines', () => {
  it('to a person already in who has not agreed to them', () => {
    expect(showsMoreLines(consent({ more: false }), MORE_LINES_FIRST)).toBe(true);
    expect(showsMoreLines(consent({ more: false, version: '2027-01' }), MORE_LINES_FIRST)).toBe(
      true,
    );
  });

  it('never from a server without the week ahead, nor before the person is read', () => {
    expect(showsMoreLines(consent({}), MORE_LINES_FIRST)).toBe(false);
    expect(showsMoreLines(undefined, MORE_LINES_FIRST)).toBe(false);
  });

  it('never once they agreed, and never again after Not now', () => {
    expect(showsMoreLines(consent({ more: true, version: MORE_VERSION }), MORE_LINES_FIRST)).toBe(
      false,
    );
    expect(showsMoreLines(consent({ more: false }), MORE_LINES_DECLINED)).toBe(false);
    expect(MoreLinesMemorySchema.parse(MORE_LINES_DECLINED)).toEqual({ declined: true });
  });

  it('never with no lines to show: a wording this app does not know', () => {
    expect(showsMoreLines(consent({ more: false, version: '2031-01' }), MORE_LINES_FIRST)).toBe(
      false,
    );
  });
});

describe('what it says', () => {
  const shown = (version: string) =>
    addedSections(addedSince(version, MORE_VERSION)).flatMap((section) => section.lines);

  it('the added lines word for word, and the ones before them to a person further back', () => {
    const own = [
      ...MORE_LINES.groupSees,
      ...MORE_LINES.serversKeep,
      ...(MORE_LINES.stays ?? []),
      ...MORE_LINES.coachesRead,
    ];
    expect([...shown(ACTIVITY_VERSION)].sort()).toEqual([...own].sort());
    expect(shown(CONSENT_VERSION)).toEqual(expect.arrayContaining([...own]));
    expect(shown(CONSENT_VERSION)).toContain(ACTIVITY_LINES.groupSees[0]);
  });

  it('turns nothing on, and says the weekly count starts', () => {
    expect(MORE_CARD_COPY.agree).toBe('Agree');
    expect(HEALTH_CONSENT_COPY.agree).toBe('Agree and turn it on');
    expect(MORE_CARD_COPY.intro).toContain('turns no switch on');
    expect(MORE_CARD_COPY.intro).toContain('weekly count starts when you agree');
  });
});
