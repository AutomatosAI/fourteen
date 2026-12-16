// What a person has typed and not sent, per message box (the group chat, each coach's thread),
// kept in memory for this run of the app. Leaving a screen unmounts its box: Android's system back
// (and its predictive back gesture), iOS's swipe back and the header's Back would otherwise drop a
// half-typed message without a word. Coming back to the screen shows it again. Never written to
// the phone's storage: it is the person's words, and a sign-out, an ended session or delete-all
// forgets every one (src/session/leave.ts); no longer being in the group forgets its chat's
// (src/chat/on-phone.ts). Pure, so vitest loads it.

const drafts = new Map<string, string>();

/** The message box a draft belongs to: the group's chat, or one coach's thread. */
export type DraftBox =
  Readonly<{ kind: 'group'; groupId: string }> | Readonly<{ kind: 'coach'; coach: string }>;

export function draftKey(box: DraftBox): string {
  return box.kind === 'group' ? `group:${box.groupId}` : `coach:${box.coach}`;
}

/** The box's unsent words; empty when there are none. */
export function draftOf(key: string): string {
  return drafts.get(key) ?? '';
}

/** Keeps the box's words; words that are only spaces are not a draft. */
export function keepDraft(key: string, text: string): void {
  if (text.trim() === '') drafts.delete(key);
  else drafts.set(key, text);
}

/** Forgets every draft: the person is leaving this phone. */
export function forgetDrafts(): void {
  drafts.clear();
}

const GROUP_PREFIX = draftKey({ kind: 'group', groupId: '' });

/**
 * Forgets a group chat's drafts: the person is no longer in that group (they left, or were
 * removed), so its unsent words never come back on rejoining. Named, only that group's; left out,
 * every group's. The coach threads' drafts stay, as the threads do (src/chat/on-phone.ts).
 */
export function forgetGroupDrafts(groupId?: string): void {
  const one = groupId === undefined ? null : draftKey({ kind: 'group', groupId });
  [...drafts.keys()]
    .filter((key) => (one === null ? key.startsWith(GROUP_PREFIX) : key === one))
    .forEach((key) => drafts.delete(key));
}

/** A message box's text and the draft it belongs to (use-draft.ts). */
export type DraftState = Readonly<{ key: string; text: string }>;

/**
 * The box's state for `key`: the same state while the key holds; the new key's own draft when it
 * changes (the chat stayed on screen while the group changed), so one box's words are never shown
 * or kept under another's key.
 */
export function followKey(state: DraftState, key: string): DraftState {
  return state.key === key ? state : { key, text: draftOf(key) };
}

/** The box a change is for: its key, and whether the person who opened it still holds the phone. */
export type OpenBox = Readonly<{ key: string; live: () => boolean }>;

/**
 * The state after the box's text changes, kept as the draft of its current key. A change that
 * comes after the person left the phone (a coach's reply that ends once they signed out, and
 * settles the box) is not kept: the next person would read their words.
 */
export function typed(
  state: DraftState,
  box: OpenBox,
  next: string | ((current: string) => string),
): DraftState {
  const base = followKey(state, box.key);
  const text = typeof next === 'function' ? next(base.text) : next;
  if (box.live()) keepDraft(box.key, text);
  return { key: box.key, text };
}
