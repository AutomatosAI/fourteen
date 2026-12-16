// The photos' own consent gate: after the consent gate (http/consent-gate.ts), a photo route also
// needs the wording that first named photos (PHOTOS_CONSENT_VERSION), or a later one, on record here and in
// Automatos. A person who agreed only to the wording before it is asked for what is new, then
// carries on (403 photos_consent_required until then). Everything else they use is not stopped.

import type { NextFunction, Request, Response } from 'express';

import { agreedSince, PHOTOS_CONSENT_VERSION } from '../consent/store.js';
import type { AppDeps } from '../deps.js';
import { personOf } from '../http/consent-gate.js';
import { photosConsentRequired } from './failures.js';

export function photosConsent(deps: Pick<AppDeps, 'consents'>) {
  return async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    const recorded = await deps.consents.recordedVersions(personOf(res).id);
    if (!agreedSince(recorded, PHOTOS_CONSENT_VERSION)) throw photosConsentRequired();
    next();
  };
}
