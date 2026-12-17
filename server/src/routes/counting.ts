// "Count me in Fourteen's totals" (signed in, behind the consent gate). docs/api.md, "The weekly
// counts". GET /v1/me carries it as `counting`.
//
// PUT /v1/me/counting   { on } → 204. Off deletes the marks the person has, in every group, and none
//                       is made while it is off; a week's totals already written stay, as they name
//                       nobody. The log holds the person only: never which way it was set.

import type { Request, Response } from 'express';
import { z } from 'zod';

import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { requestIdOf } from '../http/request-id.js';

const CountingBody = z.strictObject({ on: z.boolean() });

export function putCounting(deps: Pick<AppDeps, 'usage' | 'log' | 'now'>) {
  return async (req: Request, res: Response): Promise<void> => {
    const { on } = bodyOf(CountingBody, req);
    const person = personOf(res);
    await deps.usage.marks.setCounting(person.id, on, deps.now());
    deps.log.info('counting.set', { person: person.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}
