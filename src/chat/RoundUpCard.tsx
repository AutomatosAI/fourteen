// The Sunday round-up (C-11): a card drawn from the round-up line's own numbers, as they stood when
// it was written (docs/api.md, The Sunday round-up): the week's table (Name, Dry, Sessions, Score),
// who holds the crown and who rose most, "You" on the person's row, the group's two bars with
// whether each is on course, and "The group sees this". Auto's words are the coach message after
// it, with its own AI caption; no number on this card comes from a message. Each table row is read
// out whole by VoiceOver and TalkBack.

import { StyleSheet, View } from 'react-native';

import { CrownMark } from '../boards/CrownMark';
import { weekdayName } from '../lib/calendar';
import { useTokens } from '../styles/theme';
import { TargetBar } from '../today/TargetBar';
import { WhoSees } from '../today/WhoSees';
import { Card, Chip, Text } from '../ui';
import type { RoundUp, RoundUpPerson } from './schemas';
import { ROUND_UP_COPY } from './strings';

const CELL_LEVEL = 4;
const HEAD_LEVEL = 6;
const NUMBER_WIDTH = 64;

function Mark({ person }: { readonly person: RoundUpPerson }) {
  const { spacing } = useTokens();
  if (!person.holdsCrown && !person.mostImproved && !person.member.you) return null;
  return (
    <View style={[styles.marks, { gap: spacing.space1 }]}>
      {person.holdsCrown ? (
        <View style={[styles.marks, { gap: spacing.space1 }]}>
          <CrownMark />
          <Text level={HEAD_LEVEL} tone="muted">
            {ROUND_UP_COPY.holdsCrown}
          </Text>
        </View>
      ) : null}
      {person.mostImproved ? <Chip label={ROUND_UP_COPY.mostImproved} /> : null}
      {person.member.you ? <Chip label={ROUND_UP_COPY.you} /> : null}
    </View>
  );
}

function Row({ person }: { readonly person: RoundUpPerson }) {
  const { spacing } = useTokens();
  const name = person.member.displayName;
  return (
    <View
      accessible
      accessibilityLabel={ROUND_UP_COPY.row(name, person.dryDays, person.sessions, person.score)}
      style={{ gap: spacing.space1 }}
    >
      <View style={styles.row}>
        <Text level={CELL_LEVEL} weight={600} style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        <Text level={CELL_LEVEL} style={styles.number}>
          {String(person.dryDays)}
        </Text>
        <Text level={CELL_LEVEL} style={styles.number}>
          {String(person.sessions)}
        </Text>
        <Text level={CELL_LEVEL} weight={600} style={styles.number}>
          {String(person.score)}
        </Text>
      </View>
      <Mark person={person} />
    </View>
  );
}

function Head() {
  const columns = [ROUND_UP_COPY.dry, ROUND_UP_COPY.sessions, ROUND_UP_COPY.score];
  return (
    <View
      style={styles.row}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text level={HEAD_LEVEL} tone="muted" style={styles.name}>
        {ROUND_UP_COPY.name}
      </Text>
      {columns.map((column) => (
        <Text key={column} level={HEAD_LEVEL} tone="muted" style={styles.number}>
          {column}
        </Text>
      ))}
    </View>
  );
}

const course = (onCourse: boolean) => (onCourse ? ROUND_UP_COPY.onCourse : ROUND_UP_COPY.behind);

export function RoundUpCard({ roundUp }: { readonly roundUp: RoundUp }) {
  const { spacing } = useTokens();
  const { week, people, bars } = roundUp;
  const outOf = people[0]?.outOf ?? null;
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {ROUND_UP_COPY.title(week.number, weekdayName(week.endsOn))}
        </Text>
        <View style={{ gap: spacing.space1 }}>
          <Text variant="eyebrow" tone="muted">
            {ROUND_UP_COPY.scores}
          </Text>
          {outOf === null ? null : (
            <Text level={HEAD_LEVEL} tone="muted">
              {ROUND_UP_COPY.outOf(outOf)}
            </Text>
          )}
        </View>
        <Head />
        {people.map((person) => (
          <Row key={person.member.memberId} person={person} />
        ))}
        <TargetBar
          name={ROUND_UP_COPY.sessions}
          bar={bars.sessions}
          counts="session"
          note={course(bars.sessions.onCourse)}
        />
        <TargetBar
          name={ROUND_UP_COPY.dryDays}
          bar={bars.dryDays}
          counts="dry"
          note={course(bars.dryDays.onCourse)}
        />
        <WhoSees seen="group" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  name: { flex: 1 },
  number: { width: NUMBER_WIDTH, textAlign: 'right' },
  marks: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
});
