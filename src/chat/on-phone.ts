// What of the group chat the phone holds, cleared when the person is no longer in the group (they
// left, or were removed): the newest page in the cache (persisted, queryKeys.chat) and this
// session's posts in flight (use-chat.ts sessionPosts) and the chat's unsent words (drafts.ts
// forgetGroupDrafts), so they never come back on rejoining. Older pages and the poll's additions live in
// the chat screen's own state and go with it. The private coach threads are not the chat's and stay.
// Handed to src/leaving/on-phone.ts as its "clear this" steps. Pure over its ports.

import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import type { ClearStep } from '../leaving/on-phone';

export function chatClearSteps(
  queryClient: Pick<QueryClient, 'removeQueries'>,
  forgetPosts: () => void,
  forgetDrafts: () => void,
): readonly ClearStep[] {
  return [
    () => queryClient.removeQueries({ queryKey: queryKeys.chat() }),
    forgetPosts,
    forgetDrafts,
  ];
}
