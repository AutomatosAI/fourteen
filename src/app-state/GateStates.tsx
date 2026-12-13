// The gate's whole-screen state (AppGate.tsx; the decision is gate.ts): loading while Clerk reads
// what it holds. There is nothing else to wait for: launch makes no server call, and a session that
// ends sends the person back to the sign-in screen. And Sign out, the button Settings shows (app
// standard 8.4). The template's error, paused, lost-workspace and not-running states went with the
// launch calls that could end in them.

import { StyleSheet, View } from 'react-native';

import { Button, LoadingState, Screen } from '../ui';
import { useSignOut } from './use-sign-out';

/** Sign out: the one clearing, then the sign-in screen (use-sign-out.ts). */
export function SignOutButton() {
  const { signOut, busy, label } = useSignOut();
  return <Button label={label} onPress={signOut} busy={busy} variant="outline" fullWidth />;
}

export function GateLoading({ label }: { readonly label?: string }) {
  return (
    <Screen>
      <View style={styles.centre}>
        <LoadingState label={label} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centre: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
});
