// A draft asked of Trainer or Chef, wired to the app: the person's choices and words are screened
// first (ask.ts: checkBeforeSend on every free text), and only then sent. A hit sends nothing and
// the safety card shows. One ask at a time; "Ask again" sends the last ask once more. An answer
// that comes after the person left (src/session/generation.ts) changes nothing. The draft lives on
// this screen only: nothing is kept until the person saves it.

import { useCallback, useRef, useState } from 'react';

import { useApiClient } from '../app-state/session';
import { COACH_NAME } from '../coaches/strings';
import { liveNow } from '../session/generation';
import { requestRecipeDraft, requestWorkoutDraft } from './api';
import {
  prepareFromReply,
  prepareRecipeAsk,
  prepareWorkoutAsk,
  type AskProblem,
  type Prepared,
  type RecipeChoices,
  type WorkoutChoices,
} from './ask';
import type { ContentKind, Recipe, Workout } from './content';
import { ASKING, IDLE, stateOfError, stateOfRead, type DraftState } from './draft';
import type { DraftRead } from './schemas';

/** What can be asked: the choices of one kind, or a reply's words to lay out. */
export type DraftAsk =
  | Readonly<{ kind: 'workout'; choices: WorkoutChoices }>
  | Readonly<{ kind: 'recipe'; choices: RecipeChoices }>
  | Readonly<{ kind: 'reply'; text: string }>;

export type Draft<T extends Workout | Recipe> = Readonly<{
  state: DraftState<T>;
  /** A typed line the server would refuse; the safety card's topic is in `state`. */
  problem: AskProblem | null;
  ask: (ask: DraftAsk) => void;
  again: () => void;
}>;

type Send<T extends Workout | Recipe> = () => Promise<DraftRead<T>>;

function useSender(kind: ContentKind) {
  const client = useApiClient();
  return useCallback(
    (ask: DraftAsk): Prepared<Send<Workout | Recipe>> => {
      const prepared: Prepared<unknown> =
        ask.kind === 'workout'
          ? prepareWorkoutAsk(ask.choices)
          : ask.kind === 'recipe'
            ? prepareRecipeAsk(ask.choices)
            : prepareFromReply(ask.text);
      if (!prepared.ok) return prepared;
      if (kind === 'workout') {
        const body = prepared.ask as Parameters<typeof requestWorkoutDraft>[1];
        return { ok: true, ask: () => requestWorkoutDraft(client, body) };
      }
      const body = prepared.ask as Parameters<typeof requestRecipeDraft>[1];
      return { ok: true, ask: () => requestRecipeDraft(client, body) };
    },
    [client, kind],
  );
}

export function useDraft<T extends Workout | Recipe>(kind: T['kind']): Draft<T> {
  const coach = COACH_NAME[kind === 'workout' ? 'trainer' : 'chef'];
  const prepare = useSender(kind);
  const [state, setState] = useState<DraftState<T>>(IDLE);
  const [problem, setProblem] = useState<AskProblem | null>(null);
  const last = useRef<DraftAsk | null>(null);
  const busy = useRef(false);
  const ask = useCallback(
    (wanted: DraftAsk) => {
      if (busy.current) return;
      const prepared = prepare(wanted);
      if (!prepared.ok) {
        const safety = prepared.problem.kind === 'safety';
        setProblem(safety ? null : prepared.problem);
        if (prepared.problem.kind === 'safety') {
          setState({ kind: 'safety', topic: prepared.problem.topic });
        }
        return;
      }
      last.current = wanted;
      busy.current = true;
      setProblem(null);
      setState(ASKING);
      const live = liveNow();
      (prepared.ask as Send<T>)()
        .then((read) => live() && setState(stateOfRead(read, coach, kind)))
        .catch((error: unknown) => live() && setState(stateOfError<T>(error, coach, kind)))
        .finally(() => {
          busy.current = false;
        });
    },
    [prepare, coach, kind],
  );
  const again = useCallback(() => {
    if (last.current !== null) ask(last.current);
  }, [ask]);
  return { state, problem, ask, again };
}
