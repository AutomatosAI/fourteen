// The dry answer (PUT /v1/dry-days/{date}) and the answers waiting on the phone (outbox.ts). An
// answer is sent at once; with no signal it is kept and shown as saved, then sent once when Today
// next loads from the server (sendWaiting, against that answer, so a day the server shows as closed
// is never sent). An answer the outbox would keep (no signal, a server error, a limit) is kept the
// same way. A refusal, now or later, is said in words (refusals.ts). One answer at a time. Work
// that resolves after the person left (src/session/generation.ts) writes and shows nothing.

import { useCallback, useEffect, useRef, useState } from 'react';

import { useApiClient } from '../app-state/session';
import { longDate } from '../lib/calendar';
import { useOneAtATime } from '../lib/one-at-a-time';
import { liveNow } from '../session/generation';
import { appStorage } from '../storage/mmkv';
import { useToast } from '../ui';
import { appWatchLink } from '../watch/app-link';
import { answerDry } from './api';
import type { Waiting } from './dry-card';
import { answerNow, createOutboxSender, readWaiting } from './outbox';
import { dryRefusalWords } from './refusals';
import type { DryAnswer, Today } from './schemas';
import { useRefreshDays } from './use-today';
import { outcomeWords } from './words';

let sender: ReturnType<typeof createOutboxSender> | null = null;

/** The one sender for the app's store: two screens' sends join one another. */
function outboxSender() {
  sender ??= createOutboxSender(appStorage());
  return sender;
}

export type DryAnswering = Readonly<{
  waiting: readonly Waiting[];
  busy: boolean;
  answer: (date: string, answer: DryAnswer) => void;
}>;

/**
 * The person's answers. `fresh` is Today as the server last answered it on this screen (not as the
 * phone kept it), and `freshAt` when: each time the server answers, the waiting answers are sent
 * against that answer.
 */
export function useDryAnswer(fresh: Today | undefined, freshAt: number): DryAnswering {
  const client = useApiClient();
  const refresh = useRefreshDays();
  const toast = useToast();
  const once = useOneAtATime();
  const [waiting, setWaiting] = useState(() => readWaiting(appStorage()));
  const [busy, setBusy] = useState(false);

  // Sent once each time the server answers (freshAt), never on a render: an answer kept again for
  // want of a signal waits for the next answer from the server, not the next frame.
  const latest = useRef({ fresh, client, refresh, toast });
  latest.current = { fresh, client, refresh, toast };
  useEffect(() => {
    const now = latest.current;
    // one given on the watch since is waiting here too (src/watch)
    setWaiting(readWaiting(appStorage()));
    if (now.fresh === undefined || readWaiting(appStorage()).length === 0) return;
    const send = (entry: Waiting) => answerDry(now.client, entry.date, entry.answer);
    const live = liveNow();
    void outboxSender()(now.fresh, send, live).then(async (outcomes) => {
      if (!live()) return;
      setWaiting(readWaiting(appStorage()));
      outcomeWords(outcomes).forEach((words) => now.toast.show(words));
      if (outcomes.some((outcome) => outcome.result === 'sent')) await now.refresh();
    });
  }, [freshAt]);

  const answer = useCallback(
    (date: string, value: DryAnswer) =>
      once((done) => {
        setBusy(true);
        const entry = { date, answer: value, givenAt: new Date().toISOString() };
        const send = (each: Waiting) => answerDry(client, each.date, each.answer);
        answerNow(appStorage(), entry, send, liveNow())
          .then((answered) => {
            if (answered.result === 'left') return undefined;
            if (answered.result === 'refused') {
              return toast.show(dryRefusalWords(answered.error, longDate(date)));
            }
            setWaiting(answered.waiting);
            // the watch stops asking for that day, though the server may not have it yet
            appWatchLink().refresh();
            return answered.result === 'sent' ? refresh() : undefined;
          })
          .finally(() => {
            setBusy(false);
            done();
          });
      }),
    [client, once, refresh, toast],
  );

  return { waiting, busy, answer };
}
