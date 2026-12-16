// The invite card's sheet (C-19): the card as it will be shared, and Share (the picture through the
// system share sheet, share-picture.ts). The numbers on it are the ones the phone already holds from
// Today and the boards (the group sees them); none is fetched for the card, and one not held is left
// off (invite-card.ts).

import { useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { View } from 'react-native';

import { queryKeys } from '../api/query-keys';
import type { Boards } from '../boards/schemas';
import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import type { Today } from '../today/schemas';
import { Button, Sheet, Text, useToast } from '../ui';
import { inviteCardWords } from './invite-card';
import { InvitePicture } from './InvitePicture';
import type { Invite } from './schemas';
import { sharePicture } from './share-picture';
import { INVITE_CARD_COPY, INVITE_NOTES } from './strings';
import { useGroupClient } from './use-on-screen';

export type InvitePictureSheetProps = {
  readonly visible: boolean;
  readonly groupName: string;
  readonly invite: Invite;
  readonly onClose: () => void;
};

function useOwnNumbers(): Readonly<{ dryDays: number | null; sessions: number | null }> {
  const queryClient = useQueryClient();
  const { groupId } = useGroupClient();
  const today = queryClient.getQueryData<Today>(queryKeys.today(groupId));
  const boards = queryClient.getQueryData<Boards>(queryKeys.boards(groupId));
  const you = boards?.people.find((person) => person.you);
  return {
    dryDays: today?.dry.doing === true ? today.dry.seasonDays : null,
    sessions: you === undefined ? null : you.season.sessions,
  };
}

function Body({ groupName, invite, onClose }: Omit<InvitePictureSheetProps, 'visible'>) {
  const { spacing } = useTokens();
  const toast = useToast();
  const card = useRef<View>(null);
  const name = useMe().data?.displayName ?? '';
  const words = inviteCardWords({ groupName, name, code: invite.code, ...useOwnNumbers() });
  const share = async () => {
    if (!(await sharePicture(card, INVITE_CARD_COPY.sheetTitle))) {
      toast.show(INVITE_NOTES.pictureFailed);
    }
  };
  return (
    <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {INVITE_CARD_COPY.sheetTitle}
      </Text>
      <Text level={4} tone="muted">
        {INVITE_CARD_COPY.sheetLead}
      </Text>
      <InvitePicture ref={card} words={words} />
      <Button label={INVITE_CARD_COPY.share} onPress={() => void share()} fullWidth />
      <Button label={INVITE_CARD_COPY.close} onPress={onClose} variant="ghost" fullWidth />
    </View>
  );
}

export function InvitePictureSheet({ visible, ...props }: InvitePictureSheetProps) {
  return (
    <Sheet visible={visible} onClose={props.onClose}>
      {visible ? <Body {...props} /> : null}
    </Sheet>
  );
}
