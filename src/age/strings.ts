// User-facing copy for the store's age signal (US-309): the one screen a person under 18 sees. No
// age question anywhere: the store said it, the app only listens.

import { APP_NAME } from '../brand/strings';
import { deviceWord } from '../layout/device';

export const ADULTS_ONLY_COPY = Object.freeze({
  title: `${APP_NAME} is for 18 and over`,
  lead: `The app store on this ${deviceWord()} says this account is under 18, so ${APP_NAME} stops here.`,
  again: `If that’s wrong, correct the account’s date of birth, then close ${APP_NAME} and open it again. It carries on once the store says 18 or over.`,
});
