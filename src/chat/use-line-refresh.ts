// Reads again what a new line on the timeline is about (line-refresh.ts), for the group whose chat
// is open: the league after one of its lines, the group (its goal) and the person's switches after
// one of the goal's. A line the chat already held when it opened changes
// nothing; the newest one of each kind is read for once, however often the timeline is.

import { useQueryClient, type QueryKey } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { queryKeys } from '../api/query-keys';
import { GOAL_LINES, LEAGUE_LINES, newestLine, type LineType } from './line-refresh';
import type { ChatItem } from './schemas';

function useReadAfter(items: readonly ChatItem[], types: readonly LineType[], key: QueryKey) {
  const queryClient = useQueryClient();
  const mark = newestLine(items, types);
  const seen = useRef(mark);
  const at = useRef(key);
  at.current = key;
  useEffect(() => {
    if (mark === null || mark === seen.current) return;
    seen.current = mark;
    void queryClient.invalidateQueries({ queryKey: at.current });
  }, [mark, queryClient]);
}

export function useLineRefresh(groupId: string, items: readonly ChatItem[]): void {
  useReadAfter(items, LEAGUE_LINES, queryKeys.league(groupId));
  useReadAfter(items, GOAL_LINES, queryKeys.group(groupId));
  // another money sign in the goal takes the person's own figure out
  useReadAfter(items, GOAL_LINES, queryKeys.sharing(groupId));
}
