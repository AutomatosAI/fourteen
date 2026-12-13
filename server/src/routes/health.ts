// GET /healthz: 200 while the process is up; it touches nothing else.
// GET /readyz: 200 when the server can reach its database, else 503 not_ready in the envelope.
// Neither takes a sign-in, and neither calls Clerk or Automatos (a health check must not spend).

import type { Request, Response } from 'express';

import type { AppDeps } from '../deps.js';
import { notReady } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { errorKindOf } from '../logger.js';

export function healthz(_req: Request, res: Response): void {
  res.status(200).json({ status: 'ok' });
}

export function readyz(deps: Pick<AppDeps, 'store' | 'log'>) {
  return async (_req: Request, res: Response): Promise<void> => {
    try {
      await deps.store.ping();
    } catch (error) {
      deps.log.error('database.fault', { kind: errorKindOf(error), requestId: requestIdOf(res) });
      throw notReady();
    }
    res.status(200).json({ status: 'ready' });
  };
}
