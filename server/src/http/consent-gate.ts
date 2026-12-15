// The consent gate: every /v1 route but GET /v1/me and POST /v1/consent runs behind it
// (routes/v1.ts marks each route; src/__tests__/consent-gate.test.ts walks route-manifest.json and
// proves none is missed). It answers 403 consent_required until the person has agreed to a wording
// the gate takes (GATE_CONSENT_VERSIONS: the current one, or an older one it only adds to) on the
// server AND Automatos has taken the record. The photo routes also need the wording that named
// photos (photos/consent.ts). A Clerk user with no person yet
// (one who never called GET /v1/me) has agreed to nothing. A person who passes is put in the
// response's locals for the route (`personOf`), so a route never looks them up again.

import type { NextFunction, Request, Response } from 'express';

import { GATE_CONSENT_VERSIONS } from '../consent/store.js';
import type { AppDeps } from '../deps.js';
import type { Person } from '../people/store.js';
import { clerkUserOf } from './auth.js';
import { consentRequired } from './failure.js';

type Locals = { person?: Person };

/** The person who passed the gate. A route behind it that finds none is a bug. */
export function personOf(res: Response): Person {
  const { person } = res.locals as Locals;
  if (person === undefined) throw new Error('A gated route ran without the consent gate before it.');
  return person;
}

export function consentGate(deps: Pick<AppDeps, 'consents'>) {
  return async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    const found = await deps.consents.gate(clerkUserOf(res), GATE_CONSENT_VERSIONS);
    if (found === null || !found.agreed) throw consentRequired();
    (res.locals as Locals).person = found.person;
    next();
  };
}
