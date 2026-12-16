// Step back's row in Settings (US-302), under What the group sees, and its sheet: one switch for
// the group on screen (useSharing gives it), the words from the PRD, and what it does. The change
// shows at once and goes back, with the reason said, if the server refuses it (use-sharing.ts).
// Nothing is drawn by a server before Step back, or until the switches are read.

import CirclePause from 'lucide-react-native/icons/circle-pause';
import { useState } from 'react';
import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, ListRow, Sheet, SwitchRow, Text } from '../ui';
import type { Sharing } from './schemas';
import { stepBackOffered, stepBackSummary, withSteppedBack } from './step-back';
import { STEP_BACK_COPY } from './strings';
import { useSaveSharing, useSharing } from './use-sharing';

const LINE_LEVEL = 4;

function StepBackBody({
  sharing,
  onDone,
}: {
  readonly sharing: Sharing;
  readonly onDone: () => void;
}) {
  const { spacing } = useTokens();
  const save = useSaveSharing();
  return (
    <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {STEP_BACK_COPY.title}
      </Text>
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

export function StepBackRow() {
  const sharing = useSharing().data;
  const [open, setOpen] = useState(false);
  if (sharing === undefined || !stepBackOffered(sharing)) return null;
  return (
    <>
      <ListRow
        title={STEP_BACK_COPY.row}
        summary={stepBackSummary(sharing)}
        icon={CirclePause}
        onPress={() => setOpen(true)}
      />
      <Sheet visible={open} onClose={() => setOpen(false)}>
        <StepBackBody sharing={sharing} onDone={() => setOpen(false)} />
      </Sheet>
    </>
  );
}
