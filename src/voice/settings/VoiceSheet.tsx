// The phone's voices to pick from, the chosen one checked. A tap picks it and plays the sample, so
// the sheet stays open to try another.

import Check from 'lucide-react-native/icons/check';
import { StyleSheet, View } from 'react-native';

import { useTokens } from '../../styles/theme';
import { Button, Divider, ListRow, Sheet, Text } from '../../ui';
import { ICON_STROKE } from '../../ui/paint';
import { VOICE_SETTINGS_COPY } from '../strings';
import type { VoiceRow } from './view-model';

const MARK = 18;

/** The chosen row's check; the same room on the others, so no row shows a chevron. */
function Mark({ selected }: Readonly<{ selected: boolean }>) {
  const { colours } = useTokens();
  if (!selected) return <View style={styles.mark} />;
  return <Check size={MARK} color={colours.primary} strokeWidth={ICON_STROKE} />;
}

type VoiceSheetProps = Readonly<{
  visible: boolean;
  rows: readonly VoiceRow[];
  onChoose: (voice: string | null) => void;
  onClose: () => void;
}>;

export function VoiceSheet({ visible, rows, onChoose, onClose }: VoiceSheetProps) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      <Text variant="title" level={3} accessibilityRole="header">
        {VOICE_SETTINGS_COPY.voice}
      </Text>
      <View>
        {rows.map((row, index) => (
          <View key={row.key}>
            {index > 0 ? <Divider /> : null}
            <ListRow
              title={row.title}
              summary={row.summary}
              selected={row.selected}
              trailing={<Mark selected={row.selected} />}
              accessibilityHint={VOICE_SETTINGS_COPY.chooseHint}
              onPress={() => onChoose(row.voice)}
            />
          </View>
        ))}
      </View>
      <Button label={VOICE_SETTINGS_COPY.done} variant="ghost" onPress={onClose} fullWidth />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  mark: { width: MARK, height: MARK },
});
