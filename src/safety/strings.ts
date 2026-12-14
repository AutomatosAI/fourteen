// The safety card's words (US-121), written by people and shown with no AI caption: for crisis,
// that the coaches are not the right help, the emergency number and a help line; for withdrawal,
// the first run's own alcohol line (one string, src/welcome/strings.ts) and to talk to a doctor.

import { ALCOHOL_LINE } from '../welcome/strings';

/** "112", "999 or 112". */
const numbersWords = (numbers: readonly string[]) => numbers.join(' or ');

export const SAFETY_COPY = Object.freeze({
  crisisTitle: 'This needs more than a coach',
  crisisBody:
    'The coaches aren’t the right help for this. Please talk to a person who can help, now.',
  emergency: (numbers: readonly string[]) =>
    numbers.length === 0
      ? 'If you’re in danger, call your local emergency number.'
      : `If you’re in danger, call ${numbersWords(numbers)}.`,
  line: (name: string, number: string, about: string) =>
    about === '' ? `${name}: ${number}.` : `${name}: ${number}. ${about}`,
  directory: 'Find a help line where you are',
  withdrawalTitle: 'Talk to a doctor first',
  alcohol: ALCOHOL_LINE,
  doctor: 'Please talk to a doctor before you stop.',
  notSent: 'Your message wasn’t sent. It’s still in the box.',
  sentOnlyYou: 'Your message went to the group. Only you see this.',
});
