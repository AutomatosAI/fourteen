// "Chef is answering…" at the foot of the group chat (US-307): the coaches the live stream says are
// writing in the group (use-chat.ts `answering`, which leaves out the ones the person's own post
// already shows coming). It is said to VoiceOver politely, once each time its words change
// (useAnnounce), and TalkBack hears its live region. Words, not colour alone.

import type { Coach } from '../coaches/coaches';
import { Text, useAnnounce } from '../ui';
import { answeringWords } from './answering';

const LINE_LEVEL = 5;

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
