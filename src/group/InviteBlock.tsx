// The invite as both screens draw it (C-05 step 3, C-GS): the six characters, how long it still
// works, that a group holds up to 20, and Share the invite (the phone's share sheet, whose own Copy
// copies the text). The frame's separate Copy code needs a clipboard module the app does not have,
// so it is not drawn.

import Share2 from 'lucide-react-native/icons/share-2';
import { StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Text, useToast } from '../ui';
import { inviteLife } from './group-view';
import { InviteCode } from './InviteCode';
import type { Invite } from './schemas';
import { shareInvite } from './share-invite';
import { INVITE_COPY, INVITE_NOTES } from './strings';

const LINE_LEVEL = 3;

export type InviteBlockProps = {
  readonly groupName: string;
  readonly invite: Invite;
  readonly now: number;
};

export function InviteBlock({ groupName, invite, now }: InviteBlockProps) {
  const { spacing } = useTokens();
  const toast = useToast();
  const share = async () => {
    if (!(await shareInvite(groupName, invite))) toast.show(INVITE_NOTES.shareFailed);
  };
  return (
    <View style={{ gap: spacing.space3 }}>
      <InviteCode code={invite.code} />
      <Text level={LINE_LEVEL} tone="muted" style={styles.centred}>
        {`${inviteLife(invite, now)} ${INVITE_COPY.holds}`}
      </Text>
      <Button label={INVITE_COPY.share} icon={Share2} onPress={() => void share()} fullWidth />
    </View>
  );
}

const styles = StyleSheet.create({
  centred: { textAlign: 'center' },
});
