// "Count me in Fourteen's totals" as Settings shows it (PRD-004 US-417), pure: nothing from a server
// that does not send `counting` (it counts nobody); else the switch as the server holds it, with a
// note for a person who has not agreed to the wording that names the count ("2027-05"), since they
// are in no total whatever the switch says.

import { needsMoreConsent } from '../consent/health';
import type { Me } from '../onboarding/me';
import { COUNTING_COPY } from './strings';

export type CountingRowView = Readonly<{ on: boolean; note: string | null }>;

export function countingRow(
  me: Pick<Me, 'counting' | 'consent'> | undefined,
): CountingRowView | null {
  if (me?.counting === undefined) return null;
  return { on: me.counting, note: needsMoreConsent(me.consent) ? COUNTING_COPY.notAgreed : null };
}
