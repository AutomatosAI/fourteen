// The signed-in group: every screen here opens only through the two gates. The signed-in gate
// (src/app-state/AppGate.tsx, its decision in gate.ts): signed out → /welcome; signed in on
// Fourteen's own Clerk application → the one API client over the Clerk session. Then the onboarding
// gate (src/onboarding/OnboardingGate.tsx, its decision in gate.ts there): consent → the name →
// start or join → the five places, reading GET /v1/me first.
import { Stack } from 'expo-router';

import { AppGate } from '../../src/app-state/AppGate';
import { OnboardingGate } from '../../src/onboarding/OnboardingGate';

const SCREEN_OPTIONS = Object.freeze({ headerShown: false });

export default function AppLayout() {
  return (
    <AppGate>
      <OnboardingGate>
        <Stack screenOptions={SCREEN_OPTIONS} />
      </OnboardingGate>
    </AppGate>
  );
}
