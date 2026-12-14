// User-facing copy for the API error taxonomy (D-ERRORS): one message per kind, in plain words. No
// status code, stack, URL or server internals; the detail goes to the logs, never to the screen.
// The app's one server is its own: the words name the app, never a workspace.

import { APP_NAME } from '../brand/strings';
import type { ApiErrorKind } from './errors';

export const API_ERROR_COPY: Readonly<Record<ApiErrorKind, string>> = Object.freeze({
  network: `Can't reach ${APP_NAME}. Check your connection and try again.`,
  auth: 'Your session has ended. Sign in again to carry on.',
  forbidden: "You don't have permission to do that.",
  not_found: "We couldn't find that. It may have been moved or removed.",
  conflict: 'That changed while you were working on it. Refresh and try again.',
  server: `${APP_NAME} couldn't finish that. Try again in a moment.`,
  stream: 'The reply was interrupted. Try again.',
  invalid_response: `${APP_NAME}'s server sent something this version can't read. Try again, or update the app.`,
  limit: "You've reached a limit for now. Try again later.",
});

/** The limit's words when the server said when it lifts (errors.ts limitWords picks one). */
export const LIMIT_COPY = Object.freeze({
  underAMinute: "You've reached a limit for now. Try again in under a minute.",
  inMinutes: (minutes: number) =>
    `You've reached a limit for now. Try again in about ${minutes} minutes.`,
});

/** The words for a code every route can answer (errors.ts KNOWN_CODES). */
export const KNOWN_CODE_COPY = Object.freeze({
  eraseInProgress: 'Deleting your data.',
});
