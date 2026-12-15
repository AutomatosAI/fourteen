// Me's month (C-15): "January 2027", the weekday letters, each date with a dot for a dry day and a
// square for a session, today ringed, and the legend. Each date is read by its words (month.ts).

import { StyleSheet, View } from 'react-native';

import { monthAndYear } from '../lib/calendar';
import { CALENDAR_COPY } from '../lib/strings';
import { useRoles, useTokens } from '../styles/theme';
import { Card, Text } from '../ui';
import { WhoSees, type Seen } from '../today/WhoSees';
import type { MonthCell } from './month';
import { ME_COPY } from './strings';

const COLUMNS = 7;
const CELL_WIDTH = `${100 / COLUMNS}%` as const;
const MARK = 6;
const RING = 2;
const DAY_LEVEL = 5;
const NUMBER_SIZE = 28;
const CELL_PAD = 2;

function Day({ cell }: { readonly cell: Extract<MonthCell, { kind: 'day' }> }) {
  const { colours, spacing, radii } = useTokens();
  const { dry, session } = useRoles();
  return (
    <View accessible accessibilityLabel={cell.label} style={[styles.cell, { gap: spacing.space1 }]}>
      <View
        style={[
          styles.number,
          { borderRadius: radii.full },
          cell.today ? { borderWidth: RING, borderColor: colours.accent } : null,
        ]}
      >
        <Text level={DAY_LEVEL} weight={cell.today ? 700 : 500}>
          {String(cell.day)}
        </Text>
      </View>
      <View style={[styles.marks, { gap: spacing.space1 }]}>
        {cell.dry ? (
          <View style={[styles.mark, { borderRadius: MARK / 2, backgroundColor: dry }]} />
        ) : null}
        {cell.session ? <View style={[styles.mark, { backgroundColor: session }]} /> : null}
      </View>
    </View>
  );
}

function Legend() {
  const { colours, spacing } = useTokens();
  const { dry, session } = useRoles();
  const items = [
    {
      key: 'dry',
      words: ME_COPY.legendDry,
      mark: { borderRadius: MARK / 2, backgroundColor: dry },
    },
    { key: 'session', words: ME_COPY.legendSession, mark: { backgroundColor: session } },
    {
      key: 'today',
      words: ME_COPY.legendToday,
      mark: { borderWidth: RING / 2, borderColor: colours.accent, borderRadius: MARK },
    },
  ];
  return (
    <View style={[styles.legend, { gap: spacing.space4 }]}>
      {items.map((item) => (
        <View key={item.key} style={[styles.legendItem, { gap: spacing.space1 }]}>
          <View style={[styles.mark, item.mark]} />
          <Text level={DAY_LEVEL} tone="muted">
            {item.words}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function MonthCard({
  today,
  cells,
  seen,
}: {
  readonly today: string;
  readonly cells: readonly MonthCell[];
  /** Who sees the month's sessions (the check-in lines): src/sharing/who-sees.ts 'days.session'. */
  readonly seen: Seen;
}) {
  const { spacing } = useTokens();
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <View style={[styles.legendItem, styles.between, { gap: spacing.space3 }]}>
          <Text variant="title" level={4} accessibilityRole="header">
            {monthAndYear(today)}
          </Text>
          <WhoSees seen={seen} />
        </View>
        <View style={styles.grid}>
          {CALENDAR_COPY.weekdayLetters.map((letter, index) => (
            <Text
              key={`${letter}-${index}`}
              variant="mono"
              tone="muted"
              style={[styles.cell, styles.centre]}
            >
              {letter}
            </Text>
          ))}
          {cells.map((cell) =>
            cell.kind === 'blank' ? (
              <View key={cell.key} style={styles.cell} />
            ) : (
              <Day key={cell.key} cell={cell} />
            ),
          )}
        </View>
        <Legend />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: CELL_WIDTH, alignItems: 'center', paddingVertical: CELL_PAD },
  centre: { textAlign: 'center' },
  number: {
    minWidth: NUMBER_SIZE,
    minHeight: NUMBER_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marks: { flexDirection: 'row', minHeight: MARK },
  mark: { width: MARK, height: MARK },
  legend: { flexDirection: 'row', flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
  between: { justifyContent: 'space-between' },
});
