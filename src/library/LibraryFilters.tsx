// The two filters of the moves library (PRD-006): a muscle and a kind of kit, each a row of pills
// that scrolls sideways, Any first and picked until another is. The muscles and kit are the server's
// (GET /v1/moves/library/filters); while they load or fail, there are no filters to pick and the list
// still shows every move.

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { FilterRow } from '../ui';
import { LIBRARY_COPY } from './strings';
import { useLibraryFilters } from './use-library';

export type LibraryFiltersProps = Readonly<{
  muscle: string | null;
  kit: string | null;
  onMuscle: (muscle: string | null) => void;
  onKit: (kit: string | null) => void;
}>;

/** wger's own words for a muscle or a kind of kit. */
const asItIs = (label: string): string => label;

export function LibraryFilters({ muscle, kit, onMuscle, onKit }: LibraryFiltersProps) {
  const { spacing } = useTokens();
  const filters = useLibraryFilters().data;
  return (
    <View style={{ gap: spacing.space3 }}>
      <FilterRow
        title={LIBRARY_COPY.muscle}
        any={LIBRARY_COPY.any}
        options={filters?.muscles ?? []}
        words={asItIs}
        value={muscle}
        onChange={onMuscle}
      />
      <FilterRow
        title={LIBRARY_COPY.kit}
        any={LIBRARY_COPY.any}
        options={filters?.kit ?? []}
        words={asItIs}
        value={kit}
        onChange={onKit}
      />
    </View>
  );
}
