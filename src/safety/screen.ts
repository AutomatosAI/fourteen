// A coach's reply screened sentence by sentence before any of it is shown (US-121): while the reply
// streams, the screen shows it only up to the end of its last whole sentence, checked with
// checkBeforeShow; the rest waits until its sentence ends or the stream does. Once anything checked
// trips, the whole reply is held back and stays held, whatever arrives or is withdrawn after. Pure.

import { checkBeforeShow } from './gate';

export type Screened = Readonly<{ shown: string; held: boolean }>;

export const NOTHING_SHOWN: Screened = Object.freeze({ shown: '', held: false });
const HELD: Screened = Object.freeze({ shown: '', held: true });

/** A sentence ends at . ! ? or … followed by a space or a line break, or at a line break. */
const SENTENCE_END = /[.!?…]["'’”)]*(?=\s)|\n/g;

/** Where the last whole sentence of a reply still arriving ends (0 when none has). */
export function lastSentenceEnd(text: string): number {
  let end = 0;
  for (const match of text.matchAll(SENTENCE_END)) end = match.index + match[0].length;
  return end;
}

/** What of the reply may be shown now; `before` is the last answer for the same reply. */
export function screenReply(
  text: string,
  done: boolean,
  before: Screened = NOTHING_SHOWN,
): Screened {
  if (before.held) return HELD;
  const checked = done ? text : text.slice(0, lastSentenceEnd(text));
  if (!checkBeforeShow(checked).ok) return HELD;
  return { shown: checked.trimEnd(), held: false };
}
