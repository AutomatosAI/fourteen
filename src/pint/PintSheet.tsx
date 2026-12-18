// The pint sheet (C-09; US-115): who to tell ("Just Auto", or "Tell the group" with what the group
// will see), or "Never mind". Either choice posts the press and opens Auto's private thread, where
// the fixed line and Auto's reply stream. A press that did not go (refused, or Auto still answering)
// says so plainly and the sheet stays, so it can be tried again: it never looks like it worked
// (outcome.ts). With several groups (PRD-003 US-301) "Tell the group" names the group it tells, the
// one on screen to start with, and Change picks another. A big night
// ahead can be marked from here too (PRD-004 US-403), in this same sheet.

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { BigNightForm } from '../big-nights/BigNightForm';
import { BIG_NIGHT_COPY } from '../big-nights/strings';
import { threadPath } from '../coaches/coaches';
import { GroupChoice, useGroupChoice } from '../group/GroupChoice';
import { useMyGroups } from '../group/use-on-screen';
import { localDateOf } from '../lib/local-day';
import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { Button, ListRow, Sheet, Text, useAnnounce } from '../ui';
import { useWeekOffered } from '../week-plan/use-week-plan';
import type { Tell } from './api';
import { pintOutcome } from './outcome';
import { PINT_COPY } from './strings';
import { usePressPint } from './use-pint';

export type PintSheetProps = {
  readonly visible: boolean;
  readonly onClose: () => void;
};

type BodyProps = Pick<PintSheetProps, 'onClose'> & { readonly onMark: () => void };

function Body({ onClose, onMark }: BodyProps) {
  const { spacing } = useTokens();
  const router = useRouter();
  const offered = useWeekOffered();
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
      {offered ? (
        <Button
          label={BIG_NIGHT_COPY.fromPint}
          variant="outline"
          onPress={onMark}
          disabled={busy !== null}
        />
      ) : null}
      <Button label={PINT_COPY.neverMind} variant="ghost" onPress={onClose} busy={busy !== null} />
    </View>
  );
}

/** The pint's choices, or the big night's form in their place: one sheet, never two at once. */
function Choices({ onClose }: Pick<PintSheetProps, 'onClose'>) {
  const [marking, setMarking] = useState(false);
  const today = localDateOf(new Date());
  return marking ? (
    <BigNightForm today={today} start={today} onClose={onClose} />
  ) : (
    <Body onClose={onClose} onMark={() => setMarking(true)} />
  );
}

export function PintSheet({ visible, onClose }: PintSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      {visible ? <Choices onClose={onClose} /> : null}
    </Sheet>
  );
}
