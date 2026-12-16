// POST /v1/consent (signed in, not behind the consent gate): the person agrees to the wording
// `version`. Recorded on the server first, then in Automatos (the end user's consent record, with
// the product's retention: automatos/client.ts). Safe to send twice: the first agreement's time is
// kept, and once Automatos has taken the record it is not asked again.
//
//   200 { agreed: true, version }  both are on record (an older version than the person's latest
//                                  records nothing new: the latest stands)
//   409 consent_version_stale      `version` is not a wording the gate takes (GATE_CONSENT_VERSIONS:
//                                  an app one wording behind still agrees to its own)
//   502 automatos_unavailable      the server's record is kept; the same call finishes it
//   503 automatos_busy             another consent call for the person is still running
//   409 erase_in_progress          the person's delete all began after the erase guard let this in
//
// The call to Automatos is made holding the person's 'consent' lease (chat/turn-guard.ts), which is
// never taken once delete all has begun, and which delete all waits for before it erases the person
// in Automatos: so no consent record is written there after the erase.
//
// A failure of Automatos is logged by its kind, its status and its time (automatos.failed): never
// the key, the address or anything Automatos answered.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { AutomatosError } from '../automatos/index.js';
import { GATE_CONSENT_VERSIONS, type ConsentRecord } from '../consent/store.js';
import type { AppDeps } from '../deps.js';
import { clerkUserOf } from '../http/auth.js';
import { bodyOf } from '../http/body.js';
import { automatosUnavailable, consentVersionStale } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { leaseOrRefuse } from '../chat/turn-guard.js';
import type { PersonId } from '../people/ids.js';

const VERSION_MAX_CHARS = 32;
const ConsentBody = z.strictObject({ version: z.string().max(VERSION_MAX_CHARS) });

type Deps = Pick<AppDeps, 'store' | 'consents' | 'automatos' | 'chat' | 'tuning' | 'log' | 'now'>;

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

/** The wording to record: the one sent, or the person's later one already on the server. A later
 * agreement never takes an earlier one away, so an older version sent after a newer one changes
 * nothing; it still finishes the newer one's record in Automatos, which is the same call. */
function versionToRecord(sent: string, latest: ConsentRecord | null): string {
  return latest !== null && GATE_CONSENT_VERSIONS.includes(latest.version) && latest.version > sent ? latest.version : sent;
}

export function postConsent(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { version } = bodyOf(ConsentBody, req);
    if (!GATE_CONSENT_VERSIONS.includes(version)) throw consentVersionStale();
    const { person, created } = await deps.store.findOrCreatePerson(clerkUserOf(res));
    if (created) deps.log.info('person.created', { person: person.id, requestId: requestIdOf(res) });
    const recorded = versionToRecord(version, await deps.consents.latestFor(person.id));
    const record = await deps.consents.agree(person.id, recorded, deps.now());
    if (record.automatosRecordedAt === null) {
      const token = await leaseOrRefuse(deps, person.id, 'consent', deps.now());
      try {
        await recordInAutomatos(deps, res, person.id);
        await deps.consents.markRecorded(person.id, recorded, deps.now());
      } finally {
        await deps.chat.coaches.releaseLease(person.id, 'consent', token);
      }
      deps.log.info('consent.recorded', { person: person.id, requestId: requestIdOf(res) });
    }
    res.status(200).json({ agreed: true, version });
  };
}
