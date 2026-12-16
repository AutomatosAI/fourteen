// Today leaves the widget note (US-308): each time the phone holds a new answer to GET /v1/today,
// the note is made from it, the boards and the person as the cache already holds them (no call of
// its own: skipToken), and the look the person picked, and left for the widgets if it changed
// (store.ts). Work from a session that has since ended leaves nothing (src/session/generation.ts).

import { skipToken, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { queryKeys } from '../api/query-keys';
import type { Boards } from '../boards/schemas';
import type { Me } from '../onboarding/me';
import { liveNow } from '../session/generation';
import { useTheme } from '../styles/theme';
import type { Today } from '../today/schemas';
import { noteFrom } from './build';
import { appWidgets } from './shelf';

/** What the cache holds under a key, read without ever fetching it. */
function useCached<T>(queryKey: readonly unknown[]): T | undefined {
  return useQuery<T>({ queryKey, queryFn: skipToken }).data;
}

export function useWidgetNote(today: Today | undefined, readAt: number): void {
  const { look } = useTheme();
  const boards = useCached<Boards>(queryKeys.boards());
  const me = useCached<Me>(queryKeys.me());
  const live = useMemo(liveNow, []);
  const groupName = me?.group?.name ?? null;
  useEffect(() => {
    if (today === undefined || readAt === 0 || !live()) return;
    appWidgets.write(noteFrom({ today, boards, groupName, look, readAt }));
  }, [today, readAt, boards, groupName, look, live]);
}
