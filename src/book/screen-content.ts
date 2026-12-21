// A coach's workout or recipe screened before any of it is shown (US-121, docs/safety.md): every
// text it holds goes through the gate's screen whole (src/safety/screen.ts screenReply, done: the
// content is complete). One text that trips holds the whole piece back: a screen draws the fixed
// line instead and the phone keeps none of it, in memory past this file or in the persisted
// cache. Every item the server puts in the library is held to the same gate by a test, before it is
// deployed (library/__tests__/content.test.ts). Pure.

import { screenReply } from '../safety/screen';
import { textsOf, type Content } from './content';

/** True when every text of the content may be shown. */
export function contentPasses(content: Content): boolean {
  return textsOf(content).every((text) => !screenReply(text, true).held);
}

/** The content when it may be shown; null when any of it is held back. */
export function screenedContent<T extends Content>(content: T): T | null {
  return contentPasses(content) ? content : null;
}

/** A single line (a title in the chat): itself, or null when it is held back. */
export function screenedLine(text: string): string | null {
  const screened = screenReply(text, true);
  return screened.held ? null : screened.shown;
}
