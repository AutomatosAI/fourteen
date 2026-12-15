// A photo from the server, drawn from memory (use-photo.ts): its shape kept, as wide as it is given,
// no taller than `maxHeight`; a quiet box while it loads, and one plain line when it is gone. The
// person's own words for it, or whose it is, are what VoiceOver reads (labels.ts).

import { Image, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Text } from '../ui';
import { heightAt, type Size } from './size';
import { PHOTO_COPY } from './strings';
import { usePhoto } from './use-photo';

const NOTE_LEVEL = 5;

export type PhotoImageProps = Readonly<{
  id: string;
  label: string;
  size: Size;
  width: number;
  maxHeight?: number;
}>;

export function PhotoImage({ id, label, size, width, maxHeight }: PhotoImageProps) {
  const { colours, radii, spacing } = useTokens();
  const state = usePhoto(id);
  const tall = heightAt(width, size);
  const height = maxHeight === undefined ? tall : Math.min(tall, maxHeight);
  const box = { width, height, borderRadius: radii.card, backgroundColor: colours.muted };
  if (state.kind === 'shown') {
    return (
      <Image
        source={{ uri: state.uri }}
        style={box}
        resizeMode="cover"
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
      />
    );
  }
  return (
    <View
      style={[box, { justifyContent: 'center', padding: spacing.space3 }]}
      accessible
      accessibilityLabel={state.kind === 'loading' ? PHOTO_COPY.loading : PHOTO_COPY.unavailable}
    >
      {state.kind === 'gone' ? (
        <Text level={NOTE_LEVEL} tone="muted">
          {PHOTO_COPY.unavailable}
        </Text>
      ) : null}
    </View>
  );
}
