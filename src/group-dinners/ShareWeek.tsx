// Share with a group, on the person's kept week (PRD-009 US-904): one group, picked from a sheet.
// A group that has the person's dinners says so, that a change here is not theirs until it is shared
// again, and offers that. Nothing of it is drawn against a server without a group's dinners, or for
// a person in no group. What goes is the server's copy of the kept week: nothing is sent from here.
// Picking a group, the wording and the question before replacing are one sheet, never two.

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import type { MyGroup } from '../group/on-screen';
import { GROUPS_COPY } from '../group/strings';
import { useMyGroups, usePickGroup } from '../group/use-on-screen';
import { useTokens } from '../styles/theme';
import { Button, ListRow, Sheet, Text, useAnnounce } from '../ui';
import { AddedLines } from './AddedLines';
import { Question } from './ConfirmSheet';
import { groupDinnersPath } from './paths';
import { SHARE_COPY } from './strings';
import { useEveryGroupDinners, useGroupDinnersOffered } from './use-group-dinners';
import { useShare } from './use-share';

const LINE_LEVEL = 5;

type SharedRowProps = Readonly<{
  group: MyGroup;
  busy: boolean;
  onAgain: () => void;
  onOpen: () => void;
}>;

function SharedRow({ group, busy, onAgain, onOpen }: SharedRowProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text level={LINE_LEVEL} tone="muted">
        {SHARE_COPY.sharedWith(group.name)}
      </Text>
      <Button
        label={SHARE_COPY.again(group.name)}
        variant="outline"
        onPress={onAgain}
        disabled={busy}
        fullWidth
      />
      <Button label={SHARE_COPY.open(group.name)} variant="ghost" onPress={onOpen} fullWidth />
    </View>
  );
}

type PickerProps = Readonly<{ groups: readonly MyGroup[]; onPick: (group: MyGroup) => void }>;

function Picker({ groups, onPick }: PickerProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {GROUPS_COPY.pickTitle}
      </Text>
      {groups.map((group) => (
        <ListRow key={group.id} title={group.name} onPress={() => onPick(group)} />
      ))}
    </View>
  );
}

type SharingSheetProps = Readonly<{
  sharing: ReturnType<typeof useShare>;
  /** The groups to pick from, or null while the person is not picking one. */
  picking: readonly MyGroup[] | null;
  onPicked: () => void;
}>;

/** The wording first, then the question, then the picker: whichever is wanted now. */
function SharingSheet({ sharing, picking, onPicked }: SharingSheetProps) {
  const { share, replace, dismiss, asking, busy, more } = sharing;
  const close = () => {
    onPicked();
    more.close();
    dismiss();
  };
  const pick = (group: MyGroup) => {
    onPicked();
    share(group, false);
  };
  const visible = more.waiting !== null || asking !== null || picking !== null;
  return (
    <Sheet visible={visible} onClose={close}>
      {more.waiting !== null ? (
        <AddedLines more={more} />
      ) : asking !== null ? (
        <Question
          title={SHARE_COPY.replaceTitle}
          body={asking.body}
          confirm={SHARE_COPY.replaceConfirm}
          cancel={SHARE_COPY.replaceCancel}
          busy={busy}
          onConfirm={replace}
          onClose={dismiss}
        />
      ) : picking !== null ? (
        <Picker groups={picking} onPick={pick} />
      ) : null}
    </Sheet>
  );
}

function Choices({ week }: { readonly week: string }) {
  const { spacing } = useTokens();
  const router = useRouter();
  const pickGroup = usePickGroup();
  const { groups } = useMyGroups();
  const read = useEveryGroupDinners(week);
  const sharing = useShare(week);
  const { share, note, busy } = sharing;
  const [picking, setPicking] = useState(false);
  const hasMine = (group: MyGroup) => {
    const dinners = read.get(group.id);
    return dinners?.kind === 'shared' && dinners.by.you;
  };
  const targets = groups.filter((group) => !hasMine(group));
  const open = (group: MyGroup) => {
    pickGroup(group.id);
    router.push(groupDinnersPath(week));
  };
  useAnnounce(note?.words, note !== null);
  return (
    <View style={{ gap: spacing.space3 }}>
      {groups.filter(hasMine).map((group) => (
        <SharedRow
          key={group.id}
          group={group}
          busy={busy}
          onAgain={() => share(group, true)}
          onOpen={() => open(group)}
        />
      ))}
      {targets.length === 0 ? null : (
        <Button
          label={SHARE_COPY.share}
          variant="outline"
          onPress={() => setPicking(true)}
          busy={busy}
          fullWidth
        />
      )}
      {note === null ? null : (
        <Text level={4} accessibilityLiveRegion="polite">
          {note.words}
        </Text>
      )}
      <SharingSheet
        sharing={sharing}
        picking={picking ? targets : null}
        onPicked={() => setPicking(false)}
      />
    </View>
  );
}

export function ShareWeek({ week }: { readonly week: string }) {
  const offered = useGroupDinnersOffered();
  const { groups } = useMyGroups();
  return offered && groups.length > 0 ? <Choices week={week} /> : null;
}
