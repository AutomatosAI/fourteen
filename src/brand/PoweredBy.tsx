// "Powered by Automatos AI" as a small caption in the muted tone (product rule 10): under the
// sign-in form and under the version in Settings → About. The words are POWERED_BY (strings.ts); the
// size and colour are the type scale's caption and the muted text tone, from tokens only.

import { StyleSheet } from 'react-native';

import { Text } from '../ui';
import { POWERED_BY } from './strings';

/** body4: the scale's caption (fourteen-type.ts), 13/18. */
const CAPTION_LEVEL = 4;

export type PoweredByProps = {
  /** Centred under a form (sign-in); left-aligned in a list (About). */
  readonly centred?: boolean;
};

export function PoweredBy({ centred = false }: PoweredByProps) {
  return (
    <Text level={CAPTION_LEVEL} tone="muted" style={centred ? styles.centred : undefined}>
      {POWERED_BY}
    </Text>
  );
}

const styles = StyleSheet.create({
  centred: { textAlign: 'center' },
});
