// Settings' part for the voice in workouts (PRD-009 US-905): the voice, its speed and a sample. The
// voice is turned on by the speaker button in a workout, which the line under the card says.

import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { useTokens } from '../../styles/theme';
import { Button, Card, Divider, ListRow, Section, SectionNote, Slider, Text } from '../../ui';
import { SPEECH_RATE_LIMITS } from '../config';
import { VOICE_SETTINGS_COPY } from '../strings';
import { useVoiceSettings } from './use-voice-settings';
import { chosenName, shownSpeed, speedWords, voiceRows } from './view-model';
import { VoiceSheet } from './VoiceSheet';

const COPY = VOICE_SETTINGS_COPY;
const LABEL_LEVEL = 4;

type SpeedProps = Readonly<{
  rate: number;
  onSlide: (rate: number) => void;
  onRelease: (rate: number) => void;
}>;

function Speed({ rate, onSlide, onRelease }: SpeedProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2, paddingTop: spacing.space3 }}>
      <View style={[styles.between, { gap: spacing.space3 }]}>
        <Text level={LABEL_LEVEL}>{COPY.speed}</Text>
        {/* a screen reader hears the value from the slider, in words */}
        <Text level={LABEL_LEVEL} tone="muted" accessible={false} importantForAccessibility="no">
          {shownSpeed(rate)}
        </Text>
      </View>
      <Slider
        value={rate}
        {...SPEECH_RATE_LIMITS}
        onChange={onSlide}
        onChangeEnd={onRelease}
        accessibilityLabel={COPY.speed}
        valueText={speedWords}
      />
    </View>
  );
}

export function VoiceSection() {
  const { saved, choices, rate, play, choose, slide, release } = useVoiceSettings();
  const [picking, setPicking] = useState(false);
  const rows = voiceRows(choices, saved.voice);
  return (
    <Section title={COPY.title}>
      <Card>
        <ListRow
          title={COPY.voice}
          summary={chosenName(rows)}
          accessibilityHint={COPY.voiceHint}
          onPress={() => setPicking(true)}
        />
        <Divider />
        <Speed rate={rate} onSlide={slide} onRelease={release} />
      </Card>
      <Button label={COPY.sample} variant="outline" onPress={play} />
      <SectionNote>{COPY.help[Platform.OS === 'android' ? 'android' : 'ios']}</SectionNote>
      <VoiceSheet
        visible={picking}
        rows={rows}
        onChoose={choose}
        onClose={() => setPicking(false)}
      />
    </Section>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
});
