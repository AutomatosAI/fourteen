// The lines of the wording 2027-06 a person has not agreed to, drawn in the place of what a sheet
// showed, so there is never a second sheet over the first. Agreeing carries on with what was asked.

import { View } from 'react-native';

import { HealthConsentStep } from '../consent/HealthConsentStep';
import type { MoreFirst } from '../consent/MoreFirst';
import { useMe } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { GROUP_DINNERS_WORDING_COPY } from './strings';

export function AddedLines({ more }: { readonly more: MoreFirst }) {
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
        words={GROUP_DINNERS_WORDING_COPY}
        onAgreed={onAgreed}
        onClose={close}
      />
    </View>
  );
}
