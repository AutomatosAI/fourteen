// The next season's own targets and forfeit while a warm-up runs (PRD-002 US-201): the group and
// the invite preview read with and without them (a server older than the app), a change sent with
// the season's id, the words for a first day that has gone by and a season that has ended, the
// group and Today read again after a refused add or move, the dates sheet following the actions as
// they now stand, and a second warm-up offered in the gap before the season to come.

import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';

import { queryKeys } from '../../api/query-keys';
import { fakeServer, refused } from '../../onboarding/__tests__/fake-server';
import { addSeason, changeGroup, previewInvite } from '../api';
import { refusalWords } from '../refusals';
import { GroupSchema, InvitePreviewSchema, type Group } from '../schemas';
import { dayAndMonth } from '../season';
import {
  datesEditingOf,
  nextTermsOf,
  NO_ACTIONS,
  seasonActionsOf,
  stillOffered,
} from '../season-actions';
import { readSeasonsAgain } from '../season-refresh';
import { GROUP_REFUSALS, JOIN_COPY, SEASON_ACTIONS_COPY } from '../strings';
import { groupBody } from './fixtures';

const WARM_UP = { id: 's-warm', state: 'running', startsOn: '2026-12-15', endsOn: '2026-12-31' };
const TERMS = {
  targets: { sessions: { value: 40, proposed: false }, dryDays: { value: 62, proposed: true } },
  forfeit: 'Loser cooks.',
};
const JANUARY = { id: 's-jan', startsOn: '2027-01-01', endsOn: '2027-01-31' };

function groupWith(season: object, extra: object = {}): Group {
  const body = groupBody();
  return GroupSchema.parse({ ...body, season: { ...body.season, ...season }, ...extra });
}

const PREVIEW = {
  groupName: 'January, lads',
  ownerName: 'Tom',
  memberNames: ['Tom'],
  people: 1,
  full: false,
  forfeit: null,
};

describe("the next season's terms", () => {
  it('are read from the group, and absent from an older server or one that sends them wrong', () => {
    expect(nextTermsOf(groupWith(WARM_UP, { nextSeason: { ...JANUARY, ...TERMS } }))).toEqual(
      TERMS,
    );
    expect(nextTermsOf(groupWith(WARM_UP, { nextSeason: JANUARY }))).toBeNull();
    const wrong = groupWith(WARM_UP, { nextSeason: { ...JANUARY, targets: 'many', forfeit: 3 } });
    expect(wrong.nextSeason).toMatchObject({ id: 's-jan', targets: null, forfeit: null });
    expect(nextTermsOf(wrong)).toBeNull();
    expect(nextTermsOf(groupWith(WARM_UP))).toBeNull();
    expect(SEASON_ACTIONS_COPY.from(dayAndMonth('2027-01-01'))).toBe('From 1 January');
  });

  it('are changed with the season named by its id', async () => {
    const server = fakeServer({
      'PATCH /v1/groups/current': { status: 200, body: { group: groupBody() } },
    });
    await changeGroup(server.client, { seasonId: 's-jan', forfeit: 'Loser cooks.' });
    await changeGroup(server.client, { seasonId: 's-jan', targets: { sessions: 40 } });
    expect(server.bodies()).toEqual([
      { seasonId: 's-jan', forfeit: 'Loser cooks.' },
      { seasonId: 's-jan', targets: { sessions: 40 } },
    ]);
  });
});

describe('the invite preview', () => {
  it("reads the next season's dates and forfeit, and an older answer without them", async () => {
    const next = { startsOn: '2027-01-01', endsOn: '2027-01-31', forfeit: 'Loser cooks.' };
    const server = fakeServer({
      'GET /v1/invites/K7M2QX': { status: 200, body: { ...PREVIEW, nextSeason: next } },
    });
    expect((await previewInvite(server.client, 'K7M2QX')).nextSeason).toEqual(next);
    expect(InvitePreviewSchema.parse(PREVIEW).nextSeason ?? null).toBeNull();
    expect(
      InvitePreviewSchema.parse({ ...PREVIEW, nextSeason: { startsOn: 'soon' } }).nextSeason,
    ).toBeNull();
    expect(JOIN_COPY.nextSeason('1 to 31 January')).toBe('Next season: 1 to 31 January');
  });
});

describe('a refused add or move', () => {
  it('says a first day that has gone by and a season that has ended in words', async () => {
    const words: Record<string, string> = {
      season_date_passed: GROUP_REFUSALS.seasonDatePassed,
      season_ended: GROUP_REFUSALS.seasonEnded,
    };
    for (const [code, said] of Object.entries(words)) {
      const server = fakeServer({ 'POST /v1/groups/current/seasons': refused(409, code) });
      const error = await addSeason(server.client, WARM_UP).catch((caught: unknown) => caught);
      expect(refusalWords(error)).toBe(said);
    }
  });

  it('reads the group and Today again, and nothing else', async () => {
    const client = new QueryClient();
    for (const key of [queryKeys.group(), queryKeys.today(), queryKeys.boards()])
      client.setQueryData(key, {});
    await readSeasonsAgain(client);
    expect(client.getQueryState(queryKeys.group())?.isInvalidated).toBe(true);
    expect(client.getQueryState(queryKeys.today())?.isInvalidated).toBe(true);
    expect(client.getQueryState(queryKeys.boards())?.isInvalidated).toBe(false);
    client.clear();
  });
});

describe('the dates sheet', () => {
  it("follows the group's date when it moves on, and closes once what it was for is gone", () => {
    const group = groupWith({ ...JANUARY, state: 'before' }, { nextSeason: null });
    const before = seasonActionsOf(group, '2026-12-14');
    const after = seasonActionsOf(group, '2026-12-15');
    expect(datesEditingOf('change', before)).toEqual({
      kind: 'change',
      seasonId: 's-jan',
      firstFree: '2026-12-14',
    });
    expect(datesEditingOf('change', after)).toEqual({
      kind: 'change',
      seasonId: 's-jan',
      firstFree: '2026-12-15',
    });
    expect(after.warmUp).toEqual({ startsOn: '2026-12-15', endsOn: '2026-12-31' });
    expect(datesEditingOf('next', after)).toBeNull();
    expect(stillOffered('warmUp', after)).toBe(true);
    expect(stillOffered('warmUp', NO_ACTIONS)).toBe(false);
    expect(stillOffered('change', NO_ACTIONS)).toBe(false);
    expect(stillOffered(null, NO_ACTIONS)).toBe(true);
  });
});

describe('a second warm-up', () => {
  it('is offered in the gap between an ended warm-up and the season to come', () => {
    const gap = groupWith({ ...JANUARY, state: 'before' }, { nextSeason: null });
    expect(seasonActionsOf(gap, '2026-12-22').warmUp).toEqual({
      startsOn: '2026-12-22',
      endsOn: '2026-12-31',
    });
  });
});
