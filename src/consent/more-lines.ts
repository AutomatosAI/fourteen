// The lines the wording gained for the week ahead ("2027-05", PRD-004 section 9), shown once on Today
// to a person already in: only while the server has what they name and the person has not agreed to
// them, and never again on Today after Not now, which the phone remembers (the encrypted store,
// cleared with the rest on leaving: src/session/leave.ts). What needs them asks again by itself, at
// the first new switch. A person who agreed to nothing this app knows is shown nothing: there would
// be no lines to show. Pure.

import { z } from 'zod';

import type { Me } from '../onboarding/me';
import { moreOffered, needsMoreConsent } from './health';
import { MORE_VERSION } from './strings';
import { addedSections, addedSince } from './wording';

export const MORE_LINES_STORAGE_KEY = 'fourteen.more-lines';

export const MoreLinesMemorySchema = z.object({ declined: z.boolean() });
export type MoreLinesMemory = z.infer<typeof MoreLinesMemorySchema>;

export const MORE_LINES_FIRST: MoreLinesMemory = Object.freeze({ declined: false });
export const MORE_LINES_DECLINED: MoreLinesMemory = Object.freeze({ declined: true });

export function showsMoreLines(
  consent: Me['consent'] | undefined,
  memory: MoreLinesMemory,
): boolean {
  if (consent === undefined || memory.declined) return false;
  if (!moreOffered(consent) || !needsMoreConsent(consent)) return false;
  return addedSections(addedSince(consent.version, MORE_VERSION)).length > 0;
}
