// A season that starts any day (PRD-002 US-201): the start and length choices with no date picker,
// the owner's season actions (a warm-up, the next season, changing the dates), the group read with
// and without the new fields (a server older than the app), the two calls' bodies, and the
// refusals' words.

import { describe, expect, it } from 'vitest';

import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { addSeason, moveSeason } from '../api';
import { refusalWords } from '../refusals';
import { GroupSchema, type Group } from '../schemas';
import { seasonActionsOf } from '../season-actions';
import {
  datesOf,
  FIRST_PICK,
  lengthChoices,
  mondayAfter,
  pickedDates,
  pickWithin,
  startChoices,
  warmUpFor,
} from '../season-choices';
import { GROUP_REFUSALS } from '../strings';
import { groupBody } from './fixtures';

const JANUARY = { id: 's-jan', startsOn: '2027-01-01', endsOn: '2027-01-31' };

function groupWith(season: Record<string, unknown>, extra: Record<string, unknown> = {}): Group {
  const body = groupBody();
  return GroupSchema.parse({ ...body, season: { ...body.season, ...season }, ...extra });
}

describe('the start and length choices', () => {
  it('offers the first day free and the Monday after it, and no date further off', () => {
    expect(startChoices('2026-12-15')).toEqual([
      { kind: 'first', date: '2026-12-15' },
      { kind: 'monday', date: '2026-12-21' },
    ]);
    expect(startChoices('2026-12-28')).toEqual([
      { kind: 'first', date: '2026-12-28' },
      { kind: 'monday', date: '2027-01-04' },
    ]);
    expect(mondayAfter('2027-01-04')).toBe('2027-01-11');
  });

  it('offers the month only for a start on the 1st, and works out the dates', () => {
    expect(lengthChoices('2027-01-01')).toEqual(['twoWeeks', 'fourWeeks', 'month', 'eightWeeks']);
    expect(lengthChoices('2026-12-15')).toEqual(['twoWeeks', 'fourWeeks', 'eightWeeks']);
    expect(datesOf('2026-12-15', 'twoWeeks')).toEqual({
      startsOn: '2026-12-15',
      endsOn: '2026-12-28',
    });
    expect(datesOf('2026-12-15', 'fourWeeks')).toEqual({
      startsOn: '2026-12-15',
      endsOn: '2027-01-11',
    });
    expect(datesOf('2026-12-15', 'eightWeeks')).toEqual({
      startsOn: '2026-12-15',
      endsOn: '2027-02-08',
    });
    expect(datesOf('2027-02-01', 'month')).toEqual({
      startsOn: '2027-02-01',
      endsOn: '2027-02-28',
    });
  });

  it('opens on today and 4 weeks, and a pick no longer offered goes back to it', () => {
    const starts = startChoices('2026-12-15');
    expect(pickedDates(FIRST_PICK, starts)).toEqual({
      startsOn: '2026-12-15',
      endsOn: '2027-01-11',
    });
    expect(pickedDates({ start: 'first', length: 'month' }, startChoices('2027-01-01'))).toEqual({
      startsOn: '2027-01-01',
      endsOn: '2027-01-31',
    });
    expect(pickWithin({ start: 'first', length: 'month' }, starts)).toEqual(FIRST_PICK);
    expect(pickWithin({ start: 'monday', length: 'eightWeeks' }, starts.slice(0, 1))).toEqual({
      start: 'first',
      length: 'eightWeeks',
    });
    expect(pickedDates(FIRST_PICK, [])).toBeNull();
  });
});

describe('the warm-up', () => {
  it('runs from today to the day before the season, at most 92 days, and needs two days', () => {
    expect(warmUpFor('2026-12-15', JANUARY)).toEqual({
      startsOn: '2026-12-15',
      endsOn: '2026-12-31',
    });
    expect(warmUpFor('2026-12-30', JANUARY)).toEqual({
      startsOn: '2026-12-30',
      endsOn: '2026-12-31',
    });
    expect(warmUpFor('2026-12-31', JANUARY)).toBeNull();
    expect(warmUpFor('2026-06-01', JANUARY)).toEqual({
      startsOn: '2026-06-01',
      endsOn: '2026-08-31',
    });
  });
});

describe("the owner's season actions", () => {
  it('offers the warm-up and a change of dates while the only season is to come', () => {
    const group = groupWith({ ...JANUARY, state: 'before' }, { nextSeason: null });
    expect(seasonActionsOf(group, '2026-12-15')).toEqual({
      warmUp: { startsOn: '2026-12-15', endsOn: '2026-12-31' },
      addNextFrom: null,
      change: {
        seasonId: 's-jan',
        dates: { startsOn: '2027-01-01', endsOn: '2027-01-31' },
        firstFree: '2026-12-15',
      },
    });
  });

  it('offers the next season while one runs with none to come, and once it has ended', () => {
    const running = groupWith({ ...JANUARY, state: 'running' }, { nextSeason: null });
    expect(seasonActionsOf(running, '2027-01-10')).toEqual({
      warmUp: null,
      addNextFrom: '2027-02-01',
      change: null,
    });
    const ended = groupWith({ ...JANUARY, state: 'ended' }, { nextSeason: null });
    expect(seasonActionsOf(ended, '2027-02-10').addNextFrom).toBe('2027-02-10');
  });

  it('offers a change of the next season’s dates, from the day after the running one ends', () => {
    const next = { id: 's-feb', startsOn: '2027-02-01', endsOn: '2027-02-28' };
    const group = groupWith({ ...JANUARY, state: 'running' }, { nextSeason: next });
    expect(seasonActionsOf(group, '2027-01-10')).toEqual({
      warmUp: null,
      addNextFrom: null,
      change: {
        seasonId: 's-feb',
        dates: { startsOn: '2027-02-01', endsOn: '2027-02-28' },
        firstFree: '2027-02-01',
      },
    });
  });

  it('lets the next season start from today while the server’s own warm-up runs before it', () => {
    const next = { id: 's-jan', startsOn: '2027-01-01', endsOn: '2027-01-31' };
    const warmUp = { id: 's-w', startsOn: '2026-12-15', endsOn: '2026-12-31', state: 'running' };
    const group = groupWith({ ...warmUp, warmUp: true }, { nextSeason: next });
    expect(seasonActionsOf(group, '2026-12-16').change?.firstFree).toBe('2026-12-16');
    const added = groupWith(warmUp, { nextSeason: next });
    expect(seasonActionsOf(added, '2026-12-16').change?.firstFree).toBe('2027-01-01');
  });

  it('offers a member nothing, nor an owner on a server that does not send the season’s id', () => {
    const member = groupWith({ ...JANUARY, state: 'before' }, { role: 'member', nextSeason: null });
    const none = { warmUp: null, addNextFrom: null, change: null };
    expect(seasonActionsOf(member, '2026-12-15')).toEqual(none);
    expect(seasonActionsOf(GroupSchema.parse(groupBody()), '2026-12-15')).toEqual(none);
  });
});

describe('the group read', () => {
  it('takes the season’s id and state and the next season, and reads an older answer without them', () => {
    const group = groupWith(
      { ...JANUARY, state: 'before' },
      { nextSeason: { id: 's-feb', startsOn: '2027-02-01', endsOn: '2027-02-28' } },
    );
    expect(group.season).toMatchObject({ id: 's-jan', state: 'before' });
    expect(group.nextSeason?.id).toBe('s-feb');
    const older = GroupSchema.parse(groupBody());
    expect(older.season.id).toBeUndefined();
    expect(older.nextSeason ?? null).toBeNull();
    expect(groupWith({ state: 'paused' }).season.state).toBeNull();
  });
});

describe('the season calls', () => {
  const answer = { status: 201, body: { group: groupBody() } };

  it('adds a season with its dates, the targets proposed and no forfeit', async () => {
    const server = fakeServer({ 'POST /v1/groups/current/seasons': answer });
    await addSeason(server.client, { startsOn: '2026-12-15', endsOn: '2026-12-31' });
    expect(server.bodies()).toEqual([
      {
        startsOn: '2026-12-15',
        endsOn: '2026-12-31',
        targets: { sessions: null, dryDays: null },
        forfeit: null,
      },
    ]);
  });

  it("moves a season's dates by its id, and says each refusal in words", async () => {
    const server = fakeServer({
      'PUT /v1/groups/current/seasons/s-jan/dates': { status: 200, body: { group: groupBody() } },
    });
    await moveSeason(server.client, 's-jan', { startsOn: '2027-01-04', endsOn: '2027-01-31' });
    expect(server.calls()).toEqual(['PUT /v1/groups/current/seasons/s-jan/dates']);
    expect(server.bodies()).toEqual([{ startsOn: '2027-01-04', endsOn: '2027-01-31' }]);
    const words: Record<string, string> = {
      season_overlaps: GROUP_REFUSALS.seasonOverlaps,
      season_waiting: GROUP_REFUSALS.seasonWaiting,
      season_started: GROUP_REFUSALS.seasonStarted,
      season_not_found: GROUP_REFUSALS.seasonNotFound,
    };
    for (const [code, said] of Object.entries(words)) {
      const refusing = fakeServer({ 'POST /v1/groups/current/seasons': refused(409, code) });
      const error = await addSeason(refusing.client, JANUARY).catch((caught: unknown) => caught);
      expect(refusalWords(error)).toBe(said);
    }
  });
});
