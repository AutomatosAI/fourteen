// What Today, the boards and Me's month show before they have anything to draw (rule 6.4's named
// states): loading the first time; offline when the server cannot be reached, with Try again; for a
// person in no group any more (404 no_group), the way to start or join, which reads the person
// again so the gate takes them there; any other failure in its kind's words with Try again.

import type { UseQueryResult } from '@tanstack/react-query';
import CloudOff from 'lucide-react-native/icons/cloud-off';
import Users from 'lucide-react-native/icons/users';

import { isApiError } from '../api/errors';
import { START_OR_JOIN_COPY } from '../group/strings';
import { useRefreshPerson } from '../onboarding/use-me';
import { EmptyState, ErrorState, LoadingState, UI_COPY } from '../ui';
import { DAY_STATE_COPY } from './strings';

export type DayStatesProps = {
  readonly query: Pick<UseQueryResult<unknown>, 'isError' | 'error' | 'refetch'>;
  /** The loading words, the feature's own. */
  readonly loading: string;
};

export function DayStates({ query, loading }: DayStatesProps) {
  const refresh = useRefreshPerson();
  const retry = () => void query.refetch();
  if (!query.isError) return <LoadingState label={loading} />;
  if (isApiError(query.error) && query.error.code === 'no_group') {
    return (
      <EmptyState
        icon={Users}
        title={DAY_STATE_COPY.noGroupTitle}
        message={DAY_STATE_COPY.noGroupMessage}
        action={{ label: START_OR_JOIN_COPY.title, onPress: () => void refresh() }}
      />
    );
  }
  if (isApiError(query.error) && query.error.kind === 'network') {
    return (
      <EmptyState
        icon={CloudOff}
        title={DAY_STATE_COPY.offlineTitle}
        message={DAY_STATE_COPY.offlineMessage}
        action={{ label: UI_COPY.retry, onPress: retry }}
      />
    );
  }
  return <ErrorState error={query.error} onRetry={retry} />;
}
