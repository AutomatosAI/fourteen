// What the pint sheet does once a press has answered (C-09; US-115): only a press that went opens
// Auto's thread and closes the sheet. Anything else keeps the sheet open with words that say why,
// so a press that did not go never looks like it worked: Auto still answering (`busy`, from
// src/coaches/turns.ts, or no person yet) has its own words, and a refusal says nothing was sent.
// Pure.

import type { SendResult } from '../coaches/turns';
import { PINT_COPY } from './strings';

export type PintOutcome = Readonly<{ kind: 'open' }> | Readonly<{ kind: 'stay'; words: string }>;

export function pintOutcome(result: SendResult): PintOutcome {
  switch (result.kind) {
    case 'sent':
      return { kind: 'open' };
    case 'busy':
      return { kind: 'stay', words: PINT_COPY.busy };
    default:
      return { kind: 'stay', words: PINT_COPY.failed };
  }
}
