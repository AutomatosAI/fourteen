// POST /v1/consent (signed in, not behind the consent gate): the person agrees to the wording
// `version`. Recorded on the server first, then in Automatos (the end user's consent record, with
// the product's retention: automatos/client.ts). Safe to send twice: the first agreement's time is
// kept, and once Automatos has taken the record it is not asked again.
//
//   200 { agreed: true, version }  both are on record
//   409 consent_version_stale      `version` is not the current wording
//   502 automatos_unavailable      the server's record is kept; the same call finishes it
//
// A failure of Automatos is logged by its kind, its status and its time (automatos.failed): never
// the key, the address or anything Automatos answered.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { AutomatosError } from '../automatos/index.js';
import { CURRENT_CONSENT_VERSION } from '../consent/store.js';
import type { AppDeps } from '../deps.js';
import { clerkUserOf } from '../http/auth.js';
import { bodyOf } from '../http/body.js';
import { automatosUnavailable, consentVersionStale } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import type { PersonId } from '../people/ids.js';

const VERSION_MAX_CHARS = 32;
const ConsentBody = z.strictObject({ version: z.string().max(VERSION_MAX_CHARS) });

type Deps = Pick<AppDeps, 'store' | 'consents' | 'automatos' | 'log' | 'now'>;

async function recordInAutomatos(deps: Deps, res: Response, personId: PersonId): Promise<void> {
  try {
    await deps.automatos.recordConsent(personId);
  } catch (error) {
    if (!(error instanceof AutomatosError)) throw error;
    deps.log.warn('automatos.failed', {
      call: 'consent',
      kind: error.kind,
      ...(error.status === null ? {} : { status: error.status }),
      ms: error.ms,
      person: personId,
      requestId: requestIdOf(res),
    });
    throw automatosUnavailable();
  }
}

export function postConsent(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { version } = bodyOf(ConsentBody, req);
    if (version !== CURRENT_CONSENT_VERSION) throw consentVersionStale();
    const { person, created } = await deps.store.findOrCreatePerson(clerkUserOf(res));
    if (created) deps.log.info('person.created', { person: person.id, requestId: requestIdOf(res) });
    const record = await deps.consents.agree(person.id, version, deps.now());
    if (record.automatosRecordedAt === null) {
      await recordInAutomatos(deps, res, person.id);
      await deps.consents.markRecorded(person.id, version, deps.now());
      deps.log.info('consent.recorded', { person: person.id, requestId: requestIdOf(res) });
    }
    res.status(200).json({ agreed: true, version });
  };
}
