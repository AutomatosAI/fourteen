// One week of the dinners' screen (PRD-004 US-404): what it shows (view.ts), and what its buttons
// do. Asking and keeping need the wording that names the dinners ("2027-05"): a person without it,
// or one the server says is without it (403 more_consent_required), is shown it first, then what
// they asked for carries on. Keeping takes the draft off the phone and clears the ticks of a list
// that has changed.

import { useState } from 'react';

import { useOneAtATime } from '../lib/one-at-a-time';
import { useToast } from '../ui';
import { FIRST_DINNERS, type DinnerChoices } from './ask';
import type { Dinners } from './content';
import type { Drafted } from './drafts';
import type { PlannerState } from './planner';
import { changeRefusalWords, needsWording } from './refusals';
import { sameList } from './shopping';
import { DRAFT_COPY } from './strings';
import { useDinners, useDinnersOffer, useKeepDinners } from './use-dinners';
import { usePlanner, useTicks, useUndecided } from './use-planner';
import { weekViewOf } from './view';

/** What the form starts from: what was last asked for this week, else the first choices. */
function startingChoices(
  planner: PlannerState,
  week: string,
  draft: Drafted | null,
): DinnerChoices {
  const last = [planner.asking, planner.ended].find((each) => each?.week === week);
  return last?.choices ?? draft?.choices ?? FIRST_DINNERS;
}

/** The other week Chef is writing now, or null. */
function askedElsewhere({ asking }: PlannerState, week: string): string | null {
  return asking === null || asking.week === week ? null : asking.week;
}

/** What waits for the wording to be agreed to, and the sheet that asks. */
function useWording(asked: boolean, dealtWith: () => void) {
  const offer = useDinnersOffer();
  const [waiting, setWaiting] = useState<(() => void) | null>(null);
  const waitFor = (run: () => void) => setWaiting(() => run);
  return {
    agreed: offer.agreed,
    visible: waiting !== null || asked,
    /** Runs it now, or once the wording is agreed to. */
    first: (run: () => void) => (offer.needsWording ? waitFor(run) : run()),
    waitFor,
    close: () => {
      setWaiting(null);
      if (asked) dealtWith();
    },
    carryOn: (askAgain: () => void) => {
      const run = waiting ?? askAgain;
      setWaiting(null);
      run();
    },
  };
}

type Wording = ReturnType<typeof useWording>;

/** Keeping the draft: what was kept before decides whether the ticks still stand. */
function useKeepDraft(week: string, kept: Dinners | null, wording: Wording) {
  const toast = useToast();
  const once = useOneAtATime();
  const keep = useKeepDinners(week);
  const { decided } = useUndecided(week);
  const { clear } = useTicks(week);
  const done = (wanted: Drafted) => {
    if (kept === null || !sameList(kept, wanted.content)) clear();
    decided();
    toast.show(DRAFT_COPY.kept);
  };
  const run = (wanted: Drafted) =>
    once((settled) => {
      keep
        .mutateAsync(wanted.content)
        .then(() => done(wanted))
        .catch((error: unknown) => {
          if (needsWording(error)) wording.waitFor(() => run(wanted));
          else toast.show(changeRefusalWords(error));
        })
        .finally(settled);
    });
  return {
    keeping: keep.isPending,
    keep: (wanted: Drafted) => wording.first(() => run(wanted)),
    putAway: () => {
      decided();
      toast.show(DRAFT_COPY.putAwayDone);
    },
  };
}

/** The form: what it holds, and whether the person asked for it. */
function useForm(week: string, state: PlannerState, draft: Drafted | null) {
  const [planning, setPlanning] = useState(false);
  const [choices, setChoices] = useState(() => startingChoices(state, week, draft));
  const plan = (from: DinnerChoices) => {
    setChoices(from);
    setPlanning(true);
  };
  return { planning, choices, setChoices, plan, close: () => setPlanning(false) };
}

export function useWeek(week: string) {
  const { state, ask, dealtWith } = usePlanner();
  const { draft } = useUndecided(week);
  const dinners = useDinners(week);
  const form = useForm(week, state, draft);
  const outcome = state.ended?.week === week ? state.ended.outcome : null;
  const wording = useWording(outcome?.kind === 'consent', dealtWith);
  const kept = dinners.data?.kind === 'kept' ? dinners.data.content : null;
  const keeper = useKeepDraft(week, kept, wording);
  const sendNow = () => {
    form.close();
    ask(week, form.choices);
  };
  return {
    view: weekViewOf({
      week,
      planner: state,
      draft,
      planning: form.planning,
      kept: { data: dinners.data, failed: dinners.isError },
    }),
    dinners,
    draft,
    kept,
    heldBack: dinners.data?.kind === 'held',
    outcome,
    /** Chef is writing another week's: one ask at a time. */
    elsewhere: askedElsewhere(state, week),
    choices: form.choices,
    setChoices: form.setChoices,
    wording,
    send: () => wording.first(sendNow),
    sendNow,
    keeping: keeper.keeping,
    keep: keeper.keep,
    putAway: keeper.putAway,
    askAgain: (from: Drafted) => form.plan(from.choices),
    planAgain: () => form.plan(form.choices),
    /** Back from the form to what was there before it. */
    leaveForm: () => {
      form.close();
      dealtWith();
    },
  };
}

export type Week = ReturnType<typeof useWeek>;
