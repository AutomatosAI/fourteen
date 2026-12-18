// One programme (PRD-004 US-411; /coaches/programmes/{id}), on Coaches's stack: what it is, where
// the person is in it, how it steps up, then every session with Start (SessionCard.tsx), the next
// one first; then report it (where this phone knows Trainer's answer) and delete it, asked first.
// The programme is the server's, read from what the phone holds while there is no signal; the steps
// are the phone's alone, and it says so.

import { useState } from 'react';
import { View } from 'react-native';

import { BOOK_COPY } from '../book/strings';
import { COACH_NAME } from '../coaches/strings';
import { localDateOf } from '../lib/local-day';
import { useOneAtATime } from '../lib/one-at-a-time';
import { routes } from '../navigation/routes';
import { useGoBack } from '../navigation/use-go-back';
import { ReportSheet } from '../reports/ReportSheet';
import { useTokens } from '../styles/theme';
import {
  Button,
  EmptyState,
  ErrorState,
  Header,
  LoadingState,
  OutOfDateNote,
  Screen,
  Text,
  useToast,
} from '../ui';
import { PLAYER_COPY } from '../workouts/strings';
import { sessionsAhead } from './next-session';
import { AskFirst } from './ProgrammeSheets';
import { programmeRefusalWords } from './refusals';
import type { ProgrammeItem } from './schemas';
import { SessionCard } from './SessionCard';
import { recordOf, weekOfProgramme, type Steps } from './steps/record';
import { useSteps } from './steps/use-steps';
import { PROGRAMME_COPY } from './strings';
import { useDeleteProgramme, useProgrammes, useProgrammesOffered } from './use-programmes';
import { sizeWords, stepUpWords, weekWords } from './words';

function About({ item, steps }: Readonly<{ item: ProgrammeItem; steps: Steps }>) {
  const { spacing } = useTokens();
  const { content } = item;
  const week = weekOfProgramme(recordOf(steps, item.id), content, localDateOf(new Date()));
  const stepUp = stepUpWords(content);
  return (
    <View style={{ gap: spacing.space2 }}>
      <Text variant="title" level={2} accessibilityRole="header">
        {content.title}
      </Text>
      {item.by === null ? null : (
        <Text level={5} tone="subtle">
          {BOOK_COPY.writtenByAi(COACH_NAME.trainer)}
        </Text>
      )}
      <Text level={4} tone="muted">
        {sizeWords(content)}
      </Text>
      <Text level={4} weight={600}>
        {weekWords(content, week)}
      </Text>
      {content.note === null ? null : <Text level={4}>{content.note}</Text>}
      <Text level={4} tone="muted">
        {stepUp === null ? PROGRAMME_COPY.stepRule : `${PROGRAMME_COPY.stepRule} ${stepUp}`}
      </Text>
      <Text level={5} tone="muted">
        {PROGRAMME_COPY.onThisPhone}
      </Text>
    </View>
  );
}

function Report({ replyId }: { readonly replyId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        label={PROGRAMME_COPY.report}
        variant="ghost"
        onPress={() => setOpen(true)}
        fullWidth
      />
      <ReportSheet
        visible={open}
        target={{ kind: 'reply', coach: 'trainer', replyId }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

function Delete({ item }: { readonly item: ProgrammeItem }) {
  const toast = useToast();
  const once = useOneAtATime();
  const remove = useDeleteProgramme();
  const goBack = useGoBack(routes.workouts);
  const [asking, setAsking] = useState(false);
  const onConfirm = () => {
    setAsking(false);
    once((settled) =>
      remove.mutate(item.id, {
        onSuccess: () => {
          toast.show(PROGRAMME_COPY.removed);
          goBack();
        },
        onError: (error) => toast.show(programmeRefusalWords(error)),
        onSettled: settled,
      }),
    );
  };
  return (
    <>
      <Button
        label={PROGRAMME_COPY.remove}
        variant="ghost"
        onPress={() => setAsking(true)}
        busy={remove.isPending}
        fullWidth
      />
      <AskFirst
        open={asking}
        title={PROGRAMME_COPY.removeTitle(item.content.title)}
        body={PROGRAMME_COPY.removeBody}
        confirm={PROGRAMME_COPY.removeConfirm}
        cancel={PROGRAMME_COPY.removeCancel}
        onConfirm={onConfirm}
        onClose={() => setAsking(false)}
      />
    </>
  );
}

function Body({ item }: { readonly item: ProgrammeItem }) {
  const { spacing } = useTokens();
  const steps = useSteps();
  const replyId = recordOf(steps, item.id)?.replyId ?? null;
  return (
    <>
      <About item={item} steps={steps} />
      {sessionsAhead(item, steps, item.content.sessions.length).map((session, at) => (
        <SessionCard
          key={session.session}
          item={item}
          steps={steps}
          session={session}
          next={at === 0}
        />
      ))}
      <Text level={4} tone="warning" weight={600}>
        {PLAYER_COPY.stop}
      </Text>
      <View style={{ gap: spacing.space2 }}>
        {replyId === null ? null : <Report replyId={replyId} />}
        <Delete item={item} />
      </View>
    </>
  );
}

/** With no programme to show: being read, not read, or not there any more. */
function NoProgramme({ query, asked }: Readonly<{ query: Programmes; asked: boolean }>) {
  const goBack = useGoBack(routes.workouts);
  if (!asked || query.data !== undefined) {
    return (
      <EmptyState
        title={PROGRAMME_COPY.notFound}
        action={{ label: PROGRAMME_COPY.toWorkouts, onPress: goBack }}
      />
    );
  }
  if (query.isError) {
    return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  }
  return <LoadingState label={PROGRAMME_COPY.loading} />;
}

type Programmes = ReturnType<typeof useProgrammes>;

export function ProgrammeScreen({ id }: { readonly id: string | null }) {
  const { spacing } = useTokens();
  const offered = useProgrammesOffered();
  const query = useProgrammes();
  const item = query.data?.find((each) => each.id === id) ?? null;
  return (
    <Screen scroll>
      <Header title={item?.content.title ?? ''} backFallback={routes.workouts} />
      {item === null ? (
        <NoProgramme query={query} asked={offered && id !== null} />
      ) : (
        <View style={{ gap: spacing.space4, padding: spacing.space4 }}>
          {query.isRefetchError ? <OutOfDateNote words={PROGRAMME_COPY.outOfDate} /> : null}
          <Body item={item} />
        </View>
      )}
    </Screen>
  );
}
