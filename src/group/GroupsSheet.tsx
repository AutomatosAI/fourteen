// The groups sheet (PRD-003 US-301), opened from the switcher at the top of Today, Group and
// Boards: the person's groups, the one on screen marked, each with a dot and words where its chat
// has something new; a tap puts that group on screen (kept for the next launch). Then "Start
// another group" and "Join with a code", or the line at five groups. Opening it reads the person
// again, so the dots are fresh.

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { View } from 'react-native';

import { queryKeys } from '../api/query-keys';
import { useTokens } from '../styles/theme';
import { ListRow, Sheet, Text } from '../ui';
import { AddGroupRows } from './AddGroupRows';
import { NewsDot } from './NewsDot';
import { GROUPS_COPY } from './strings';
import { switcherRows } from './switcher';
import { useGroupMarks, useMyGroups, usePickGroup } from './use-on-screen';

export type GroupsSheetProps = Readonly<{
  visible: boolean;
  onClose: () => void;
  /** Only start and join (Group settings' row): no list of groups. */
  addOnly?: boolean;
}>;

function Body({ onClose, addOnly = false }: Omit<GroupsSheetProps, 'visible'>) {
  const { spacing } = useTokens();
  const { groups, onScreen } = useMyGroups();
  const { news } = useGroupMarks();
  const pick = usePickGroup();
  const rows = switcherRows(groups, onScreen?.id ?? null, news);
  return (
    <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {addOnly ? GROUPS_COPY.startOrJoin : GROUPS_COPY.sheetTitle}
      </Text>
      {addOnly
        ? null
        : rows.map((row) => (
            <ListRow
              key={row.id}
              title={row.name}
              summary={row.summary}
              selected={row.onScreen}
              accessibilityHint={row.onScreen ? undefined : GROUPS_COPY.open(row.name)}
              trailing={row.news ? <NewsDot /> : undefined}
              onPress={() => {
                pick(row.id);
                onClose();
              }}
            />
          ))}
      <AddGroupRows groups={groups} onGo={onClose} />
    </View>
  );
}

export function GroupsSheet({ visible, onClose, addOnly }: GroupsSheetProps) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (visible) void queryClient.invalidateQueries({ queryKey: queryKeys.me() });
  }, [visible, queryClient]);
  return (
    <Sheet visible={visible} onClose={onClose}>
      {visible ? <Body onClose={onClose} addOnly={addOnly} /> : null}
    </Sheet>
  );
}
