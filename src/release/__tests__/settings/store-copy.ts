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

/** True negatives: the exact text, where it is, the rule it trips and why it keeps the rule. None. */
export const ALLOWED: readonly AllowedCopy[] = frozen([]);
