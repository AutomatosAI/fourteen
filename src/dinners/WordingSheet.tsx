// The wording that names the dinners ("2027-05", PRD-004 section 9), asked for before the first ask
// or keep by a person who has not agreed to it: only the lines they have not seen
// (src/consent/HealthConsentStep.tsx). Agreeing carries on with what they asked for; Not now changes
// nothing and sends nothing.

import { View } from 'react-native';

import { HealthConsentStep } from '../consent/HealthConsentStep';
import { MORE_VERSION } from '../consent/strings';
import { useTokens } from '../styles/theme';
import { Sheet } from '../ui';

export type WordingSheetProps = Readonly<{
  visible: boolean;
  /** The wording on record for the person (GET /v1/me `consent.version`). */
  agreed: string | null;
  onAgreed: () => void;
  onClose: () => void;
}>;

export function WordingSheet({ visible, agreed, onAgreed, onClose }: WordingSheetProps) {
  const { spacing } = useTokens();
  return (
    <Sheet visible={visible} onClose={onClose}>
      <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
        {visible ? (
          <HealthConsentStep
            agreed={agreed}
            version={MORE_VERSION}
            onAgreed={onAgreed}
            onClose={onClose}
          />
        ) : null}
      </View>
    </Sheet>
  );
}
