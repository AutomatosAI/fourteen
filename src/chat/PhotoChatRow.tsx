// Photos in the group chat (US-209): a photo line (a member's photo in their bubble, their words
// under it) and a check-in that carries a photo (its fixed line, then the photo); a message's
// picture drawn in its bubble, or one plain line when its owner deleted it. A tap opens the photo
// full screen (PhotoThumb); VoiceOver reads the person's words for it, or whose it is.

import { View } from 'react-native';

import { FixedLine, FriendBubble, OwnBubble } from '../coaches/Bubbles';
import { photoLabel } from '../photos/labels';
import { PhotoThumb } from '../photos/PhotoThumb';
import { PHOTO_COPY } from '../photos/strings';
import { useTokens } from '../styles/theme';
import { Text } from '../ui';
import type { PhotoRow } from './photo-rows';
import type { Picture } from './view';

const NOTE_LEVEL = 5;

/** What VoiceOver reads for a photo row. */
export function photoRowLabel(row: PhotoRow): string {
  const picture = photoLabel(row.photo.alt, { name: row.name, you: row.you });
  return [row.text, picture, row.time].filter((part) => part !== null).join(', ');
}

/** A message's picture: the photo, or a plain line when it was deleted; nothing for none. */
export function PictureOf({
  picture,
  name,
  you,
}: {
  picture: Picture;
  name: string | null;
  you: boolean;
}) {
  if (picture.photo !== undefined) {
    return (
      <PhotoThumb photo={picture.photo} label={photoLabel(picture.photo.alt, { name, you })} />
    );
  }
  if (picture.photoGone !== true) return null;
  return (
    <Text level={NOTE_LEVEL} tone="muted" ink={you ? 'mineQuiet' : undefined}>
      {PHOTO_COPY.unavailable}
    </Text>
  );
}

export function PhotoChatRow({ row }: { readonly row: PhotoRow }) {
  const { spacing } = useTokens();
  const label = photoLabel(row.photo.alt, { name: row.name, you: row.you });
  const thumb = <PhotoThumb photo={row.photo} label={label} />;
  if (row.shape === 'checkIn') {
    return (
      <View style={{ gap: spacing.space1, alignItems: 'center' }}>
        {row.text === null ? null : <FixedLine text={row.text} time={row.time} />}
        {thumb}
      </View>
    );
  }
  if (row.you) return <OwnBubble text={row.text ?? ''} time={row.time} media={thumb} />;
  return <FriendBubble name={row.name} text={row.text ?? ''} time={row.time} media={thumb} />;
}
