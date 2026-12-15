// An event line about a friend with its cheer (PRD-002 US-207): the app's line, then "Cheer" with
// how many (selected once the person has cheered) and who. VoiceOver hears "Cheer, 3, selected".
// A check-in with a photo draws its cheer under the photo (CheerUnder, src/chat/ChatRow.tsx).

import { StyleSheet, View } from 'react-native';

import { FixedLine } from '../coaches/Bubbles';
import { useTokens } from '../styles/theme';
import { Pill, Text } from '../ui';
import { CHEER_COPY } from './strings';
import type { CheerView } from './view';

const BY_LEVEL = 5;

export type CheerLineProps = Readonly<{
  text: string;
  time: string;
  cheer: CheerView;
  onCheer: (eventId: string, on: boolean) => void;
}>;

export function CheerLine({ text, time, cheer, onCheer }: CheerLineProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space1 }}>
      <FixedLine text={text} time={time} />
      <CheerUnder cheer={cheer} onCheer={onCheer} />
    </View>
  );
}

/** "Cheer" with how many, and who, under a line or a check-in's photo. */
export function CheerUnder({ cheer, onCheer }: Pick<CheerLineProps, 'cheer' | 'onCheer'>) {
  const { spacing } = useTokens();
  return (
    <View style={[styles.centre, { gap: spacing.space1 }]}>
      <Pill
        label={CHEER_COPY.cheer}
        selected={cheer.you}
        count={cheer.count > 0 ? cheer.count : undefined}
        onPress={() => onCheer(cheer.eventId, !cheer.you)}
      />
      {cheer.by === null ? null : (
        <Text level={BY_LEVEL} tone="subtle" style={styles.centreText}>
          {cheer.by}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { alignItems: 'center' },
  centreText: { textAlign: 'center' },
});
