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
    file: 'src/weight/strings.ts',
    text: 'Your weight never leaves this phone.',
    rule: 'DATA_CLAIMS',
    reason:
      'The design frame’s own line (D11; C-07 Weight, US-109), about one value, not the app’s data: the weight is kept in the encrypted store only, and src/weight/__tests__/weight-privacy.test.ts and src/api/__tests__/request-bodies.test.ts prove no request body, query key, persisted cache entry or log line carries it.',
  },
]);
