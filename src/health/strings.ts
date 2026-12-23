// User-facing copy for Health (C-06 Health ask, C-13 Check-in found, the Health row in Settings),
// word for word as the frames have them where they have them. The store is named as the phone has
// it: "Apple Health" on an iPhone, "Health Connect" on Android.

import type { HealthSource } from './types';
import { deviceWord } from '../layout/device';

export const STORE_NAME: Readonly<Record<HealthSource, string>> = Object.freeze({
  apple: 'Apple Health',
  'health-connect': 'Health Connect',
});

/** C-06: the app's own words before the system's prompt. */
export const HEALTH_ASK_COPY = Object.freeze({
  title: 'Let workouts check in by themselves',
  lead: (store: string) =>
    `Next, your ${deviceWord()} will ask about ${store}. Here’s what that means first.`,
  readTitle: 'We read your workouts:',
  readBody: 'the type, how long, and when. A gym session on your watch becomes a check-in.',
  weightTitle: 'Weight only if you switch it on',
  weightBody: 'in your targets. It’s off unless you say so.',
  writeTitle: 'We never write anything',
  writeBody: (store: string) => `to ${store}.`,
  continue: 'Continue',
  notNow: 'Not now',
  foot: 'You can check in by hand instead, and change this in Settings.',
  promptFailed: (store: string) =>
    `${store} didn’t open. You can check in by hand, and try again in Settings.`,
  refused: (store: string) =>
    `${store} didn’t allow workouts. You can check in by hand, and allow it in Settings.`,
});

/** Today's card when the ask may be offered again (a week after "Not now", at most twice). */
export const HEALTH_CARD_COPY = Object.freeze({
  title: 'Let workouts check in by themselves',
  body: (store: string) => `Fourteen can read your workouts from ${store} and check you in.`,
  open: 'Tell me more',
  notNow: 'Not now',
});

/** What a phone without a store that can be read is told, with the check-in by hand offered. */
export const HEALTH_MISSING_COPY = Object.freeze({
  notInstalledTitle: `Health Connect isn’t on this ${deviceWord()}`,
  notInstalledBody:
    'Install Health Connect from Google Play and workouts check in by themselves. Until then, check in by hand from Today.',
  needsUpdateTitle: 'Health Connect needs an update',
  needsUpdateBody:
    'Update Health Connect from Google Play and workouts check in by themselves. Until then, check in by hand from Today.',
  unsupportedTitle: (store: string) => `${store} isn’t on this ${deviceWord()}`,
  unsupportedBody: 'Check in by hand from Today: tap Check in by hand on your week.',
  byHand: 'Check in by hand',
});

/** C-13 Check-in found: a workout read from Health and counted. */
export const FOUND_COPY = Object.freeze({
  title: 'Workout found',
  from: (store: string, day: string) => `From ${store}, ${day}`,
  line: (type: string, minutes: number, time: string) => `${type}, ${minutes} min, ${time}.`,
  counted: 'Counted.',
  ofWeek: (done: number, target: number) => `Session ${done} of ${target} this week`,
  done: 'Done',
  notAWorkout: 'That wasn’t a workout',
  takenBack: 'Taken back. It won’t be counted.',
});

/** The Health row in Settings. */
export const HEALTH_ROW_COPY = Object.freeze({
  section: 'Health',
  title: (store: string) => `Workouts from ${store}`,
  on: 'Workouts check in by themselves.',
  off: 'Off. Check in by hand from Today.',
  missing: `Not on this ${deviceWord()}. Check in by hand from Today.`,
  notAllowed: (store: string) =>
    `Not allowed in ${store}. Switch on to ask again, or check in by hand from Today.`,
  appleNote: 'What Fourteen may read is changed in the Health app: Sharing, Apps, Fourteen.',
  openStore: 'Open Health Connect',
});
