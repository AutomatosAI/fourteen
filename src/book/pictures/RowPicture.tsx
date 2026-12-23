// A row's square (PRD-009): a recipe's small picture or its plate; a workout's move picture, whole on
// the light ground and never cropped or tinted (src/moves/paper.ts), or its kit's icon. The plate or
// the icon is there until the picture is, and stays if it can't be read. Always the same room, so a
// row is the same height with a picture and without, and nothing jumps.

import Dumbbell from 'lucide-react-native/icons/dumbbell';
import InfinityLoop from 'lucide-react-native/icons/infinity';
import PersonStanding from 'lucide-react-native/icons/person-standing';
import Weight from 'lucide-react-native/icons/weight';
import { Image, StyleSheet, View } from 'react-native';

import { LazyPicture } from '../../moves/LazyPicture';
import { paperOf } from '../../moves/paper';
import { movePictures } from '../../moves/use-moves';
import { useTokens } from '../../styles/theme';
import { ICON_STROKE } from '../../ui/paint';
import { RecipePlate } from './RecipePlate';
import { recipePictures } from './source';
import type { Kit, Stand } from './stand';

export const ROW_PICTURE = 56;
const KIT_ICON = 24;
const KIT_ICONS = {
  none: PersonStanding,
  band: InfinityLoop,
  dumbbells: Dumbbell,
  gym: Weight,
} as const;

function KitIcon({ kit }: Readonly<{ kit: Kit }>) {
  const { colours } = useTokens();
  const Icon = KIT_ICONS[kit];
  return (
    <View style={[styles.box, styles.middle, { backgroundColor: colours.secondary }]}>
      <Icon size={KIT_ICON} color={colours.foreground} strokeWidth={ICON_STROKE} />
    </View>
  );
}

function MovePicture({ id, kit }: Readonly<{ id: string; kit: Kit }>) {
  const tokens = useTokens();
  const { spacing } = tokens;
  return (
    <LazyPicture source={movePictures} id={id}>
      {(uri) =>
        uri === null ? (
          <KitIcon kit={kit} />
        ) : (
          <View style={[styles.box, { backgroundColor: paperOf(tokens), padding: spacing.space1 }]}>
            <Image source={{ uri }} style={styles.fill} resizeMode="contain" />
          </View>
        )
      }
    </LazyPicture>
  );
}

function RecipeSmall({ id }: Readonly<{ id: string }>) {
  return (
    <LazyPicture source={recipePictures} id={id}>
      {(uri) => (
        <View style={styles.box}>
          {uri === null ? (
            <RecipePlate />
          ) : (
            <Image source={{ uri }} style={styles.fill} resizeMode="contain" />
          )}
        </View>
      )}
    </LazyPicture>
  );
}

function Held({ stand }: Readonly<{ stand: Stand }>) {
  switch (stand.kind) {
    case 'recipe':
      return <RecipeSmall key={stand.id} id={stand.id} />;
    case 'move':
      return <MovePicture key={stand.id} id={stand.id} kit={stand.kit} />;
    case 'plate':
      return <RecipePlate />;
    case 'kit':
      return <KitIcon kit={stand.kit} />;
  }
}

/** Decoration to VoiceOver: the row is read by its title and line. */
export function RowPicture({ stand }: Readonly<{ stand: Stand }>) {
  const { radii } = useTokens();
  return (
    <View
      // this step of corner, over a picture inset by space1, cuts none of it
      style={[styles.box, styles.clip, { borderRadius: radii.segment }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Held stand={stand} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: ROW_PICTURE, height: ROW_PICTURE },
  clip: { overflow: 'hidden' },
  fill: { width: '100%', height: '100%' },
  middle: { alignItems: 'center', justifyContent: 'center' },
});
