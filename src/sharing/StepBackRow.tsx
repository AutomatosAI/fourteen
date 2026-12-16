// Step back's row in Settings (US-302), under What the group sees, and its sheet: one switch for
// the group on screen (useSharing gives it), the words from the PRD, and what it does. With several
// groups (PRD-003 US-301) the row and the sheet name that group. The change
// shows at once and goes back, with the reason said, if the server refuses it (use-sharing.ts).
// Nothing is drawn by a server before Step back, or until the switches are read.

import CirclePause from 'lucide-react-native/icons/circle-pause';
import { useState } from 'react';
import { View } from 'react-native';

import { useMyGroups } from '../group/use-on-screen';
import { useTokens } from '../styles/theme';
import { Button, ListRow, Sheet, SwitchRow, Text } from '../ui';
import type { Sharing } from './schemas';
import { stepBackOffered, stepBackSummary, withSteppedBack } from './step-back';
import { STEP_BACK_COPY } from './strings';
import { useSaveSharing, useSharing } from './use-sharing';

const LINE_LEVEL = 4;

/** The group on screen's name, only when the person is in several groups. */
function useNamedGroup(): string | null {
  const { onScreen, several } = useMyGroups();
  return several ? (onScreen?.name ?? null) : null;
}

function StepBackBody({
  sharing,
  onDone,
}: {
  readonly sharing: Sharing;
  readonly onDone: () => void;
}) {
  const named = useNamedGroup();
  const { spacing } = useTokens();
  const save = useSaveSharing();
  return (
    <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {STEP_BACK_COPY.title}
      </Text>
      {named === null ? null : <Text level={LINE_LEVEL}>{STEP_BACK_COPY.inGroup(named)}</Text>}
      <Text level={LINE_LEVEL}>{STEP_BACK_COPY.lead}</Text>
      <SwitchRow
        title={STEP_BACK_COPY.switchTitle}
        value={sharing.steppedBack === true}
        onChange={(on) => save.mutate(withSteppedBack(sharing, on))}
      />
      {STEP_BACK_COPY.lines.map((line) => (
        <Text key={line} level={LINE_LEVEL} tone="muted">
          {line}
        </Text>
      ))}
      <Button label={STEP_BACK_COPY.done} variant="ghost" onPress={onDone} fullWidth />
    </View>
  );
}

/** The sheet on its own, for a place that offers Step back itself (the way-out card, US-306). */
export function StepBackSheet({
  visible,
  onClose,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
}) {
  const sharing = useSharing().data;
  if (sharing === undefined || !stepBackOffered(sharing)) return null;
  return (
    <Sheet visible={visible} onClose={onClose}>
      <StepBackBody sharing={sharing} onDone={onClose} />
    </Sheet>
  );
}

/** Whether the sheet has anything to show: the switches are read and the server has Step back. */
export function useStepBackOffered(): boolean {
  const sharing = useSharing().data;
  return sharing !== undefined && stepBackOffered(sharing);
}

export function StepBackRow() {
  const sharing = useSharing().data;
  const [open, setOpen] = useState(false);
  const named = useNamedGroup();
  if (sharing === undefined || !stepBackOffered(sharing)) return null;
  const summary = stepBackSummary(sharing);
  return (
    <>
      <ListRow
        title={STEP_BACK_COPY.row}
        summary={named === null ? summary : `${STEP_BACK_COPY.inGroup(named)}. ${summary}`}
        icon={CirclePause}
        onPress={() => setOpen(true)}
      />
      <StepBackSheet visible={open} onClose={() => setOpen(false)} />
    </>
  );
}
