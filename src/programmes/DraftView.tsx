// Trainer's draft of a programme, whole, to read before it is kept (PRD-004 US-411): its size and
// note, how it steps up, every session with all its moves (src/book/ContentView.tsx), the AI caption
// and "Stop if anything hurts.". Then keep it, ask again, or report it. Only screened words reach
// here (schemas.ts).

import { useState } from 'react';
import { View } from 'react-native';

import { ContentView } from '../book/ContentView';
import { BOOK_COPY } from '../book/strings';
import { COACH_NAME } from '../coaches/strings';
import { ReportSheet } from '../reports/ReportSheet';
import { useTokens } from '../styles/theme';
import { Button, Text } from '../ui';
import { PLAYER_COPY } from '../workouts/strings';
import type { Programme } from './content';
import type { ProgrammeDraft } from './schemas';
import { PROGRAMME_COPY } from './strings';
import { sizeWords, stepUpWords } from './words';

function Sessions({ programme }: { readonly programme: Programme }) {
  const { spacing } = useTokens();
  return programme.sessions.map((session, index) => (
    <View key={index} style={{ gap: spacing.space2 }}>
      <Text variant="eyebrow" tone="muted">
        {PROGRAMME_COPY.position(index + 1, programme.sessions.length)}
      </Text>
      <Text variant="title" level={3} accessibilityRole="header">
        {session.title}
      </Text>
      <ContentView content={session} />
    </View>
  ));
}

export type DraftViewProps = Readonly<{
  draft: ProgrammeDraft;
  keeping: boolean;
  onKeep: () => void;
  onAgain: () => void;
}>;

export function DraftView({ draft, keeping, onKeep, onAgain }: DraftViewProps) {
  const { spacing } = useTokens();
  const [reporting, setReporting] = useState(false);
  const { programme, replyId } = draft;
  const stepUp = stepUpWords(programme);
  return (
    <View style={{ gap: spacing.space5 }}>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={2} accessibilityRole="header">
          {programme.title}
        </Text>
        <Text level={5} tone="subtle">
          {BOOK_COPY.writtenByAi(COACH_NAME.trainer)}
        </Text>
        <Text level={4} tone="muted">
          {sizeWords(programme)}
        </Text>
        {programme.note === null ? null : <Text level={4}>{programme.note}</Text>}
        <Text level={4}>{PROGRAMME_COPY.readFirst}</Text>
      </View>
      <View style={{ gap: spacing.space1 }}>
        <Text level={4}>{PROGRAMME_COPY.stepRule}</Text>
        {stepUp === null ? null : <Text level={4}>{stepUp}</Text>}
      </View>
      <Sessions programme={programme} />
      <Text level={4} tone="warning" weight={600}>
        {PLAYER_COPY.stop}
      </Text>
      <View style={{ gap: spacing.space2 }}>
        <Button label={PROGRAMME_COPY.keep} onPress={onKeep} busy={keeping} fullWidth />
        <Button
          label={PROGRAMME_COPY.askAgain}
          variant="outline"
          onPress={onAgain}
          disabled={keeping}
          fullWidth
        />
        {replyId === null ? null : (
          <Button
            label={PROGRAMME_COPY.report}
            variant="ghost"
            onPress={() => setReporting(true)}
            fullWidth
          />
        )}
      </View>
      {replyId === null ? null : (
        <ReportSheet
          visible={reporting}
          target={{ kind: 'reply', coach: 'trainer', replyId }}
          onClose={() => setReporting(false)}
        />
      )}
    </View>
  );
}
