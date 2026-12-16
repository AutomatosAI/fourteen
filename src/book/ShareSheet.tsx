// Share with which group (PRD-003 US-301): with several groups, Share on one of the person's own
// workouts or recipes lists the groups it is not in yet, and a tap shares it into that one. Under
// the actions, a line says where it is shared. With one group none of this is drawn: Share is as
// before (ItemActions.tsx).

import { useState } from 'react';
import { View } from 'react-native';

import type { MyGroup } from '../group/on-screen';
import { GROUPS_COPY } from '../group/strings';
import { useMyGroups } from '../group/use-on-screen';
import { useTokens } from '../styles/theme';
import { Button, ListRow, Sheet, Text } from '../ui';
import type { BookItem } from './schemas';
import { namesOf, sharedGroups, shareTargets } from './share-groups';
import { ITEM_COPY } from './strings';

export type ShareSheetProps = Readonly<{
  visible: boolean;
  targets: readonly MyGroup[];
  onPick: (groupId: string) => void;
  onClose: () => void;
}>;

export function ShareSheet({ visible, targets, onPick, onClose }: ShareSheetProps) {
  const { spacing } = useTokens();
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {GROUPS_COPY.pickTitle}
        </Text>
        {targets.map((group) => (
          <ListRow key={group.id} title={group.name} onPress={() => onPick(group.id)} />
        ))}
      </View>
    </Sheet>
  );
}

/** "Shared in Sunday League and The family", or nothing. */
export function SharedInLine({ names }: { readonly names: string }) {
  if (names === '') return null;
  return (
    <Text level={5} tone="muted">
      {GROUPS_COPY.sharedIn(names)}
    </Text>
  );
}

export type ShareChoiceProps = Readonly<{
  /** The person's own item, or null when it is not theirs. */
  mine: BookItem | null;
  /** Share as before, into the group on screen (item.ts offersOf). */
  offered: boolean;
  busy: boolean;
  onShare: (groupId?: string) => void;
}>;

/**
 * Share, then where it is shared. With several groups and a server that says where the item is,
 * Share lists the groups it is not in yet; otherwise it is the one button it always was.
 */
export function ShareChoice({ mine, offered, busy, onShare }: ShareChoiceProps) {
  const { groups, several } = useMyGroups();
  const [picking, setPicking] = useState(false);
  const own = several ? mine : null;
  const picks = own !== null && own.sharedIn !== undefined;
  const targets = own === null ? [] : shareTargets(own, groups);
  const shown = picks ? targets.length > 0 : offered;
  return (
    <>
      {shown ? (
        <Button
          label={ITEM_COPY.share}
          variant="outline"
          onPress={() => (picks ? setPicking(true) : onShare())}
          disabled={busy}
          fullWidth
        />
      ) : null}
      {own === null ? null : <SharedInLine names={namesOf(sharedGroups(own, groups))} />}
      <ShareSheet
        visible={picking}
        targets={targets}
        onPick={(groupId) => {
          setPicking(false);
          onShare(groupId);
        }}
        onClose={() => setPicking(false)}
      />
    </>
  );
}
