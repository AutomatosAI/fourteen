// The onboarding gate's watch on the person's groups (no-longer-in.ts): the groups the phone last
// saw are kept in the encrypted store, so a removal is noticed at the next read of GET /v1/me, this
// launch or the next. Each one gone is cleared from the phone (on-phone.ts, with the chat's own
// steps: that group's only, PRD-003 US-301) and, unless the person left it themselves on this
// phone (useLeaveGroup marks it), "You're no longer in {group}." is said: on start or join for the
// rest of the session when it was their last, else once, in passing. The line and the mark are the session's: a new person
// (src/session/generation.ts) starts with neither, and a group seen again ends both (noticeAfter).
// Tests never import this file (it opens the native store and the notifications): they test
// no-longer-in.ts.

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useSyncExternalStore } from 'react';

import { forgetGroupNights } from '../big-nights/use-nights';
import { useChatClearing } from '../chat/use-chat';
import { logger } from '../lib/logger';
import { memoryStore } from '../lib/memory-store';
import { keptEntry } from '../lib/use-kept';
import type { Me } from '../onboarding/me';
import { cancelAllReminders } from '../reminders/native';
import { currentGeneration } from '../session/generation';
import { appStorage } from '../storage/mmkv';
import { forgetGroupShare } from '../weight/use-weight';
import { groupsOf } from '../group/on-screen';
import { forgetGroupOnPhone, useGroupOwner } from '../group/use-on-screen';
import { useToast } from '../ui';
import { clearWidgetFor } from '../widgets/use-widget-note';
import {
  LAST_GROUP_STORAGE_KEY,
  LastGroupSchema,
  joinedOne,
  noticeAfter,
  watchGroups,
  type GroupLost,
  type GroupNotice,
} from './no-longer-in';
import { groupSteps } from './group-steps';
import { clearGroupFromPhone, type ClearStep } from './on-phone';
import { LEAVING_COPY } from './strings';

const lastGroups = keptEntry(LAST_GROUP_STORAGE_KEY, LastGroupSchema, null);

type Notice = GroupNotice & Readonly<{ generation: number }>;

const notice = memoryStore<Notice>({ generation: 0, line: null, leftHere: null });

/** The session's notice; a notice from an earlier session reads as none. */
function current(): Notice {
  const held = notice.get();
  const generation = currentGeneration();
  return held.generation === generation ? held : { generation, line: null, leftHere: null };
}

function change(next: Partial<GroupNotice>): void {
  notice.update(() => ({ ...current(), ...next }));
}

/** The person left this group themselves, on this phone: no line, and it is cleared already. */
export function markLeftHere(groupId: string): void {
  change({ leftHere: groupId });
}

/** "You're no longer in {group}." for start or join; null when there is nothing to say. */
export function useNoLongerIn(): string | null {
  const read = () => current().line;
  return useSyncExternalStore(notice.subscribe, read, read);
}

/** Watches the person's groups as GET /v1/me answers them; mounted once, in the onboarding gate. */
export function useWatchGroup(me: Me | undefined): void {
  const queryClient = useQueryClient();
  const chatClearing = useChatClearing();
  const owner = useGroupOwner();
  const toast = useToast();
  const now = useMemo(
    () => (me === undefined ? null : groupsOf(me).map(({ id, name }) => ({ id, name }))),
    [me],
  );
  useEffect(() => {
    if (now === null) return;
    const seen = lastGroups.get() ?? [];
    const step = watchGroups(seen, now, current().leftHere);
    if (step.kind === 'same') return;
    const before = current().line;
    change(noticeAfter(current(), step, joinedOne(seen, step)));
    lastGroups.set([...step.seen]);
    const told = current().line;
    if (now.length > 0 && told !== null && told !== before)
      toast.show(LEAVING_COPY.noLongerIn(told));
    const doomed = step.lost.filter((group) => group.clear);
    void clearLost(doomed, now.length > 0, { queryClient, chatClearing, owner });
  }, [now, queryClient, chatClearing, owner, toast]);
}

type ClearPorts = Readonly<{
  queryClient: ReturnType<typeof useQueryClient>;
  chatClearing: (groupId: string) => readonly ClearStep[];
  owner: string | null;
}>;

/** Each group lost off the phone, one after another; what is the person's stays while others are left. */
async function clearLost(
  lost: readonly GroupLost[],
  othersLeft: boolean,
  ports: ClearPorts,
): Promise<void> {
  for (const group of lost) {
    forgetGroupOnPhone(ports.owner, group.id);
    const failed = await clearGroupFromPhone({
      queryClient: ports.queryClient,
      storage: appStorage,
      cancelReminder: cancelAllReminders,
      alsoClear: [...ports.chatClearing(group.id), ...groupSteps(group.id)],
      groupId: group.id,
      othersLeft,
      forgetShare: forgetGroupShare,
      forgetNights: forgetGroupNights,
      clearWidget: () => clearWidgetFor(group.id),
    });
    if (failed > 0) logger.warn('[leaving] a group the person is no longer in was not all cleared');
  }
}
