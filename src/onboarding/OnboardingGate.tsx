// The onboarding gate (the brief's order: consent → the name → start or join → the five places),
// under the signed-in gate (app/(app)/_layout.tsx). Thin wiring over gate.ts: it reads the person
// (GET /v1/me, the first call once signed in), then renders the screens for a path the person's
// step allows and otherwise sends them where the step says. A screen the step does not allow is
// never mounted, so before the person agrees nothing but the consent screen can send anything.
// While the person is read for the first time: loading; if the server cannot be reached: the
// offline state with Try again; any other failure: its kind's words with Try again. Once read, a
// later failed refresh keeps the last answer. It also watches the person's group
// (src/leaving/use-no-longer-in.ts): a group the phone saw that the server no longer answers is
// cleared from the phone, and start or join says "You're no longer in {group}.".

import { Redirect, usePathname } from 'expo-router';
import CloudOff from 'lucide-react-native/icons/cloud-off';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { isApiError } from '../api/errors';
import { GateLoading } from '../app-state/GateStates';
import { useWatchGroup } from '../leaving/use-no-longer-in';
import { pendingInvite } from '../navigation/pending-invite';
import { EmptyState, ErrorState, Screen, UI_COPY } from '../ui';
import { gateView } from './gate';
import { GATE_COPY } from './strings';
import { useMe } from './use-me';

function GateFailed({ error, onRetry }: { readonly error: unknown; readonly onRetry: () => void }) {
  const offline = isApiError(error) && error.kind === 'network';
  return (
    <Screen>
      <View style={styles.centre}>
        {offline ? (
          <EmptyState
            icon={CloudOff}
            title={GATE_COPY.offlineTitle}
            message={GATE_COPY.offlineMessage}
            action={{ label: UI_COPY.retry, onPress: onRetry }}
          />
        ) : (
          <ErrorState error={error} onRetry={onRetry} />
        )}
      </View>
    </Screen>
  );
}

export function OnboardingGate({ children }: { readonly children: ReactNode }) {
  const me = useMe();
  const path = usePathname();
  useWatchGroup(me.data);
  const view = gateView({ me: me.data, failed: me.isError, path, pendingInvite: pendingInvite() });
  switch (view.kind) {
    case 'show':
      return children;
    case 'go':
      return <Redirect href={view.href} />;
    case 'failed':
      return <GateFailed error={me.error} onRetry={() => void me.refetch()} />;
    default:
      return <GateLoading />;
  }
}

const styles = StyleSheet.create({
  centre: { flexGrow: 1, justifyContent: 'center' },
});
