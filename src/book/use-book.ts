// The book through TanStack Query (api.ts): one read of the person's own and the group's, and the
// changes, each reading the book again after so every screen shows what the server holds. The
// group's part is the group on screen's (src/group/use-on-screen.ts); an item can be shared into
// any of the person's groups, named on the change (`groupId`), and every group's copy of the book
// is read again after a change.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { scopedClient } from '../group/scoped-client';
import { useGroupClient, useMyGroups } from '../group/use-on-screen';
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
  const { client, groupId } = useGroupClient();
  return useQuery({ queryKey: queryKeys.book(groupId), queryFn: () => readBook(client) });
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

export type ItemChangeInput = Readonly<{
  change: ItemChange;
  id: string;
  /** The group a share, a take-out or a copy is about: the one on screen when left out. */
  groupId?: string;
}>;

export function useItemChange() {
  const client = useApiClient();
  const { scope } = useMyGroups();
  const again = useReadAgain();
  return useMutation({
    mutationFn: async (input: ItemChangeInput) => {
      const aimed = scope === null ? null : { ...scope, id: input.groupId ?? scope.id };
      await CHANGES[input.change](scopedClient(client, aimed), input.id);
    },
    onSettled: again,
  });
}
