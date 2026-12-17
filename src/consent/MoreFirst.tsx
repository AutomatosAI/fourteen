// What needs the week ahead's wording ("2027-05", PRD-004 section 9) asked for in its place: the
// lines the person has not agreed to are shown first (HealthConsentStep), in a sheet, and agreeing
// carries on with what they had asked for. `first` runs it at once for a person who has agreed;
// `ask` shows the lines whatever this phone holds, for the server's 403 more_consent_required. Not
// now forgets what was asked and changes nothing.

import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { isApiError } from '../api/errors';
import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { Sheet } from '../ui';
import { HealthConsentStep } from './HealthConsentStep';
import { needsMoreConsent } from './health';
import { MORE_VERSION, type AddedLinesCopy } from './strings';

/** The server refused for want of the wording. */
export function isMoreRefusal(error: unknown): boolean {
  return isApiError(error) && error.code === 'more_consent_required';
}

type Waiting = Readonly<{ run: () => void }>;

export type MoreFirst = Readonly<{
  /** Runs it now, or once the person has agreed. */
  first: (run: () => void) => void;
  /** Shows the lines, then runs it. */
  ask: (run: () => void) => void;
  waiting: Waiting | null;
  close: () => void;
}>;

export function useMoreFirst(): MoreFirst {
  const consent = useMe().data?.consent;
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const ask = useCallback((run: () => void) => setWaiting({ run }), []);
  const close = useCallback(() => setWaiting(null), []);
  const needed = consent === undefined || needsMoreConsent(consent);
  const first = useCallback((run: () => void) => (needed ? ask(run) : run()), [needed, ask]);
  return { first, ask, waiting, close };
}

export type MoreFirstSheetProps = Readonly<{
  more: MoreFirst;
  /** What it says round the lines; the sheets' own ("Agree and turn it on") unless named. */
  words?: AddedLinesCopy;
}>;

export function MoreFirstSheet({ more, words }: MoreFirstSheetProps) {
  const { spacing } = useTokens();
  const agreed = useMe().data?.consent.version ?? null;
  const { waiting, close } = more;
  const onAgreed = () => {
    close();
    waiting?.run();
  };
  return (
    <Sheet visible={waiting !== null} onClose={close}>
      <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
        {waiting === null ? null : (
          <HealthConsentStep
            agreed={agreed}
            version={MORE_VERSION}
            words={words}
            onAgreed={onAgreed}
            onClose={close}
          />
        )}
      </View>
    </Sheet>
  );
}
