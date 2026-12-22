// The week's dinners as kept (PRD-004 US-404): the dinners by day or the shopping list, one tap
// apart so the list is at the top in a shop, then Plan them again and Delete these dinners (asking
// first). The AI caption stays on them: the app never edits what Chef wrote, so a week kept after the
// server's receipt had gone (`by` null) is still Chef's.

import { useState } from 'react';
import { View } from 'react-native';

import { BOOK_COPY } from '../book/strings';
import { COACH_NAME } from '../coaches/strings';
import { ShareWeek } from '../group-dinners/ShareWeek';
import { useOneAtATime } from '../lib/one-at-a-time';
import { useTokens } from '../styles/theme';
import { Button, SegmentedControl, Sheet, Text, useToast } from '../ui';
import type { Dinners, Night } from './content';
import { NightRows } from './NightRows';
import { changeRefusalWords } from './refusals';
import { ShoppingList } from './ShoppingList';
import { DINNERS_COPY, SHOPPING_COPY } from './strings';
import { useDeleteDinners } from './use-dinners';
import { useTicks } from './use-planner';

type Part = 'dinners' | 'list';

const PARTS = Object.freeze([
  { value: 'dinners', label: DINNERS_COPY.dinners },
  { value: 'list', label: SHOPPING_COPY.title },
] as const);

function RemoveAsk({ week, open, onClose }: RemoveAskProps) {
  const { spacing } = useTokens();
  const toast = useToast();
  const once = useOneAtATime();
  const remove = useDeleteDinners(week);
  const { clear } = useTicks(week);
  // the promise, not the mutation's callbacks: the week with no dinners takes this view away
  const confirm = () =>
    once((settled) => {
      remove
        .mutateAsync()
        .then(() => {
          clear();
          toast.show(DINNERS_COPY.removed);
        })
        .catch((error: unknown) => toast.show(changeRefusalWords(error)))
        .finally(() => {
          settled();
          onClose();
        });
    });
  return (
    <Sheet visible={open} onClose={onClose}>
      <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {DINNERS_COPY.removeTitle}
        </Text>
        <Text level={4}>{DINNERS_COPY.removeBody}</Text>
        <Button
          label={DINNERS_COPY.removeConfirm}
          onPress={confirm}
          busy={remove.isPending}
          fullWidth
        />
        <Button label={DINNERS_COPY.removeCancel} variant="ghost" onPress={onClose} fullWidth />
      </View>
    </Sheet>
  );
}

type RemoveAskProps = Readonly<{ week: string; open: boolean; onClose: () => void }>;

export type KeptViewProps = Readonly<{
  week: string;
  dinners: Dinners;
  tonight: Night | null;
  onPlanAgain: () => void;
}>;

export function KeptView({ week, dinners, tonight, onPlanAgain }: KeptViewProps) {
  const { spacing } = useTokens();
  const [part, setPart] = useState<Part>('dinners');
  const [removing, setRemoving] = useState(false);
  return (
    <View style={{ gap: spacing.space4 }}>
      <SegmentedControl
        options={PARTS}
        value={part}
        onChange={setPart}
        accessibilityLabel={DINNERS_COPY.title}
      />
      {part === 'dinners' ? (
        <>
          <Text level={5} tone="subtle">
            {BOOK_COPY.writtenByAi(COACH_NAME.chef)}
          </Text>
          <NightRows week={week} dinners={dinners} of="kept" tonight={tonight} />
          <Text level={5} tone="muted">
            {DINNERS_COPY.onlyYou}
          </Text>
        </>
      ) : (
        <ShoppingList week={week} dinners={dinners} />
      )}
      <ShareWeek week={week} />
      <View style={{ gap: spacing.space2 }}>
        <Button label={DINNERS_COPY.planAgain} variant="outline" onPress={onPlanAgain} fullWidth />
        <Button
          label={DINNERS_COPY.remove}
          variant="ghost"
          onPress={() => setRemoving(true)}
          fullWidth
        />
      </View>
      <RemoveAsk week={week} open={removing} onClose={() => setRemoving(false)} />
    </View>
  );
}
