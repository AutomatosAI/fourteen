// The dinners a person keeps for a week (signed in, behind the consent gate). docs/api.md, "Chef's
// dinners". Chef's draft of them is routes/drafts.ts.
//
// PUT    /v1/dinners/{week}   { content, by } → 200 { content, by }, in place of any kept for the week.
// GET    /v1/dinners/{week}   → 200 { content, by }, or 404 not_found.
// DELETE /v1/dinners/{week}   → 204, kept or not.
//
// They are the person's own: no group is needed, and none sees them. `{week}` is a Monday (400
// otherwise), and for a draft or a PUT this week's or the next one's on the clock of `?group=`, else
// of the group joined first, else UTC. A PUT needs the wording 2027-05 (403 more_consent_required);
// reading and deleting never do. `by` is checked against the draft's receipt as the book's is
// (drafts/receipts.ts). No title or word is logged.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { isTooLong } from '../book/content.js';
import { WRITERS } from '../book/store.js';
import { refuseWithoutMoreConsent } from '../consent/more.js';
import type { AppDeps } from '../deps.js';
import { dinnersContent } from '../dinners/content.js';
import { isThisWeekOrNext, mondaySchema } from '../dinners/week.js';
import { provenCoachOf } from '../drafts/receipts.js';
import { personOf } from '../http/consent-gate.js';
import { contentTooLong, invalidRequest, notFound } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import type { Person } from '../people/store.js';
import { localDateOf } from '../scoring/index.js';
import { asRead, chosenOf, groupAskOf } from './which-group.js';

type Deps = Pick<AppDeps, 'chat' | 'consents' | 'days' | 'log' | 'now'>;

const NO_GROUP_ZONE = 'UTC';

const keepBody = z.strictObject({
  content: dinnersContent,
  by: z.enum(WRITERS).nullable().optional().default(null),
});

/** Today on the clock the request's week is read on; 404 no_group for a group not the person's. */
async function todayFor(deps: Pick<Deps, 'days'>, req: Request, person: Person, at: Date): Promise<string> {
  const ask = asRead(groupAskOf(req));
  const contexts = await deps.days.contextsOf(person.id, at);
  const zone = contexts.length === 0 && ask.groupId === null ? NO_GROUP_ZONE : chosenOf(contexts, ask).zone;
  return localDateOf(at, zone);
}

/** Today, once the week is known to be this one or the next on that clock; else 400. */
export async function weekOrRefuse(deps: Pick<Deps, 'days'>, req: Request, person: Person, week: string, at: Date): Promise<string> {
  const today = await todayFor(deps, req, person, at);
  if (!isThisWeekOrNext(week, today)) throw invalidRequest();
  return today;
}

function weekParamOf(req: Request): string {
  const parsed = mondaySchema.safeParse(req.params.week);
  if (!parsed.success) throw invalidRequest();
  return parsed.data;
}

/** The body, or 400: in the size's own words when that is what is wrong. */
function keepBodyOf(req: Request): z.output<typeof keepBody> {
  const parsed = keepBody.safeParse(req.body as unknown);
  if (parsed.success) return parsed.data;
  throw isTooLong(parsed.error) ? contentTooLong() : invalidRequest();
}

export function putDinners(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const week = weekParamOf(req);
    const { content, by: claimed } = keepBodyOf(req);
    const person = personOf(res);
    const at = deps.now();
    await weekOrRefuse(deps, req, person, week, at);
    await refuseWithoutMoreConsent(deps, person.id);
    const by = await provenCoachOf(deps.chat.receipts, { personId: person.id, coach: 'chef', content, claimed, at });
    const kept = await deps.chat.dinners.keep({ personId: person.id, week, content, by, at });
    deps.log.info('dinners.kept', { person: person.id, requestId: requestIdOf(res) });
    res.status(200).json(kept);
  };
}

export function getDinners(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const kept = await deps.chat.dinners.weekOf(personOf(res).id, weekParamOf(req));
    if (kept === null) throw notFound();
    res.status(200).json(kept);
  };
}

export function deleteDinners(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const person = personOf(res);
    await deps.chat.dinners.remove(person.id, weekParamOf(req));
    deps.log.info('dinners.deleted', { person: person.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}
