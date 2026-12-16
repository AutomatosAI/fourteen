// The blocks through TanStack Query (api.ts). Blocking or unblocking reads the list again, the
// group chat's newest page (docs/api.md: a block or an unblock changes what the pages show; the
// open chat starts again from it), the book and Today; the boards are not filtered (the contract).
// A block first takes the member's items, plans and cheers off what the phone holds, at once, so
// they are gone even when the reads that follow cannot reach the server (src/leaving/group-data.ts).

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ApiClient } from '../api/client';
import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { useGroupClient } from '../group/use-on-screen';
import { dropMemberData, REFETCHED_ON_BLOCK } from '../leaving/group-data';
import { block, readBlocks, unblock } from './api';

/** The people blocked who are in any of the person's groups now, read again for each group's screen. */
export function useBlocks() {
  const { client, groupId } = useGroupClient();
  return useQuery({ queryKey: queryKeys.blocks(groupId), queryFn: () => readBlocks(client) });
}

function useBlockChange(
  change: (client: ApiClient, memberId: string) => Promise<void>,
  dropTheirs: boolean,
) {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => change(client, memberId),
    onSuccess: async (_answer, memberId) => {
      if (dropTheirs) await dropMemberData(queryClient, memberId);
      await Promise.all(
        [...REFETCHED_ON_BLOCK, queryKeys.blocks(), queryKeys.chat()].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      );
    },
  });
}

export function useBlock() {
  return useBlockChange(block, true);
}

export function useUnblock() {
  return useBlockChange(unblock, false);
}
