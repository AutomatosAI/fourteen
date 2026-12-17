// Keeping and deleting a programme against the person leaving (changes.ts): an answer that comes
// after the session ended writes nothing to the query cache, its persisted copy or the phone's own
// record, so the next person on the phone never reads another's programme; and while they are here
// the list and the record change at once.

import { MutationObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import type { ApiClient } from '../../api/client';
import { clearQueryCache, createQueryClient, createQueryPersister } from '../../api/query-client';
import { queryKeys } from '../../api/query-keys';
import { advanceGeneration } from '../../session/generation';
import { memoryStorage } from '../../storage/encrypted-storage';
import { deleteChange, keepChange, type ChangePorts } from '../changes';
import { ProgrammesSchema } from '../schemas';
import { PROGRAMME, programmeItem } from './fixtures';

const KEY = queryKeys.programmes();
const NEW = ProgrammesSchema.parse({ programmes: [programmeItem({ id: 'p-new' })] })[0]!;
const OLD = ProgrammesSchema.parse({ programmes: [programmeItem({ id: 'p-old' })] })[0]!;
const THEIRS = ProgrammesSchema.parse({ programmes: [programmeItem({ id: 'p-theirs' })] })[0]!;
const INPUT = { draft: { programme: PROGRAMME, replyId: 'r-1' }, type: 'strength' } as const;

/** A phone holding one programme, and a server that answers only when told to. */
function phone() {
  let settle: (how: 'answer' | 'fail') => void = () => undefined;
  const request = vi.fn(
    () =>
      new Promise((resolve, reject) => {
        settle = (how) => (how === 'answer' ? resolve(NEW) : reject(new Error('refused')));
      }),
  );
  const queryClient = createQueryClient();
  queryClient.setQueryData(KEY, [OLD]);
  const again = vi.spyOn(queryClient, 'invalidateQueries');
  const noteKept = vi.fn();
  const forget = vi.fn();
  const client = { request } as unknown as ApiClient;
  const ports: ChangePorts = { client, queryClient, noteKept, forget };
  const run = {
    keep: () => new MutationObserver(queryClient, keepChange(ports)).mutate(INPUT),
    remove: () => new MutationObserver(queryClient, deleteChange(ports)).mutate(OLD.id),
  };
  const asked = () => vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1));
  const signOutClears = () => clearQueryCache(queryClient, createQueryPersister(memoryStorage()));
  const kept = () => queryClient.getQueryData(KEY);
  const answer = (how: 'answer' | 'fail') => settle(how);
  return { run, asked, answer, signOutClears, kept, queryClient, again, noteKept, forget };
}

const CHANGES = ['keep', 'remove'] as const;

describe('a change while the person is here', () => {
  it('keeps the new one first, notes it on the phone, and reads the list again', async () => {
    const { run, asked, answer, kept, again, noteKept } = phone();
    const keeping = run.keep();
    await asked();
    answer('answer');
    await keeping;
    expect(kept()).toEqual([NEW, OLD]);
    expect(noteKept).toHaveBeenCalledWith(NEW.id, { type: 'strength', replyId: 'r-1' });
    expect(again).toHaveBeenCalledWith({ queryKey: KEY });
  });

  it('takes a deleted one off, with its steps', async () => {
    const { run, asked, answer, kept, again, forget } = phone();
    const removing = run.remove();
    await asked();
    answer('answer');
    await removing;
    expect(kept()).toEqual([]);
    expect(forget).toHaveBeenCalledWith(OLD.id);
    expect(again).toHaveBeenCalledTimes(1);
  });
});

describe.each(CHANGES)('%s answered after the session ended', (change) => {
  it('leaves nothing in the cache, and reads nothing again', async () => {
    const { run, asked, answer, signOutClears, queryClient, again, noteKept, forget } = phone();
    const going = run[change]();
    await asked();
    await signOutClears();
    advanceGeneration();
    answer('answer');
    await going;
    expect(queryClient.getQueryCache().getAll()).toEqual([]);
    expect(again).not.toHaveBeenCalled();
    expect(noteKept).not.toHaveBeenCalled();
    expect(forget).not.toHaveBeenCalled();
  });

  it('leaves the next person’s list as it was', async () => {
    const { run, asked, answer, signOutClears, queryClient, kept } = phone();
    const going = run[change]();
    await asked();
    await signOutClears();
    advanceGeneration();
    queryClient.setQueryData(KEY, [THEIRS]);
    answer('answer');
    await going;
    expect(kept()).toEqual([THEIRS]);
  });

  it('makes no list while the sign-out is still going: cleared, the check not yet turned', async () => {
    const { run, asked, answer, signOutClears, queryClient } = phone();
    const going = run[change]();
    await asked();
    await signOutClears();
    answer('answer');
    await going;
    expect(queryClient.getQueryCache().getAll()).toEqual([]);
  });

  it('a refusal then reads nothing again either', async () => {
    const { run, asked, answer, signOutClears, again } = phone();
    const going = run[change]();
    await asked();
    await signOutClears();
    advanceGeneration();
    answer('fail');
    await expect(going).rejects.toThrow('refused');
    expect(again).not.toHaveBeenCalled();
  });
});
