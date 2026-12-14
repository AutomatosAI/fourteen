// What the group screens work out from the server's group (group-view.ts) and the invite route's
// parameter (params.ts).

import { describe, expect, it } from 'vitest';

import {
  forfeitWords,
  hasRoom,
  inviteDaysLeft,
  inviteLife,
  inviteShareText,
  membersInOrder,
  ownerOf,
  whoIsInLine,
  targetToSend,
} from '../group-view';
import { routes } from '../../navigation/routes';
import { inviteLinkMove } from '../invite-link';
import { codeParam } from '../params';
import { GroupSchema, type Group } from '../schemas';
import { groupBody, INVITE } from './fixtures';

const DAY = 24 * 60 * 60 * 1000;
const EXPIRES = Date.parse(INVITE.expiresAt);
const group = (overrides: Record<string, unknown> = {}): Group =>
  GroupSchema.parse(groupBody(overrides));

describe('the invite’s life', () => {
  it('reads a fresh invite as 7 days, and counts what is left up', () => {
    expect(inviteDaysLeft(INVITE.expiresAt, EXPIRES - 7 * DAY + 1000)).toBe(7);
    expect(inviteDaysLeft(INVITE.expiresAt, EXPIRES - 1.5 * DAY)).toBe(2);
    expect(inviteDaysLeft(INVITE.expiresAt, EXPIRES - 1000)).toBe(1);
    expect(inviteDaysLeft(INVITE.expiresAt, EXPIRES)).toBe(0);
    expect(inviteDaysLeft('not a time', EXPIRES)).toBe(0);
  });

  it('says it in words', () => {
    expect(inviteLife(INVITE, EXPIRES - 7 * DAY)).toBe('Works for 7 days.');
    expect(inviteLife(INVITE, EXPIRES - 3 * DAY)).toBe('Works for 3 more days.');
    expect(inviteLife(INVITE, EXPIRES - DAY / 2)).toBe('Works for 1 more day.');
    expect(inviteLife(INVITE, EXPIRES + 1)).toBe('Works for less than a day more.');
  });

  it('shares the link and the code as text', () => {
    const text = inviteShareText('January, lads', INVITE);
    expect(text).toContain(INVITE.link);
    expect(text).toContain(INVITE.code);
    expect(text).toContain('January, lads');
  });
});

describe('the members', () => {
  it('finds the owner, and lists the owner first, then by when they joined', () => {
    const members = [
      {
        memberId: 'a',
        displayName: 'Bob',
        role: 'member',
        joinedAt: '2026-12-29T10:00:00Z',
        you: false,
      },
      {
        memberId: 'b',
        displayName: 'Sean',
        role: 'member',
        joinedAt: '2026-12-28T10:00:00Z',
        you: false,
      },
      {
        memberId: 'c',
        displayName: 'Tom',
        role: 'owner',
        joinedAt: '2026-12-27T10:00:00Z',
        you: false,
      },
      {
        memberId: 'd',
        displayName: 'Ann',
        role: 'member',
        joinedAt: '2026-12-30T10:00:00Z',
        you: true,
      },
    ];
    const parsed = group({ role: 'member', members, invite: undefined });
    expect(ownerOf(parsed)?.displayName).toBe('Tom');
    expect(membersInOrder(parsed.members).map((m) => m.displayName)).toEqual([
      'Tom',
      'Sean',
      'Bob',
      'Ann',
    ]);
    expect(parsed.members.map((m) => m.displayName)).toEqual(['Bob', 'Sean', 'Tom', 'Ann']);
  });

  it('has room until 20', () => {
    expect(hasRoom(group())).toBe(true);
    const twenty = Array.from({ length: 20 }, (_, i) => ({
      memberId: `m${i}`,
      displayName: `P${i}`,
      role: i === 0 ? 'owner' : 'member',
      joinedAt: '2026-12-28T10:00:00Z',
      you: i === 0,
    }));
    expect(hasRoom(group({ members: twenty }))).toBe(false);
  });
});

describe('who is in, on Join', () => {
  it('reads right for many, two, one and the owner alone', () => {
    expect(whoIsInLine(['Tom', 'Bob', 'Sean', 'Declan'], 'Tom', 4)).toBe(
      'Tom, Bob, Sean and Declan are in. Tom started it.',
    );
    expect(whoIsInLine(['Tom', 'Bob'], 'Tom', 2)).toBe('Tom and Bob are in. Tom started it.');
    expect(whoIsInLine(['Tom'], 'Tom', 1)).toBe('Tom started it. No one else is in yet.');
    expect(whoIsInLine(['Bob'], 'Tom', 1)).toBe('Bob is in. Tom started it.');
  });

  it('falls back to the count when no names are given', () => {
    expect(whoIsInLine([], 'Tom', 1)).toBe('1 person is in. Tom started it.');
    expect(whoIsInLine([], 'Tom', 4)).toBe('4 people are in. Tom started it.');
  });
});

describe('what a person types', () => {
  it('says what is wrong with a forfeit', () => {
    expect(forfeitWords(null)).toBeUndefined();
    expect(forfeitWords('long')).toBe('Up to 120 characters.');
    expect(forfeitWords('characters')).toBe('Keep the forfeit on one line.');
  });

  it('takes a target as a whole number from 1 to 1840', () => {
    expect(targetToSend(' 40 ')).toBe(40);
    expect(targetToSend('1840')).toBe(1840);
    for (const typed of ['', '0', '-3', '2.5', '1e3', 'ten', '1841', '99999999999999999999']) {
      expect(targetToSend(typed), typed).toBeNull();
    }
  });
});

describe('the invite route’s parameter', () => {
  it('reads one code, or nothing', () => {
    expect(codeParam({ code: 'K7M2QX' })).toBe('K7M2QX');
    expect(codeParam({ code: ['A', 'B'] })).toBe('');
    expect(codeParam({})).toBe('');
  });
});

describe('an invite link from outside', () => {
  it('keeps a good code, in capitals, and goes home for the gates to take on', () => {
    expect(inviteLinkMove('k7m-2qx')).toEqual({ kind: 'keep', code: 'K7M2QX', href: routes.home });
  });

  it.each(['', 'K7M2Q', 'K0O1IL', 'K7M2QXX', '../today'])(
    'sends %j to That link goes nowhere, keeping nothing',
    (code) => {
      expect(inviteLinkMove(code)).toEqual({ kind: 'nowhere', href: routes.linkNowhere });
    },
  );
});
