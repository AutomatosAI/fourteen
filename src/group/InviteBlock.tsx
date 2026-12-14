// The invite as both screens draw it (C-05 step 3, C-GS): the six characters, how long it still
// works, that a group holds up to 20, Share the invite (the phone's share sheet, as text), Copy
// code (the clipboard, copy-code.ts) and Share as a picture (the invite card, C-19).

import Copy from 'lucide-react-native/icons/copy';
import Image from 'lucide-react-native/icons/image';
import Share2 from 'lucide-react-native/icons/share-2';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Text, useToast } from '../ui';
import { copyCode } from './copy-code';
import { inviteLife } from './group-view';
import { InviteCode } from './InviteCode';
import { InvitePictureSheet } from './InvitePictureSheet';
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
  const [picture, setPicture] = useState(false);
  const share = async () => {
    if (!(await shareInvite(groupName, invite))) toast.show(INVITE_NOTES.shareFailed);
  };
  const copy = async () => {
    toast.show((await copyCode(invite.code)) ? INVITE_NOTES.copied : INVITE_NOTES.copyFailed);
  };
  return (
    <View style={{ gap: spacing.space3 }}>
      <InviteCode code={invite.code} />
      <Text level={LINE_LEVEL} tone="muted" style={styles.centred}>
        {`${inviteLife(invite, now)} ${INVITE_COPY.holds}`}
      </Text>
      <Button label={INVITE_COPY.share} icon={Share2} onPress={() => void share()} fullWidth />
      <Button
        label={INVITE_COPY.copyCode}
        icon={Copy}
        variant="outline"
        onPress={() => void copy()}
        fullWidth
      />
      <Button
        label={INVITE_COPY.sharePicture}
        icon={Image}
        variant="outline"
        onPress={() => setPicture(true)}
        fullWidth
      />
      <InvitePictureSheet
        visible={picture}
        groupName={groupName}
        invite={invite}
        onClose={() => setPicture(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  centred: { textAlign: 'center' },
});
