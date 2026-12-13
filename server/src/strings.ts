// Every code and message the server answers with, in one place. The app may show a message as
// sent, so each is plain and written for a person. Nothing here repeats a value a request carried.

export const ERROR_CODES = [
  'invalid_request',
  'unauthorized',
  'consent_required',
  'consent_version_stale',
  'owner_only',
  'no_group',
  'invite_not_found',
  'name_required',
  'already_in_group',
  'group_full',
  'day_closed',
  'not_in_season',
  'not_doing_dry',
  'session_not_finished',
  'limit_reached',
  'not_found',
  'not_ready',
  'automatos_unavailable',
  'server_error',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export const MESSAGES = {
  unauthorized: 'You are signed out. Sign in again to carry on.',
  slowDown: "That's a lot at once. Wait a few seconds, then try again.",
  tooManyTries: 'Too many tries. Wait a minute, then try again.',
  tooManySignInTries: 'Too many sign-in attempts from this network. Wait a minute, then try again.',
  tooManyWrongCodes: 'Too many wrong codes. Wait a while, then try again.',
  notFound: "That isn't here.",
  notReady: 'The server is starting or cannot reach its records. Try again in a moment.',
  signInUnavailable: 'Signing in is not working right now. Try again in a moment.',
  serverError: 'Something went wrong on our side. Try again in a moment.',
  notJson: 'The request body must be JSON.',
  badBody: 'The request body could not be read.',
  badAddress: 'The address could not be read.',
  tooLarge: 'The request is too large.',
  consentRequired: 'Agree to how Fourteen uses your data before you carry on.',
  consentStale: 'The wording has changed. Read it again, then agree.',
  automatosUnavailable: 'Your agreement is saved here but could not be passed on yet. Try again in a moment.',
  ownerOnly: "Only the group's owner can do that.",
  noGroup: "You're not in a group yet.",
  inviteNotFound: "That code doesn't work. It may have expired or been replaced: ask for a new one.",
  nameRequired: 'Pick the name your group will see first.',
  alreadyInGroup: "You're already in a group.",
  groupFull: 'That group is full: it has 20 people.',
  dayClosed: "That day isn't open: today can be answered all day, and yesterday until noon.",
  notInSeason: "That day isn't one of your days in the season.",
  sessionNotFinished: 'That session has not finished yet. Check in once it has.',
  notDoingDry: "You're not doing the dry days. Turn them on in your targets first.",
} as const;

/** The invite page (GET /j/{code}), opened in a browser. Plain text: the page escapes it. */
export const INVITE_PAGE = {
  title: 'Join a group on Fourteen',
  heading: "You've been invited to a Fourteen group",
  codeLabel: 'Your invite code',
  open: 'Open in Fourteen',
  noApp: 'No app yet? Install Fourteen, sign in, then type this code under Join.',
  noCode: 'Open Fourteen and type the six-character code you were given under Join.',
} as const;
