// The Group place's parameters when a tap on a push opens it (src/push/PushTaps.tsx): `at` names
// the tap (so a second tap opens it again), `item` the timeline item the push is about, absent for
// a push that names none (the chat's newest page). Read from the router's params, which may be
// missing or repeated; anything else is no tap. Pure.

export type ChatTap = Readonly<{ at: string; itemId: string | null }>;

type Params = Readonly<Record<string, string | string[] | undefined>>;

const one = (value: string | string[] | undefined) =>
  typeof value === 'string' && value !== '' ? value : null;

/** The tap that opened the chat, or null when it was opened by hand. */
export function chatTapOf(params: Params): ChatTap | null {
  const at = one(params['at']);
  if (at === null) return null;
  return { at, itemId: one(params['item']) };
}

/** The params a tap opens the chat with. */
export function chatTapParams(at: string, itemId: string | null): Readonly<Record<string, string>> {
  return itemId === null ? { at } : { at, item: itemId };
}
