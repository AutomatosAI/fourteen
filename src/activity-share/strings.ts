// User-facing copy for steps and distance shared with the group (the owner's 17 Dec ask): off until
// the person turns a switch on, one switch a kind for the group on screen, a week's total only.
// Sleep and resting heart rate are never shared, and the words say so. Nothing here scores.

import type { ActivityKind } from '../boards/schemas';

type KindWords = Readonly<{
  title: string;
  detail: string;
  sheetTitle: string;
  lead: string;
  turnOn: string;
  /** "41,300 steps so far this week". */
  figure: (figure: string) => string;
  cannotRead: (store: string) => string;
  started: string;
  stopped: string;
}>;

export const ACTIVITY_KIND_COPY: Readonly<Record<ActivityKind, KindWords>> = Object.freeze({
  steps: {
    title: 'Steps',
    detail: 'Your week’s steps on the group’s Steps board.',
    sheetTitle: 'Share your steps',
    lead: 'Your group sees one figure: your steps this week, on the Steps board. Never a single day.',
    turnOn: 'Share steps',
    figure: (figure) => `${figure} steps so far this week`,
    cannotRead: (store) =>
      `Fourteen can’t read your steps from ${store} yet. Allow them under “From ${store}” on Me first.`,
    started: 'Your steps are shared with the group.',
    stopped: 'Your steps are no longer shared.',
  },
  distance: {
    title: 'Distance',
    detail: 'The kilometres of your week’s sessions, on the group’s Distance board.',
    sheetTitle: 'Share your distance',
    lead: 'Your group sees one figure: the kilometres of your sessions this week, on the Distance board. Never a single session.',
    turnOn: 'Share distance',
    figure: (figure) => `${figure} km in sessions so far this week`,
    cannotRead: (store) =>
      `Fourteen can’t read your sessions’ distance from ${store} yet. Read workouts from ${store} in Settings, and allow distances under “From ${store}” on Me.`,
    started: 'Your distance is shared with the group.',
    stopped: 'Your distance is no longer shared.',
  },
});

export const ACTIVITY_SHARE_COPY = Object.freeze({
  title: 'Steps and distance with the group',
  forGroup: (name: string) => `For ${name}`,
  intro: 'Off until you turn one on. Your sleep, heart rate and weight are never shared here.',
  previewHead: 'What the group sees',
  reading: 'Reading…',
  noScore: 'It never counts towards the score or the crown, and the coaches don’t get it.',
  notNow: 'Not now',
  noWeek: 'You can share once the season’s first week begins.',
  couldNotStop: 'That didn’t stop. Try again when you’re online.',
});
