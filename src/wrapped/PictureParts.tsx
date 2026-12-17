// The parts of the picture of the week (WrappedPicture.tsx): what leads it, the figures, the strip
// with the crown and the season's line, and the foot with the group's name and the app's. Each
// draws only what the card holds (card.ts), at the sizes layout.ts gives.

import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { CrownMark } from '../boards/CrownMark';
import { WEEK_TOP } from '../boards/race';
import { APP_NAME, POWERED_BY } from '../brand/strings';
import { DotRing } from '../charts/DotRing';
import { areaPath, linePath, xPositions, yOf, type Plot } from '../charts/geometry';
import { SoftFill } from '../charts/SoftFill';
import { useRoles } from '../styles/theme';
import { DotNumber } from '../today/DotNumber';
import type { WrappedCard } from './card';
import {
  FIGURE_GAP,
  figuresOf,
  leadOf,
  LINE_GAP,
  PICTURE_WIDTH,
  type PictureLayout,
  type PictureShape,
} from './layout';
import { PictureText } from './PictureText';
import { PICTURE_COPY } from './strings';

const RACE_STROKE = 3;
const RACE_DOT = 3;
const RACE_NOW = 5.5;
const CROWN = 30;

export type PartProps = Readonly<{
  card: WrappedCard;
  layout: PictureLayout;
  shape: PictureShape;
}>;

/** Seven dots, Monday first: lit for a day trained. */
function DayDots({ days, layout }: { days: readonly boolean[]; layout: PictureLayout }) {
  const { session, dotUnlit } = useRoles();
  const size = layout.dayDot;
  return (
    <View style={[styles.row, { gap: layout.dayGap }]}>
      {days.map((trained, index) => (
        <View
          key={index}
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: trained ? session : dotUnlit,
          }}
        />
      ))}
    </View>
  );
}

function Figure({ card, layout, of }: PartProps & { of: 'sessions' | 'dryDays' }) {
  const value = of === 'sessions' ? (card.sessions?.count ?? 0) : (card.dryDays ?? 0);
  return (
    <View style={{ gap: LINE_GAP }}>
      <View style={[styles.baseline, { gap: LINE_GAP }]}>
        <PictureText type="figure">{String(value)}</PictureText>
        <PictureText type="words" weight={600}>
          {PICTURE_COPY[of](value)}
        </PictureText>
      </View>
      {of === 'sessions' && card.sessions !== null ? (
        <DayDots days={card.sessions.days} layout={layout} />
      ) : null}
    </View>
  );
}

function ScoreWords({ card, centred }: { card: WrappedCard; centred: boolean }) {
  if (card.score === null) return null;
  return (
    <View style={centred ? styles.centred : null}>
      <PictureText type="words" weight={700}>
        {PICTURE_COPY.of(card.score.score, card.score.outOf)}
      </PictureText>
      <PictureText type="small" tone="muted">
        {PICTURE_COPY.score}
      </PictureText>
    </View>
  );
}

function ScoreLead(props: PartProps & { score: NonNullable<WrappedCard['score']> }) {
  const { card, layout, shape, score } = props;
  const ring = (
    <DotRing
      score={score.score}
      outOf={score.outOf}
      size={layout.ring}
      accessibilityLabel={PICTURE_COPY.of(score.score, score.outOf)}
    />
  );
  if (shape === 'tall') {
    return (
      <View style={[styles.centred, { gap: LINE_GAP }]}>
        {ring}
        <ScoreWords card={card} centred />
      </View>
    );
  }
  return (
    <View style={[styles.row, { gap: layout.columnGap }]}>
      {ring}
      <View style={{ gap: FIGURE_GAP }}>
        <ScoreWords card={card} centred={false} />
        {figuresOf(card).map((of) => (
          <Figure key={of} {...props} of={of} />
        ))}
      </View>
    </View>
  );
}

/** The first figure the card holds, in dots: the score in its ring, or a count on its own. */
export function Lead(props: PartProps) {
  const { card, layout } = props;
  const lead = leadOf(card);
  if (card.score !== null) return <ScoreLead {...props} score={card.score} />;
  if (lead === null || lead === 'score') return null;
  const value = lead === 'sessions' ? (card.sessions?.count ?? 0) : (card.dryDays ?? 0);
  const words = PICTURE_COPY[lead](value);
  return (
    <View style={[styles.centred, { gap: LINE_GAP }]}>
      <DotNumber value={value} pitch={layout.pitch} accessibilityLabel={`${value} ${words}`} />
      <PictureText type="words" weight={700}>
        {words}
      </PictureText>
      {lead === 'sessions' && card.sessions !== null ? (
        <View style={{ paddingTop: LINE_GAP }}>
          <DayDots days={card.sessions.days} layout={layout} />
        </View>
      ) : null}
    </View>
  );
}

/** The figures that do not lead, side by side (beside the ring on a square: ScoreLead). */
export function Figures(props: PartProps) {
  const { card, shape } = props;
  const figures = card.score !== null && shape === 'square' ? [] : figuresOf(card);
  if (figures.length === 0) return null;
  return (
    <View style={[styles.row, figures.length > 1 ? styles.apart : styles.middle]}>
      {figures.map((of) => (
        <Figure key={of} {...props} of={of} />
      ))}
    </View>
  );
}

function RaceLine({
  race,
  width,
  height,
}: {
  race: NonNullable<WrappedCard['race']>;
  width: number;
  height: number;
}) {
  const { session } = useRoles();
  const plot: Plot = {
    left: RACE_NOW,
    top: RACE_NOW,
    width: width - RACE_NOW * 2,
    height: height - RACE_NOW * 2,
  };
  const xs = xPositions(race.length, plot);
  const points = race.map((value, index) =>
    value === null ? null : { x: xs[index] ?? 0, y: yOf(value, WEEK_TOP, plot) },
  );
  const last = points.findLastIndex((point) => point !== null);
  return (
    <Svg width={width} height={height}>
      <SoftFill d={areaPath(points, height)} colour={session} from={plot.top} to={height} />
      <Path
        d={linePath(points)}
        stroke={session}
        strokeWidth={RACE_STROKE}
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      />
      {points.map((point, index) =>
        point === null ? null : (
          <Circle
            key={index}
            cx={point.x}
            cy={point.y}
            r={index === last ? RACE_NOW : RACE_DOT}
            fill={session}
          />
        ),
      )}
    </Svg>
  );
}

/** The crown, and the person's own season line with what it is over it. */
export function Strip({ card, layout }: PartProps) {
  if (!card.crown && card.race === null) return null;
  const inside = PICTURE_WIDTH - layout.padX * 2;
  const width = card.crown ? inside / 2 : inside;
  return (
    <View style={[styles.row, card.race === null ? styles.middle : styles.apart]}>
      {card.crown ? (
        <View style={[styles.crown, { gap: LINE_GAP }]}>
          <CrownMark size={CROWN} />
          <PictureText type="small" weight={600}>
            {PICTURE_COPY.crown}
          </PictureText>
        </View>
      ) : null}
      {card.race === null ? null : (
        <View>
          <PictureText type="small" tone="muted">
            {PICTURE_COPY.race}
          </PictureText>
          <RaceLine race={card.race} width={width} height={layout.raceHeight} />
        </View>
      )}
    </View>
  );
}

/** A long group name takes the two lines the app's own corner has. */
const GROUP_LINES = 2;

/** The group's name when it is on the card, and the app's in the corner. */
export function Foot({ card }: PartProps) {
  return (
    <View style={[styles.foot, { gap: FIGURE_GAP }]}>
      <View style={styles.group}>
        {card.group === null ? null : (
          <PictureText type="words" weight={600} shrinks lines={GROUP_LINES}>
            {card.group}
          </PictureText>
        )}
      </View>
      <View style={styles.brand}>
        <PictureText type="words" weight={700}>
          {APP_NAME}
        </PictureText>
        <PictureText type="small" tone="muted">
          {POWERED_BY}
        </PictureText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  baseline: { flexDirection: 'row', alignItems: 'baseline' },
  centred: { alignItems: 'center' },
  apart: { justifyContent: 'space-between' },
  middle: { justifyContent: 'center' },
  crown: { alignItems: 'flex-start', justifyContent: 'center' },
  foot: { flexDirection: 'row', alignItems: 'flex-end' },
  group: { flex: 1, minWidth: 0 },
  brand: { alignItems: 'flex-end' },
});
