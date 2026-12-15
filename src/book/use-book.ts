// The book through TanStack Query (api.ts): one read of the person's own and the group's, and the
// changes, each reading the book again after so every screen shows what the server holds.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import {
  copyToMine,
  deleteFromBook,
  keepInBook,
  readBook,
  shareWithGroup,
  takeOutOfGroupBook,
} from './api';
import type { Content } from './content';
import type { By } from './schemas';

export function useBook() {
  const client = useApiClient();
  return useQuery({ queryKey: queryKeys.book(), queryFn: () => readBook(client) });
}

function useReadAgain() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.book() });
}

export function useKeep() {
  const client = useApiClient();
  const again = useReadAgain();
  return useMutation({
    mutationFn: (input: Readonly<{ content: Content; by: By }>) =>
      keepInBook(client, input.content, input.by),
    onSettled: again,
  });
}

/** One change to an item by its id: delete, share, take out, or copy into the person's own. */
export type ItemChange = 'remove' | 'share' | 'unshare' | 'copy';

const CHANGES = {
  remove: deleteFromBook,
  share: shareWithGroup,
  unshare: takeOutOfGroupBook,
  copy: copyToMine,
} as const;

export function useItemChange() {
  const client = useApiClient();
  const again = useReadAgain();
  return useMutation({
    mutationFn: async (input: Readonly<{ change: ItemChange; id: string }>) => {
      await CHANGES[input.change](client, input.id);
    },
    onSettled: again,
  });
}
