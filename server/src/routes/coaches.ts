// A private turn with a coach (signed in, behind the consent gate). docs/api.md, "Coaches".
//
// POST /v1/coaches/{coach}/turns   { text, photoId?, week? } → the stream of the coach's reply.
//
// week: the last seven days from the phone (chat/week.ts), for Auto, Trainer, Physio and Sleep only
// (Chef: 400), with the wording that names it (403 health_consent_required, consent/health.ts), and
// never from an Android phone, whose figures are Health Connect's (403 week_not_taken). Its
// one sentence goes as the turn's app context, for that reply only; no figure is logged or kept.
//
// photoId: a food photo for Chef, the person's own upload, sent with this one turn
// (photos/coach-picture.ts). Only to Chef and only while COACH_PHOTOS is on (400 otherwise); 403
// photos_consent_required before the wording that names photos; 404 photo_not_found; 422
// picture_refused when Automatos would not take the picture (nothing sent, the turn not counted).
//
// In order: the coach and the body (400), with a photo the setting, the consent and the photo
// being the person's to send (400, 403, 404), one turn at a time (409), the person's turns a day
// (429), only then the photo marked as sent to Chef, then Automatos. A turn refused before it
// reaches Chef leaves an upload it marked usable again. A refusal from Automatos before the stream
// is 503 automatos_busy or 502 automatos_unavailable, and the turn is not counted. Once the stream
// has started its status stays 200: a failure is an `e:` line, then `end`. No group is needed, and
// no word is logged or kept.

import type { Request, Response } from 'express';

import type { AppDeps } from '../deps.js';
import { fromAndroid } from '../http/android.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { invalidRequest } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { knownCoachOf, type Coach } from '../chat/coaches.js';
import { openPrivateTurn, streamPrivateTurn, type TurnAsk } from '../chat/private-turn.js';
import { turnBody } from '../chat/schemas.js';
import { WEEK_COACHES, weekSchema, weekSentenceOf, type Week } from '../chat/week.js';
import { refuseWithoutHealthConsent, weekNotTaken } from '../consent/health.js';
import type { Picture } from '../automatos/index.js';
import { pictureFailureOf, pictureFor } from '../photos/coach-picture.js';
import { markForChef, photoForChef } from '../photos/for-chef.js';
import type { Photo } from '../photos/store.js';
import type { Person } from '../people/store.js';
import { z } from 'zod';
import { streamOut } from '../chat/stream-out.js';
import { failureOfAutomatos, leaseOrRefuse, refuseOverLimit } from '../chat/turn-guard.js';
import { markLater } from '../usage/mark.js';

type Deps = Pick<AppDeps, 'automatos' | 'chat' | 'coaches' | 'log' | 'now' | 'tuning' | 'photos' | 'consents' | 'later' | 'usage'>;

const TurnBody = z.strictObject({ ...turnBody.shape, photoId: z.uuid().optional(), week: weekSchema.optional() });

/** The week a turn carries, if any, and whether an Android phone sent it. */
type SentWeek = Readonly<{ week: Week | undefined; android: boolean }>;

/** The week's sentence for the turn's app context, or undefined with no week. Not for Chef (400);
 * 403 week_not_taken from an Android phone: nothing from Health Connect goes to a coach; 403 health_consent_required without the wording that names it. No figure is logged or kept. */
async function weekContextOf(deps: Deps, coach: Coach, person: Person, { week, android }: SentWeek): Promise<string | undefined> {
  if (week === undefined) return undefined;
  if (!WEEK_COACHES.has(coach)) throw invalidRequest();
  if (android) throw weekNotTaken();
  await refuseWithoutHealthConsent(deps, person.id);
  return weekSentenceOf(week);
}

/** Before any lease: the photo may go with this turn. The photo as it is now, or undefined with none. */
async function photoOf(deps: Deps, coach: Coach, person: Person, photoId: string | undefined): Promise<Photo | undefined> {
  if (photoId === undefined) return undefined;
  if (coach !== 'chef') throw invalidRequest();
  return photoForChef(deps, person, photoId);
}

type Marked = Readonly<{ picture: Picture; release: () => Promise<void> }>;

/** Once the lease and the limit hold: the photo marked as Chef's and its picture, and how to let go. */
async function markedFor(deps: Deps, person: Person, before: Photo, at: Date): Promise<Marked> {
  const { photo, release } = await markForChef(deps, person, before, at);
  try {
    return { picture: await pictureFor(deps, photo), release };
  } catch (error) {
    await release();
    throw error;
  }
}

/** The path's coach: one the server has (chat/coaches.ts), or 400 as an unknown name. */
function coachOf(deps: Deps, req: Request): Coach {
  const coach = knownCoachOf(deps.coaches, req.params.coach);
  if (coach === null) throw invalidRequest();
  return coach;
}

export function postCoachTurn(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const coach = coachOf(deps, req);
    const { text, photoId, week } = bodyOf(TurnBody, req);
    const person = personOf(res);
    const appContext = await weekContextOf(deps, coach, person, { week, android: fromAndroid(req) });
    const photo = await photoOf(deps, coach, person, photoId);
    const at = deps.now();
    const token = await leaseOrRefuse(deps, person.id, 'turn', at);
    const ask: TurnAsk = { personId: person.id, coach, requestId: requestIdOf(res) };
    try {
      await refuseOverLimit(deps, person.id, at);
      const marked = photo === undefined ? undefined : await markedFor(deps, person, photo, at);
      let frames;
      try {
        frames = await openPrivateTurn(deps, ask, text, { picture: marked?.picture, appContext });
      } catch (error) {
        await marked?.release();
        throw (marked === undefined ? null : pictureFailureOf(error)) ?? failureOfAutomatos(error);
      }
      await deps.chat.coaches.countTurn(person.id, at);
      markLater(deps, { personId: person.id, mark: 'usedCoach', at });
      await streamPrivateTurn(deps, ask, frames, streamOut(res));
    } finally {
      await deps.chat.coaches.releaseLease(person.id, 'turn', token);
    }
  };
}
