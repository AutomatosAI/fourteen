// A programme asked of Trainer, wired to the app: the choices and the person's line are prepared and
// screened first (ask.ts), and only then sent. One ask at a time; "Ask again" sends the last one
// once more. A server that wants the week ahead's wording first (403 more_consent_required) is
// handed to `onConsent`, which asks for it and sends the same ask again. An answer that comes after
// the person left changes nothing. The draft lives on this screen only, until it is kept.

import { useCallback, useRef, useState } from 'react';

import { useApiClient } from '../app-state/session';
import type { AskProblem } from '../book/ask';
import { isMoreRefusal } from '../consent/MoreFirst';
import { liveNow } from '../session/generation';
import { requestProgrammeDraft, type ProgrammeAsk } from './api';
import { prepareProgrammeAsk, type ProgrammeChoices } from './ask';
import { ASKING, IDLE, stateOfError, stateOfRead, type DraftState } from './draft';

export type ProgrammeDraftAsk = Readonly<{
  state: DraftState;
  /** A typed line the server would refuse; the safety card's topic is in `state`. */
  problem: AskProblem | null;
  ask: (choices: ProgrammeChoices, target: number | null) => void;
  again: () => void;
}>;

export function useProgrammeDraft(onConsent: (again: () => void) => void): ProgrammeDraftAsk {
  const client = useApiClient();
  const [state, setState] = useState<DraftState>(IDLE);
  const [problem, setProblem] = useState<AskProblem | null>(null);
  const last = useRef<ProgrammeAsk | null>(null);
  const busy = useRef(false);
  const send = useCallback(
    (wanted: ProgrammeAsk) => {
      if (busy.current) return;
      last.current = wanted;
      busy.current = true;
      setState(ASKING);
      const live = liveNow();
      const refused = (error: unknown) => {
        if (!live()) return;
        const consent = isMoreRefusal(error);
        setState(consent ? IDLE : stateOfError(error));
        if (consent) onConsent(() => send(wanted));
      };
      requestProgrammeDraft(client, wanted)
        .then((read) => live() && setState(stateOfRead(read)))
        .catch(refused)
        .finally(() => {
          busy.current = false;
        });
    },
    [client, onConsent],
  );
  const ask = useCallback(
    (choices: ProgrammeChoices, target: number | null) => {
      const prepared = prepareProgrammeAsk(choices, target);
      if (prepared.ok) {
        setProblem(null);
        send(prepared.ask);
      } else if (prepared.problem.kind === 'safety') {
        setProblem(null);
        setState({ kind: 'safety', topic: prepared.problem.topic });
      } else {
        setProblem(prepared.problem);
      }
    },
    [send],
  );
  const again = useCallback(() => {
    if (last.current !== null) send(last.current);
  }, [send]);
  return { state, problem, ask, again };
}
