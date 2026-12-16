// Which group one thing goes to (PRD-003 US-301): a photo on a check-in, the pint button's "Tell the
// group", a workout or recipe shared to the book. With several groups a line names the group
// ("Goes to Sunday League"), the one on screen to start with, and Change opens the groups to pick
// from; with one group nothing is drawn. The choice is the caller's state (useGroupChoice).

import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Pill, Text } from '../ui';
import type { MyGroup } from './on-screen';
import { GROUPS_COPY } from './strings';
import { useMyGroups } from './use-on-screen';

/** The group chosen, the one on screen until the person picks another. */
export function useGroupChoice(): Readonly<{
  groupId: string | undefined;
  setGroupId: (groupId: string) => void;
}> {
  const { onScreen } = useMyGroups();
  const [picked, setGroupId] = useState<string | undefined>(undefined);
  return { groupId: picked ?? onScreen?.id, setGroupId };
}

export type GroupChoiceProps = Readonly<{
  groupId: string | undefined;
  onChange: (groupId: string) => void;
  /** The line's words for the group named: "Goes to {name}" when left out. */
  words?: (name: string) => string;
}>;

function Choices({ groups, groupId, onPick }: ChoicesProps) {
  const { spacing } = useTokens();
  return (
    <View style={[styles.wrap, { gap: spacing.space2 }]} accessibilityLabel={GROUPS_COPY.pickTitle}>
      {groups.map((group) => (
        <Pill
          key={group.id}
          label={group.name}
          selected={group.id === groupId}
          onPress={() => onPick(group.id)}
        />
      ))}
    </View>
  );
}

type ChoicesProps = Readonly<{
  groups: readonly MyGroup[];
  groupId: string | undefined;
  onPick: (groupId: string) => void;
}>;

export function GroupChoice({ groupId, onChange, words = GROUPS_COPY.goesTo }: GroupChoiceProps) {
  const { spacing } = useTokens();
  const { groups, several } = useMyGroups();
  const [open, setOpen] = useState(false);
  const group = groups.find((each) => each.id === groupId);
  if (!several || group === undefined) return null;
  return (
    <View style={{ gap: spacing.space2 }}>
      <View style={[styles.row, { gap: spacing.space2 }]}>
        <Text level={4} style={styles.grow}>
          {words(group.name)}
        </Text>
        <Button
          label={GROUPS_COPY.change}
          accessibilityLabel={GROUPS_COPY.changeLabel(group.name)}
          variant="ghost"
          size="sm"
          onPress={() => setOpen(!open)}
        />
      </View>
      {open ? (
        <Choices
          groups={groups}
          groupId={groupId}
          onPick={(picked) => {
            onChange(picked);
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  grow: { flexShrink: 1 },
});
