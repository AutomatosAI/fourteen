// The group's goal as everybody sees it (PRD-004 US-410): what it is for, the total as a big
// numeral with the figure to reach beside it, the bar when there is one, how many add to it, "The
// group sees this in the total" and that it is tracking only. `compact` is the Group place's head,
// over the chat: the same facts on fewer lines. The title is the owner's own words, cut at two lines.
// One element to VoiceOver and TalkBack. Nothing is drawn with no goal, or by a server before goals.

import { StyleSheet, View } from 'react-native';

import { StackBar } from '../charts/StackBar';
import { useGroup } from '../group/use-group';
import { useWhoSees } from '../sharing/use-who-sees';
import { useRoles, useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Text } from '../ui';
import { lit, reached } from './figure';
import type { Goal } from './schemas';
import { GOAL_COPY } from './strings';

const TITLE_LINES = 2;

function Figures({ goal, compact }: { readonly goal: Goal; readonly compact: boolean }) {
  const { currency, target, total } = goal;
  return (
    <Text variant="title" level={compact ? 4 : 3}>
      {`${GOAL_COPY.total(currency, total)} `}
      <Text level={compact ? 5 : 4} tone="muted">
        {target === null ? GOAL_COPY.kept : GOAL_COPY.of(currency, target)}
      </Text>
    </Text>
  );
}

function labelOf(goal: Goal): string {
  const { currency, target } = goal;
  return GOAL_COPY.label(
    goal.title,
    GOAL_COPY.total(currency, goal.total),
    target === null ? null : GOAL_COPY.of(currency, target),
    GOAL_COPY.adding(goal.adding),
  );
}

export function GoalBar({
  goal,
  compact = false,
}: {
  readonly goal: Goal;
  readonly compact?: boolean;
}) {
  const { spacing } = useTokens();
  const roles = useRoles();
  const seen = useWhoSees();
  return (
    <View style={{ gap: spacing.space1 }}>
      <View accessible accessibilityLabel={labelOf(goal)} style={{ gap: spacing.space1 }}>
        {compact ? null : (
          <Text variant="eyebrow" tone="muted">
            {GOAL_COPY.heading}
          </Text>
        )}
        <View style={[styles.head, { columnGap: spacing.space3 }]}>
          <Text
            level={compact ? 4 : 3}
            weight={600}
            numberOfLines={TITLE_LINES}
            style={styles.title}
          >
            {goal.title}
          </Text>
          <Figures goal={goal} compact={compact} />
        </View>
        {goal.target === null ? null : (
          <StackBar
            most={goal.target}
            parts={[{ key: 'total', value: lit(goal), colour: roles.dry }]}
          />
        )}
        <Text level={5} tone="muted">
          {reached(goal)
            ? `${GOAL_COPY.reached} ${GOAL_COPY.adding(goal.adding)}`
            : GOAL_COPY.adding(goal.adding)}
        </Text>
      </View>
      <WhoSees seen={seen('group.goal')} />
      {compact ? null : (
        <Text level={5} tone="muted">
          {GOAL_COPY.tracking}
        </Text>
      )}
    </View>
  );
}

/** The goal of the group on screen, wherever it is shown; nothing while there is none. */
export function GroupGoal({ compact = false }: { readonly compact?: boolean }) {
  const goal = useGroup().data?.goal;
  return goal == null ? null : <GoalBar goal={goal} compact={compact} />;
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  title: { flexShrink: 1 },
});
