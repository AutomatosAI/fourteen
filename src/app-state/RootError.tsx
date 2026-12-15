// The root's error screen: what expo-router shows when the root layout or anything in it throws
// while rendering (app/_layout.tsx exports it as the root's ErrorBoundary). The theme may be what
// threw, so it brings its own style (the default look, the phone's appearance) and reads nothing
// from the store. It hides the launch screen, logs the error and reuses the app's ErrorState: the
// error in the app's own words, and Try again, which renders the root again.

import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Appearance, StyleSheet, View } from 'react-native';

import { logger } from '../lib/logger';
import { launchScreen } from '../styles/ground/launch-screen-native';
import { StyleContext } from '../styles/provider/context';
import { resolveStyle } from '../styles/provider/resolve';
import { DEFAULT_LOOK } from '../styles/tokens';
import { ErrorState } from '../ui/ErrorState';

export function RootError({ error, retry }: ErrorBoundaryProps) {
  const style = useMemo(
    () =>
      resolveStyle({
        look: DEFAULT_LOOK,
        scheme: 'system',
        systemScheme: Appearance.getColorScheme(),
        reduceMotion: false,
      }),
    [],
  );
  useEffect(() => {
    launchScreen.hide();
    logger.error('[root] the app could not open', error);
  }, [error]);
  return (
    <StyleContext.Provider value={style}>
      <View style={[styles.root, { backgroundColor: style.tokens.colours.background }]}>
        <ErrorState error={error} onRetry={() => void retry()} />
      </View>
    </StyleContext.Provider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center' },
});
