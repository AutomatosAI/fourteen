// The invite card's words (C-19): the group, the inviter's own numbers the group sees, as much as is
// known, and the code.

import { describe, expect, it } from 'vitest';

import { inviteCardLine, inviteCardWords } from '../invite-card';

describe('the invite card', () => {
  it('says the inviter’s dry days and sessions, and asks', () => {
    expect(inviteCardLine(15, 9)).toBe('15 days dry, 9 sessions in. Join me.');
    expect(inviteCardLine(1, 1)).toBe('1 day dry, 1 session in. Join me.');
  });

  it('leaves out a number not known, or dry days not being done', () => {
    expect(inviteCardLine(null, 4)).toBe('4 sessions in. Join me.');
    expect(inviteCardLine(null, null)).toBe('Join me.');
  });

  it('carries the name, the group, the initial and the code, read out as one', () => {
    const words = inviteCardWords({
      groupName: 'Sunday League',
      name: 'Sam',
      code: 'K7Q2MX',
      dryDays: 15,
      sessions: 9,
    });
    expect(words).toMatchObject({
      mark: 'Fourteen',
      tag: 'Private group · by invite',
      group: 'Sunday League',
      initial: 'S',
      code: 'K7Q2MX',
    });
    expect(words.label).toBe(
      'Fourteen invite card. Sunday League. 15 days dry, 9 sessions in. Join me. Sam. Code K7Q2MX.',
    );
  });
});
