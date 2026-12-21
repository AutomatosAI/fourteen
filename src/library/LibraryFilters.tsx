// The two filters of the moves library (PRD-006): a muscle and a kind of kit, each a row of pills
// that scrolls sideways, Any first and picked until another is. The muscles and kit are the server's
// (GET /v1/moves/library/filters); while they load or fail, there are no filters to pick and the list
// still shows every move.

import { ScrollView, StyleSheet, View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Pill, Text } from '../ui';
import { LIBRARY_COPY } from './strings';
import { useLibraryFilters } from './use-library';

type RowProps = Readonly<{
  title: string;
  options: readonly string[];
  value: string | null;
  onChange: (value: string | null) => void;
}>;

function FilterRow({ title, options, value, onChange }: RowProps) {
  const { spacing } = useTokens();
  if (options.length === 0) return null;
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text variant="eyebrow" accessibilityRole="header">
        {title}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={[styles.row, { gap: spacing.space2 }]}>
          <Pill label={LIBRARY_COPY.any} selected={value === null} onPress={() => onChange(null)} />
          {options.map((option) => (
            <Pill
              key={option}
              label={option}
              selected={option === value}
              onPress={() => onChange(option === value ? null : option)}
            />
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

export type LibraryFiltersProps = Readonly<{
  muscle: string | null;
  kit: string | null;
  onMuscle: (muscle: string | null) => void;
  onKit: (kit: string | null) => void;
}>;

export function LibraryFilters({ muscle, kit, onMuscle, onKit }: LibraryFiltersProps) {
  const { spacing } = useTokens();
  const filters = useLibraryFilters().data;
  return (
    <View style={{ gap: spacing.space3 }}>
      <FilterRow
        title={LIBRARY_COPY.muscle}
        options={filters?.muscles ?? []}
        value={muscle}
        onChange={onMuscle}
      />
      <FilterRow
        title={LIBRARY_COPY.kit}
        options={filters?.kit ?? []}
        value={kit}
        onChange={onKit}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
});
