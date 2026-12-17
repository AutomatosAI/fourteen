// The week ahead's lines as a card on Today, once, for a person already in (PRD-004 section 9): the
// consent step's own lines and calls (HealthConsentStep) in words of its own, since agreeing here
// turns no switch on. Once agreed, the person is read again and the card goes; Not now is kept on
// the phone (use-more-lines.ts).

import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import { Card } from '../ui';
import { HealthConsentStep } from './HealthConsentStep';
import { MORE_CARD_COPY, MORE_VERSION } from './strings';

/** Reading the person again takes the card away (HealthConsentStep does it): nothing is left to do. */
const agreedAlready = () => undefined;

export type MoreLinesCardProps = Readonly<{
  agreed: string | null;
  onNotNow: () => void;
}>;

export function MoreLinesCard({ agreed, onNotNow }: MoreLinesCardProps) {
  const { spacing } = useTokens();
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        <HealthConsentStep
          agreed={agreed}
          version={MORE_VERSION}
          words={MORE_CARD_COPY}
          onAgreed={agreedAlready}
          onClose={onNotNow}
        />
      </View>
    </Card>
  );
}
