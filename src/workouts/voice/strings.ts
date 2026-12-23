// Every word the workout's voice says, and the speaker button's (PRD-009 US-905). The words are
// fixed, with the move's own name: no model is asked. Nothing here comments on a person, a body or a
// time, or praises.

import { deviceWord } from '../../layout/device';
import { listInWords } from '../../lib/words';

const counted = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

/** A length of time as it is said: "30 seconds", "2 minutes 30 seconds". */
export function timeSaid(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return counted(seconds, 'second');
  const whole = counted(minutes, 'minute');
  return rest === 0 ? whole : `${whole} ${counted(rest, 'second')}`;
}

export const CUE_COPY = Object.freeze({
  move: (name: string, amount: string) => `${name}. ${amount}.`,
  reps: (count: number) => `${count}`,
  /** What is left of a step joined in the middle. */
  left: (seconds: number) => `${timeSaid(seconds)} left`,
  rest: (amount: string, next: string | null) =>
    next === null ? `Rest. ${amount}.` : `Rest. ${amount}. Next, ${next}.`,
  halfway: 'Halfway.',
  count: (seconds: number) => `${seconds}`,
  finish: 'Workout finished.',
  finished: (names: readonly string[]) =>
    `${listInWords(names)} ${names.length === 1 ? 'has' : 'have'} finished.`,
  /** Said once, before the first words of a workout a coach wrote (app standard 9.4). */
  aiWrote: (coach: string) =>
    `${coach}, an AI, wrote this workout. This is your ${deviceWord()}’s voice.`,
});

export const VOICE_BUTTON_COPY = Object.freeze({
  turnOn: 'Turn the voice on',
  turnOff: 'Turn the voice off',
  hint: 'Says each move and counts you down',
  screenReader: 'The voice stays quiet while a screen reader is on',
});
