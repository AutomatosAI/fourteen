// The small square beside a move on a workout's page (PRD-009 US-902): its picture, shown whole on
// the light ground (paper.ts), or its number in the same space. When there is a picture or steps it
// is a key that opens them under the move; its number stays until the picture arrives, and if none
// does.

import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronUp from 'lucide-react-native/icons/chevron-up';
import { Image, StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { KeyPress } from '../ui/KeyPress';
import { Text } from '../ui';
import { ICON_STROKE } from '../ui/paint';
import { LazyPicture } from './LazyPicture';
import { paperOf } from './paper';
import type { MoveHelp } from './schemas';
import { MOVES_COPY } from './strings';
import { thumbOf } from './thumb';
import { movePictures } from './use-moves';

export const THUMB = 56;
const NUMBER_LEVEL = 3;
const CHEVRON = 14;

export type MoveThumbProps = Readonly<{
  move: string;
  /** Which move of its part it is, from 1. */
  number: number;
  help: MoveHelp | null;
  open: boolean;
  onToggle: () => void;
}>;

function NumberFace({ number, open }: Readonly<{ number: number; open: boolean | null }>) {
  const { colours } = useTokens();
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <View style={styles.middle}>
      <Text level={NUMBER_LEVEL} weight={700} fit>
        {String(number)}
      </Text>
      {open === null ? null : (
        <Chevron size={CHEVRON} color={colours.mutedForeground} strokeWidth={ICON_STROKE} />
      )}
    </View>
  );
}

function Face({
  uri,
  number,
  open,
}: Readonly<{ uri: string | null; number: number; open: boolean }>) {
  const tokens = useTokens();
  const { radii, spacing } = tokens;
  if (uri === null) return <NumberFace number={number} open={open} />;
  return (
    <View
      style={[
        styles.paper,
        // this step of corner, over a picture inset by space1, cuts none of it
        { backgroundColor: paperOf(tokens), padding: spacing.space1, borderRadius: radii.segment },
      ]}
    >
      <Image source={{ uri }} style={styles.picture} resizeMode="contain" />
    </View>
  );
}

export function MoveThumb({ move, number, help, open, onToggle }: MoveThumbProps) {
  const { colours, depth, radii, relief } = useTokens();
  const thumb = thumbOf(help);
  const box = [styles.box, { borderRadius: radii.control }];
  if (!thumb.opens) {
    return (
      <View
        style={[box, { backgroundColor: colours.muted }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <NumberFace number={number} open={null} />
      </View>
    );
  }
  return (
    <KeyPress
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityLabel={open ? MOVES_COPY.hide(move) : MOVES_COPY.show(move)}
      accessibilityState={{ expanded: open }}
      face={(pressed) => [
        box,
        styles.key,
        {
          borderColor: colours.border,
          backgroundColor: pressed ? relief.keyHeld : relief.key,
          boxShadow: pressed ? depth.keyHeld : depth.key,
        },
      ]}
    >
      {() =>
        thumb.picture === null ? (
          <NumberFace number={number} open={open} />
        ) : (
          <LazyPicture key={thumb.picture} source={movePictures} id={thumb.picture}>
            {(uri) => <Face uri={uri} number={number} open={open} />}
          </LazyPicture>
        )
      }
    </KeyPress>
  );
}

const styles = StyleSheet.create({
  // a number at the largest text size may stand taller than the box, so it grows rather than cuts
  box: { width: THUMB, minHeight: THUMB, justifyContent: 'center' },
  key: { borderWidth: 1 },
  middle: { alignItems: 'center', justifyContent: 'center' },
  paper: { width: THUMB - 2, height: THUMB - 2 },
  picture: { width: '100%', height: '100%' },
});
