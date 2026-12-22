// User-facing copy for the store's age signal (US-309): the one screen a person under 18 sees. No
// age question anywhere: the store said it, the app only listens.

import { APP_NAME } from '../brand/strings';

export const ADULTS_ONLY_COPY = Object.freeze({
  title: `${APP_NAME} is for 18 and over`,
  lead: `The app store on this phone says this account is under 18, so ${APP_NAME} stops here.`,
  again: `If that’s wrong, correct the account’s date of birth. ${APP_NAME} checks again the next time it opens, and carries on once the store says 18 or over.`,
});
