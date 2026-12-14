// The app's one ask for notifications (US-108, US-116): a person doing the dry days is asked as the
// reminder always was (the reminder and the group's pushes together); anyone else once they have
// checked in; never once the system's prompt has been shown or the policy holds it back.

import { describe, expect, it } from 'vitest';

import { NEVER_ASKED, withAsked, withDecline } from '../../lib/ask-policy';
import { offerNotificationAsk, offerReminderAsk, REMINDER_FIRST } from '../schedule';
import { REMINDER_COPY } from '../strings';

const NOW = new Date(2027, 0, 17, 20, 0).getTime();
const ASK = {
  settings: REMINDER_FIRST,
  doingDry: true,
  dryQuestionToday: true,
  permission: 'undetermined',
  answeredToday: true,
  checkedInToday: false,
  now: NOW,
} as const;

describe('the one ask', () => {
  it('for a person doing the dry days, is the reminder’s ask', () => {
    for (const input of [
      ASK,
      { ...ASK, answeredToday: false },
      { ...ASK, permission: 'granted' as const },
      { ...ASK, settings: { ...REMINDER_FIRST, on: false } },
    ]) {
      expect(offerNotificationAsk(input)).toBe(offerReminderAsk(input));
    }
  });

  it('for anyone else, comes once they have checked in, whatever the reminder switch says', () => {
    const other = { ...ASK, doingDry: false, answeredToday: false };
    expect(offerNotificationAsk(other)).toBe(false);
    expect(offerNotificationAsk({ ...other, checkedInToday: true })).toBe(true);
    expect(
      offerNotificationAsk({
        ...other,
        checkedInToday: true,
        settings: { ...REMINDER_FIRST, on: false },
      }),
    ).toBe(true);
  });

  it('for a person doing the dry days on a day with no dry question, comes once they have checked in', () => {
    const noQuestion = { ...ASK, dryQuestionToday: false, answeredToday: false };
    expect(offerNotificationAsk(noQuestion)).toBe(false);
    expect(offerNotificationAsk({ ...noQuestion, checkedInToday: true })).toBe(true);
  });

  it('never comes twice: not once the phone was asked, not after the policy holds it back', () => {
    const other = { ...ASK, doingDry: false, checkedInToday: true };
    expect(offerNotificationAsk({ ...other, permission: 'granted' })).toBe(false);
    expect(offerNotificationAsk({ ...other, permission: 'denied' })).toBe(false);
    const asked = { ...REMINDER_FIRST, ask: withAsked(NEVER_ASKED) };
    expect(offerNotificationAsk({ ...other, settings: asked })).toBe(false);
    const declined = { ...REMINDER_FIRST, ask: withDecline(NEVER_ASKED, NOW) };
    expect(offerNotificationAsk({ ...other, settings: declined })).toBe(false);
  });

  it('waits until the targets are read', () => {
    expect(offerNotificationAsk({ ...ASK, doingDry: undefined, checkedInToday: true })).toBe(false);
  });

  it('says the system asks next, for the reminder and the group alike', () => {
    expect(REMINDER_COPY.askBody('21:30')).toContain('when your group posts or checks in');
    expect(REMINDER_COPY.askGroupBody).toContain('Your phone asks next');
  });
});
