// A coach's draft of a workout, a recipe, a week's dinners or a programme (docs/api.md, "Drafts"),
// signed in and behind the consent gate. No group is needed.
//
// POST /v1/workouts/drafts     → 200 { draft, replyId }   (Trainer)
// POST /v1/recipes/drafts      → 200 { draft, replyId }   (Chef)
// POST /v1/dinners/drafts      → 200 { draft, replyId }   (Chef; the wording 2027-05)
// POST /v1/programmes/drafts   → 200 { draft, replyId }   (Trainer; the wording 2027-05)
//
// A draft is a coach turn: it takes the person's one-at-a-time place (409) and counts once towards
// their turns a day (429), as a private turn does. The coach is asked in a conversation of its own:
// the first ask starts one, the ask again continues it, and its id is never kept, so the person's
// thread with the coach is left alone. The answer is read as a draft (drafts/read.ts); when it does
// not fit, the coach is asked once more with what was wrong, and then it is 502 draft_failed. A
// refusal from Automatos is 503 automatos_busy or 502 automatos_unavailable, as a private turn's; an
// error in the stream is 502 automatos_unavailable. The log holds the kind and the number of asks:
// never a word or a title.
//
// The whole draft ends by one deadline inside the turn's lease (drafts/deadline.ts): a stream still
// running then is cut (502 automatos_unavailable), and the ask again is made only with time left for
// it (else 502 draft_failed) and never once the person's delete all has begun (409
// erase_in_progress). An answer is read up to 64 KB (drafts/read.ts). A draft that is answered leaves
// a receipt (drafts/receipts.ts): the person, the coach and a hash of the content, so POST /v1/book
// can tell a coach's draft from words labelled as one. No word of it is kept.
//
// Dinners: `week` is this week or the next (400 otherwise) on the clock dinners/week.ts names, and the
// server says which nights to write. A recipe from a photo (PRD-004 US-415): the checks and the mark of
// photos/for-chef.ts, in a turn's order; the picture is read for each ask (Automatos keeps none, so the
// ask again must carry it too, and a photo its person deleted meanwhile is not sent again: 404), and
// Chef's answer that it shows no food is 422 picture_refused, with no ask again.

import type { Request, Response } from 'express';

import { AutomatosError, type RelayFrame } from '../automatos/index.js';
import { agentOf } from '../chat/coaches.js';
import { logAutomatosFailure } from '../chat/private-turn.js';
import { failureOfAutomatos, leaseOrRefuse, refuseOverLimit } from '../chat/turn-guard.js';
import type { AppDeps } from '../deps.js';
import { refuseWithoutMoreConsent } from '../consent/more.js';
import { nightsFrom } from '../dinners/week.js';
import { againWords, dinnersAsk, DRAFT_COACH, firstWords, programmeAsk, recipeAsk, workoutAsk, type DraftAsk } from '../drafts/asks.js';
import { ASK_AGAIN_MIN_MS, DRAFT_DEADLINE_MS, within } from '../drafts/deadline.js';
import { isOverLong, readAnswer, saysNoFood, type DraftContent } from '../drafts/read.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { coachesUnavailable, draftFailed, eraseInProgress } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import type { PersonId } from '../people/ids.js';
import type { Person } from '../people/store.js';
import { pictureFailureOf, pictureFor } from '../photos/coach-picture.js';
import { pictureRefused } from '../photos/failures.js';
import { markForChef, photoForChef, type MarkedPhoto } from '../photos/for-chef.js';
import type { Photo } from '../photos/store.js';
import { markLater } from '../usage/mark.js';
import { weekOrRefuse } from './dinners.js';

type Deps = Pick<AppDeps, 'automatos' | 'chat' | 'coaches' | 'consents' | 'days' | 'log' | 'now' | 'photos' | 'tuning' | 'later' | 'usage'>;

type Answer = Readonly<{ text: string; chatId: string | null; replyId: string | null }>;

/** One draft being asked for: `deadline` is when the whole of it ends, in ms since the epoch. */
type Asking = Readonly<{
  deps: Deps;
  draft: DraftAsk;
  personId: PersonId;
  requestId: string;
  deadline: number;
  /** The photo Chef is shown with each ask, marked as Chef's. */
  marked?: MarkedPhoto;
}>;

const timeLeft = (asking: Asking): number => asking.deadline - asking.deps.now().getTime();

/** The text with the last exact occurrence of `taken` removed (a withdraw frame). */
function withdrawn(text: string, taken: string): string {
  const at = text.lastIndexOf(taken);
  return at === -1 ? text : text.slice(0, at) + text.slice(at + taken.length);
}

/** The answer with the frame taken in; an error frame is 502 automatos_unavailable. */
function withFrame(asking: Asking, answer: Answer, frame: RelayFrame): Answer {
  if (frame.kind === 'text') return { ...answer, text: answer.text + frame.text };
  if (frame.kind === 'withdraw') return { ...answer, text: withdrawn(answer.text, frame.text) };
  if (frame.kind === 'chat-id') return { ...answer, chatId: frame.chatId, replyId: frame.messageId };
  if (frame.kind === 'error') {
    asking.deps.log.warn('draft.failed', { person: asking.personId, kind: frame.code, requestId: asking.requestId });
    throw coachesUnavailable();
  }
  return answer;
}

/** The whole answer of a stream, read until the draft's deadline and no further than 64 KB (an
 * answer over it is read as no draft); a failure in it is 502 automatos_unavailable. */
async function answerOf(asking: Asking, frames: AsyncIterable<RelayFrame>): Promise<Answer> {
  let answer: Answer = { text: '', chatId: null, replyId: null };
  try {
    for await (const frame of within(frames, timeLeft(asking))) {
      answer = withFrame(asking, answer, frame);
      if (timeLeft(asking) <= 0) throw new AutomatosError('timeout', null, DRAFT_DEADLINE_MS);
      if (isOverLong(answer.text)) break;
    }
  } catch (error) {
    if (!(error instanceof AutomatosError)) throw error;
    logAutomatosFailure(asking.deps, 'draft', error, asking.requestId);
    throw coachesUnavailable();
  }
  return answer;
}

/** Opens a turn with the coach in the draft's own conversation (`chatId` null starts one), with the
 * photo's picture when the draft has one. */
async function ask(asking: Asking, text: string, chatId: string | null): Promise<AsyncIterable<RelayFrame>> {
  const { deps, marked, personId } = asking;
  const agentId = agentOf(deps.coaches, DRAFT_COACH[asking.draft.kind]);
  const picture = marked === undefined ? {} : { picture: await pictureFor(deps, marked.photo) };
  try {
    return await deps.automatos.privateTurn({ agentId, personId, text, chatId, ...picture });
  } catch (error) {
    throw (marked === undefined ? null : pictureFailureOf(error)) ?? failureOfAutomatos(error);
  }
}

/** The first ask; one that never reached the coach leaves an upload it marked usable again. */
async function firstAsk(asking: Asking): Promise<AsyncIterable<RelayFrame>> {
  try {
    return await ask(asking, firstWords(asking.draft), null);
  } catch (error) {
    await asking.marked?.release();
    throw error;
  }
}

function failed(asking: Asking, kind: string, asks: number): void {
  asking.deps.log.warn('draft.failed', { person: asking.personId, kind, count: asks, requestId: asking.requestId });
}

/** The answer read as the draft asked for; 422 picture_refused when Chef says a photo shows no food. */
function readOf(asking: Asking, answer: Answer, asks: number) {
  if (asking.marked !== undefined && saysNoFood(answer.text)) {
    failed(asking, 'no_food', asks);
    throw pictureRefused();
  }
  return readAnswer(asking.draft, answer.text);
}

/** The draft, asking once more when the first answer does not fit. Counts the turn once, after the
 * first call to Automatos is taken. */
async function drafted(asking: Asking, at: Date): Promise<Readonly<{ draft: DraftContent; replyId: string | null }>> {
  const opened = await firstAsk(asking);
  await asking.deps.chat.coaches.countTurn(asking.personId, at);
  markLater(asking.deps, { personId: asking.personId, mark: 'usedCoach', at });
  const first = await answerOf(asking, opened);
  const firstRead = readOf(asking, first, 1);
  if (firstRead.ok) return made(asking, firstRead.content, first.replyId, 1);
  await refuseAskingAgain(asking);
  const again = againWords(asking.draft, firstRead.problems, first.chatId === null);
  const second = await answerOf(asking, await ask(asking, again, first.chatId));
  const secondRead = readOf(asking, second, 2);
  if (secondRead.ok) return made(asking, secondRead.content, second.replyId, 2);
  failed(asking, asking.draft.kind, 2);
  throw draftFailed();
}

/** No ask again once too little of the deadline is left (502 draft_failed), or once the person's
 * delete all has begun (409 erase_in_progress: it waits for this draft's lease). */
async function refuseAskingAgain(asking: Asking): Promise<void> {
  if (timeLeft(asking) < ASK_AGAIN_MIN_MS) {
    failed(asking, asking.draft.kind, 1);
    throw draftFailed();
  }
  if (await asking.deps.chat.coaches.erasing(asking.personId)) throw eraseInProgress();
}

async function made(asking: Asking, draft: DraftContent, replyId: string | null, asks: number) {
  const coach = DRAFT_COACH[asking.draft.kind];
  await asking.deps.chat.receipts.keep(asking.personId, coach, draft, asking.deps.now());
  asking.deps.log.info('draft.made', { person: asking.personId, coach, kind: asking.draft.kind, count: asks, requestId: asking.requestId });
  return { draft, replyId };
}

/** What a route asks for, checked before any lease: the draft, and the photo to show with it. */
type Wanted = Readonly<{ draft: DraftAsk; photo?: Photo }>;

function postDraft(deps: Deps, wantedOf: (req: Request, person: Person, at: Date) => Wanted | Promise<Wanted>) {
  return async (req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    const at = deps.now();
    const { draft, photo } = await wantedOf(req, person, at);
    const token = await leaseOrRefuse(deps, person.id, 'turn', at);
    try {
      await refuseOverLimit(deps, person.id, at);
      const marked = photo === undefined ? undefined : await markForChef(deps, person, photo, at);
      const deadline = at.getTime() + DRAFT_DEADLINE_MS;
      const asking: Asking = { deps, draft, personId: person.id, requestId: requestIdOf(res), deadline, marked };
      res.status(200).json(await drafted(asking, at));
    } finally {
      await deps.chat.coaches.releaseLease(person.id, 'turn', token);
    }
  };
}

export const postWorkoutDraft = (deps: Deps) => postDraft(deps, (req) => ({ draft: { kind: 'workout', ask: bodyOf(workoutAsk, req) } }));

export const postRecipeDraft = (deps: Deps) =>
  postDraft(deps, async (req, person) => {
    const body = bodyOf(recipeAsk, req);
    const draft: DraftAsk = { kind: 'recipe', ask: body };
    return 'photoId' in body ? { draft, photo: await photoForChef(deps, person, body.photoId) } : { draft };
  });

export const postDinnersDraft = (deps: Deps) =>
  postDraft(deps, async (req, person, at) => {
    const body = bodyOf(dinnersAsk, req);
    const today = await weekOrRefuse(deps, req, person, body.week, at);
    await refuseWithoutMoreConsent(deps, person.id);
    return { draft: { kind: 'dinners', ask: body, days: nightsFrom(body.week, today, body.nights) } };
  });

export const postProgrammeDraft = (deps: Deps) =>
  postDraft(deps, async (req, person) => {
    const body = bodyOf(programmeAsk, req);
    await refuseWithoutMoreConsent(deps, person.id);
    return { draft: { kind: 'programme', ask: body } };
  });
