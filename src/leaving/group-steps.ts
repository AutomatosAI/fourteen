// What other features keep for a group, cleared when the person is no longer in it, by both ways
// out (use-leaving.ts, use-no-longer-in.ts): the answer to the league's "Count me in" card
// (src/league/ask.ts), the figure last sent to the group's goal (src/goal/sent.ts), and the ticks on
// its shopping list still waiting to be sent (src/group-dinners/outbox.ts). Each is one step of
// clearGroupFromPhone. Tests never import this file (the features' stores are native): __tests__/wiring.test.ts holds both ways out to it.

import { forgetGoalSent } from '../goal/use-goal-share';
import { forgetGroupTicks } from '../group-dinners/use-ticks';
import { forgetLeagueAsk } from '../league/use-count';
import type { ClearStep } from './on-phone';

export function groupSteps(groupId: string): readonly ClearStep[] {
  return [
    () => forgetLeagueAsk(groupId),
    () => forgetGoalSent(groupId),
    () => forgetGroupTicks(groupId),
  ];
}
