// The surface audit's list (surfaces.test.ts, R15): every product file that shows a send marker
// (support/surfaces.ts), with exactly its markers and how it carries the AI label: the files its
// render reaches the AiLabel through, or the surfaces it is used only inside. Each entry carries its
// reason; one that is gone fails the audit.
//
// Fourteen's two (slice C): a private thread with a coach and the group chat, where a mention sends
// the post to a coach. Fourteen's AI label is the one muted caption under every coach message,
// "Written by AI · {time}" (product rule 10), drawn by CoachBubble in src/coaches/Bubbles.tsx and
// on nothing else; each surface reaches it through the file listed. Report this (rule 9.2, slice D)
// is Fourteen's own src/reports/ReportSheet.tsx, opened from every coach message: in the group
// chat (src/chat/MessageActions.tsx) and in a private thread (src/coaches/ThreadScreen.tsx). The
// template's ReportSheet and its list went with Automatos Go's threads.

import { frozen } from './types';

/**
 * A surface's way to the label: the files after it, in render order, the last of which renders
 * AiLabel itself (an empty path: the surface renders it). One path per branch that can send.
 */
export type LabelPath = readonly string[];

export type SendSurface = Readonly<{
  file: string;
  sends: readonly string[];
  reason: string;
}> &
  (
    | Readonly<{ labels: readonly LabelPath[]; inside?: never }>
    | Readonly<{ inside: readonly string[]; labels?: never }>
  );

/** Every product file that shows a send marker, and exactly its markers. */
export const SEND_SURFACES: readonly SendSurface[] = frozen([
  {
    file: 'src/coaches/ThreadComposer.tsx',
    sends: ['composer'],
    inside: ['src/coaches/ThreadScreen.tsx'],
    reason:
      'a private thread: the message box (moved out of ThreadScreen.tsx with Add a photo, US-209) sends to the coach; ThreadScreen.tsx draws the replies through Bubbles.tsx, which carry the caption',
  },
  {
    file: 'src/chat/ChatScreen.tsx',
    sends: ['composer'],
    labels: [['src/chat/ChatRow.tsx', 'src/coaches/Bubbles.tsx']],
    reason:
      'the group chat: a post that mentions a coach is sent to it, and its reply carries the caption',
  },
]);
