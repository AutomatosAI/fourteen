// Today leaves the widget note (US-308): each time the phone holds a new answer to GET /v1/today,
// the note is made from it, the boards and the person as the cache already holds them (no call of
// its own: skipToken), and the look the person picked, and left for the widgets if it changed
// (store.ts). Work from a session that has since ended leaves nothing (src/session/generation.ts).
// With several groups (PRD-003 US-301) the note is the group on screen's: its Today, its boards
// (its own key) and its name, written again when another group comes on screen; a group left takes
// the note off the home screen only when the note is that group's (clearWidgetFor).

import { skipToken, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { queryKeys } from '../api/query-keys';
import type { Boards } from '../boards/schemas';
import { NO_GROUP_KEY, useMyGroups } from '../group/use-on-screen';
import { liveNow } from '../session/generation';
import { useTheme } from '../styles/theme';
import type { Today } from '../today/schemas';
import { noteFrom } from './build';
import { appWidgets } from './shelf';

/** The group the note was last written for in this run of the app; null before, or once cleared. */
let writtenFor: string | null = null;

/**
 * A group left: the note comes off the home screen when it is that group's, or when this run of
 * the app has not written one (it may be). The next group's Today writes it again.
 */
export function clearWidgetFor(groupId: string): void {
  if (writtenFor !== null && writtenFor !== groupId) return;
  writtenFor = null;
  appWidgets.clear();
}

/** What the cache holds under a key, read without ever fetching it. */
function useCached<T>(queryKey: readonly unknown[]): T | undefined {
  return useQuery<T>({ queryKey, queryFn: skipToken }).data;
}

/** `today` is the group on screen's (useToday). */
export function useWidgetNote(today: Today | undefined, readAt: number): void {
  const { look } = useTheme();
  const onScreen = useMyGroups().onScreen;
  const id = onScreen?.id ?? null;
  // the same key the boards are read under for the group on screen (useGroupClient's)
  const boards = useCached<Boards>(queryKeys.boards(id ?? NO_GROUP_KEY));
  const live = useMemo(liveNow, []);
  const groupName = onScreen?.name ?? null;
  useEffect(() => {
    if (today === undefined || readAt === 0 || !live()) return;
    writtenFor = id;
    appWidgets.write(noteFrom({ today, boards, groupName, look, readAt }));
  }, [today, readAt, boards, id, groupName, look, live]);
}
