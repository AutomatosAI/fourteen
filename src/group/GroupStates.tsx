// What a group screen shows before it has a group to draw (rule 6.4's named states): loading the
// first time; offline when the server cannot be reached, with Try again; for a person in no group
// any more (404 no_group), the way to start or join, which reads the person again so the gate
// takes them there; any other failure in its kind's words with Try again.

import type { UseQueryResult } from '@tanstack/react-query';
import CloudOff from 'lucide-react-native/icons/cloud-off';
import Users from 'lucide-react-native/icons/users';

import { isApiError } from '../api/errors';
import { useRefreshPerson } from '../onboarding/use-me';
import { EmptyState, ErrorState, LoadingState, UI_COPY } from '../ui';
import { refusalCode } from './refusals';
import type { Group } from './schemas';
import { GROUP_PLACE_COPY, GROUP_STATE_COPY, START_OR_JOIN_COPY } from './strings';

export function GroupStates({ query }: { readonly query: UseQueryResult<Group> }) {
  const refresh = useRefreshPerson();
  const retry = () => void query.refetch();
  if (!query.isError) return <LoadingState label={GROUP_STATE_COPY.loading} />;
  if (refusalCode(query.error) === 'no_group') {
    return (
      <EmptyState
        icon={Users}
        title={GROUP_PLACE_COPY.noGroupTitle}
        message={GROUP_PLACE_COPY.noGroupMessage}
        action={{ label: START_OR_JOIN_COPY.title, onPress: () => void refresh() }}
      />
    );
  }
  if (isApiError(query.error) && query.error.kind === 'network') {
    return (
      <EmptyState
        icon={CloudOff}
        title={GROUP_STATE_COPY.offlineTitle}
        message={GROUP_STATE_COPY.offlineMessage}
        action={{ label: UI_COPY.retry, onPress: retry }}
      />
    );
  }
  return <ErrorState error={query.error} onRetry={retry} />;
}
