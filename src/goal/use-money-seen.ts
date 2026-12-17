// Who sees the money kept (share-view.ts moneySeen), for Me's tile: the person's switches in each
// of their groups, read only for a person who agreed to the wording that names it.

import { useQueries } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { moreOffered, needsMoreConsent } from '../consent/health';
import { scopedClient } from '../group/scoped-client';
import { useMyGroups } from '../group/use-on-screen';
import { useMe } from '../onboarding/use-me';
import { readSharing } from '../sharing/api';
import { moneySeen } from './share-view';

export function useMoneySeen(): ReturnType<typeof moneySeen> {
  const client = useApiClient();
  const consent = useMe().data?.consent;
  const { groups, scope } = useMyGroups();
  const agreed = consent !== undefined && moreOffered(consent) && !needsMoreConsent(consent);
  const read = useQueries({
    queries: groups.map((group) => ({
      queryKey: queryKeys.sharing(group.id),
      queryFn: () => readSharing(scopedClient(client, scope && { ...scope, id: group.id })),
      enabled: agreed,
    })),
  });
  return moneySeen(
    agreed,
    read.map((each) => each.data),
  );
}
