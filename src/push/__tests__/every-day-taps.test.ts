// Where a tap on PRD-002's pushes goes: the week's challenge and a friend's plan open Today; a
// cheer opens the chat at the line cheered. A kind this version does not know is still ignored.

import { describe, expect, it } from 'vitest';

import { reportBody } from '../../reports/api';
import { pushDataOf, tapTarget } from '../tap';

const GROUP = 'g-1';

describe('the every-day pushes', () => {
  it('open Today for the challenge and a plan', () => {
    expect(tapTarget({ kind: 'challenge_set', groupId: GROUP }, GROUP)).toEqual({ kind: 'today' });
    expect(tapTarget({ kind: 'plan', groupId: GROUP, id: 'e-1' }, GROUP)).toEqual({
      kind: 'today',
    });
    expect(tapTarget({ kind: 'plan', groupId: 'g-old' }, GROUP)).toEqual({ kind: 'nowhere' });
  });

  it('open the chat at the line cheered', () => {
    expect(tapTarget({ kind: 'cheer', groupId: GROUP, id: 'e-9' }, GROUP)).toEqual({
      kind: 'chat_item',
      itemId: 'e-9',
    });
  });

  it('open the chat at a friend’s big night, so a tap can back them (PRD-004 US-403)', () => {
    expect(tapTarget({ kind: 'big_night', groupId: GROUP, id: 'e-7' }, GROUP)).toEqual({
      kind: 'chat_item',
      itemId: 'e-7',
    });
  });

  it('open the League view for the league crown, of the group it is about', () => {
    const crown = { kind: 'league_crown', groupId: GROUP, id: 'e-3' };
    expect(tapTarget(crown, GROUP)).toEqual({ kind: 'league' });
    expect(tapTarget(crown, 'g-other')).toEqual({ kind: 'nowhere' });
  });

  it('ignore a kind this version does not know', () => {
    expect(pushDataOf({ kind: 'photo', groupId: GROUP })).toBeNull();
  });
});

describe('a report of a book entry', () => {
  it('names it as the contract does', () => {
    expect(
      reportBody({
        target: { kind: 'book', itemId: 'b-1' },
        reason: 'inaccurate',
        note: ' Unsafe. ',
      }),
    ).toEqual({ target: { type: 'book', id: 'b-1' }, reason: 'inaccurate', note: 'Unsafe.' });
  });
});
