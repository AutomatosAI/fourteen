// One move on a workout's page: its name, its reps or time with the rest after, and the coach's
// note. A move there is a picture or steps for (PRD-004 US-414) has a button beside it that opens
// them under the move; a workout stays short to read until the person asks. The button's room is
// kept on every move, so nothing moves when the lookup answers. A move the moves library has
// (PRD-006: the lookup's `library`) has its name as a link to its page there.

import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronUp from 'lucide-react-native/icons/chevron-up';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { libraryMovePath } from '../library/paths';
import { LIBRARY_COPY } from '../library/strings';
import { MoveHelpView } from '../moves/MoveHelpView';
import type { MoveHelp } from '../moves/schemas';
import { MOVES_COPY } from '../moves/strings';
import { useTokens } from '../styles/theme';
import { IconButton, Text } from '../ui';
import { hitSlopFor, MIN_TOUCH } from '../ui/paint';
import type { Move } from './content';
import { ITEM_COPY } from './strings';

function moveLine(move: Move): string {
  const amount =
    move.reps === null ? ITEM_COPY.seconds(move.seconds ?? 0) : ITEM_COPY.reps(move.reps);
  return move.rest > 0 ? `${amount} · ${ITEM_COPY.rest(move.rest)}` : amount;
}

export type MoveRowProps = Readonly<{ move: Move; help: MoveHelp | null }>;

/** The move's name: a link to its page in the moves library when the library has it. */
function MoveName({ name, library }: Readonly<{ name: string; library: number | null }>) {
  const router = useRouter();
  const words = (
    <Text variant="title" level={5} style={library === null ? null : styles.link}>
      {name}
    </Text>
  );
  if (library === null) return words;
  return (
    <Pressable
      onPress={() => router.push(libraryMovePath(library))}
      accessibilityRole="link"
      accessibilityLabel={LIBRARY_COPY.openMove(name)}
      accessibilityHint={LIBRARY_COPY.openMoveHint}
      hitSlop={LINK_SLOP}
      style={styles.name}
    >
      {words}
    </Pressable>
  );
}

/** What the button opens: the picture or the steps, when there is either. */
const howOf = (help: MoveHelp | null): MoveHelp | null =>
  help !== null && (help.picture !== null || help.steps !== null) ? help : null;

export function MoveRow({ move, help }: MoveRowProps) {
  const { spacing } = useTokens();
  const [open, setOpen] = useState(false);
  const how = howOf(help);
  return (
    <View style={{ gap: spacing.space3 }}>
      <View style={[styles.row, { gap: spacing.space3 }]}>
        <View style={[styles.words, { gap: spacing.space1 }]}>
          <MoveName name={move.name} library={help?.library ?? null} />
          <Text level={4}>{moveLine(move)}</Text>
          {move.note === null ? null : (
            <Text level={5} tone="muted">
              {move.note}
            </Text>
          )}
        </View>
        <View style={styles.button}>
          {how === null ? null : (
            <IconButton
              icon={open ? ChevronUp : ChevronDown}
              accessibilityLabel={open ? MOVES_COPY.hide(move.name) : MOVES_COPY.show(move.name)}
              onPress={() => setOpen((was) => !was)}
            />
          )}
        </View>
      </View>
      {how !== null && open ? <MoveHelpView help={how} /> : null}
    </View>
  );
}

/** About a line of the name's type: the slop grows its touch to MIN_TOUCH tall. */
const NAME_LINE = 24;
const LINK_SLOP = hitSlopFor(NAME_LINE);

const styles = StyleSheet.create({
  link: { textDecorationLine: 'underline' },
  name: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'flex-start' },
  words: { flex: 1, minWidth: 0 },
  button: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});
