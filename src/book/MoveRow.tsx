// One move on a workout's page: its name, its reps or time with the rest after, and the coach's
// note. A move there is a picture or steps for (PRD-004 US-414) has a button beside it that opens
// them under the move; a workout stays short to read until the person asks. The button's room is
// kept on every move, so nothing moves when the lookup answers.

import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronUp from 'lucide-react-native/icons/chevron-up';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { MoveHelpView } from '../moves/MoveHelpView';
import type { MoveHelp } from '../moves/schemas';
import { MOVES_COPY } from '../moves/strings';
import { useTokens } from '../styles/theme';
import { IconButton, Text } from '../ui';
import { MIN_TOUCH } from '../ui/paint';
import type { Move } from './content';
import { ITEM_COPY } from './strings';

function moveLine(move: Move): string {
  const amount =
    move.reps === null ? ITEM_COPY.seconds(move.seconds ?? 0) : ITEM_COPY.reps(move.reps);
  return move.rest > 0 ? `${amount} · ${ITEM_COPY.rest(move.rest)}` : amount;
}

export type MoveRowProps = Readonly<{ move: Move; help: MoveHelp | null }>;

export function MoveRow({ move, help }: MoveRowProps) {
  const { spacing } = useTokens();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: spacing.space3 }}>
      <View style={[styles.row, { gap: spacing.space3 }]}>
        <View style={[styles.words, { gap: spacing.space1 }]}>
          <Text variant="title" level={5}>
            {move.name}
          </Text>
          <Text level={4}>{moveLine(move)}</Text>
          {move.note === null ? null : (
            <Text level={5} tone="muted">
              {move.note}
            </Text>
          )}
        </View>
        <View style={styles.button}>
          {help === null ? null : (
            <IconButton
              icon={open ? ChevronUp : ChevronDown}
              accessibilityLabel={open ? MOVES_COPY.hide(move.name) : MOVES_COPY.show(move.name)}
              onPress={() => setOpen((was) => !was)}
            />
          )}
        </View>
      </View>
      {help !== null && open ? <MoveHelpView help={help} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  words: { flex: 1, minWidth: 0 },
  button: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});
