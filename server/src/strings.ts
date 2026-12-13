// Every code and message the server answers with, in one place. The app may show a message as
// sent, so each is plain and written for a person. Nothing here repeats a value a request carried.

export const ERROR_CODES = [
  'invalid_request',
  'unauthorized',
  'limit_reached',
  'not_found',
  'not_ready',
  'server_error',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export const MESSAGES = {
  unauthorized: 'You are signed out. Sign in again to carry on.',
  slowDown: "That's a lot at once. Wait a few seconds, then try again.",
  tooManyTries: 'Too many tries. Wait a minute, then try again.',
  tooManySignInTries: 'Too many sign-in attempts from this network. Wait a minute, then try again.',
  notFound: "That isn't here.",
  notReady: 'The server is starting or cannot reach its records. Try again in a moment.',
  signInUnavailable: 'Signing in is not working right now. Try again in a moment.',
  serverError: 'Something went wrong on our side. Try again in a moment.',
  notJson: 'The request body must be JSON.',
  badBody: 'The request body could not be read.',
  tooLarge: 'The request is too large.',
} as const;
