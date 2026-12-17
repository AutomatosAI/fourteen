// "Count me in": the card shows once in each league, whichever way it is answered, and comes back
// only for a new team; the switch; the wording first when the server asks for it; a failure leaves
// it as it was; nothing is kept once the person has left; and the answer goes with its group.

import { describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../api/errors';
import { ALWAYS_LIVE } from '../../session/generation';
import { PHONE_CHOICES } from '../../session/leave';
import type { Sharing } from '../../sharing/schemas';
import { SharingSchema, sharingBody } from '../../sharing/schemas';
import {
  askedWith,
  askedWithout,
  countNote,
  LEAGUE_ASK_STORAGE_KEY,
  LEAGUE_ASKED_FIRST,
  LeagueAskedSchema,
  showsCountAsk,
  showsCountSwitch,
} from '../ask';
import { setCounted } from '../count';
import { LEAGUE } from './fixtures';

const SHARING: Sharing = { checkIns: true, dryDays: true, tellOnCheckIn: true, league: false };
const ask = { groupId: 'g-1', league: LEAGUE, sharing: SHARING, asked: LEAGUE_ASKED_FIRST };

describe('the card each member sees once', () => {
  it('shows in a league that has not ended, to a person not counted', () => {
    expect(showsCountAsk(ask)).toBe(true);
    expect(showsCountAsk({ ...ask, league: { ...LEAGUE, state: 'before' } })).toBe(true);
    expect(showsCountAsk({ ...ask, league: { ...LEAGUE, state: 'ended' } })).toBe(false);
    expect(showsCountAsk({ ...ask, league: null })).toBe(false);
    expect(showsCountAsk({ ...ask, sharing: { ...SHARING, league: true } })).toBe(false);
  });

  it('shows nothing from a server before leagues, or before the switches are read', () => {
    expect(showsCountAsk({ ...ask, sharing: { ...SHARING, league: undefined } })).toBe(false);
    expect(showsCountAsk({ ...ask, sharing: undefined })).toBe(false);
  });

  it('once answered it stays away; a new league, or coming back, asks again', () => {
    const asked = askedWith(LEAGUE_ASKED_FIRST, 'g-1', 't-ours');
    expect(showsCountAsk({ ...ask, asked })).toBe(false);
    const again = {
      ...LEAGUE,
      teams: LEAGUE.teams.map((team) => (team.you ? { ...team, teamId: 't-new' } : team)),
    };
    expect(showsCountAsk({ ...ask, league: again, asked })).toBe(true);
    // another of the person's groups has its own answer
    expect(showsCountAsk({ ...ask, groupId: 'g-2', asked })).toBe(true);
  });

  it('keeps one answer a group, and forgets it with the group', () => {
    const asked = askedWith(askedWith(LEAGUE_ASKED_FIRST, 'g-1', 't-1'), 'g-1', 't-2');
    expect(asked).toEqual([{ groupId: 'g-1', teamId: 't-2' }]);
    const two = askedWith(asked, 'g-2', 't-9');
    expect(askedWithout(two, 'g-1')).toEqual([{ groupId: 'g-2', teamId: 't-9' }]);
    expect(LeagueAskedSchema.safeParse(two).success).toBe(true);
  });

  it('is none of the few choices that outlive a session: it goes on leaving and on delete all', () => {
    expect(PHONE_CHOICES).not.toContain(LEAGUE_ASK_STORAGE_KEY);
  });
});

describe('the switch', () => {
  it('shows in a league, and after it while still counted, for that takes them out of its table', () => {
    const ended = { ...LEAGUE, state: 'ended' as const };
    expect(showsCountSwitch(LEAGUE, SHARING)).toBe(true);
    expect(showsCountSwitch(ended, SHARING)).toBe(false);
    expect(showsCountSwitch(ended, { ...SHARING, league: true })).toBe(true);
    expect(showsCountSwitch(null, SHARING)).toBe(false);
    expect(showsCountSwitch(LEAGUE, { ...SHARING, league: undefined })).toBe(false);
  });

  it('tells the person alone why their score is not in it', () => {
    const on = { ...SHARING, league: true };
    expect(countNote(on)).toBeNull();
    expect(countNote({ ...on, steppedBack: true })).toBe('steppedBack');
    expect(countNote({ ...on, dryDays: false })).toBe('notSharing');
    expect(countNote({ ...SHARING, dryDays: false })).toBeNull();
  });

  it('is read from the sharing answer and never sent back in its PUT', () => {
    const read = SharingSchema.parse({ ...SHARING, league: true, goal: true });
    expect(read.league).toBe(true);
    expect(sharingBody(read)).toEqual({ checkIns: true, dryDays: true, tellOnCheckIn: true });
  });
});

describe('turning it on and off', () => {
  const ports = (put: () => Promise<void>, live = ALWAYS_LIVE) => ({
    put: vi.fn(put),
    note: vi.fn(),
    live,
  });

  it('notes the switch only once the server has it', async () => {
    const good = ports(async () => undefined);
    expect(await setCounted(good, true)).toEqual({ kind: 'done' });
    expect(good.put).toHaveBeenCalledWith(true);
    expect(good.note).toHaveBeenCalledWith(true);
  });

  it('asks for the wording first when the server says so', async () => {
    const error = new ApiError('forbidden', { status: 403, code: 'more_consent_required' });
    const asked = ports(() => Promise.reject(error));
    expect(await setCounted(asked, true)).toEqual({ kind: 'consent' });
    expect(asked.note).not.toHaveBeenCalled();
  });

  it('a failure leaves it as it was and is answered', async () => {
    const error = new ApiError('network');
    const failed = ports(() => Promise.reject(error));
    expect(await setCounted(failed, false)).toEqual({ kind: 'failed', error });
    expect(failed.note).not.toHaveBeenCalled();
  });

  it('keeps nothing once the person has left', async () => {
    const left = ports(
      async () => undefined,
      () => false,
    );
    await setCounted(left, true);
    expect(left.note).not.toHaveBeenCalled();
  });
});
