// The group chat on screen, for a push that arrives while the app is open (US-112's last box,
// US-116): a push about the group whose chat is on screen makes that chat read again at once and
// shows no banner (the person is looking at it); any other push, and the daily dry question, shows
// as the reminders' handler says. The chat says when it is on screen (src/chat/ChatScreen.tsx); the
// notification handler (src/reminders/native.ts) and the arrival listener (use-push.ts) ask here.
// Pure state of one launch, no native module.

import { pushDataOf } from './tap';

export type ChatOnScreen = Readonly<{ groupId: string; readNow: () => void }>;

let shown: ChatOnScreen | null = null;

/** The chat on screen now, or null. */
export function chatOnScreen(): ChatOnScreen | null {
  return shown;
}

/** The chat came on screen; the answer takes it off again (only if it is still the one shown). */
export function showChat(chat: ChatOnScreen): () => void {
  shown = chat;
  return () => {
    if (shown === chat) shown = null;
  };
}

/** True when a push's data is about the group whose chat is on screen. */
export function isForChatOnScreen(data: unknown, onScreenGroupId: string | null): boolean {
  if (onScreenGroupId === null) return false;
  return pushDataOf(data)?.groupId === onScreenGroupId;
}

/** Whether a notification that arrives while the app is open shows its banner. */
export function showsBanner(data: unknown, onScreenGroupId: string | null): boolean {
  return !isForChatOnScreen(data, onScreenGroupId);
}

/** A push arrived while the app is open: the chat on screen reads again when it is about it. */
export function pushArrived(data: unknown, screen: ChatOnScreen | null = shown): boolean {
  if (screen === null || !isForChatOnScreen(data, screen.groupId)) return false;
  screen.readNow();
  return true;
}
