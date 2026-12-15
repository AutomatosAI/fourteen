// A screen's photo draft (US-209) with its preview file looked after (files.ts): a draft replaced
// or removed lets its preview go, and so does one still held when the screen goes (a sheet closed
// without sending). A draft handed to a post is no longer the screen's: the post lets its preview
// go once it is sent (src/chat/posts.ts `posted`).

import { useCallback, useEffect, useRef, useState } from 'react';

import type { PhotoDraft } from './draft';
import { dropPreview } from './files';

export type DraftUpdate = PhotoDraft | null | ((current: PhotoDraft | null) => PhotoDraft | null);

const previewOf = (draft: PhotoDraft | null): string | null => draft?.photo.previewUri ?? null;

export function usePhotoDraft(): readonly [
  PhotoDraft | null,
  (next: DraftUpdate) => void,
  () => PhotoDraft | null,
] {
  const [draft, setState] = useState<PhotoDraft | null>(null);
  const held = useRef<PhotoDraft | null>(null);
  const set = useCallback((next: DraftUpdate) => {
    const before = held.current;
    const after = typeof next === 'function' ? next(before) : next;
    const gone = previewOf(before);
    if (gone !== null && gone !== previewOf(after)) dropPreview(gone);
    held.current = after;
    setState(after);
  }, []);
  /** The draft taken out of the screen for a post: its preview stays until the post is sent. */
  const handOff = useCallback((): PhotoDraft | null => {
    const taken = held.current;
    held.current = null;
    setState(null);
    return taken;
  }, []);
  useEffect(
    () => () => {
      const left = previewOf(held.current);
      if (left !== null) dropPreview(left);
    },
    [],
  );
  return [draft, set, handOff] as const;
}
