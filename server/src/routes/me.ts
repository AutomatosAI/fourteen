// GET /v1/me (signed in): the person for the session's Clerk user, made on their first call.
// Answers { id }: the product id (`fourteen:` and a random id), never the Clerk user id.

import type { Request, Response } from 'express';

import type { AppDeps } from '../deps.js';
import { clerkUserOf } from '../http/auth.js';
import { requestIdOf } from '../http/request-id.js';

export function getMe(deps: Pick<AppDeps, 'store' | 'log'>) {
  return async (_req: Request, res: Response): Promise<void> => {
    const { person, created } = await deps.store.findOrCreatePerson(clerkUserOf(res));
    if (created) deps.log.info('person.created', { person: person.id, requestId: requestIdOf(res) });
    res.status(200).json({ id: person.id });
  };
}
