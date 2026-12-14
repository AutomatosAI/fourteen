// The blocks through TanStack Query (api.ts). Blocking or unblocking reads the list again; the
// boards are not filtered (the contract), so nothing else is read.

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ApiClient } from '../api/client';
import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { block, readBlocks, unblock } from './api';

export function useBlocks() {
  const client = useApiClient();
  return useQuery({ queryKey: queryKeys.blocks(), queryFn: () => readBlocks(client) });
}

function useBlockChange(change: (client: ApiClient, memberId: string) => Promise<void>) {
  const client = useApiClient();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (memberId: string) => change(client, memberId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.blocks() }),
  });
}

export function useBlock() {
  return useBlockChange(block);
}

export function useUnblock() {
  return useBlockChange(unblock);
}
