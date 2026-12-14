// The next morning's follow-up on Today (US-115; docs/api.md, The next morning): when the person
// pressed the pint button yesterday and has not answered, the app asks its own question, with no AI
// caption. "Tell Auto" opens Auto's thread; either answer acknowledges it (DELETE
// /v1/pint/follow-up), and Today is read again. It says who sees it ("Only you", Today's `pint`).

import { useRouter } from 'expo-router';
import { View } from 'react-native';

import { threadPath } from '../coaches/coaches';
import { useWhoSees } from '../sharing/use-who-sees';
import { useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Button, Card, Text } from '../ui';
import { PINT_COPY } from './strings';
import { useAcknowledgeFollowUp } from './use-pint';

export function FollowUpCard({ waiting }: { readonly waiting: boolean }) {
  const { spacing } = useTokens();
  const router = useRouter();
  const acknowledge = useAcknowledgeFollowUp();
  const seen = useWhoSees();
  if (!waiting) return null;
  const tellAuto = () => {
    acknowledge.mutate();
    router.navigate(threadPath('auto'));
  };
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={4}>
          {PINT_COPY.followUpTitle}
        </Text>
        <WhoSees seen={seen('today.pint')} />
        <Text level={4}>{PINT_COPY.followUpBody}</Text>
        <Button label={PINT_COPY.followUpTold} onPress={tellAuto} />
        <Button
          label={PINT_COPY.followUpDismiss}
          variant="ghost"
          onPress={() => acknowledge.mutate()}
          busy={acknowledge.isPending}
        />
      </View>
    </Card>
  );
}
