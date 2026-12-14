// The block action with its confirm (US-120): "Block {Name}?", "Blocking hides {Name}'s messages
// from you; they aren't told.", then Block or Cancel. It blocks on Block (PUT /v1/blocks/{memberId})
// and closes once the server has answered (and tells onBlocked); a refusal keeps it open and says
// why. It takes the person as props: the long press on a group message opens it
// (src/chat/MessageActions.tsx).

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Sheet, Text, useAnnounce } from '../ui';
import { useBlock } from './use-blocks';
import { BLOCK_COPY } from './strings';
import { blockRefusal } from './words';

export type BlockSheetProps = Readonly<{
  visible: boolean;
  memberId: string;
  name: string;
  onClose: () => void;
  /** The server took the block (the group chat then reads its newest page again). */
  onBlocked?: () => void;
}>;

function Body({ memberId, name, onClose, onBlocked }: Omit<BlockSheetProps, 'visible'>) {
  const { spacing } = useTokens();
  const blocking = useBlock();
  const problem = blocking.isError ? blockRefusal(blocking.error) : null;
  useAnnounce(problem);
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {BLOCK_COPY.confirmTitle(name)}
      </Text>
      <Text level={4}>{BLOCK_COPY.confirmBody(name)}</Text>
      {problem === null ? null : (
        <Text level={4} tone="danger" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
      <Button
        label={BLOCK_COPY.confirm}
        onPress={() =>
          blocking.mutate(memberId, {
            onSuccess: () => {
              onClose();
              onBlocked?.();
            },
          })
        }
        busy={blocking.isPending}
        fullWidth
      />
      <Button label={BLOCK_COPY.cancel} variant="ghost" onPress={onClose} fullWidth />
    </View>
  );
}

export function BlockSheet({ visible, memberId, name, onClose, onBlocked }: BlockSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      {visible ? (
        <Body memberId={memberId} name={name} onClose={onClose} onBlocked={onBlocked} />
      ) : null}
    </Sheet>
  );
}
