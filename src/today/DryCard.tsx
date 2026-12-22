// The dry card at the top of Today (C-08): the question for today or yesterday with Yes and "I had a
// drink"; "Dry today", counted at the time, with Change it; or, after a slip, the fixed words and
// the season's dry days in their own card. Which one shows is dry-card.ts's; the words are
// words.ts's; every number is the server's. Each answer and count says who sees it
// (src/sharing/use-who-sees.ts).

import Check from 'lucide-react-native/icons/check';
import Droplet from 'lucide-react-native/icons/droplet';
import { StyleSheet, View } from 'react-native';

import { useRoles, useTokens } from '../styles/theme';
import { ICON_STROKE } from '../ui/paint';
import { Button, Card, Text } from '../ui';
import { Arrives } from './Arrives';
import type { DryCard as DryCardModel } from './dry-card';
import type { Today } from './schemas';
import { DRY_COPY } from './strings';
import type { DryAnswering } from './use-dry-answer';
import { useWhoSees } from '../sharing/use-who-sees';
import { WhoSees } from './WhoSees';
import { answeredTime, seasonDaysTitle, slipLine, slipTitle } from './words';

const TITLE_LEVEL = 3;
const NOTE_LEVEL = 4;
const ICON_SIZE = 22;

export type DryCardProps = {
  readonly card: DryCardModel;
  readonly today: Today;
  readonly answering: DryAnswering;
  /** Change it: ask the question again for that date. */
  readonly onChange: (date: string | null) => void;
};

function Title({ words }: { readonly words: string }) {
  const { spacing } = useTokens();
  const { dry } = useRoles();
  return (
    <View style={[styles.row, { gap: spacing.space2 }]}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Droplet size={ICON_SIZE} color={dry} strokeWidth={ICON_STROKE} />
      </View>
      <Text variant="title" level={TITLE_LEVEL} accessibilityRole="header" style={styles.grow}>
        {words}
      </Text>
    </View>
  );
}

function Question(props: DryCardProps & { readonly title: string; readonly note: string }) {
  const { spacing } = useTokens();
  const { card, answering, onChange, title, note } = props;
  if (card.kind !== 'askToday' && card.kind !== 'askYesterday') return null;
  const answer = (value: 'dry' | 'drink') => {
    onChange(null);
    answering.answer(card.date, value);
  };
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <Title words={title} />
        <Text variant="eyebrow" tone="muted">
          {note}
        </Text>
        <View style={[styles.row, { gap: spacing.space3 }]}>
          <View style={styles.grow}>
            <Button
              label={DRY_COPY.yes}
              fill="dry"
              icon={Check}
              onPress={() => answer('dry')}
              busy={answering.busy}
              fullWidth
            />
          </View>
          <View style={styles.grow}>
            <Button
              label={DRY_COPY.drink}
              variant="outline"
              onPress={() => answer('drink')}
              disabled={answering.busy}
              fullWidth
            />
          </View>
        </View>
      </View>
    </Card>
  );
}

function when(at: string | null, waiting: boolean): string | null {
  const time = answeredTime(at);
  if (time === null) return null;
  return waiting ? DRY_COPY.savedAt(time) : DRY_COPY.countedAt(time);
}

function ChangeIt({
  date,
  onChange,
}: {
  readonly date: string;
  readonly onChange: DryCardProps['onChange'];
}) {
  return (
    <View style={styles.start}>
      <Button label={DRY_COPY.changeIt} variant="ghost" size="sm" onPress={() => onChange(date)} />
    </View>
  );
}

function Answered({ card, onChange }: DryCardProps) {
  const { spacing } = useTokens();
  const seen = useWhoSees();
  if (card.kind !== 'answered') return null;
  const line = when(card.at, card.waiting);
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Title words={DRY_COPY.answered} />
        <WhoSees seen={seen('today.dry.answers')} />
        {line === null ? null : (
          <Text level={NOTE_LEVEL} tone="muted">
            {line}
          </Text>
        )}
        <ChangeIt date={card.date} onChange={onChange} />
      </View>
    </Card>
  );
}

function Slip({ card, today, onChange }: DryCardProps) {
  const { spacing } = useTokens();
  const seen = useWhoSees();
  if (card.kind !== 'slip') return null;
  const line = card.waiting ? when(card.at, true) : null;
  return (
    <View style={{ gap: spacing.space3 }}>
      <Card>
        <View style={{ gap: spacing.space2 }}>
          <Title words={slipTitle(card.date, card.day)} />
          <WhoSees seen={seen('today.dry.answers')} />
          <Text level={NOTE_LEVEL}>{slipLine(today.dry.seasonDays, today.season)}</Text>
          {line === null ? null : (
            <Text level={NOTE_LEVEL} tone="muted">
              {line}
            </Text>
          )}
          <ChangeIt date={card.date} onChange={onChange} />
        </View>
      </Card>
      <Card>
        <View style={[styles.row, styles.between, { gap: spacing.space3 }]}>
          <View style={{ gap: spacing.space1 }}>
            <Text level={NOTE_LEVEL} weight={600}>
              {seasonDaysTitle(today.season)}
            </Text>
            <WhoSees seen={seen('today.dry.seasonDays')} />
          </View>
          <Text variant="title" level={1}>
            {String(today.dry.seasonDays)}
          </Text>
        </View>
      </Card>
    </View>
  );
}

function Shown(props: DryCardProps) {
  switch (props.card.kind) {
    case 'askToday':
      return <Question {...props} title={DRY_COPY.askToday} note={DRY_COPY.askTodayNote} />;
    case 'askYesterday':
      return <Question {...props} title={DRY_COPY.askYesterday} note={DRY_COPY.askYesterdayNote} />;
    case 'answered':
      return <Answered {...props} />;
    case 'slip':
      return <Slip {...props} />;
    default:
      return null;
  }
}

/** The card for the day; one that takes another's place fades in (Arrives.tsx). */
export function DryCard(props: DryCardProps) {
  const { kind } = props.card;
  if (kind === 'none' || kind === 'outOfDate') return null;
  return (
    <Arrives as="card" name={kind}>
      <Shown {...props} />
    </Arrives>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  between: { justifyContent: 'space-between' },
  grow: { flex: 1 },
  start: { alignSelf: 'flex-start' },
});
