// Settings' words for the voice in workouts (PRD-009 US-905). What is said in a workout is
// src/workouts/voice/strings.ts's.

import { deviceWord } from '../layout/device';

export const VOICE_SETTINGS_COPY = Object.freeze({
  title: 'Voice in workouts',
  voice: 'Voice',
  voiceHint: `Opens this ${deviceWord()}’s voices`,
  automatic: 'Automatic',
  automaticSummary: `The best English voice on this ${deviceWord()}`,
  tiers: Object.freeze({ premium: 'Premium', enhanced: 'Enhanced', standard: 'Standard' }),
  accent: (region: string | null) => (region === null ? 'English' : `English (${region})`),
  /** A voice Android names by a code. */
  coded: (code: string, region: string) => `Voice ${code} (${region})`,
  chooseHint: 'Chooses this voice and plays a sample',
  done: 'Done',
  speed: 'Speed',
  normal: 'Normal',
  shownSpeed: (value: string) => `${value}×`,
  slower: (value: string) => `Slower, ${value} times`,
  faster: (value: string) => `Faster, ${value} times`,
  sample: 'Play a sample',
  /** Spoken, in the chosen voice at the chosen speed. */
  sampleLine: 'Squats. 12. Rest. 30 seconds. Next, Press-ups.',
  help: Object.freeze({
    ios: 'The speaker button in a workout turns the voice on. For more voices, open the Settings app, then Accessibility, Spoken Content and Voices.',
    android: `The speaker button in a workout turns the voice on. More voices are in your ${deviceWord()}’s text-to-speech settings.`,
  }),
});
