// A message box's text, kept as a draft (drafts.ts) so leaving the screen never loses it. The box
// follows its key: when the key changes while the box stays mounted (the chat on screen while the
// group changes), it shows the new key's draft at once and keeps what is typed under the new key.

import { useCallback, useState } from 'react';

import { draftOf, followKey, typed, type DraftState } from './drafts';

export type SetDraft = (next: string | ((current: string) => string)) => void;

export function useDraft(key: string): readonly [string, SetDraft] {
  const [state, setState] = useState<DraftState>(() => ({ key, text: draftOf(key) }));
  const current = followKey(state, key);
  // React's pattern for state that follows a prop: set during render, before anything is drawn
  if (current !== state) setState(current);
  const set = useCallback<SetDraft>(
    (next) => setState((previous) => typed(previous, key, next)),
    [key],
  );
  return [current.text, set] as const;
}
