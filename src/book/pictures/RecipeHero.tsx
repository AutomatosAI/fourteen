// The large picture across the top of a recipe's page (PRD-009 US-901), with "Picture made with AI"
// under it. With none there is a drawn plate in the same shape. The picture's room and its caption's
// are kept from the start, so nothing jumps; the caption is seen and read once the picture is there.

import { Image, StyleSheet, View } from 'react-native';

import { LazyPicture } from '../../moves/LazyPicture';
import { useTokens } from '../../styles/theme';
import { Text } from '../../ui';
import type { RecipePicture } from '../picture';
import { BOOK_COPY } from '../strings';
import { RecipePlate } from './RecipePlate';
import { recipePictures } from './source';

/** The library's large pictures are 1200 by 675: a plate is drawn in the same shape. */
export const PLATE_SHAPE = 1200 / 675;

function Room({ shape, uri, alt }: Readonly<{ shape: number; uri: string | null; alt: string }>) {
  const { radii } = useTokens();
  return (
    <View style={[styles.room, { aspectRatio: shape, borderRadius: radii.card }]}>
      {uri === null ? (
        <RecipePlate />
      ) : (
        <Image
          source={{ uri }}
          style={styles.fill}
          resizeMode="contain"
          accessible
          accessibilityRole="image"
          accessibilityLabel={alt}
        />
      )}
    </View>
  );
}

export function RecipeHero({ picture }: Readonly<{ picture: RecipePicture | null }>) {
  const { spacing } = useTokens();
  if (picture === null) return <Room shape={PLATE_SHAPE} uri={null} alt="" />;
  return (
    <LazyPicture key={picture.id} source={recipePictures} id={picture.id}>
      {(uri) => (
        <View style={{ gap: spacing.space1 }}>
          <Room shape={picture.width / picture.height} uri={uri} alt={picture.alt} />
          <View
            style={uri === null ? styles.unseen : null}
            accessibilityElementsHidden={uri === null}
            importantForAccessibility={uri === null ? 'no-hide-descendants' : 'auto'}
          >
            <Text level={5} tone="subtle">
              {BOOK_COPY.pictureByAi}
            </Text>
          </View>
        </View>
      )}
    </LazyPicture>
  );
}

const styles = StyleSheet.create({
  room: { width: '100%', overflow: 'hidden' },
  fill: { width: '100%', height: '100%' },
  unseen: { opacity: 0 },
});
