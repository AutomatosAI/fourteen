// Sharing a week with a group: what happens when the group has dinners for it already.

import { describe, expect, it, vi } from 'vitest';

import examples from '../../../server/contract/group-dinners.json';
import { ApiError } from '../../api/errors';
import { GroupDinnersSchema, NO_GROUP_DINNERS, type GroupDinners } from '../schemas';
import { replaceShared, saysOf, shareWeek, type ShareCalls } from '../share';

const theirs = GroupDinnersSchema.parse(examples.answer);
const mine = theirs.kind === 'shared' ? { ...theirs, by: { ...theirs.by, you: true } } : theirs;
const refused = (status: number, code: string) => new ApiError('conflict', { status, code });
const already = refused(409, 'already_shared');

function calls(read: GroupDinners, first: unknown = already): ShareCalls {
  return {
    share: vi.fn(async (replace: boolean) => {
      if (!replace && first !== null) throw first;
      return theirs;
    }),
    read: vi.fn(async () => read),
  };
}

describe('sharing a week with a group', () => {
  it('shares when the group has none', async () => {
    const to = calls(NO_GROUP_DINNERS, null);
    expect(await shareWeek(to, { owner: false, again: false })).toMatchObject({ kind: 'shared' });
    expect(to.share).toHaveBeenCalledWith(false);
    expect(to.read).not.toHaveBeenCalled();
  });

  it('asks the owner before taking another’s place, saying whose', async () => {
    const to = calls(theirs);
    expect(await shareWeek(to, { owner: true, again: false })).toEqual({ kind: 'ask', by: 'Sam' });
    expect(to.share).toHaveBeenCalledTimes(1);
  });

  it('offers no replace to a member who may not', async () => {
    const result = await shareWeek(calls(theirs), { owner: false, again: false });
    expect(result).toEqual({ kind: 'not_yours', by: 'Sam' });
  });

  it('asks before the person’s own are replaced by a first press, not by Share again', async () => {
    const asked = await shareWeek(calls(mine), { owner: false, again: false });
    expect(asked).toEqual({ kind: 'ask_own' });
    const to = calls(mine);
    expect(await shareWeek(to, { owner: false, again: true })).toMatchObject({ kind: 'shared' });
    expect(to.share).toHaveBeenLastCalledWith(true);
  });

  it('says only that there are dinners when the two are apart by a block', async () => {
    const result = await shareWeek(calls(NO_GROUP_DINNERS), { owner: true, again: false });
    expect(result).toEqual({ kind: 'apart' });
  });

  it('asks without a name when the group’s are held back', async () => {
    const held = calls({ kind: 'held', id: 'd-1' });
    expect(await shareWeek(held, { owner: true, again: false })).toEqual({ kind: 'ask', by: null });
  });

  it.each([
    ['consent', refused(403, 'shared_consent_required')],
    ['none_kept', refused(404, 'not_found')],
    ['week_gone', refused(400, 'invalid_request')],
  ])('answers %s', async (kind, error) => {
    const result = await shareWeek(calls(NO_GROUP_DINNERS, error), { owner: false, again: false });
    expect(result).toEqual({ kind });
  });

  it('passes any other failure on for its words, and a refused replace as not theirs', async () => {
    const offline = new ApiError('network');
    const result = await shareWeek(calls(NO_GROUP_DINNERS, offline), {
      owner: false,
      again: false,
    });
    expect(result).toEqual({ kind: 'failed', error: offline });
    const to: ShareCalls = {
      share: async () => Promise.reject(refused(403, 'not_yours')),
      read: async () => theirs,
    };
    expect(await replaceShared(to)).toEqual({ kind: 'not_yours', by: null });
  });
});

describe('what a share says', () => {
  const words = () => 'No signal.';

  it('says whose are there before taking their place', () => {
    expect(saysOf({ kind: 'ask', by: 'Sam' }, 'Flat', words)).toEqual({
      kind: 'ask',
      body: 'Sam has already shared this week’s dinners with Flat. Yours would take their place. What people added to the list stays.',
    });
  });

  it('names who may change them, or only that there are some', () => {
    expect(saysOf({ kind: 'not_yours', by: 'Sam' }, 'Flat', words)).toMatchObject({
      kind: 'note',
      words: expect.stringContaining('Only they or the group’s owner'),
    });
    expect(saysOf({ kind: 'apart' }, 'Flat', words)).toEqual({
      kind: 'note',
      words: 'Flat has dinners for this week already.',
    });
  });

  it('keeps a failure in its own kind’s words, and leaves consent to the sheet', () => {
    const failed = saysOf({ kind: 'failed', error: null }, 'Flat', words);
    expect(failed).toEqual({ kind: 'note', words: 'No signal.' });
    expect(saysOf({ kind: 'consent' }, 'Flat', words)).toEqual({ kind: 'consent' });
  });
});
