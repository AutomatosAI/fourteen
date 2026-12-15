// A photo in a timeline (US-209): drawn at a set width, its shape kept and its height capped; a tap
// opens it full screen (PhotoViewer). VoiceOver reads the person's words for it, or whose it is.

import { useState } from 'react';
import { Pressable } from 'react-native';

import { PhotoImage } from './PhotoImage';
import { PhotoViewer } from './PhotoViewer';
import type { PhotoRef } from './schemas';

/** A photo in a timeline: this wide, at most this tall. */
export const THUMB_WIDTH = 220;
export const THUMB_MOST_HEIGHT = 280;

export type PhotoThumbProps = Readonly<{
  photo: PhotoRef;
  label: string;
  onLongPress?: () => void;
}>;

export function PhotoThumb({ photo, label, onLongPress }: PhotoThumbProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        onLongPress={onLongPress}
        accessibilityRole="imagebutton"
        accessibilityLabel={label}
      >
        <PhotoImage
          id={photo.id}
          label={label}
          size={photo}
          width={THUMB_WIDTH}
          maxHeight={THUMB_MOST_HEIGHT}
        />
      </Pressable>
      <PhotoViewer
        visible={open}
        onClose={() => setOpen(false)}
        id={photo.id}
        label={label}
        alt={photo.alt}
        size={photo}
      />
    </>
  );
}
