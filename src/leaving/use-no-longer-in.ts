// The onboarding gate's watch on the person's group (no-longer-in.ts): the group the phone last
// saw is kept in the encrypted store, so a removal is noticed at the next read of GET /v1/me, this
// launch or the next. When it is gone, or another group has taken its place, the phone clears the
// group (on-phone.ts, with the chat's own steps) and start or join says "You're no longer in
// {group}." for the rest of the session, unless the person left it themselves on this phone
// (useLeaveGroup marks it). The line and the mark are the session's: a new person
// (src/session/generation.ts) starts with neither, and a group seen again ends both (noticeAfter).
// Tests never import this file (it opens the native store and the notifications): they test
// no-longer-in.ts.

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';

import { useChatClearing } from '../chat/use-chat';
import { logger } from '../lib/logger';
import { memoryStore } from '../lib/memory-store';
import { keptEntry } from '../lib/use-kept';
import type { Me } from '../onboarding/me';
import { cancelReminder } from '../reminders/native';
import { currentGeneration } from '../session/generation';
import { appStorage } from '../storage/mmkv';
import { appWidgets } from '../widgets/shelf';
import {
  LAST_GROUP_STORAGE_KEY,
  LastGroupSchema,
  groupChanged,
  noticeAfter,
  watchGroup,
  type GroupNotice,
} from './no-longer-in';
import { clearGroupFromPhone } from './on-phone';

const lastGroup = keptEntry(LAST_GROUP_STORAGE_KEY, LastGroupSchema, null);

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

/** Watches the person's group as GET /v1/me answers it; mounted once, in the onboarding gate. */
export function useWatchGroup(me: Me | undefined): void {
  const queryClient = useQueryClient();
  const chatClearing = useChatClearing();
  const known = me !== undefined;
  const id = me?.group?.id ?? null;
  const name = me?.group?.name ?? null;
  useEffect(() => {
    if (!known) return;
    const now = id === null || name === null ? null : { id, name };
    const seen = lastGroup.get();
    const step = watchGroup(seen, now, current().leftHere);
    if (step.kind === 'same') return;
    change(noticeAfter(current(), step));
    lastGroup.set(step.kind === 'seen' ? step.group : null);
    const clear = step.kind === 'seen' ? groupChanged(seen, now) : step.clear;
    if (!clear) return;
    void clearGroupFromPhone({
      queryClient,
      storage: appStorage,
      cancelReminder,
      alsoClear: chatClearing,
      clearWidget: appWidgets.clear,
    }).then((failed) => {
      if (failed > 0)
        logger.warn('[leaving] a group the person is no longer in was not all cleared');
    });
  }, [known, id, name, queryClient, chatClearing]);
}
