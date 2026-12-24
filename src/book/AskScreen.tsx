// Ask Trainer or Ask Chef (PRD-002 US-204, US-205; routes.askTrainer, routes.askChef), on
// Coaches's stack: the form (AskForm.tsx) with one main action, then the coach writing, then the
// draft whole (ContentView.tsx, with the AI caption) and what to do with it: start it (a workout),
// save it, or ask again. A draft that could not be made is never shown half-made: the screen says
// so and offers again (draft.ts). Opened from "Make it a workout" or "Make it a recipe" on a
// coach's reply, it asks at once with the reply's words (from-reply.ts). What the person typed is
// screened first (use-draft.ts): a hit shows the safety card, sends nothing and keeps the form.

import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { COACH_NAME } from '../coaches/strings';
import { useOneAtATime } from '../lib/one-at-a-time';
import { routes } from '../navigation/routes';
import { FlowScreen } from '../onboarding/FlowScreen';
import { SafetyCard } from '../safety/SafetyCard';
import { useTokens } from '../styles/theme';
import { Button, LoadingState, Text, useAnnounce, useToast } from '../ui';
import { StartWorkout } from '../workouts/StartWorkout';
import { checkInTypeOfFocus, FIRST_RECIPE, FIRST_WORKOUT, type AskProblem } from './ask';
import { RecipeForm, WorkoutForm } from './AskForm';
import type { ContentKind, Recipe, Workout } from './content';
import { ContentView } from './ContentView';
import { takeReply } from './from-reply';
import { itemPath } from './item-path';
import { bookRefusalWords } from './refusals';
import { ASK_COPY, BOOK_COPY } from './strings';
import { useKeep } from './use-book';
import { useDraft, type DraftAsk } from './use-draft';

function problemWords(problem: AskProblem | null): string | null {
  if (problem?.kind === 'long') return ASK_COPY.long;
  if (problem?.kind === 'characters') return ASK_COPY.characters;
  return null;
}

function DraftActions({ content, focus, onAgain }: DraftActionsProps) {
  const router = useRouter();
  const toast = useToast();
  const once = useOneAtATime();
  const keep = useKeep();
  const { spacing } = useTokens();
  const by = content.kind === 'workout' ? 'trainer' : 'chef';
  const save = () =>
    once((settled) =>
      keep.mutate(
        { content, by },
        {
          onSuccess: (item) => {
            toast.show(ASK_COPY.saved(content.kind));
            router.replace(itemPath(item.id));
          },
          onError: (error) => toast.show(bookRefusalWords(error)),
          onSettled: settled,
        },
      ),
    );
  return (
    <View style={{ gap: spacing.space2 }}>
      {content.kind === 'workout' ? (
        <StartWorkout
          label={ASK_COPY.start}
          input={() => ({ itemId: null, type: checkInTypeOfFocus(focus), workout: content })}
        />
      ) : null}
      <Button
        label={ASK_COPY.save}
        variant={content.kind === 'workout' ? 'outline' : 'primary'}
        onPress={save}
        busy={keep.isPending}
        fullWidth
      />
      <Button label={ASK_COPY.askAgain} variant="ghost" onPress={onAgain} fullWidth />
    </View>
  );
}

type DraftActionsProps = Readonly<{
  content: Workout | Recipe;
  focus: (typeof FIRST_WORKOUT)['focus'] | null;
  onAgain: () => void;
}>;

/** The frame's words for the kind: its title, lead and where back goes. */
function frameOf(kind: ContentKind) {
  return kind === 'workout'
    ? { title: ASK_COPY.workoutTitle, lead: ASK_COPY.workoutLead, back: routes.workouts }
    : { title: ASK_COPY.recipeTitle, lead: ASK_COPY.recipeLead, back: routes.recipes };
}

/** The draft whole, with the AI caption, and what to do with it (CookScreen.tsx shows it too). */
export function ShownDraft({ content, coach, focus, onAgain }: ShownDraftProps) {
  const { spacing } = useTokens();
  return (
    <View style={{ gap: spacing.space4 }}>
      <Text variant="title" level={2} accessibilityRole="header">
        {content.title}
      </Text>
      <Text level={5} tone="subtle">
        {BOOK_COPY.writtenByAi(coach)}
      </Text>
      <ContentView content={content} />
      <DraftActions content={content} focus={focus} onAgain={onAgain} />
    </View>
  );
}

type ShownDraftProps = DraftActionsProps & Readonly<{ coach: string }>;

/** Writing, the safety card, or why there is no draft, said aloud as it appears. */
export function AskStatus({ draft, coach, kind }: AskStatusProps) {
  const { spacing } = useTokens();
  const { state } = draft;
  const failed = state.kind === 'failed' ? state : null;
  const words = failed?.words ?? problemWords(draft.problem);
  useAnnounce(words ?? undefined, words !== null);
  if (state.kind === 'asking') return <LoadingState label={ASK_COPY.writing(coach, kind)} inline />;
  if (state.kind === 'safety') return <SafetyCard topic={state.topic} sent={false} />;
  if (words === null) return null;
  return (
    <View style={{ gap: spacing.space2 }} accessibilityLiveRegion="polite">
      <Text level={4} tone="danger">
        {words}
      </Text>
      {failed?.tryAgain === true ? (
        <Button label={ASK_COPY.tryAgain} variant="outline" onPress={draft.again} />
      ) : null}
    </View>
  );
}

type AskStatusProps = Readonly<{
  draft: ReturnType<typeof useDraft<Workout | Recipe>>;
  coach: string;
  kind: ContentKind;
}>;

/** A reply laid out as a workout or a recipe: asked at once with the reply's words. */
function useFromReply(kind: ContentKind, ask: (wanted: DraftAsk) => void): boolean {
  const [fromReply, setFromReply] = useState(false);
  useEffect(() => {
    const reply = takeReply(kind);
    if (reply === null) return;
    setFromReply(true);
    ask({ kind: 'reply', text: reply.text });
  }, [kind, ask]);
  return fromReply;
}

export function AskScreen({ kind }: { readonly kind: ContentKind }) {
  const coach = COACH_NAME[kind === 'workout' ? 'trainer' : 'chef'];
  const draft = useDraft<Workout | Recipe>(kind);
  const [workout, setWorkout] = useState(FIRST_WORKOUT);
  const [recipe, setRecipe] = useState(FIRST_RECIPE);
  const fromReply = useFromReply(kind, draft.ask);
  const { state } = draft;
  const frame = frameOf(kind);
  const wanted: DraftAsk =
    kind === 'workout'
      ? { kind: 'workout', choices: workout }
      : { kind: 'recipe', choices: recipe };
  const send = () => {
    if (state.kind !== 'asking') draft.ask(wanted);
  };
  const footer =
    state.kind === 'shown' ? null : (
      <Button
        label={ASK_COPY.send(coach)}
        onPress={send}
        busy={state.kind === 'asking'}
        fullWidth
      />
    );
  const form =
    kind === 'workout' ? (
      <WorkoutForm choices={workout} onChange={setWorkout} onSubmit={send} />
    ) : (
      <RecipeForm choices={recipe} onChange={setRecipe} onSubmit={send} />
    );
  return (
    <FlowScreen title={frame.title} lead={frame.lead} backFallback={frame.back} footer={footer}>
      {state.kind === 'shown' ? (
        <ShownDraft
          content={state.content}
          coach={coach}
          focus={kind === 'workout' && !fromReply ? workout.focus : null}
          onAgain={draft.again}
        />
      ) : (
        form
      )}
      <AskStatus draft={draft} coach={coach} kind={kind} />
    </FlowScreen>
  );
}
