// Android's notification channels (Android 8 and later): every notification the app shows goes
// through one, and the phone's settings list each by its name, so a person can quieten one without
// the other. Three, each with a plain name:
//
// - the daily dry question, scheduled on the phone (src/reminders/native.ts);
// - the reminder on a day the person plans to train (PRD-004 US-405), scheduled on the phone too;
// - the group's pushes, sent by the server with `channelId: 'group'` (server/src/push/expo.ts
//   PUSH_CHANNEL_ID; __tests__/channels.test.ts holds the two ids together). Android does not show
//   a push that names a channel the phone has not made, so all are made before the system's
//   notification prompt and again before the push token is asked for.
//
// Pure: the ids, names and importance only; src/reminders/native.ts makes them.

import { REMINDER_COPY, TRAINING_REMINDER_COPY } from '../reminders/strings';
import { PUSH_COPY } from './strings';

export type ChannelImportance = 'default' | 'high';

export type AndroidChannel = Readonly<{ id: string; name: string; importance: ChannelImportance }>;

/** The channel the daily dry question is scheduled in. */
export const DRY_QUESTION_CHANNEL_ID = 'dry-question';
/** The channel the reminders on training days are scheduled in. */
export const TRAINING_DAY_CHANNEL_ID = 'training-day';
/** The channel the server names on every push (server/src/push/expo.ts PUSH_CHANNEL_ID). */
export const GROUP_CHANNEL_ID = 'group';

export const ANDROID_CHANNELS: readonly AndroidChannel[] = Object.freeze([
  { id: DRY_QUESTION_CHANNEL_ID, name: REMINDER_COPY.channel, importance: 'default' },
  // high: a mention or a friend's message shows at the top of the screen, as on an iPhone
  { id: GROUP_CHANNEL_ID, name: PUSH_COPY.channel, importance: 'high' },
  { id: TRAINING_DAY_CHANNEL_ID, name: TRAINING_REMINDER_COPY.channel, importance: 'default' },
]);
