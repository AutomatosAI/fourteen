// The signed-out group: loading while Clerk reads its stored client, home once a session is active
// (a returning user, or a sign-in that just completed), otherwise the first run and the sign-up screens
// (welcome, who it's for, sign-up). While the phone keeps the store's "under 18" (US-309,
// src/age), every one of them gives way to "Fourteen is for 18 and over". Mounted only
// under AuthRoot with a key configured, so useAuthSession() always has a session to read.
import { Redirect, Stack, usePathname } from 'expo-router';

import { useUnder18 } from '../../src/age/use-age';
import { useAuthSession } from '../../src/auth/AuthRoot';
import { routes } from '../../src/navigation/routes';
import { useStackOptions } from '../../src/styles/ground/use-ground';
import { LoadingState, Screen } from '../../src/ui';

const SCREEN_OPTIONS = Object.freeze({ headerShown: false });

export default function AuthLayout() {
  const { isLoaded, isSignedIn } = useAuthSession();
  const options = useStackOptions(SCREEN_OPTIONS);
  const under18 = useUnder18();
  const pathname = usePathname();
  if (!isLoaded) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }
  if (isSignedIn) return <Redirect href={routes.home} />;
  if (under18 && pathname !== routes.adultsOnly) return <Redirect href={routes.adultsOnly} />;
  return <Stack screenOptions={options} />;
}
