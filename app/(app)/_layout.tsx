// The signed-in group: every screen here opens only through the gate (src/app-state/AppGate.tsx,
// its decision in gate.ts): signed out → /sign-in; signed in on Fourteen's own Clerk application →
// these screens, with the one API client over the Clerk session. The template's gate went on to
// discovery, the workspace bootstrap, the consent sheet, push and the brief here; Fourteen's
// launch makes no server call (TEMPLATE.md).
import { Stack } from 'expo-router';

import { AppGate } from '../../src/app-state/AppGate';

const SCREEN_OPTIONS = Object.freeze({ headerShown: false });

export default function AppLayout() {
  return (
    <AppGate>
      <Stack screenOptions={SCREEN_OPTIONS} />
    </AppGate>
  );
}
