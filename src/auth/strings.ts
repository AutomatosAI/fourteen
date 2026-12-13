// User-facing copy for signing up and signing in (one strings module per feature), as the designed
// frames have it (C-03 Your email, C-03 Check your email). One way in: an email and a six-digit
// code. A new address makes an account; an address that has one signs in (sign-up-machine.ts).

import { APP_NAME } from '../brand/strings';

export const AUTH_COPY = Object.freeze({
  /** A build made without EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY (AuthRoot.tsx). */
  notConfiguredTitle: 'Sign-in is not configured in this build',
  notConfiguredMessage: `This build of ${APP_NAME} was made without its sign-in settings, so it can't sign anyone in.`,
});

/** Words the step machine gives a step (sign-up-machine.ts); refusals are Clerk's own. */
export const SIGN_UP_NOTES = Object.freeze({
  needEmail: 'Enter your email address.',
  needCode: 'Enter the six-digit code.',
  codeResent: 'A new code is on its way.',
  /** Clerk asked for something this app does not collect (the application's settings). */
  incomplete: "We couldn't finish setting you up. Start again with your email.",
  /** A sign-in that asks for a second step this app has no screen for. */
  unsupportedStep: `This account needs a sign-in step ${APP_NAME} can't do yet.`,
  /** Clerk finished, but the signed-in session never arrived on the phone. */
  completeTimedOut: 'Signing you in is taking too long. Start again with your email.',
});

/** The two designed steps (src/auth/screens). */
export const SIGN_UP_SCREEN_COPY = Object.freeze({
  emailTitle: 'Your email',
  emailLead: 'We’ll send you a six-digit code. No password, no social sign-in.',
  emailLabel: 'Email',
  emailPlaceholder: 'you@example.com',
  sendCode: 'Send code',
  codeTitle: 'Check your email',
  /** "We sent a six-digit code to", the address in bold, then codeLife. */
  codeSentTo: 'We sent a six-digit code to',
  codeLife: '. It works for 10 minutes.',
  codeLabel: 'Code',
  resend: 'Send a new code',
  differentEmail: 'Use a different email',
  verify: 'Continue',
  errorTitle: "That didn't work",
  startAgain: 'Start again',
  /** While Clerk makes the session and the gate takes over. */
  completingLoading: 'Signing you in…',
});
