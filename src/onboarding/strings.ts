// User-facing copy for the onboarding gate and the name step (one strings module per feature). No
// frame asks for the name: it is one step before start or join, in the frames' own voice.

import { APP_NAME } from '../brand/strings';

export const NAME_COPY = Object.freeze({
  title: 'Your name',
  lead: 'What your group calls you. Your friends see it beside your check-ins and dry days.',
  label: 'Name',
  next: 'Next',
  empty: 'Enter your name.',
  long: 'Up to 40 characters.',
  characters: 'Use letters, numbers, spaces, full stops, apostrophes and hyphens.',
  noLetter: 'Use at least one letter or number.',
  /** 409 name_taken: another current member of the person's group holds the name. */
  taken: 'Someone in this group already uses that name. Pick another.',
});

/** The gate's whole-screen states while it reads the person (rule 6.4). */
export const GATE_COPY = Object.freeze({
  offlineTitle: `Can’t reach ${APP_NAME}`,
  offlineMessage: 'We need the server to carry on. Try again when you have a signal.',
});
