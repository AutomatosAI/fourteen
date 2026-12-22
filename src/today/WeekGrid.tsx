// The week by day (C-08 Your week): Monday to Sunday, a row of dry days (only for a person doing
// them) and a row of session days, each day as the server lists it, and the legend beside the score.
// One image to VoiceOver and TalkBack, its label saying every day in words (week-view.ts).

import { StyleSheet, View, type ViewStyle } from 'react-native';

import { DAY_MARK, DayMark, type DayMarkProps } from '../charts/DayMark';
import { useRoles, useTokens } from '../styles/theme';
import { Text } from '../ui';
import type { DayDry } from './schemas';
import { WEEK_COPY } from './strings';
import { Arrives } from './Arrives';
import { weekGridLabel, type WeekColumn } from './week-view';

const LABEL_WIDTH = 40;
const LEGEND_MARK = 12;
const RING = 2;
const LEGEND_CORNER = 3;
const CELL_LEVEL = 5;
/** A mark's room above and below: two rows of glowing marks never touch. */
const CELL_ROOM = 6;

type Mark = DayMarkProps | null;
type Paints = Readonly<{ dry: string; quiet: string; session: string }>;

/** A dry day and a session in the look's own colours (tokens/fourteen-roles.ts). */
function usePaints(): Paints {
  const { colours } = useTokens();
  const { dry, session } = useRoles();
  return { dry, quiet: colours.mutedForeground, session };
}

function dryMark(dry: DayDry | null, paints: Paints): Mark {
  switch (dry) {
    case 'dry':
      return { kind: 'lamp', colour: paints.dry };
    case 'drink':
      return { kind: 'ring', colour: paints.quiet };
    case 'open':
    case 'to_come':
      return { kind: 'dashed', colour: paints.quiet };
    case 'missed':
      return { kind: 'hole', colour: paints.quiet };
    default:
      return null;
  }
}

function sessionMark(session: boolean | null, paints: Paints): Mark {
  if (session === null) return null;
  return session
    ? { kind: 'square', colour: paints.session }
    : { kind: 'hole', colour: paints.quiet };
}

function Row({ label, marks }: { readonly label: string; readonly marks: readonly Mark[] }) {
  return (
    <View style={styles.row}>
      <Text level={CELL_LEVEL} weight={600} style={styles.label}>
        {label}
      </Text>
      {marks.map((mark, index) => (
        <View key={index} style={styles.cell}>
          {mark === null ? null : (
            <Arrives as="mark" name={mark.kind}>
              <DayMark {...mark} />
            </Arrives>
          )}
        </View>
      ))}
    </View>
  );
}

export function WeekGrid({
  columns,
  doing,
}: {
  readonly columns: readonly WeekColumn[];
  readonly doing: boolean;
}) {
  const paints = usePaints();
  const { spacing } = useTokens();
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={weekGridLabel(columns, doing)}
      style={{ gap: spacing.space2 }}
    >
      <View style={styles.row}>
        <View style={styles.label} />
        {columns.map((column) => (
          <Text key={column.date} variant="mono" tone="muted" style={[styles.cell, styles.centre]}>
            {column.letter}
          </Text>
        ))}
      </View>
      {doing ? (
        <Row
          label={WEEK_COPY.rowDry}
          marks={columns.map((column) => dryMark(column.dry, paints))}
        />
      ) : null}
      <Row
        label={WEEK_COPY.rowSession}
        marks={columns.map((column) => sessionMark(column.session, paints))}
      />
    </View>
  );
}

/** The legend's own marks: the same shapes, small and flat (under the dot board's least size). */
function useLegend(doing: boolean): readonly Readonly<{ mark: ViewStyle; words: string }>[] {
  const paints = usePaints();
  const box = { width: LEGEND_MARK, height: LEGEND_MARK };
  const round = { ...box, borderRadius: LEGEND_MARK / 2 };
  const ring = { ...round, borderWidth: RING, borderColor: paints.quiet };
  const dry = [
    { mark: { ...round, backgroundColor: paints.dry }, words: WEEK_COPY.legendDry },
    { mark: ring, words: WEEK_COPY.legendDrink },
    { mark: { ...ring, borderStyle: 'dashed' as const }, words: WEEK_COPY.legendToCome },
  ];
  const session = { ...box, borderRadius: LEGEND_CORNER, backgroundColor: paints.session };
  return [...(doing ? dry : []), { mark: session, words: WEEK_COPY.legendSession }];
}

/** The legend: the dry marks only for a person doing them. Drawing and words, read as text. */
export function WeekLegend({ doing }: { readonly doing: boolean }) {
  const { spacing } = useTokens();
  return (
    <View>
      {useLegend(doing).map(({ mark, words }) => (
        <View key={words} style={[styles.legendItem, { gap: spacing.space2 }]}>
          <View style={mark} />
          <Text level={CELL_LEVEL} tone="muted">
            {words}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  label: { width: LABEL_WIDTH },
  cell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: DAY_MARK + CELL_ROOM,
  },
  centre: { textAlign: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
});
