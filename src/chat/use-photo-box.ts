// The group chat's photo in the message box (US-209): the Add a photo sheet, the draft picked (its
// preview, its words for VoiceOver, Remove), and how it goes when sent: on the message to a coach
// mentioned while the server lets Chef read pictures, else as the server's own photo line with the
// box's words as its caption (no coach sees it).

import { useState } from 'react';

import { MESSAGE_MOST } from '../coaches/Composer';
import { useMe } from '../onboarding/use-me';
import type { PhotoDraft } from '../photos/draft';
import { usePhotoDraft } from '../photos/use-photo-draft';
import { CAPTION_MOST } from '../photos/schemas';
import { goesToCoach } from './photo-to-coach';
import type { PostPhoto } from './posts';
import type { Mention } from './schemas';

export function usePhotoBox() {
  const me = useMe();
  const chefPhotos = me.data?.capabilities.chefPhotos ?? false;
  const [draft, setDraft, handOff] = usePhotoDraft();
  const [adding, setAdding] = useState(false);
  /** The draft as a post's photo, taken out of the box (its preview goes once the post is sent). */
  const take = (mentions: readonly Mention[]): PostPhoto | undefined => {
    const taken = handOff();
    if (taken === null) return undefined;
    return { draft: taken, toCoach: goesToCoach(mentions, chefPhotos) };
  };
  return {
    draft,
    setDraft,
    adding,
    open: () => setAdding(true),
    close: () => setAdding(false),
    picked: (picked: PhotoDraft) => {
      setDraft(picked);
      setAdding(false);
    },
    take,
    /** A caption holds 500 characters; a message 2,000. */
    most: draft === null ? MESSAGE_MOST : CAPTION_MOST,
  };
}

export type PhotoBox = ReturnType<typeof usePhotoBox>;
