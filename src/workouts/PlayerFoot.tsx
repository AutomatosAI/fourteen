// The player's and the finish's bar at the foot (ui/Foot.tsx): its keys, over the phone's own bottom
// edge, where the bar's fill carries on. The bar reaches across; the keys on a wide screen are no
// wider than a form (the iPad standard, T5).

import type { ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Reading } from '../layout/Reading';
import { useTokens } from '../styles/theme';
import { Foot } from '../ui/Foot';

export function PlayerFoot({ children }: { readonly children: ReactNode }) {
  const { spacing } = useTokens();
  const { bottom } = useSafeAreaInsets();
  return (
    <Foot style={{ paddingBottom: Math.max(bottom, spacing.space4) }}>
      <Reading width="form" style={{ gap: spacing.space3 }}>
        {children}
      </Reading>
    </Foot>
  );
}
