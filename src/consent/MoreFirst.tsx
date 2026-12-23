// What needs a wording that came later (late-wordings.ts) asked for in its place: the lines the
// person has not agreed to are shown first (HealthConsentStep), in a sheet, and agreeing carries on
// with what they had asked for. The week ahead's ("2027-05") unless another is named: training
// together and a group's dinners name SHARED_WORDING. `first` runs it at once for a person who has
// agreed; `ask` shows the lines whatever this phone holds, for the server's 403. Not now forgets what
// was asked and changes nothing.

import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { Sheet } from '../ui';
import { HealthConsentStep } from './HealthConsentStep';
import {
  asksFirst,
  isRefusalFor,
  MORE_WORDING,
  SHARED_WORDING,
  type LateWording,
} from './late-wordings';
import type { AddedLinesCopy } from './strings';

/** The server refused for want of the week ahead's wording. */
export function isMoreRefusal(error: unknown): boolean {
  return isRefusalFor(MORE_WORDING, error);
}

/** The server refused for want of training together's and a group's dinners' wording. */
export function isSharedRefusal(error: unknown): boolean {
  return isRefusalFor(SHARED_WORDING, error);
}

type Waiting = Readonly<{ run: () => void }>;

export type MoreFirst = Readonly<{
  wording: LateWording;
  /** Runs it now, or once the person has agreed. */
  first: (run: () => void) => void;
  /** Shows the lines, then runs it. */
  ask: (run: () => void) => void;
  waiting: Waiting | null;
  close: () => void;
}>;

export function useMoreFirst(wording: LateWording = MORE_WORDING): MoreFirst {
  const consent = useMe().data?.consent;
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const ask = useCallback((run: () => void) => setWaiting({ run }), []);
  const close = useCallback(() => setWaiting(null), []);
  const needed = asksFirst(wording, consent);
  const first = useCallback((run: () => void) => (needed ? ask(run) : run()), [needed, ask]);
  return { wording, first, ask, waiting, close };
}

export type MoreFirstSheetProps = Readonly<{
  more: MoreFirst;
  /** What it says round the lines; the sheets' own ("Agree and turn it on") unless named. */
  words?: AddedLinesCopy;
}>;

/**
 * The lines on their own, for a sheet that shows something else after them: iOS does not open a
 * second sheet while the first is still closing, so what follows must be drawn in the same one.
 */
export function MoreFirstLines({ more, words }: MoreFirstSheetProps) {
  const { spacing } = useTokens();
  const agreed = useMe().data?.consent.version ?? null;
  const { waiting, close } = more;
  if (waiting === null) return null;
  const onAgreed = () => {
    close();
    waiting.run();
  };
  return (
    <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
      <HealthConsentStep
        agreed={agreed}
        version={more.wording.version}
        words={words}
        onAgreed={onAgreed}
        onClose={close}
      />
    </View>
  );
}

/** The lines in a sheet of their own, where nothing asked for opens another. */
export function MoreFirstSheet({ more, words }: MoreFirstSheetProps) {
  return (
    <Sheet visible={more.waiting !== null} onClose={more.close}>
      <MoreFirstLines more={more} words={words} />
    </Sheet>
  );
}
