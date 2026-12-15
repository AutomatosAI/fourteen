// The week by day (C-08 Your week): Monday to Sunday, a row of dry days (only for a person doing
// them) and a row of session days, each day as the server lists it, and the legend beside the score.
// One image to VoiceOver and TalkBack, its label saying every day in words (week-view.ts).

import { StyleSheet, View, type ViewStyle } from 'react-native';

import { useRoles, useTokens } from '../styles/theme';
import { Text } from '../ui';
import type { DayDry } from './schemas';
import { WEEK_COPY } from './strings';
import { weekGridLabel, type WeekColumn } from './week-view';

const LABEL_WIDTH = 40;
const DAY_MARK = 20;
const SESSION_MARK = 14;
const EMPTY_MARK = 6;
const LEGEND_MARK = 10;
const RING = 2;
const SESSION_RADIUS = 4;
const CELL_LEVEL = 5;

type Paints = Readonly<{ dry: string; quiet: string; session: string; unlit: string }>;

/** A dry day and a session in the look's own colours (tokens/fourteen-roles.ts). */
function usePaints(): Paints {
  const { colours } = useTokens();
  const { dotUnlit, dry, session } = useRoles();
  return { dry, quiet: colours.mutedForeground, session, unlit: dotUnlit };
}

function round(size: number): ViewStyle {
  return { width: size, height: size, borderRadius: size / 2 };
}

function dryMark(dry: DayDry | null, paints: Paints, size = DAY_MARK): ViewStyle | null {
  switch (dry) {
    case 'dry':
      return { ...round(size), backgroundColor: paints.dry };
    case 'drink':
      return { ...round(size), borderWidth: RING, borderColor: paints.quiet };
    case 'open':
    case 'to_come':
      return {
        ...round(size),
        borderWidth: RING,
        borderColor: paints.quiet,
        borderStyle: 'dashed',
      };
    case 'missed':
      return { ...round(EMPTY_MARK), backgroundColor: paints.unlit };
    default:
      return null;
  }
}

function sessionMark(session: boolean | null, paints: Paints): ViewStyle | null {
  if (session === null) return null;
  return session
    ? {
        width: SESSION_MARK,
        height: SESSION_MARK,
        borderRadius: SESSION_RADIUS,
        backgroundColor: paints.session,
      }
    : { ...round(EMPTY_MARK), backgroundColor: paints.unlit };
}

function Row({
  label,
  marks,
}: {
  readonly label: string;
  readonly marks: readonly (ViewStyle | null)[];
}) {
  return (
    <View style={styles.row}>
      <Text level={CELL_LEVEL} weight={600} style={styles.label}>
        {label}
      </Text>
      {marks.map((mark, index) => (
        <View key={index} style={styles.cell}>
          {mark === null ? null : <View style={mark} />}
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

function LegendItem({ mark, words }: { readonly mark: ViewStyle | null; readonly words: string }) {
  const { spacing } = useTokens();
  return (
    <View style={[styles.legendItem, { gap: spacing.space1 }]}>
      {mark === null ? null : <View style={mark} />}
      <Text level={CELL_LEVEL} tone="muted">
        {words}
      </Text>
    </View>
  );
}

/** The legend: the dry marks only for a person doing them. Drawing and words, read as text. */
export function WeekLegend({ doing }: { readonly doing: boolean }) {
  const paints = usePaints();
  const session = {
    width: LEGEND_MARK,
    height: LEGEND_MARK,
    borderRadius: RING,
    backgroundColor: paints.session,
  };
  return (
    <View>
      {doing ? (
        <>
          <LegendItem mark={dryMark('dry', paints, LEGEND_MARK)} words={WEEK_COPY.legendDry} />
          <LegendItem mark={dryMark('drink', paints, LEGEND_MARK)} words={WEEK_COPY.legendDrink} />
          <LegendItem
            mark={dryMark('to_come', paints, LEGEND_MARK)}
            words={WEEK_COPY.legendToCome}
          />
        </>
      ) : null}
      <LegendItem mark={session} words={WEEK_COPY.legendSession} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  label: { width: LABEL_WIDTH },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: DAY_MARK },
  centre: { textAlign: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center' },
});
