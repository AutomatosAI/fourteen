// Adding the money kept to the goal, wired to the app (sync.ts): the ports for one of the person's
// groups, one request at a time for each (turns.ts), the figure last sent (sent.ts), and the switch's
// actions for the group on screen. Every answer is written into that group's cached switches, and
// the group is read again for its total. Tests never import this file: they test sync.ts and the
// pure files beside it.

import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';

import { queryKeys } from '../api/query-keys';
import { useGroupClient } from '../group/use-on-screen';
import { currentGeneration, liveNow } from '../session/generation';
import type { Sharing } from '../sharing/schemas';
import { useToast } from '../ui';
import { deleteGoalShare, putGoalShare, type Figure } from './api';
import { goalRefusal } from './refusals';
import { createSentMemory } from './sent';
import { GOAL_SHARE_COPY } from './strings';
import { startAdding, stopAdding, type GoalPorts, type StartOutcome } from './sync';
import { createTurns } from './turns';

const sent = createSentMemory(currentGeneration);
export const inTurn = createTurns();

/** A group left (src/leaving): what was last sent for it goes from memory. */
export function forgetGoalSent(groupId: string): void {
  sent.forget(groupId);
}

/** The ports for a group's figure: the one named, or the one on screen. */
export function useGoalPorts(
  named?: string,
): Readonly<{ groupId: string; ports: () => GoalPorts }> {
  const { client, groupId } = useGroupClient(named);
  const queryClient = useQueryClient();
  return useMemo(
    () => ({
      groupId,
      ports: () => ({
        put: (figure: Figure, start: boolean) => putGoalShare(client, figure, { start }),
        stop: () => deleteGoalShare(client),
        note: (on: boolean) => {
          const key = queryKeys.sharing(groupId);
          // a read under way would answer the switch as it was before
          void queryClient.cancelQueries({ queryKey: key }).then(() => {
            queryClient.setQueryData<Sharing>(key, (before) =>
              before === undefined ? before : { ...before, goal: on },
            );
            return queryClient.invalidateQueries({ queryKey: key });
          });
        },
        readAgain: () => {
          void queryClient.invalidateQueries({ queryKey: queryKeys.group(groupId) });
        },
        last: () => sent.last(groupId),
        keep: (figure: Figure) => sent.keep(groupId, figure),
        forget: () => sent.forget(groupId),
        live: liveNow(),
      }),
    }),
    [client, groupId, queryClient],
  );
}

export type GoalActions = Readonly<{
  turnOn: (figure: Figure) => Promise<StartOutcome['kind']>;
  turnOff: () => void;
  busy: boolean;
}>;

export function useGoalActions(): GoalActions {
  const { groupId, ports } = useGoalPorts();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const turnOn = async (figure: Figure) => {
    setBusy(true);
    const outcome = await inTurn(groupId, () => startAdding(ports(), figure));
    setBusy(false);
    if (outcome.kind === 'on') toast.show(GOAL_SHARE_COPY.on);
    if (outcome.kind === 'currency') toast.show(GOAL_SHARE_COPY.currencyChanged);
    if (outcome.kind === 'failed') toast.show(goalRefusal(outcome.error));
    return outcome.kind;
  };
  const turnOff = () => {
    if (busy) return;
    setBusy(true);
    void inTurn(groupId, () => stopAdding(ports())).then((outcome) => {
      setBusy(false);
      toast.show(outcome === 'stopped' ? GOAL_SHARE_COPY.off : GOAL_SHARE_COPY.couldNotStop);
    });
  };
  return { turnOn, turnOff, busy };
}
