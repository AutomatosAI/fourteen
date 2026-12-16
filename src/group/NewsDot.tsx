// The dot beside a group whose chat has something new (PRD-003 US-301). Never the only sign: the
// row or the switcher says it in words too (switcher.ts), so VoiceOver skips the dot itself.

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { DOT_SIZE } from '../ui/variants';

export function NewsDot() {
  const { colours } = useTokens();
  return (
    <View
      accessible={false}
      importantForAccessibility="no"
      style={{
        width: DOT_SIZE,
        height: DOT_SIZE,
        borderRadius: DOT_SIZE / 2,
        backgroundColor: colours.primary,
      }}
    />
  );
}
