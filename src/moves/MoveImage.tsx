// A move's picture (PRD-004 US-414): whole, in its own shape (size.ts), never cropped and with
// nothing drawn over it, on a light ground in every look (paper.ts). Its room is kept from the
// start, so nothing moves when it arrives. One that cannot be read says so in its room.

import { Image, StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Text } from '../ui';
import { paperOf } from './paper';
import type { MovePicture } from './schemas';
import { pictureBox } from './size';
import { MOVES_COPY } from './strings';
import { useMovePicture } from './use-moves';

const NOTE_LEVEL = 5;

type MoveImageProps = Readonly<{
  move: string;
  picture: MovePicture;
  /** What the player gives the picture across a room; size.ts's own when there is none. */
  tallest?: number | null;
}>;

export function MoveImage({ move, picture, tallest }: MoveImageProps) {
  const tokens = useTokens();
  const { colours, spacing } = tokens;
  const state = useMovePicture(picture.id);
  const box = pictureBox(picture, tallest ?? undefined);
  if (state.kind === 'shown') {
    return (
      <Image
        source={{ uri: state.uri }}
        style={[box, { backgroundColor: paperOf(tokens) }]}
        resizeMode="contain"
        accessible
        accessibilityRole="image"
        accessibilityLabel={MOVES_COPY.pictureLabel(move)}
      />
    );
  }
  const words = state.kind === 'loading' ? MOVES_COPY.pictureLoading : MOVES_COPY.pictureGone;
  return (
    <View
      style={[box, styles.waiting, { backgroundColor: colours.muted, padding: spacing.space3 }]}
      accessible
      accessibilityLabel={words}
    >
      {state.kind === 'gone' ? (
        <Text level={NOTE_LEVEL} tone="muted">
          {words}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  waiting: { justifyContent: 'center' },
});
