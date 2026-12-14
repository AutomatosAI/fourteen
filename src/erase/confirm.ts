// The one confirm for Delete all my data (US-119): the person types the word. Typing was picked
// over holding a button: a word cannot be typed by a stray touch or a phone in a pocket, it works
// the same with VoiceOver, TalkBack and Switch Control (a hold is a gesture those turn into
// something else, and its progress cannot be heard), and it leaves nothing to time. Any case, with
// spaces at either end, counts. Pure.

import { CONFIRM_WORD } from './strings';

export function isConfirmed(typed: string): boolean {
  return typed.trim().toLowerCase() === CONFIRM_WORD;
}
