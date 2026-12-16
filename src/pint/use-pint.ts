// The pint button wired to the app: a press runs Auto's private turn through the session's turns
// (src/coaches/turns.ts: the fixed line, then Auto's reply with the quick replies) and answers
// whether it went; the next morning's follow-up is acknowledged and Today read again.

import { useMutation } from '@tanstack/react-query';
import { useCallback } from 'react';

import { useApiClient } from '../app-state/session';
import { useGroupClient } from '../group/use-on-screen';
import { useAuthSession } from '../auth/AuthRoot';
import type { SendResult } from '../coaches/turns';
import { sessionTurns } from '../coaches/use-thread';
import { liveNow } from '../session/generation';
import { useRefreshDays } from '../today/use-today';
import { acknowledgeFollowUp, pressPint, type Tell } from './api';

/** A press, sent for `groupId` (the group "Tell the group" names; the one on screen when left out). */
export function usePressPint(groupId?: string): (tell: Tell) => Promise<SendResult> {
  const { client } = useGroupClient(groupId);
  const personId = useAuthSession().ownerId;
  return useCallback(
    (tell: Tell) => {
      if (personId === null) return Promise.resolve({ kind: 'busy' } as const);
      return sessionTurns().pint({
        personId,
        open: () => pressPint(client, tell),
        live: liveNow(),
      });
    },
    [client, personId],
  );
}

export function useAcknowledgeFollowUp() {
  const client = useApiClient();
  const refresh = useRefreshDays();
  return useMutation({
    mutationFn: () => acknowledgeFollowUp(client),
    onSettled: () => refresh(),
  });
}
