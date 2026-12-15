// Cheers (PRD-002 US-207): only on a line about a friend (a check-in, a challenge done, a plan, a
// book entry), never the person's own; the phone's own tap shows at once, with how many and who;
// the calls are PUT and DELETE with no body.

import { describe, expect, it } from 'vitest';

import { checkIn, event, BOB, SAM } from '../../chat/__tests__/fixtures';
import { itemOf, type ChatEvent, type ChatItem } from '../../chat/schemas';
import { chatRows } from '../../chat/view';
import { fakeServer } from '../../onboarding/__tests__/fake-server';
import { setCheer } from '../api';
import { cheerOf } from '../view';

const ANA = { memberId: 'm-ana', displayName: 'Ana', you: false };

const eventOf = (raw: unknown) => itemOf(raw) as ChatEvent;

describe('which lines take a cheer', () => {
  it('a line about a friend does; the person’s own, the group’s and the rest do not', () => {
    expect(cheerOf(eventOf(checkIn('1', 1)), undefined)).not.toBeNull();
    const plan = { member: BOB, date: '2027-01-18', part: 'evening', type: null };
    expect(cheerOf(eventOf(event('2', 1, 'plan', plan)), undefined)).not.toBeNull();
    expect(cheerOf(eventOf(event('3', 1, 'plan', { ...plan, member: SAM })), undefined)).toBeNull();
    const groupDone = event('4', 1, 'challenge_done', { member: null, kind: 'everyone_trains' });
    expect(cheerOf(eventOf(groupDone), undefined)).toBeNull();
    expect(cheerOf(eventOf(event('5', 1, 'pint', { member: BOB })), undefined)).toBeNull();
    expect(cheerOf(eventOf(event('6', 1, 'joined', { member: BOB })), undefined)).toBeNull();
  });
});

describe('a line’s cheer', () => {
  const cheered = { ...checkIn('1', 1), cheers: { count: 2, you: false, by: [ANA, SAM] } };

  it('says how many and who, the person as "you"', () => {
    expect(cheerOf(eventOf(checkIn('1', 1)), undefined)).toEqual({
      eventId: '1',
      count: 0,
      you: false,
      by: null,
    });
    expect(cheerOf(eventOf(cheered), undefined)).toMatchObject({ count: 2, by: 'Cheered by Ana' });
  });

  it('shows the person’s own tap at once, and taking it back', () => {
    expect(cheerOf(eventOf(cheered), true)).toEqual({
      eventId: '1',
      count: 3,
      you: true,
      by: 'Cheered by Ana and you',
    });
    const mine = { ...checkIn('1', 1), cheers: { count: 1, you: true, by: [SAM] } };
    expect(cheerOf(eventOf(mine), false)).toEqual({ eventId: '1', count: 0, you: false, by: null });
    expect(cheerOf(eventOf(mine), true)).toMatchObject({ count: 1, you: true });
  });

  it('rides on the chat’s event row', () => {
    const items = [itemOf(cheered)].filter((item): item is ChatItem => item !== null);
    const rows = chatRows({
      items,
      pending: [],
      live: [],
      safety: null,
      stopped: false,
      now: new Date('2027-01-17T12:00:00.000Z'),
      polledFrom: null,
      cheered: new Map([['1', true]]),
    });
    expect(rows.find((row) => row.kind === 'event')).toMatchObject({
      cheer: { count: 3, you: true },
    });
  });
});

describe('the cheer calls', () => {
  it('put and delete the line’s cheer with no body', async () => {
    const server = fakeServer({
      'PUT /v1/groups/current/chat/events/e-1/cheer': { status: 204 },
      'DELETE /v1/groups/current/chat/events/e-1/cheer': { status: 204 },
    });
    await setCheer(server.client, 'e-1', true);
    await setCheer(server.client, 'e-1', false);
    expect(server.calls()).toEqual([
      'PUT /v1/groups/current/chat/events/e-1/cheer',
      'DELETE /v1/groups/current/chat/events/e-1/cheer',
    ]);
    expect(server.bodies()).toEqual([undefined, undefined]);
  });
});
