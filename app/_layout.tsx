// Root layout — the app shell's providers around the router's Stack: the gesture and safe-area
// roots, the reinstall check (InstallGate: nothing that reads the keychain or the encrypted store
// mounts before it is done, KC9), the theme, the one toast, the one query cache and the sign-in
// root (Fourteen's own Clerk application). The cache's persister attaches in the signed-in gate
// (app/(app)/_layout.tsx), keyed to the person signed in, because the saved cache belongs to one
// person (src/app-state/query-root.tsx). The template also started crash reporting, swept the voice
// cache and slotted its style sync and edge screens here; Fourteen has none of them. The launch
// screen is held here, at module scope, and stays up until the theme has set the root view to the
// chosen look's page (src/styles/theme.tsx), so no frame shows another; the stack's own ground is
// that page too. Holding it also starts a fallback that hides it after a few seconds whatever
// happened (src/styles/ground/launch-screen.ts), and a throw anywhere in the root shows the root's
// error screen, which hides it too (ErrorBoundary below).
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { QueryRoot } from '../src/app-state/query-root';
import { RootError } from '../src/app-state/RootError';
import { AuthRoot } from '../src/auth/AuthRoot';
import { InstallGate } from '../src/session/InstallGate';
import { launchScreen } from '../src/styles/ground/launch-screen-native';
import { useStackOptions } from '../src/styles/ground/use-ground';
import { ThemeProvider } from '../src/styles/theme';
import { ToastProvider } from '../src/ui';

const SCREEN_OPTIONS = Object.freeze({ headerShown: false });

launchScreen.hold();

/** A throw while the root renders: a screen that can be read, and the launch screen gone. */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  return <RootError {...props} />;
}

/** The root stack, on the look's page (inside the theme). */
function RootStack() {
  return <Stack screenOptions={useStackOptions(SCREEN_OPTIONS)} />;
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <InstallGate>
          <ThemeProvider>
            <ToastProvider>
              <QueryRoot>
                <AuthRoot>
                  <RootStack />
                </AuthRoot>
              </QueryRoot>
            </ToastProvider>
          </ThemeProvider>
        </InstallGate>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
