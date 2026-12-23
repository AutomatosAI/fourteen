// PRD-009's event lines: what each may hold, whom each reader sees in a room's line, that a coach is
// given neither, and the push that a room is opened.

import { describe, expect, it } from 'vitest';

import type { GroupState } from '../../groups/store.js';
import type { PersonId } from '../../people/ids.js';
import { aboutOf, itemOf, planOf, type PushEvent } from '../../push/rules.js';
import type { Listener } from '../../push/store.js';
import { linesForAutomatos } from '../audience.js';
import { eventDataOf } from '../event-data.js';
import type { EventLine } from '../events-store.js';
import { eventWords } from '../facts.js';
import { eventItemOf, rosterFor } from '../items.js';
import { seenAs, SEES_ALL } from '../visible.js';

const line = (type: string, data: unknown, memberId: string | null): EventLine =>
  ({ id: type, memberId, createdAt: new Date('2027-02-01T18:30:00Z'), ...eventDataOf(type, data) }) as unknown as EventLine;

const room = line('together', { title: 'Full body 20', people: ['tom', 'bob', 'ann'] }, null);
const shared = line('dinners_shared', { week: '2027-02-01' }, 'sam');

describe('what a line may hold', () => {
  it('takes each shape and nothing beside it: nobody who stopped, no minutes, no dinner', () => {
    expect(eventDataOf('together', { title: 'Full body 20', people: ['tom'], stopped: ['bob'] })).toBeNull();
    expect(eventDataOf('together', { title: '', people: ['tom', 'bob'] })).toBeNull();
    expect(eventDataOf('together', { title: 'x'.repeat(61), people: ['tom', 'bob'] })).toBeNull();
    expect(eventDataOf('dinners_shared', { week: '2027-02-01', title: 'Tray bake' })).toBeNull();
    expect(eventDataOf('dinners_shared', { week: 'Monday' })).toBeNull();
  });
});

describe('whom a reader sees', () => {
  const people = (seen: EventLine | null) => (seen?.type === 'together' ? seen.data.people : null);

  it('leaves out of a room’s line someone apart from the reader or who keeps check-ins private', () => {
    expect(seenAs(SEES_ALL, room)).toBe(room);
    expect(people(seenAs({ ...SEES_ALL, apart: new Set(['bob']) }, room))).toEqual(['tom', 'ann']);
    expect(people(seenAs({ ...SEES_ALL, privateCheckIns: new Set(['tom']) }, room))).toEqual(['bob', 'ann']);
  });

  it('shows nobody apart from the one whose workout it was the line, and says whose it was to no one', () => {
    const toms = line('together', { title: 'Tom’s circuit', people: ['bob', 'ann'], wordsBy: 'tom' }, null);
    expect(seenAs(SEES_ALL, toms)).toBe(toms);
    expect(seenAs({ ...SEES_ALL, apart: new Set(['tom']) }, toms)).toBeNull();
    const roster = rosterFor([], 'ann' as PersonId, {} as never);
    expect(Object.keys(eventItemOf(toms, roster).data)).toEqual(['title', 'people']);
  });

  it('shows no line with fewer than two left to name', () => {
    expect(seenAs({ ...SEES_ALL, apart: new Set(['bob']), privateCheckIns: new Set(['tom']) }, room)).toBeNull();
  });

  it('shows no shared dinners between two people when either blocked the other, whatever they share', () => {
    expect(seenAs({ ...SEES_ALL, privateCheckIns: new Set(['sam']) }, shared)).toBe(shared);
    expect(seenAs({ ...SEES_ALL, apart: new Set(['sam']) }, shared)).toBeNull();
  });

  it('names everyone as the server holds the name now', () => {
    const entry = (memberId: string, displayName: string) => ({ memberId, personId: memberId as PersonId, displayName, current: true });
    const roster = rosterFor([entry('tom', 'Tom'), entry('bob', 'Bob'), entry('ann', 'Ann'), entry('sam', 'Sam')], 'ann' as PersonId, {} as never);
    const member = (memberId: string, displayName: string, you = false) => ({ memberId, displayName, you });
    expect(eventItemOf(room, roster).data).toEqual({
      title: 'Full body 20',
      people: [member('tom', 'Tom'), member('bob', 'Bob'), member('ann', 'Ann', true)],
    });
    expect(eventItemOf(shared, roster).data).toEqual({ member: member('sam', 'Sam'), week: '2027-02-01' });
  });
});

describe('a coach', () => {
  it('is given neither line, and no words of either', () => {
    const everyone = new Set(['tom', 'bob', 'ann', 'sam']);
    expect(linesForAutomatos([room, shared], { agreed: everyone, checkIns: everyone, scored: everyone }, new Set())).toEqual([]);
    for (const one of [room, shared]) expect(eventWords(one, () => 'Sam')).toBe('');
  });
});

describe('the push that a room is opened', () => {
  const id = (name: string) => name as PersonId;
  const state = {
    id: 'g',
    name: 'Sunday League',
    members: [
      { memberId: 'm-tom', personId: id('tom'), displayName: 'Tom', sharesCheckIns: false, steppedBack: false },
      { memberId: 'm-ann', personId: id('ann'), displayName: 'Ann', steppedBack: false },
      { memberId: 'm-bob', personId: id('bob'), displayName: 'Bob', steppedBack: true },
    ],
  } as unknown as GroupState;
  const listener = (name: string, part: Readonly<{ off?: true; blocked?: true }> = {}): Listener =>
    ({ personId: id(name), settings: { friendsTrainingNow: part.off !== true }, blockedByAbout: part.blocked === true }) as unknown as Listener;
  const event: PushEvent = { kind: 'together', groupId: 'g', by: id('tom'), title: 'Full body 20', hiddenFrom: new Set() };

  it('goes to the others who want friends’ starts, whatever the opener shares, and opens no timeline item', () => {
    expect(planOf(event, state, [listener('tom'), listener('ann')])).toEqual([
      { personId: 'ann', kind: 'together', body: 'Tom is about to start Full body 20. Join in?' },
    ]);
    expect(aboutOf(event)).toBe('tom');
    expect(itemOf(event)).toBeNull();
  });

  it('says nothing of a workout that is not the library’s, and is not sent to anyone the room is hidden from', () => {
    const own: PushEvent = { ...event, title: null, hiddenFrom: new Set(['m-ann']) };
    expect(planOf({ ...own, hiddenFrom: new Set() }, state, [listener('ann')]).map((push) => push.body)).toEqual(['Tom is about to start a workout. Join in?']);
    expect(planOf(own, state, [listener('ann')])).toEqual([]);
  });

  it('not to one who turned friends’ starts off, one the opener blocked, or one who stepped back', () => {
    expect(planOf(event, state, [listener('ann', { off: true })])).toEqual([]);
    expect(planOf(event, state, [listener('ann', { blocked: true })])).toEqual([]);
    expect(planOf(event, state, [listener('bob')])).toEqual([]);
  });
});
