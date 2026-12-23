// The plate drawn for a recipe with no picture (PRD-009 US-901), and while one is on its way: a
// plate and its well, in the look's own colours. It fills the room it is given and says nothing.

import { StyleSheet, View } from 'react-native';

import { useTokens } from '../../styles/theme';

export function RecipePlate() {
  const { colours, depth, radii } = useTokens();
  return (
    <View
      style={[styles.table, { backgroundColor: colours.secondary }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View
        style={[
          styles.plate,
          {
            backgroundColor: colours.card,
            borderColor: colours.border,
            borderRadius: radii.full,
            boxShadow: depth.raised,
          },
        ]}
      >
        <View
          style={[
            styles.well,
            {
              backgroundColor: colours.muted,
              borderColor: colours.border,
              borderRadius: radii.full,
              boxShadow: depth.well,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  table: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  plate: {
    height: '82%',
    aspectRatio: 1,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  well: { height: '62%', aspectRatio: 1, borderWidth: 1 },
});
