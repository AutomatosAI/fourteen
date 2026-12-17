// The two changes to the person's programmes, keep and delete, without the screen (use-programmes.ts
// wires them): what is sent, then the phone's own record and the list in the cache. The list is the
// person's alone and is kept on the phone (query-keys.ts), so an answer that comes after they have
// left writes nothing: one live check is taken as the change starts (onMutate) and asked before the
// record, the list and the read after it. Leaving clears the cache a moment before that check turns
// (src/session/leave.ts: the provider's sign-out is between), so a list the cache does not hold is
// never made here either: the next read brings it. Pure over its ports.

import type { QueryClient } from '@tanstack/react-query';

import type { ApiClient } from '../api/client';
import { queryKeys } from '../api/query-keys';
import { liveNow, type Live } from '../session/generation';
import type { CheckInType } from '../today/schemas';
import { deleteProgramme, keepProgramme } from './api';
import type { ProgrammeDraft, ProgrammeItem } from './schemas';

export type KeepInput = Readonly<{ draft: ProgrammeDraft; type: CheckInType }>;

type Started = Readonly<{ live: Live }>;

export type ChangePorts = Readonly<{
  client: ApiClient;
  queryClient: Pick<QueryClient, 'setQueryData' | 'invalidateQueries'>;
  /** The phone's own record of where the person is (steps/use-steps.ts). */
  noteKept: (id: string, kept: Readonly<{ type: CheckInType; replyId: string | null }>) => void;
  forget: (id: string) => void;
}>;

type List = readonly ProgrammeItem[];

const started = (): Started => ({ live: liveNow() });

function listOf({ queryClient }: ChangePorts) {
  const queryKey = queryKeys.programmes();
  return {
    change: (next: (was: List) => List) =>
      queryClient.setQueryData<List>(queryKey, (was) => (was === undefined ? was : next(was))),
    /** Settled, whatever the answer: read again, while the person is still here. */
    again: (context: Started | undefined) =>
      context?.live() === true ? queryClient.invalidateQueries({ queryKey }) : undefined,
  };
}

export function keepChange(ports: ChangePorts) {
  const list = listOf(ports);
  return {
    mutationFn: ({ draft }: KeepInput) => keepProgramme(ports.client, draft.programme),
    onMutate: started,
    onSuccess: (item: ProgrammeItem, { draft, type }: KeepInput, { live }: Started) => {
      if (!live()) return;
      ports.noteKept(item.id, { type, replyId: draft.replyId });
      list.change((was) => [item, ...was.filter((each) => each.id !== item.id)]);
    },
    onSettled: (_item: unknown, _error: unknown, _input: KeepInput, context?: Started) =>
      list.again(context),
  };
}

export function deleteChange(ports: ChangePorts) {
  const list = listOf(ports);
  return {
    mutationFn: (id: string) => deleteProgramme(ports.client, id),
    onMutate: started,
    onSuccess: (_answer: void, id: string, { live }: Started) => {
      if (!live()) return;
      ports.forget(id);
      list.change((was) => was.filter((each) => each.id !== id));
    },
    onSettled: (_answer: unknown, _error: unknown, _id: string, context?: Started) =>
      list.again(context),
  };
}
