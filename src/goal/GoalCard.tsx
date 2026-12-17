// The goal in Group settings (PRD-004 US-410): the owner sets it, changes it or takes it away
// (GoalSheet.tsx); a member reads it. Always with the words that it is tracking only. With no goal a
// member has nothing to read, and a server before goals draws nothing.

import { useState } from 'react';

import type { Group } from '../group/schemas';
import { Card, ListRow, Text } from '../ui';
import { GoalSheet } from './GoalSheet';
import type { Goal } from './schemas';
import { GOAL_COPY, GOAL_OWNER_COPY } from './strings';

function summaryOf(goal: Goal, owner: boolean): string {
  const figure =
    goal.target === null
      ? GOAL_OWNER_COPY.noTarget
      : GOAL_OWNER_COPY.toReach(goal.currency, goal.target);
  return owner ? `${figure} · ${GOAL_OWNER_COPY.tapToChange}` : figure;
}

export function GoalCard({ group }: { readonly group: Group }) {
  const [open, setOpen] = useState(false);
  const { goal } = group;
  const owner = group.role === 'owner';
  if (goal === undefined || (goal === null && !owner)) return null;
  return (
    <Card header={{ label: GOAL_OWNER_COPY.card }} padding="space2">
      <ListRow
        title={goal?.title ?? GOAL_OWNER_COPY.none}
        summary={goal === null ? GOAL_OWNER_COPY.noneNote : summaryOf(goal, owner)}
        onPress={owner ? () => setOpen(true) : undefined}
      />
      <Text level={4} tone="muted">
        {GOAL_COPY.tracking}
      </Text>
      {owner ? <GoalSheet visible={open} goal={goal} onClose={() => setOpen(false)} /> : null}
    </Card>
  );
}
