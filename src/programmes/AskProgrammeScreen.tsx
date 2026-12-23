// Ask Trainer for a programme (PRD-004 US-411; routes.askProgramme), on Coaches's stack: the form
// with one main action, then Trainer writing (a few minutes: the screen stays awake, or a locked
// phone would lose the answer), then the draft whole (DraftView.tsx), to keep or ask again. A person
// without the wording that names programmes is shown its lines first, then the ask, or the keep,
// carries on (src/consent/MoreFirst.tsx). What they typed is screened before it is sent: a hit shows
// the safety card and keeps the form. Nothing is kept until they say so.

import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { checkInTypeOfFocus, type AskProblem } from '../book/ask';
import { isMoreRefusal, MoreFirstSheet, useMoreFirst, type MoreFirst } from '../consent/MoreFirst';
import { useOneAtATime } from '../lib/one-at-a-time';
import { routes } from '../navigation/routes';
import { FlowScreen } from '../onboarding/FlowScreen';
import { useMe } from '../onboarding/use-me';
import { SafetyCard } from '../safety/SafetyCard';
import { useTokens } from '../styles/theme';
import { Button, LoadingState, Text, useAnnounce, useToast } from '../ui';
import { FIRST_PROGRAMME, type ProgrammeChoices } from './ask';
import { DraftView } from './DraftView';
import { ProgrammeForm } from './ProgrammeForm';
import { programmePath } from './programme-path';
import { programmeRefusalWords } from './refusals';
import type { ProgrammeDraft } from './schemas';
import { PROGRAMME_CONSENT_COPY, PROGRAMME_COPY } from './strings';
import { useKeepProgramme } from './use-programmes';
import { useProgrammeDraft, type ProgrammeDraftAsk } from './use-programme-draft';

function problemWords(problem: AskProblem | null): string | null {
  if (problem?.kind === 'long') return PROGRAMME_COPY.long;
  if (problem?.kind === 'characters') return PROGRAMME_COPY.characters;
  return null;
}

function Writing() {
  useKeepAwake();
  return <LoadingState label={PROGRAMME_COPY.writing} inline />;
}

/** Writing, the safety card, or why there is no draft, said aloud as it appears. */
function AskStatus({ draft }: { readonly draft: ProgrammeDraftAsk }) {
  const { spacing } = useTokens();
  const { state } = draft;
  const failed = state.kind === 'failed' ? state : null;
  const words = failed?.words ?? problemWords(draft.problem);
  useAnnounce(words ?? undefined, words !== null);
  if (state.kind === 'asking') return <Writing />;
  if (state.kind === 'safety') return <SafetyCard topic={state.topic} sent={false} />;
  if (words === null) return null;
  return (
    <View style={{ gap: spacing.space2 }} accessibilityLiveRegion="polite">
      <Text level={4} tone="danger">
        {words}
      </Text>
      {failed?.tryAgain === true ? (
        <Button label={PROGRAMME_COPY.tryAgain} variant="outline" onPress={draft.again} />
      ) : null}
    </View>
  );
}

/** Keeps the draft and opens its page; a refusal says why and leaves the draft on screen. */
function useKeepDraft(more: MoreFirst, choices: ProgrammeChoices) {
  const router = useRouter();
  const toast = useToast();
  const once = useOneAtATime();
  const keep = useKeepProgramme();
  const run = (draft: ProgrammeDraft) =>
    once((settled) =>
      keep.mutate(
        { draft, type: checkInTypeOfFocus(choices.focus) },
        {
          onSuccess: (item) => {
            toast.show(PROGRAMME_COPY.kept);
            router.replace(programmePath(item.id));
          },
          onError: (error) =>
            isMoreRefusal(error)
              ? more.ask(() => run(draft))
              : toast.show(programmeRefusalWords(error)),
          onSettled: settled,
        },
      ),
    );
  return { keep: (draft: ProgrammeDraft) => more.first(() => run(draft)), busy: keep.isPending };
}

export function AskProgrammeScreen() {
  const target = useMe().data?.targets?.sessionsAWeek ?? null;
  const [choices, setChoices] = useState(FIRST_PROGRAMME);
  const more = useMoreFirst();
  const draft = useProgrammeDraft(more.ask);
  const keeping = useKeepDraft(more, choices);
  const { state } = draft;
  const shown = state.kind === 'shown' ? state.draft : null;
  const send = () => {
    if (state.kind !== 'asking') more.first(() => draft.ask(choices, target));
  };
  const footer =
    shown === null ? (
      <Button label={PROGRAMME_COPY.send} onPress={send} busy={state.kind === 'asking'} fullWidth />
    ) : null;
  return (
    <FlowScreen
      title={PROGRAMME_COPY.askTitle}
      lead={PROGRAMME_COPY.askLead}
      backFallback={routes.workouts}
      footer={footer}
    >
      {shown === null ? (
        <ProgrammeForm choices={choices} target={target} onChange={setChoices} onSubmit={send} />
      ) : (
        <DraftView
          draft={shown}
          keeping={keeping.busy}
          onKeep={() => keeping.keep(shown)}
          onAgain={draft.again}
        />
      )}
      <AskStatus draft={draft} />
      <MoreFirstSheet more={more} words={PROGRAMME_CONSENT_COPY} />
    </FlowScreen>
  );
}
