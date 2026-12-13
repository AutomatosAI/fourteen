// A step's note under its controls: a refusal in Clerk's own words (server-words.ts) or the
// machine's copy, never a code or a status. An alert to TalkBack; read out by VoiceOver when it
// appears or changes (iOS ignores live regions: useAnnounce).

import { Text, useAnnounce } from '../../ui';
import type { StepNote as Note } from '../sign-up-machine';

const NOTE_LEVEL = 3;

export function StepNote({ note }: { readonly note?: Note }) {
  useAnnounce(note?.text);
  if (!note) return null;
  return (
    <Text
      level={NOTE_LEVEL}
      tone={note.tone === 'error' ? 'accent' : 'muted'}
      accessibilityRole={note.tone === 'error' ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
    >
      {note.text}
    </Text>
  );
}
