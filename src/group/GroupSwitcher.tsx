// The switcher (PRD-003 US-301): with two or more groups, the group on screen's name and a small
// arrow at the top of Today, Group and Boards, with the dot when another group's chat has
// something new; a tap opens the groups sheet. With one group it draws nothing, so those screens
// are exactly as before. A 44 pt target; the name wraps at the largest text size.

import ChevronDown from 'lucide-react-native/icons/chevron-down';
import { useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { POINTER } from '../layout/pointer';
import { useTokens } from '../styles/theme';
import { Text } from '../ui';
import { ICON_STROKE, MIN_TOUCH } from '../ui/paint';
import { GroupsSheet } from './GroupsSheet';
import { NewsDot } from './NewsDot';
import { GROUPS_COPY } from './strings';
import { newsElsewhere, showsSwitcher, switcherRows } from './switcher';
import { useGroupMarks, useMyGroups } from './use-on-screen';

const ARROW_SIZE = 18;

export function GroupSwitcher() {
  const { colours, spacing } = useTokens();
  const { groups, onScreen } = useMyGroups();
  const { news } = useGroupMarks();
  const [open, setOpen] = useState(false);
  if (!showsSwitcher(groups) || onScreen === null) return null;
  const dot = newsElsewhere(switcherRows(groups, onScreen.id, news));
  const label = GROUPS_COPY.switchLabel(onScreen.name);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={dot ? `${label}. ${GROUPS_COPY.news}` : label}
        accessibilityHint={GROUPS_COPY.switchHint}
        onPress={() => setOpen(true)}
        style={[POINTER, styles.row, { paddingHorizontal: spacing.space4, gap: spacing.space2 }]}
      >
        <Text variant="title" level={4} style={styles.name}>
          {onScreen.name}
        </Text>
        <ChevronDown size={ARROW_SIZE} color={colours.foreground} strokeWidth={ICON_STROKE} />
        {dot ? <NewsDot /> : null}
      </Pressable>
      <GroupsSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: MIN_TOUCH },
  name: { flexShrink: 1 },
});
