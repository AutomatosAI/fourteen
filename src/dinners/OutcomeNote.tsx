// Chef writing, or why the last ask for this week gave no draft (PRD-004 US-404), said aloud as it
// appears: the calm waiting line (it can take minutes, and the screen can be left), the safety card,
// a line the server would refuse, or the refusal's words with Try again where it helps.

import { View } from 'react-native';

import { ASK_COPY } from '../book/strings';
import { SafetyCard } from '../safety/SafetyCard';
import { useTokens } from '../styles/theme';
import { Button, LoadingState, Text, useAnnounce } from '../ui';
import type { Outcome } from './planner';
import { PLAN_COPY } from './strings';

/** Chef is writing the dinners of a week ("this week", "next week"). */
export function Writing({ week }: { readonly week: string }) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space2 }}>
      <LoadingState label={PLAN_COPY.writing(week)} inline />
      <Text level={4} tone="muted">
        {PLAN_COPY.writingLine}
      </Text>
    </View>
  );
}

function wordsOf(outcome: Outcome | null): string | null {
  if (outcome?.kind === 'failed') return outcome.words;
  if (outcome?.kind !== 'line') return null;
  return outcome.problem === 'long' ? ASK_COPY.long : ASK_COPY.characters;
}

export type OutcomeNoteProps = Readonly<{ outcome: Outcome | null; onAgain: () => void }>;

export function OutcomeNote({ outcome, onAgain }: OutcomeNoteProps) {
  const { spacing } = useTokens();
  const words = wordsOf(outcome);
  useAnnounce(words ?? undefined, words !== null);
  if (outcome?.kind === 'safety') return <SafetyCard topic={outcome.topic} sent={false} />;
  if (words === null) return null;
  return (
    <View style={{ gap: spacing.space2 }} accessibilityLiveRegion="polite">
      <Text level={4} tone="danger">
        {words}
      </Text>
      {outcome?.kind === 'failed' && outcome.tryAgain ? (
        <Button label={PLAN_COPY.tryAgain} variant="outline" onPress={onAgain} />
      ) : null}
    </View>
  );
}
