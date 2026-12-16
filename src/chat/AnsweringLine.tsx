// "Chef is answering…" at the foot of the group chat (US-307): the coaches the live stream says are
// writing in the group (use-chat.ts `answering`, which leaves out the ones the person's own post
// already shows coming). It is said to VoiceOver politely, once each time its words change
// (useAnnounce), and TalkBack hears its live region. Words, not colour alone.

import type { Coach } from '../coaches/coaches';
import { COACH_NAME } from '../coaches/strings';
import { listInWords } from '../lib/words';
import { Text, useAnnounce } from '../ui';
import { CHAT_COPY } from './strings';

const LINE_LEVEL = 5;

/** The line's words for these coaches; null for none. */
export function answeringWords(coaches: readonly Coach[]): string | null {
  if (coaches.length === 0) return null;
  return CHAT_COPY.answering(listInWords(coaches.map((coach) => COACH_NAME[coach])), coaches.length > 1);
}

export function AnsweringLine({ coaches }: { readonly coaches: readonly Coach[] }) {
  const words = answeringWords(coaches);
  useAnnounce(words, words !== null);
  if (words === null) return null;
  return (
    <Text level={LINE_LEVEL} tone="muted" italic accessibilityLiveRegion="polite">
      {words}
    </Text>
  );
}
