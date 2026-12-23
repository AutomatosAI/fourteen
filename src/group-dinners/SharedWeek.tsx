// The group's dinners as shared: who shared them, the allergy line, the dinners by day or the one
// list, then Report this and Take these dinners back for those who may.

import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { userMessage } from '../api/errors';
import { BOOK_COPY, ITEM_COPY } from '../book/strings';
import { COACH_NAME } from '../coaches/strings';
import { NightRows } from '../dinners/NightRows';
import { DINNERS_COPY, SHOPPING_COPY } from '../dinners/strings';
import { tonightIn } from '../dinners/week';
import { useMyGroups } from '../group/use-on-screen';
import { useTokens } from '../styles/theme';
import { Button, SegmentedControl, Text, useToast } from '../ui';
import { ConfirmSheet } from './ConfirmSheet';
import { GroupList } from './GroupList';
import { groupDinnerPath } from './paths';
import { ReportDinners } from './ReportDinners';
import type { GroupDinners } from './schemas';
import { GROUP_WEEK_COPY } from './strings';
import { useTakeBack } from './use-list-changes';
import { mayReport, mayTakeBack } from './view';

type Part = 'dinners' | 'list';

const PARTS = Object.freeze([
  { value: 'dinners', label: GROUP_WEEK_COPY.dinners },
  { value: 'list', label: SHOPPING_COPY.title },
] as const);

function TakeBack({ week }: { readonly week: string }) {
  const toast = useToast();
  const takeBack = useTakeBack(week);
  const [asking, setAsking] = useState(false);
  // the promise, not the mutation's callbacks: the week with no dinners takes this view away
  const confirm = () =>
    void takeBack
      .mutateAsync()
      .then(() => toast.show(GROUP_WEEK_COPY.takenBack))
      .catch((error: unknown) => toast.show(userMessage(error)))
      .finally(() => setAsking(false));
  return (
    <>
      <Button
        label={GROUP_WEEK_COPY.takeBack}
        variant="ghost"
        onPress={() => setAsking(true)}
        fullWidth
      />
      <ConfirmSheet
        open={asking}
        title={GROUP_WEEK_COPY.takeBackTitle}
        body={GROUP_WEEK_COPY.takeBackBody}
        confirm={GROUP_WEEK_COPY.takeBackConfirm}
        cancel={GROUP_WEEK_COPY.takeBackCancel}
        busy={takeBack.isPending}
        onConfirm={confirm}
        onClose={() => setAsking(false)}
      />
    </>
  );
}

export type SharedWeekProps = Readonly<{
  dinners: Extract<GroupDinners, { kind: 'shared' }>;
  today: string;
  freshAt: number;
  stale: boolean;
}>;

export function SharedWeek({ dinners, today, freshAt, stale }: SharedWeekProps) {
  const { spacing } = useTokens();
  const router = useRouter();
  const owner = useMyGroups().onScreen?.role === 'owner';
  const [part, setPart] = useState<Part>('dinners');
  const { week, by, list, writer } = dinners;
  return (
    <View style={{ gap: spacing.space4 }}>
      <View style={{ gap: spacing.space1 }}>
        <Text level={4}>
          {by.you ? GROUP_WEEK_COPY.sharedByYou : GROUP_WEEK_COPY.sharedBy(by.displayName)}
        </Text>
        {writer === 'chef' ? (
          <Text level={5} tone="subtle">
            {BOOK_COPY.writtenByAi(COACH_NAME.chef)}
          </Text>
        ) : null}
        <Text level={5}>{ITEM_COPY.allergy}</Text>
      </View>
      <SegmentedControl
        options={PARTS}
        value={part}
        onChange={setPart}
        accessibilityLabel={DINNERS_COPY.title}
      />
      {part === 'dinners' ? (
        <NightRows
          week={week}
          dinners={dinners.content}
          tonight={tonightIn(week, today)}
          onOpen={(night) => router.push(groupDinnerPath(week, night))}
        />
      ) : (
        <GroupList week={week} items={list} shared={by.you} freshAt={freshAt} stale={stale} />
      )}
      <View style={{ gap: spacing.space2 }}>
        {mayReport(by, list) ? <ReportDinners dinnersId={dinners.id} /> : null}
        {mayTakeBack(by, owner) ? <TakeBack week={week} /> : null}
      </View>
    </View>
  );
}
