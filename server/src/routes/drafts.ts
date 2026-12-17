// A coach's draft of a workout or a recipe (docs/api.md, "Drafts"), signed in and behind the consent
// gate. No group is needed.
//
// POST /v1/workouts/drafts   → 200 { draft, replyId }   (Trainer)
// POST /v1/recipes/drafts    → 200 { draft, replyId }   (Chef)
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

import type { Request, Response } from 'express';

import { AutomatosError, type RelayFrame } from '../automatos/index.js';
import type { Content } from '../book/content.js';
import { agentOf } from '../chat/coaches.js';
import { logAutomatosFailure } from '../chat/private-turn.js';
import { failureOfAutomatos, leaseOrRefuse, refuseOverLimit } from '../chat/turn-guard.js';
import type { AppDeps } from '../deps.js';
import { againWords, DRAFT_COACH, firstWords, recipeAsk, workoutAsk, type DraftAsk } from '../drafts/asks.js';
import { ASK_AGAIN_MIN_MS, DRAFT_DEADLINE_MS, within } from '../drafts/deadline.js';
import { isOverLong, readDraft } from '../drafts/read.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { coachesUnavailable, draftFailed, eraseInProgress } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import type { PersonId } from '../people/ids.js';
import { markLater } from '../usage/mark.js';

type Deps = Pick<AppDeps, 'automatos' | 'chat' | 'coaches' | 'log' | 'now' | 'tuning' | 'later' | 'usage'>;

type Answer = Readonly<{ text: string; chatId: string | null; replyId: string | null }>;

/** One draft being asked for: `deadline` is when the whole of it ends, in ms since the epoch. */
type Asking = Readonly<{ deps: Deps; draft: DraftAsk; personId: PersonId; requestId: string; deadline: number }>;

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

/** Opens a turn with the coach in the draft's own conversation (`chatId` null starts one). */
async function ask(asking: Asking, text: string, chatId: string | null): Promise<AsyncIterable<RelayFrame>> {
  const agentId = agentOf(asking.deps.coaches, DRAFT_COACH[asking.draft.kind]);
  try {
    return await asking.deps.automatos.privateTurn({ agentId, personId: asking.personId, text, chatId });
  } catch (error) {
    throw failureOfAutomatos(error);
  }
}

/** The draft, asking once more when the first answer does not fit. Counts the turn once, after the
 * first call to Automatos is taken. */
async function drafted(asking: Asking, at: Date): Promise<Readonly<{ draft: unknown; replyId: string | null }>> {
  const opened = await ask(asking, firstWords(asking.draft), null);
  await asking.deps.chat.coaches.countTurn(asking.personId, at);
  markLater(asking.deps, { personId: asking.personId, mark: 'usedCoach', at });
  const first = await answerOf(asking, opened);
  const firstRead = readDraft(asking.draft.kind, first.text);
  if (firstRead.ok) return made(asking, firstRead.content, first.replyId, 1);
  await refuseAskingAgain(asking);
  const again = againWords(asking.draft, firstRead.problems, first.chatId === null);
  const second = await answerOf(asking, await ask(asking, again, first.chatId));
  const secondRead = readDraft(asking.draft.kind, second.text);
  if (secondRead.ok) return made(asking, secondRead.content, second.replyId, 2);
  asking.deps.log.warn('draft.failed', { person: asking.personId, kind: asking.draft.kind, count: 2, requestId: asking.requestId });
  throw draftFailed();
}

/** No ask again once too little of the deadline is left (502 draft_failed), or once the person's
 * delete all has begun (409 erase_in_progress: it waits for this draft's lease). */
async function refuseAskingAgain(asking: Asking): Promise<void> {
  if (timeLeft(asking) < ASK_AGAIN_MIN_MS) {
    asking.deps.log.warn('draft.failed', { person: asking.personId, kind: asking.draft.kind, count: 1, requestId: asking.requestId });
    throw draftFailed();
  }
  if (await asking.deps.chat.coaches.erasing(asking.personId)) throw eraseInProgress();
}

async function made(asking: Asking, draft: Content, replyId: string | null, asks: number) {
  const coach = DRAFT_COACH[asking.draft.kind];
  await asking.deps.chat.receipts.keep(asking.personId, coach, draft, asking.deps.now());
  asking.deps.log.info('draft.made', { person: asking.personId, coach, kind: asking.draft.kind, count: asks, requestId: asking.requestId });
  return { draft, replyId };
}

function postDraft(deps: Deps, draftOf: (req: Request) => DraftAsk) {
  return async (req: Request, res: Response): Promise<void> => {
    const draft = draftOf(req);
    const person = personOf(res);
    const at = deps.now();
    const token = await leaseOrRefuse(deps, person.id, 'turn', at);
    try {
      await refuseOverLimit(deps, person.id, at);
      const deadline = at.getTime() + DRAFT_DEADLINE_MS;
      res.status(200).json(await drafted({ deps, draft, personId: person.id, requestId: requestIdOf(res), deadline }, at));
    } finally {
      await deps.chat.coaches.releaseLease(person.id, 'turn', token);
    }
  };
}

export const postWorkoutDraft = (deps: Deps) => postDraft(deps, (req) => ({ kind: 'workout', ask: bodyOf(workoutAsk, req) }));
export const postRecipeDraft = (deps: Deps) => postDraft(deps, (req) => ({ kind: 'recipe', ask: bodyOf(recipeAsk, req) }));
