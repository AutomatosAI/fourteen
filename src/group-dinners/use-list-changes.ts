// Adding a thing to the group's list, taking one off and taking the dinners back, through TanStack
// Query (api.ts). Each needs the server: only ticks wait for it (outbox.ts).

import { useMutation } from '@tanstack/react-query';

import { useGroupClient } from '../group/use-on-screen';
import { liveNow } from '../session/generation';
import { addToList, stopSharingDinners, takeOffList } from './api';
import { NO_GROUP_DINNERS, type AddBody } from './schemas';
import { useGroupDinnerChanges } from './use-group-dinners';
import { withItem, withoutItem } from './view';

export function useAddThing(week: string) {
  const { client, groupId } = useGroupClient();
  const { apply } = useGroupDinnerChanges();
  return useMutation({
    onMutate: () => liveNow(),
    mutationFn: (body: AddBody) => addToList(client, week, body),
    onSuccess: (item, _body, live) =>
      apply({ week, groupId }, (was) => was && withItem(was, item), live),
  });
}

export function useTakeOff(week: string) {
  const { client, groupId } = useGroupClient();
  const { apply } = useGroupDinnerChanges();
  return useMutation({
    onMutate: () => liveNow(),
    mutationFn: (itemId: string) => takeOffList(client, week, itemId),
    onSuccess: (_answer, itemId, live) =>
      apply({ week, groupId }, (was) => was && withoutItem(was, itemId), live),
  });
}

export function useTakeBack(week: string) {
  const { client, groupId } = useGroupClient();
  const { apply, reread } = useGroupDinnerChanges();
  return useMutation({
    onMutate: () => liveNow(),
    mutationFn: () => stopSharingDinners(client, week),
    onSuccess: async (_answer, _asked, live) => {
      await apply({ week, groupId }, () => NO_GROUP_DINNERS, live);
      await reread({ week, groupId });
    },
  });
}
