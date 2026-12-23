// One session of a programme on its page (PRD-004 US-411, US-412): which it is, the step the person
// is at and when it was last done; its moves at that step, opened to read; Start, into the player;
// and, past its first step, a step back by hand, asked first. The step is the phone's own record.

import { useState } from 'react';
import { View } from 'react-native';

import { ContentView } from '../book/ContentView';
import { useTokens } from '../styles/theme';
import { Button, Card, Text, useToast } from '../ui';
import { StartWorkout } from '../workouts/StartWorkout';
import { startInputOf, type NextSession } from './next-session';
import { AskFirst } from './ProgrammeSheets';
import type { ProgrammeItem } from './schemas';
import { recordOf, sessionRecord, stepOf, type Steps } from './steps/record';
import { stepBack } from './steps/use-steps';
import { PROGRAMME_COPY } from './strings';
import { doneWords, stepWords } from './words';

export type SessionCardProps = Readonly<{
  item: ProgrammeItem;
  steps: Steps;
  session: NextSession;
  /** The one to do now: marked in words. */
  next: boolean;
}>;

function Moves({ session }: { readonly session: NextSession }) {
  const { title } = session.workout;
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        label={open ? PROGRAMME_COPY.hideMoves : PROGRAMME_COPY.showMoves}
        accessibilityLabel={
          open ? PROGRAMME_COPY.hideMovesOf(title) : PROGRAMME_COPY.showMovesOf(title)
        }
        variant="outline"
        onPress={() => setOpen((was) => !was)}
        fullWidth
      />
      {open ? <ContentView content={session.workout} /> : null}
    </>
  );
}

/** A step back by hand: nothing at the first step, where there is none to go back to. */
function StepBack({ item, session, step }: Readonly<StepBackProps>) {
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  const { title } = session.workout;
  if (step === 0) return null;
  const onConfirm = () => {
    setAsking(false);
    stepBack(item.id, session.session, item.content);
    toast.show(PROGRAMME_COPY.steppedBack);
  };
  return (
    <>
      <Button
        label={PROGRAMME_COPY.back}
        accessibilityLabel={PROGRAMME_COPY.backNamed(title)}
        variant="ghost"
        onPress={() => setAsking(true)}
        fullWidth
      />
      <AskFirst
        open={asking}
        title={PROGRAMME_COPY.backTitle(title)}
        // steps are said from 1: the one before step n (from 0) is n
        body={PROGRAMME_COPY.backBody(step)}
        confirm={PROGRAMME_COPY.backConfirm}
        cancel={PROGRAMME_COPY.backCancel}
        onConfirm={onConfirm}
        onClose={() => setAsking(false)}
      />
    </>
  );
}

type StepBackProps = { item: ProgrammeItem; session: NextSession; step: number };

export function SessionCard({ item, steps, session, next }: SessionCardProps) {
  const { spacing } = useTokens();
  const record = recordOf(steps, item.id);
  const step = stepOf(record, item.content, session.session);
  const { title } = session.workout;
  return (
    <Card
      selected={next}
      header={{
        label: next
          ? PROGRAMME_COPY.nextSession
          : PROGRAMME_COPY.position(session.session + 1, session.sessions),
        value: stepWords(item.content, step),
      }}
    >
      <View style={{ gap: spacing.space3 }}>
        <Text variant="title" level={3} accessibilityRole="header">
          {title}
        </Text>
        <Text level={4} tone="muted">
          {doneWords(sessionRecord(record, session.session))}
        </Text>
        <StartWorkout
          label={PROGRAMME_COPY.start}
          accessibilityLabel={PROGRAMME_COPY.startNamed(title)}
          input={() => startInputOf(session)}
          togetherLine={next}
        />
        <Moves session={session} />
        <StepBack item={item} session={session} step={step} />
      </View>
    </Card>
  );
}
