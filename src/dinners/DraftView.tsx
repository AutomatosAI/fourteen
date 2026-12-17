// Chef's draft of the week's dinners (PRD-004 US-404), read whole before it is kept: the AI caption,
// each night (its recipe a tap away), the whole shopping list, then Keep, Ask again, Don't keep
// them, and Report this when the server named Chef's answer. It stays on the phone until the person
// decides (drafts.ts).

import { useState } from 'react';
import { View } from 'react-native';

import { BOOK_COPY } from '../book/strings';
import { COACH_NAME } from '../coaches/strings';
import { ReportSheet } from '../reports/ReportSheet';
import { useTokens } from '../styles/theme';
import { Button, Section, Text } from '../ui';
import type { Night } from './content';
import type { Drafted } from './drafts';
import { NightRows } from './NightRows';
import { DraftList } from './ShoppingList';
import { DINNERS_COPY, DRAFT_COPY, SHOPPING_COPY } from './strings';

export type DraftViewProps = Readonly<{
  draft: Drafted;
  tonight: Night | null;
  /** The week has dinners already: keeping these takes their place. */
  replaces: boolean;
  keeping: boolean;
  onKeep: () => void;
  onAskAgain: () => void;
  onPutAway: () => void;
}>;

function ReportDraft({ replyId }: { readonly replyId: string }) {
  const [reporting, setReporting] = useState(false);
  return (
    <>
      <Button
        label={DRAFT_COPY.report}
        variant="ghost"
        onPress={() => setReporting(true)}
        fullWidth
      />
      <ReportSheet
        visible={reporting}
        target={{ kind: 'reply', coach: 'chef', replyId }}
        onClose={() => setReporting(false)}
      />
    </>
  );
}

function DraftActions(props: DraftViewProps) {
  const { spacing } = useTokens();
  const { keeping } = props;
  return (
    <View style={{ gap: spacing.space2 }}>
      {props.replaces ? (
        <Text level={4} tone="muted">
          {DRAFT_COPY.replaces}
        </Text>
      ) : null}
      <Button label={DRAFT_COPY.keep} onPress={props.onKeep} busy={keeping} fullWidth />
      <Button
        label={DRAFT_COPY.askAgain}
        variant="outline"
        onPress={props.onAskAgain}
        disabled={keeping}
        fullWidth
      />
      <Button
        label={DRAFT_COPY.putAway}
        variant="ghost"
        onPress={props.onPutAway}
        disabled={keeping}
        fullWidth
      />
      {props.draft.replyId === null ? null : <ReportDraft replyId={props.draft.replyId} />}
    </View>
  );
}

export function DraftView(props: DraftViewProps) {
  const { spacing } = useTokens();
  const { draft } = props;
  return (
    <View style={{ gap: spacing.space5 }}>
      <View style={{ gap: spacing.space1 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {DRAFT_COPY.title}
        </Text>
        <Text level={5} tone="subtle">
          {BOOK_COPY.writtenByAi(COACH_NAME.chef)}
        </Text>
        <Text level={4} tone="muted">
          {DRAFT_COPY.read}
        </Text>
      </View>
      <Section title={DINNERS_COPY.dinners}>
        <NightRows week={draft.week} dinners={draft.content} of="draft" tonight={props.tonight} />
      </Section>
      <Section title={SHOPPING_COPY.title}>
        <DraftList dinners={draft.content} />
      </Section>
      <DraftActions {...props} />
    </View>
  );
}
