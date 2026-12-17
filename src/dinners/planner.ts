// Chef writing the dinners, apart from any screen (as the private turns are, src/coaches/turns.ts):
// the ask keeps running when the person leaves the dinners, and its draft is handed to the phone's
// own entry (drafts.ts) as soon as it comes, so nothing is lost. One ask at a time, as the server
// has it. The person's two lines are screened before anything is sent (ask.ts): a hit sends nothing
// and the safety card shows. Why there is no draft stays beside its week until the next ask. Work
// that ends after the person left (src/session/generation.ts) keeps and shows nothing. Pure over its
// ports (use-planner.ts wires the app's).

import type { AskProblem, Prepared } from '../book/ask';
import { memoryStore } from '../lib/memory-store';
import type { SendTopic } from '../safety/gate';
import type { Live } from '../session/generation';
import { prepareDinnersAsk, type DinnerChoices, type DinnersAsk } from './ask';
import type { Drafted } from './drafts';
import { draftRefusal, needsWording } from './refusals';
import type { DinnersRead } from './schemas';
import { PLAN_COPY } from './strings';

type Asked = Readonly<{ week: string; choices: DinnerChoices }>;

/** Why the last ask gave no draft. */
export type Outcome =
  | Readonly<{ kind: 'failed'; words: string; tryAgain: boolean }>
  | Readonly<{ kind: 'safety'; topic: SendTopic }>
  | Readonly<{ kind: 'line'; problem: Exclude<AskProblem['kind'], 'safety'> }>
  /** The server asks for the wording first. */
  | Readonly<{ kind: 'consent' }>;

export type PlannerState = Readonly<{
  asking: Asked | null;
  ended: (Asked & Readonly<{ outcome: Outcome }>) | null;
}>;

const IDLE: PlannerState = Object.freeze({ asking: null, ended: null });

export type PlannerAsk = Asked &
  Readonly<{
    send: (ask: DinnersAsk) => Promise<DinnersRead>;
    keep: (draft: Drafted) => void;
    live: Live;
  }>;

const notSent = (problem: AskProblem): Outcome =>
  problem.kind === 'safety'
    ? { kind: 'safety', topic: problem.topic }
    : { kind: 'line', problem: problem.kind };

function outcomeOfRead(read: Exclude<DinnersRead, { kind: 'draft' }>): Outcome {
  const words = read.kind === 'held' ? PLAN_COPY.held : PLAN_COPY.couldNot;
  return { kind: 'failed', words, tryAgain: true };
}

const outcomeOfError = (error: unknown): Outcome =>
  needsWording(error) ? { kind: 'consent' } : { kind: 'failed', ...draftRefusal(error) };

/** The outcome of one ask that was sent: null when its draft was kept. */
async function outcomeOf(
  input: PlannerAsk,
  prepared: Extract<Prepared<DinnersAsk>, { ok: true }>,
): Promise<Outcome | null> {
  try {
    const read = await input.send(prepared.ask);
    if (read.kind !== 'draft') return outcomeOfRead(read);
    const { week, choices } = input;
    if (input.live()) input.keep({ week, choices, content: read.content, replyId: read.replyId });
    return null;
  } catch (error) {
    return outcomeOfError(error);
  }
}

export function createPlanner() {
  const store = memoryStore<PlannerState>(IDLE);

  /** Asks Chef, unless an ask is running; resolves once it has ended. */
  async function ask(input: PlannerAsk): Promise<void> {
    if (store.get().asking !== null) return;
    const { week, choices } = input;
    const end = (outcome: Outcome | null) =>
      store.update(() => ({
        asking: null,
        ended: outcome === null ? null : { week, choices, outcome },
      }));
    const prepared = prepareDinnersAsk(week, choices);
    if (!prepared.ok) return end(notSent(prepared.problem));
    store.update(() => ({ asking: { week, choices }, ended: null }));
    const outcome = await outcomeOf(input, prepared);
    if (input.live()) end(outcome);
  }

  return Object.freeze({
    state: store.get,
    subscribe: store.subscribe,
    ask,
    /** What an ask ended in is dealt with (the wording agreed to, or not now). */
    dealtWith: () => store.update((state) => ({ ...state, ended: null })),
  });
}

export type Planner = ReturnType<typeof createPlanner>;
