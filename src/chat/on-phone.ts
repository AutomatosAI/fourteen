// What of a group's chat the phone holds, cleared when the person is no longer in that group (they
// left, or were removed): its newest page in the cache (persisted, queryKeys.chat with the group's
// id), this session's posts in flight for it (use-chat.ts sessionPosts) and its unsent words
// (drafts.ts forgetGroupDrafts), so they never come back on rejoining. Another group's chat is not
// touched (PRD-003 US-301). Older pages and the poll's additions live in the chat screen's own
// state and go with it. The private coach threads are not the chat's and stay. Handed to
// src/leaving/on-phone.ts as its "clear this" steps. Pure over its ports.

import type { QueryClient } from '@tanstack/react-query';

import { queryKeys } from '../api/query-keys';
import type { ClearStep } from '../leaving/on-phone';

export function chatClearSteps(
  queryClient: Pick<QueryClient, 'removeQueries'>,
  groupId: string,
  forgetPosts: (groupId: string) => void,
  forgetDrafts: (groupId: string) => void,
): readonly ClearStep[] {
  return [
    () => queryClient.removeQueries({ queryKey: queryKeys.chat(groupId) }),
    () => forgetPosts(groupId),
    () => forgetDrafts(groupId),
  ];
}
