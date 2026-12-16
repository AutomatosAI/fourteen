// Your targets (C-07; PUT /v1/me/targets): sessions a week, 1 to 7 ("Only you": the contract's
// table, src/sharing/who-sees.ts), and the dry days switch ("The group sees this" while Dry days
// is shared, else "Only you"). The onboarding gate's step once the person has a group and no
// targets (no Back: it is a step), and Me's row later (with Back). Done saves; the gate then moves
// on (to the Health ask when the ask policy offers it, else Today), or Back returns to Me. The
// Weight row (US-109) is the phone's own: it takes effect at once, and kilos are never sent (only a
// percent, if the person chooses Share as percent: src/weight-share/).

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { queryKeys } from '../api/query-keys';
import { useApiClient } from '../app-state/session';
import { useGroup } from '../group/use-group';
import { offerHealthAsk } from '../health/memory';
import { healthMemory } from '../health/use-health';
import { useOneAtATime } from '../lib/one-at-a-time';
import { routes } from '../navigation/routes';
import { useGoBack } from '../navigation/use-go-back';
import { FlowScreen } from '../onboarding/FlowScreen';
import type { Me } from '../onboarding/me';
import { useMe, useRefreshPerson } from '../onboarding/use-me';
import { useTokens } from '../styles/theme';
import { Button, Card, IconButton, SwitchRow, Text, useAnnounce, useToast } from '../ui';
import { WhoSees } from '../today/WhoSees';
import { useWhoSees } from '../sharing/use-who-sees';
import { whoSees } from '../sharing/who-sees';
import { useRefreshDays } from '../today/use-today';
import { DrinksChoice } from '../drinks/DrinksChoice';
import { WeightChoice } from '../weight-share/WeightChoice';
import { TARGETS_COPY } from './strings';
import * as rules from './targets';

function useSaveTargets(onSaved: () => void) {
  const client = useApiClient();
  const queryClient = useQueryClient();
  const refreshPerson = useRefreshPerson();
  const refreshDays = useRefreshDays();
  const toast = useToast();
  return useMutation({
    mutationFn: (targets: rules.Targets) => rules.saveTargets(client, targets),
    onSuccess: async (targets) => {
      queryClient.setQueryData<Me>(queryKeys.me(), (me) => (me ? { ...me, targets } : me));
      await Promise.all([refreshPerson(), refreshDays()]);
      onSaved();
    },
    onError: () => toast.show(TARGETS_COPY.saveFailed),
  });
}

function Sessions({ targets, onChange }: StepProps) {
  const { spacing } = useTokens();
  // The count is read in order when the step opens; only a change is told (VoiceOver).
  useAnnounce(TARGETS_COPY.sessionsValue(targets.sessionsAWeek), true, { changesOnly: true });
  return (
    <View style={{ gap: spacing.space3 }}>
      <View style={{ gap: spacing.space1 }}>
        <Text variant="title" level={5}>
          {TARGETS_COPY.sessions}
        </Text>
        <Text level={4} tone="muted">
          {TARGETS_COPY.sessionsDetail}
        </Text>
      </View>
      <View style={[styles.row, { gap: spacing.space4 }]}>
        <IconButton
          icon={Minus}
          accessibilityLabel={TARGETS_COPY.fewer}
          onPress={() => onChange(rules.fewer(targets))}
          disabled={!rules.canFewer(targets)}
          variant="outline"
          size="lg"
        />
        <Text
          variant="title"
          level={1}
          accessibilityLabel={TARGETS_COPY.sessionsValue(targets.sessionsAWeek)}
          accessibilityLiveRegion="polite"
        >
          {String(targets.sessionsAWeek)}
        </Text>
        <IconButton
          icon={Plus}
          accessibilityLabel={TARGETS_COPY.more}
          onPress={() => onChange(rules.more(targets))}
          disabled={!rules.canMore(targets)}
          variant="outline"
          size="lg"
        />
      </View>
      <WhoSees seen={whoSees('me.targets.sessionsAWeek', undefined)} />
    </View>
  );
}

type StepProps = {
  readonly targets: rules.Targets;
  readonly onChange: (targets: rules.Targets) => void;
};

export function TargetsScreen() {
  const router = useRouter();
  const me = useMe().data;
  const season = useGroup().data?.season ?? null;
  const { spacing } = useTokens();
  const seen = useWhoSees();
  const once = useOneAtATime();
  const [step] = useState(() => me?.targets === null);
  const [targets, setTargets] = useState(() => rules.startingTargets(me?.targets));
  const goBack = useGoBack(routes.me);
  const next = () =>
    offerHealthAsk(healthMemory.get(), Date.now()) ? routes.healthAsk : routes.home;
  const leave = () => (step ? router.replace(next()) : goBack());
  const save = useSaveTargets(leave);
  const done = () => once((settled) => save.mutate(targets, { onSettled: settled }));
  return (
    <FlowScreen
      title={TARGETS_COPY.title}
      lead={TARGETS_COPY.lead}
      back={!step}
      backFallback={routes.me}
      footer={<Button label={TARGETS_COPY.done} onPress={done} busy={save.isPending} fullWidth />}
    >
      <Card>
        <Sessions targets={targets} onChange={setTargets} />
      </Card>
      <Card>
        <View style={{ gap: spacing.space2 }}>
          <SwitchRow
            title={rules.dryTitle(season)}
            detail={TARGETS_COPY.dryDetail}
            value={targets.dry}
            onChange={(dry) => setTargets({ ...targets, dry })}
          />
          <WhoSees seen={seen('me.targets.dry')} />
        </View>
      </Card>
      {targets.dry ? <DrinksChoice /> : null}
      <WeightChoice />
    </FlowScreen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
