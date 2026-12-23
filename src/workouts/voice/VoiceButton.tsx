// The player's one speaker key (PRD-009 US-905): the voice on or off, remembered on the phone. Off
// until it is pressed. With a screen reader on the voice stays quiet whatever it says, and its hint
// says so.

import Volume2 from 'lucide-react-native/icons/volume-2';
import VolumeX from 'lucide-react-native/icons/volume-x';

import { IconButton } from '../../ui';
import { useScreenReader } from '../../voice/use-screen-reader';
import { useVoiceSetting, voiceSettingStore } from '../../voice/use-voice-setting';
import { VOICE_BUTTON_COPY } from './strings';

export function VoiceButton() {
  const setting = useVoiceSetting();
  const reader = useScreenReader();
  return (
    <IconButton
      icon={setting.on ? Volume2 : VolumeX}
      accessibilityLabel={setting.on ? VOICE_BUTTON_COPY.turnOff : VOICE_BUTTON_COPY.turnOn}
      accessibilityHint={reader ? VOICE_BUTTON_COPY.screenReader : VOICE_BUTTON_COPY.hint}
      onPress={() => voiceSettingStore.set({ ...setting, on: !setting.on })}
      variant="outline"
      round
    />
  );
}
