// "Start a warm-up now" (PRD-002 US-201): the owner's confirm, which says the dates before anything
// is sent. Today's "The season starts…" card and Group settings open it. The warm-up is a season
// from today to the day before the coming one, its targets proposed and no forfeit (PRD-002 D3);
// POST /v1/groups/current/seasons makes it. A refusal keeps the sheet open and says why.

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Button, Sheet, Text, useAnnounce } from '../ui';
import { refusalWords } from './refusals';
import { seasonLabel, type SeasonDates } from './season';
import { SEASON_ACTIONS_COPY } from './strings';
import { useAddSeason } from './use-group';

export type WarmUpSheetProps = Readonly<{
  /** The warm-up's dates; null keeps the sheet closed. */
  dates: SeasonDates | null;
  onClose: () => void;
}>;

function WarmUpBody({ dates, onClose }: Readonly<{ dates: SeasonDates; onClose: () => void }>) {
  const { spacing } = useTokens();
  const add = useAddSeason();
  const problem = add.isError ? refusalWords(add.error) : null;
  useAnnounce(problem ?? undefined);
  const span = seasonLabel(dates);
  return (
    <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
      <Text variant="title" level={3} accessibilityRole="header">
        {SEASON_ACTIONS_COPY.warmUpTitle}
      </Text>
      <Text level={4}>{SEASON_ACTIONS_COPY.warmUpBody(span)}</Text>
      {problem === null ? null : (
        <Text level={4} tone="danger" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
      <Button
        label={SEASON_ACTIONS_COPY.warmUpConfirm}
        onPress={() => add.mutate(dates, { onSuccess: onClose })}
        busy={add.isPending}
        fullWidth
      />
      <Button label={SEASON_ACTIONS_COPY.notNow} variant="ghost" onPress={onClose} fullWidth />
    </View>
  );
}

export function WarmUpSheet({ dates, onClose }: WarmUpSheetProps) {
  return (
    <Sheet visible={dates !== null} onClose={onClose}>
      {dates === null ? null : <WarmUpBody key={dates.startsOn} dates={dates} onClose={onClose} />}
    </Sheet>
  );
}
