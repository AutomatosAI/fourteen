// The group on screen through the app (on-screen.ts): the person's groups from GET /v1/me, the
// one picked last (kept in the encrypted store for the person signed in, so the phone remembers
// it), the one client aimed at that group (scoped-client.ts) and the marks seen for each group's
// dot. Every hook about one group (Today, the boards, the month, the chat, the switches, the book)
// reads its group here and ends its key with it, so a change of group never shows another group's
// data: the new group's keys are read, or loaded. The person is read quietly here (no refetch on
// mount or focus: the onboarding gate's own read refreshes it). The store entries go with
// everything else when the session is left (src/session/leave.ts) and with delete all; leaving one
// group drops its mark (src/leaving). Tests never import this file (it opens the native store):
// they test on-screen.ts and scoped-client.ts.

import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';

import type { ApiClient } from '../api/client';
import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { useAuthSession } from '../auth/AuthRoot';
import { keptEntry, useKept } from '../lib/use-kept';
import { readMe, type Me } from '../onboarding/me';
import {
  MARKS_STORAGE_KEY,
  MarksSchema,
  ON_SCREEN_STORAGE_KEY,
  PickedSchema,
  groupsOf,
  hasNews,
  marksFor,
  marksListed,
  marksRead,
  marksWithout,
  onScreenOf,
  pickedFor,
  scopeOf,
  type GroupScope,
  type Marks,
  type MyGroup,
} from './on-screen';
import { scopedClient } from './scoped-client';

const pickedEntry = keptEntry(ON_SCREEN_STORAGE_KEY, PickedSchema, null);
const marksEntry = keptEntry(MARKS_STORAGE_KEY, MarksSchema, null);

/** The key a group-scoped read uses while the person is in no group: never a family's prefix. */
export const NO_GROUP_KEY = 'none';

/** The person as the cache holds them, read without asking the server again on every mount. */
function useQuietMe(): Me | undefined {
  const client = useApiClient();
  return useQuery({
    queryKey: queryKeys.me(),
    queryFn: () => readMe(client),
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  }).data;
}

export type MyGroups = Readonly<{
  /** The person's groups, the one joined first first; [] while unknown or in none. */
  groups: readonly MyGroup[];
  /** The group on screen; null while unknown or in none. */
  onScreen: MyGroup | null;
  /** What a call about the group on screen goes with. */
  scope: GroupScope | null;
  /** Two or more: the switcher shows, and each choice names its group. */
  several: boolean;
}>;

const NONE: MyGroups = Object.freeze({ groups: [], onScreen: null, scope: null, several: false });

function useOwner(): string | null {
  return useAuthSession().ownerId;
}

/** The person's groups and the one on screen. */
export function useMyGroups(): MyGroups {
  const me = useQuietMe();
  const owner = useOwner();
  const kept = useKept(pickedEntry);
  return useMemo(() => {
    if (me === undefined) return NONE;
    const picked = pickedFor(kept, owner);
    const groups = groupsOf(me);
    return {
      groups,
      onScreen: onScreenOf(groups, picked),
      scope: scopeOf(me, picked),
      several: groups.length > 1,
    };
  }, [me, owner, kept]);
}

/** Puts a group on screen, and keeps it for the next launch. */
export function usePickGroup(): (groupId: string) => void {
  const owner = useOwner();
  return useCallback(
    (groupId: string) => {
      if (owner !== null) pickedEntry.set({ owner, groupId });
    },
    [owner],
  );
}

export type GroupClient = Readonly<{
  client: ApiClient;
  /** The group on screen's id, for a key's last segment; NO_GROUP_KEY while in none. */
  groupId: string;
}>;

/** The one client aimed at a group: the one on screen, or the one named (a choice on a sheet). */
export function useGroupClient(named?: string): GroupClient {
  const client = useApiClient();
  const { scope } = useMyGroups();
  const aimed = scope === null || named === undefined ? scope : { ...scope, id: named };
  const id = aimed?.id ?? null;
  const send = aimed?.send ?? false;
  return useMemo(
    () => ({
      client: scopedClient(client, id === null ? null : { id, send }),
      groupId: id ?? NO_GROUP_KEY,
    }),
    [client, id, send],
  );
}

export type GroupMarks = Readonly<{
  /** Whether a group's chat changed since this phone last saw it. */
  news: (group: MyGroup) => boolean;
}>;

/** The dots: every group listed starts from its mark, and a group left is forgotten. */
export function useGroupMarks(): GroupMarks {
  const owner = useOwner();
  const kept = useKept(marksEntry);
  const { groups } = useMyGroups();
  const marks = marksFor(kept, owner);
  useEffect(() => {
    if (owner === null || groups.length === 0) return;
    const next = marksListed(marks, groups);
    if (next !== marks) marksEntry.set({ owner, marks: next });
  }, [owner, groups, marks]);
  return useMemo(() => ({ news: (group: MyGroup) => hasNews(group, marks) }), [marks]);
}

function changeMarks(owner: string | null, change: (marks: Marks) => Marks): void {
  if (owner === null) return;
  const marks = marksFor(marksEntry.get(), owner);
  const next = change(marks);
  if (next !== marks) marksEntry.set({ owner, marks: next });
}

/** While the group's chat is on screen, its mark now is the last one this phone saw. */
export function useChatSeen(groupId: string, onScreen: boolean): void {
  const owner = useOwner();
  const { groups } = useMyGroups();
  const group = groups.find((each) => each.id === groupId) ?? null;
  useEffect(() => {
    if (!onScreen || group === null) return;
    changeMarks(owner, (marks) => marksRead(marks, group));
  }, [onScreen, owner, group]);
}

/** Forgets what the phone keeps of a group the person is no longer in: its mark, and the pick. */
export function forgetGroupOnPhone(owner: string | null, groupId: string): void {
  changeMarks(owner, (marks) => marksWithout(marks, groupId));
  const picked = pickedEntry.get();
  if (picked !== null && picked.groupId === groupId) pickedEntry.set(null);
}

export { useOwner as useGroupOwner };
