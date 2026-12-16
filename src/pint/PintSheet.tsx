// The pint sheet (C-09; US-115): who to tell ("Just Auto", or "Tell the group" with what the group
// will see), or "Never mind". Either choice posts the press and opens Auto's private thread, where
// the fixed line and Auto's reply stream. A press that did not go (refused, or Auto still answering)
// says so plainly and the sheet stays, so it can be tried again: it never looks like it worked
// (outcome.ts). With several groups (PRD-003 US-301) "Tell the group" names the group it tells, the
// one on screen to start with, and Change picks another.

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { threadPath } from '../coaches/coaches';
import { GroupChoice, useGroupChoice } from '../group/GroupChoice';
import { useMyGroups } from '../group/use-on-screen';
import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { Button, ListRow, Sheet, Text, useAnnounce } from '../ui';
import type { Tell } from './api';
import { pintOutcome } from './outcome';
import { PINT_COPY } from './strings';
import { usePressPint } from './use-pint';

export type PintSheetProps = {
  readonly visible: boolean;
  readonly onClose: () => void;
};

function Body({ onClose }: Pick<PintSheetProps, 'onClose'>) {
  const { spacing } = useTokens();
  const router = useRouter();
  const told = useGroupChoice();
  const { groups, several } = useMyGroups();
  const press = usePressPint(told.groupId);
  const toldName = groups.find((group) => group.id === told.groupId)?.name;
  const name = useMe().data?.displayName ?? '';
  const [busy, setBusy] = useState<Tell | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useAnnounce(failed ?? undefined, failed !== null);
  const choose = (tell: Tell) => {
    setBusy(tell);
    setFailed(null);
    void press(tell).then((result) => {
      setBusy(null);
      const outcome = pintOutcome(result);
      if (outcome.kind === 'stay') return setFailed(outcome.words);
      onClose();
      router.navigate(threadPath('auto'));
      return undefined;
    });
  };
  return (
    <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {PINT_COPY.sheetTitle}
      </Text>
      <Text level={4}>{PINT_COPY.sheetLead}</Text>
      <ListRow
        title={PINT_COPY.justAuto}
        summary={PINT_COPY.justAutoNote}
        onPress={() => choose('auto')}
        disabled={busy !== null}
      />
      <ListRow
        title={
          several && toldName !== undefined ? PINT_COPY.tellNamed(toldName) : PINT_COPY.tellGroup
        }
        summary={PINT_COPY.tellGroupNote(name)}
        onPress={() => choose('group')}
        disabled={busy !== null}
      />
      <GroupChoice groupId={told.groupId} onChange={told.setGroupId} words={PINT_COPY.tellsWhich} />
      {failed === null ? null : (
        <Text level={4} tone="danger" accessibilityLiveRegion="polite">
          {failed}
        </Text>
      )}
      <Button label={PINT_COPY.neverMind} variant="ghost" onPress={onClose} busy={busy !== null} />
    </View>
  );
}

export function PintSheet({ visible, onClose }: PintSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      {visible ? <Body onClose={onClose} /> : null}
    </Sheet>
  );
}
