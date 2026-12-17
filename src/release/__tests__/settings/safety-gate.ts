// The safety gate audit's wiring (safety-gate.test.ts, US-121): each product file that sends a
// person's words to a coach or the group, the call it makes through, and the file that screens the
// text first (checkBeforeSend); and each file that screens a coach's words before any screen can
// draw them (screenReply). A new caller of a sending call fails the audit until it is listed here
// with the file that screens for it.

import { frozen } from './types';

export type Sender = Readonly<{
  /** The call that sends the words ("sendTurn("). */
  call: string;
  /** The one product file allowed to make it. */
  file: string;
  /** What that file hands the call to, so it only runs after the screen. */
  through: string;
  /** The file that screens the text first. */
  screen: string;
  reason: string;
}>;

export const SENDERS: readonly Sender[] = frozen([
  {
    call: 'sendTurn(',
    file: 'src/coaches/use-thread.ts',
    through: 'sessionTurns().send(',
    screen: 'src/coaches/turns.ts',
    reason: 'a private turn opens only inside turns.send, after checkBeforeSend passed',
  },
  {
    call: 'postChatMessage(',
    file: 'src/chat/use-chat.ts',
    through: 'sessionPosts(groupId).post(',
    screen: 'src/chat/posts.ts',
    reason: 'a group post goes through posts.post, which screens it and shows the writer the card',
  },
  {
    call: 'postChatPhoto(',
    file: 'src/chat/use-chat.ts',
    through: 'sessionPosts(groupId).post(',
    screen: 'src/chat/posts.ts',
    reason:
      'a photo’s caption is the post’s words: the photo line goes from posts.post (and its Try ' +
      'again), after checkBeforeSend, the card shown to the writer as for any post',
  },
  {
    call: 'requestWorkoutDraft(',
    file: 'src/book/use-draft.ts',
    through: 'prepareWorkoutAsk(',
    screen: 'src/book/ask.ts',
    reason:
      'an ask for a workout (PRD-002 US-204) is sent only with what prepareWorkoutAsk (or prepareFromReply) returns, after checkBeforeSend passed its note or text',
  },
  {
    call: 'requestRecipeDraft(',
    file: 'src/book/use-draft.ts',
    through: 'prepareRecipeAsk(',
    screen: 'src/book/ask.ts',
    reason:
      'an ask for a recipe (PRD-002 US-205) is sent only with what prepareRecipeAsk (or prepareFromReply) returns, after checkBeforeSend passed what they have, what to avoid or the text; beside a photo (PRD-004 US-415) preparePhotoAsk passes what to avoid the same way',
  },
  {
    call: 'requestDinnersDraft(',
    file: 'src/dinners/use-planner.ts',
    through: 'planner.ask(',
    screen: 'src/book/ask.ts',
    reason:
      'an ask for the week’s dinners (PRD-004 US-404) is sent only inside planner.ask, with what prepareDinnersAsk returns after askLineOf (checkBeforeSend) passed what is in already and what to avoid',
  },
  {
    call: 'requestProgrammeDraft(',
    file: 'src/programmes/use-programme-draft.ts',
    through: 'prepareProgrammeAsk(',
    screen: 'src/book/ask.ts',
    reason:
      'an ask for a programme (PRD-004 US-411) is sent only with what prepareProgrammeAsk returns, whose note went through prepareWorkoutAsk and checkBeforeSend',
  },
]);

/** The files that screen a coach's words as they arrive or are read (screenReply). */
export const REPLY_SCREENS: readonly string[] = frozen([
  'src/coaches/reply.ts',
  'src/chat/schemas.ts',
  'src/book/screen-content.ts',
]);

/** The one product file that reads a reply's words as they came, before the screen. */
export const UNSCREENED_READER = 'src/coaches/reply.ts';

/**
 * The files that draw a coach's words (<CoachBubble), each fed only by rows built from screened
 * words: thread-view.ts (the kept thread and Reply.screened) and src/chat/view.ts (schemas.ts and
 * Reply.screened).
 */
export const COACH_TEXT_DRAWERS: readonly string[] = frozen([
  'src/coaches/ThreadScreen.tsx',
  'src/chat/ChatRow.tsx',
]);
