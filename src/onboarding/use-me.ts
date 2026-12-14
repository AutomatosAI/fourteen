// The person for this session, through TanStack Query (GET /v1/me, me.ts): the gate reads it, and
// each step refreshes it once its own call is done, so the gate moves on with the server's answer.

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { readMe } from './me';

export function useMe() {
  const client = useApiClient();
  return useQuery({ queryKey: queryKeys.me(), queryFn: () => readMe(client) });
}

/** Reads the person again, and the group with them: a step that changed either calls it. */
export function useRefreshPerson(): () => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.me() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.group() }),
    ]);
  }, [queryClient]);
}
