// User-facing copy for Delete all my data (US-119): what goes, the one thing that stays, the
// confirm, and "Deleting your data" until the server has finished.

import { APP_NAME } from '../brand/strings';
import { deviceWord } from '../layout/device';

/** The word the person types to confirm; any case, spaces at either end aside. */
export const CONFIRM_WORD = 'delete';

export const ERASE_COPY = Object.freeze({
  /** Settings' destructive row, last. */
  row: 'Delete all my data',
  title: 'Delete all my data',
  goesHeading: 'What goes',
  goes: Object.freeze([
    `Your ${APP_NAME} account and sign-in`,
    'Your place in your group, with your days and check-ins',
    'What the coaches remember about you',
    'Your private chats with the coaches',
    'The words of your messages in the group',
    'Your photos, your workouts, recipes and dinners, your plans, your big nights and your cheers',
  ]),
  staysHeading: 'What stays',
  stays:
    'If someone reported a message or a photo of yours, the report keeps it for up to 90 days.',
  phone: `This ${deviceWord()} is cleared too, and you’re back at the start.`,
  confirmLabel: `Type ${CONFIRM_WORD} to confirm`,
  confirmHelper: 'This can’t be undone.',
  confirm: 'Delete all my data',
  /** The screen until the 204. */
  deleting: 'Deleting your data',
  deletingBody: 'This takes a moment.',
  failedNetwork: `Can’t reach ${APP_NAME}. Your data isn’t all gone yet. Check your connection and try again.`,
  failedBusy: `${APP_NAME} is busy. Your data isn’t all gone yet. Try again in a moment.`,
  failedServer: 'That didn’t finish. Your data isn’t all gone yet. Try again.',
  waiting: 'Deleting your data was started, maybe on another phone. Try again to finish it here.',
  tryAgain: 'Try again',
  clearing: `Clearing this ${deviceWord()}…`,
});
