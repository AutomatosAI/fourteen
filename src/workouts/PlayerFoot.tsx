// The player's and the finish's bar at the foot (ui/Foot.tsx): its keys, over the phone's own bottom
// edge, where the bar's fill carries on.

import type { ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTokens } from '../styles/theme';
import { Foot } from '../ui/Foot';

export function PlayerFoot({ children }: { readonly children: ReactNode }) {
  const { spacing } = useTokens();
  const { bottom } = useSafeAreaInsets();
  return (
    <Foot style={{ gap: spacing.space3, paddingBottom: Math.max(bottom, spacing.space4) }}>
      {children}
    </Foot>
  );
}
