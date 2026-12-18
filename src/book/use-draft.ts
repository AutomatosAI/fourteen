// A draft asked of Trainer or Chef, wired to the app: the person's choices and words are screened
// first (ask.ts: checkBeforeSend on every free text), and only then sent. A hit sends nothing and
// the safety card shows. One ask at a time; "Ask again" sends the last ask once more. An answer
// that comes after the person left (src/session/generation.ts) changes nothing. The draft lives on
// this screen only: nothing is kept until the person saves it. Chef's recipe from a photo (PRD-004
// US-415) goes the same way: the photo is uploaded first, once (photo-ask.ts), then the ask names it.

import { useCallback, useRef, useState } from 'react';

import type { ApiClient } from '../api/client';
import { useApiClient } from '../app-state/session';
import { COACH_NAME } from '../coaches/strings';
import { liveNow } from '../session/generation';
import { requestRecipeDraft, requestWorkoutDraft } from './api';
import {
  prepareFromReply,
  preparePhotoAsk,
  prepareRecipeAsk,
  prepareWorkoutAsk,
  type AskProblem,
  type PhotoChoices,
  type Prepared,
  type RecipeChoices,
  type WorkoutChoices,
} from './ask';
import type { Content, ContentKind, Recipe, Workout } from './content';
import { ASKING, IDLE, stateOfError, stateOfRead, type DraftState } from './draft';
import { photoStateOfError, photoStateOfRead, type SendPhoto } from './photo-ask';
import type { DraftRead } from './schemas';

/** What can be asked: the choices of one kind, a photo to cook from, or a reply's words to lay out. */
export type DraftAsk =
  | Readonly<{ kind: 'workout'; choices: WorkoutChoices }>
  | Readonly<{ kind: 'recipe'; choices: RecipeChoices }>
  | Readonly<{ kind: 'photo'; choices: PhotoChoices; photoId: SendPhoto }>
  | Readonly<{ kind: 'reply'; text: string }>;

export type Draft<T extends Workout | Recipe> = Readonly<{
  state: DraftState<T>;
  /** A typed line the server would refuse; the safety card's topic is in `state`. */
  problem: AskProblem | null;
  ask: (ask: DraftAsk) => void;
  again: () => void;
  /** Puts the draft shown aside: back to the choices, to ask with others. */
  putAside: () => void;
}>;

type Send<T extends Workout | Recipe> = () => Promise<DraftRead<T>>;

/** The photo uploaded (once), then the ask that names it. */
function photoSend(client: ApiClient, ask: Extract<DraftAsk, { kind: 'photo' }>) {
  const prepared = preparePhotoAsk(ask.choices);
  if (!prepared.ok) return prepared;
  const send = async () =>
    requestRecipeDraft(client, { ...prepared.ask, photoId: await ask.photoId() });
  return { ok: true, ask: send } as const;
}

/** What the screen shows after an answer or a refusal: a photo's has words of its own. */
function statesOf(ask: DraftAsk, coach: string, kind: ContentKind) {
  if (ask.kind === 'photo') return { read: photoStateOfRead, refused: photoStateOfError };
  return {
    read: <T extends Content>(read: DraftRead<T>) => stateOfRead(read, coach, kind),
    refused: (error: unknown) => stateOfError<never>(error, coach, kind),
  };
}

function useSender(kind: ContentKind) {
  const client = useApiClient();
  return useCallback(
    (ask: DraftAsk): Prepared<Send<Workout | Recipe>> => {
      if (ask.kind === 'photo') return photoSend(client, ask);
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
      const states = statesOf(wanted, coach, kind);
      (prepared.ask as Send<T>)()
        .then((read) => live() && setState(states.read(read)))
        .catch((error: unknown) => live() && setState(states.refused(error)))
        .finally(() => {
          busy.current = false;
        });
    },
    [prepare, coach, kind],
  );
  const again = useCallback(() => {
    if (last.current !== null) ask(last.current);
  }, [ask]);
  const putAside = useCallback(() => {
    setProblem(null);
    setState(IDLE);
  }, []);
  return { state, problem, ask, again, putAside };
}
