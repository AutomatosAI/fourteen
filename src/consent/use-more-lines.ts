// The week ahead's lines on Today wired to the phone (more-lines.ts): the person as the server knows
// them, and "Not now" in the encrypted store. Tests never import this file: they test more-lines.ts.

import { keptEntry, useKept } from '../lib/use-kept';
import { useMe } from '../onboarding/use-me';
import {
  MORE_LINES_DECLINED,
  MORE_LINES_FIRST,
  MORE_LINES_STORAGE_KEY,
  MoreLinesMemorySchema,
  showsMoreLines,
} from './more-lines';

const moreLinesEntry = keptEntry(MORE_LINES_STORAGE_KEY, MoreLinesMemorySchema, MORE_LINES_FIRST);

const decline = () => moreLinesEntry.set(MORE_LINES_DECLINED);

export type MoreLines = Readonly<{
  shown: boolean;
  /** The wording the person agreed to last. */
  agreed: string | null;
  decline: () => void;
}>;

export function useMoreLines(): MoreLines {
  const consent = useMe().data?.consent;
  const memory = useKept(moreLinesEntry);
  return { shown: showsMoreLines(consent, memory), agreed: consent?.version ?? null, decline };
}
