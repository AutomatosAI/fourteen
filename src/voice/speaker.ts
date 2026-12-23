// The phone's own voice: createSpeaker (speaker-core.ts) bound to expo-speech, the only file that
// imports it. It speaks and never listens: there is no microphone here.

import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

import { createSpeaker, type SpeechPort } from './speaker-core';

const port: SpeechPort = {
  speak: (text, request) => Speech.speak(text, request),
  stop: () => Speech.stop(),
  getVoices: () => Speech.getAvailableVoicesAsync(),
};

export const speaker = createSpeaker(port, Platform.OS === 'android' ? 'android' : 'ios', () =>
  Date.now(),
);
