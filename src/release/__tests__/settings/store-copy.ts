// The store-copy audit's true negatives (store-copy.test.ts, R12–R14): each the exact text, where
// it is, the rule it trips and why it keeps the rule. A new one fails the audit until it is
// reworded or listed here with a reason; a listed one that is gone fails it too. The rules and
// their phrases are the audit's own (support/forbidden-copy.ts).

import type { CopyRuleId } from '../support/forbidden-copy';
import { frozen } from './types';

export type AllowedCopy = Readonly<{
  file: string;
  text: string;
  rule: CopyRuleId;
  reason: string;
}>;

/** True negatives: the exact text, where it is, the rule it trips and why it keeps the rule. */
export const ALLOWED: readonly AllowedCopy[] = frozen([
  {
    file: 'src/weight-share/strings.ts',
    // '${…}' is the device's word, phone or iPad (src/layout/device.ts, PRD-009 US-906)
    text: 'Your weight in kilos never leaves this ${…}.',
    rule: 'DATA_CLAIMS',
    reason:
      'The design frame’s line (D11; C-07 Weight, US-109), narrowed by PRD-003 US-303 to the kilos: one value, not the app’s data. Kilos are kept in the encrypted store only, and only the percent goes, in PUT /v1/me/weight-share alone, if the person shares it; src/weight/__tests__/weight-privacy.test.ts and src/api/__tests__/request-bodies.test.ts prove no request body, query key, persisted cache entry or log line carries kilos.',
  },
  {
    file: 'src/weight-share/strings.ts',
    text: 'Your weight in kilos never leaves this ${…}. Your group sees the percent.',
    rule: 'DATA_CLAIMS',
    reason:
      'The design frame’s line (D11; C-07 Weight, US-109), narrowed by PRD-003 US-303 to the kilos: one value, not the app’s data. Kilos are kept in the encrypted store only, and only the percent goes, in PUT /v1/me/weight-share alone, if the person shares it; src/weight/__tests__/weight-privacy.test.ts and src/api/__tests__/request-bodies.test.ts prove no request body, query key, persisted cache entry or log line carries kilos.',
  },
]);
