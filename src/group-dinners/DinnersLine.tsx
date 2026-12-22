// The chat's "Sam shared the week's dinners." line, made a way to that week. Against a server
// without a group's dinners it is the plain line every other event is.

import { useRouter } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { FixedLine } from '../coaches/Bubbles';
import { joinLabel, MIN_TOUCH } from '../ui/paint';
import { groupDinnersPath } from './paths';
import { GROUP_DINNERS_LINE_COPY } from './strings';
import { useGroupDinnersOffered } from './use-group-dinners';

export type DinnersLineProps = Readonly<{
  /** The Monday of the week shared. */
  week: string;
  text: string;
  time?: string;
}>;

export function DinnersLine({ week, text, time }: DinnersLineProps) {
  const router = useRouter();
  const line = <FixedLine text={text} time={time} />;
  if (!useGroupDinnersOffered()) return line;
  return (
    <Pressable
      onPress={() => router.push(groupDinnersPath(week))}
      accessibilityRole="button"
      accessibilityLabel={joinLabel(text, time)}
      accessibilityHint={GROUP_DINNERS_LINE_COPY.hint}
      style={styles.line}
    >
      {line}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { minHeight: MIN_TOUCH, justifyContent: 'center' },
});
