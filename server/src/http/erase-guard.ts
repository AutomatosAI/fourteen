// Delete all and the routes (docs/api.md, "Delete all my data"), in one query a request, right after
// the sign-in check and the per-person limit, before the consent gate:
// - a Clerk account whose data was deleted (its hash still kept: people/erased.ts) is answered 401
//   on every route, as any dead session: a token made before the delete makes no new person;
// - once a person's delete-all has begun, every route but DELETE /v1/me answers them 409
//   erase_in_progress: the app shows "Deleting your data" and offers the delete again.
// No Clerk call is made here.

import type { NextFunction, Request, Response } from 'express';

import type { AppDeps } from '../deps.js';
import { clerkUserOf } from './auth.js';
import { eraseInProgress, unauthorized } from './failure.js';
import { requestIdOf } from './request-id.js';

export type GuardOptions = Readonly<{ whileErasing: boolean }>;

export function eraseGuard(deps: Pick<AppDeps, 'erasing' | 'log' | 'now'>, options: GuardOptions) {
  return async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    const standing = await deps.erasing.standingOf(clerkUserOf(res), deps.now());
    if (standing === 'erased') {
      deps.log.info('token.refused', { call: 'verify', kind: 'erased', requestId: requestIdOf(res) });
      throw unauthorized();
    }
    if (standing === 'erasing' && !options.whileErasing) throw eraseInProgress();
    next();
  };
}
