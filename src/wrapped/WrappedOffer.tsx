// Where the picture of the week is offered (PRD-004 US-407; offer.ts says when): a card on Today from
// the round-up on the week's last day, and a button on Me any day. Each opens the same sheet. With
// no week, or a Today read on an earlier day, neither shows.

import Share2 from 'lucide-react-native/icons/share-2';
import { useState } from 'react';
import { View } from 'react-native';

import { useTokens } from '../styles/theme';
import type { Today } from '../today/schemas';
import { useNow } from '../today/use-today';
import { Button, Card, Text } from '../ui';
import { wrappedOffer } from './offer';
import { WRAPPED_COPY } from './strings';
import { WrappedSheet } from './WrappedSheet';

export type WrappedOfferProps = Readonly<{
  today: Today;
  now: number;
  /** When the phone read this Today from the server. */
  readAt: number;
}>;

/** Today's card, from the round-up on. */
export function WrappedCard({ today, now, readAt }: WrappedOfferProps) {
  const { spacing } = useTokens();
  const [open, setOpen] = useState(false);
  const offer = wrappedOffer(today, now, readAt);
  if (today.week === null || offer === null || !offer.onToday) return null;
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="title" level={4} accessibilityRole="header">
          {WRAPPED_COPY.title}
        </Text>
        <Text level={4} tone="muted">
          {WRAPPED_COPY.todayBody}
        </Text>
        <Button label={WRAPPED_COPY.open} icon={Share2} onPress={() => setOpen(true)} fullWidth />
      </View>
      <WrappedSheet
        visible={open}
        week={today.week}
        doingDry={today.dry.doing}
        finished={offer.finished}
        onClose={() => setOpen(false)}
      />
    </Card>
  );
}

/** Me's button, any day there is a week. */
export function ShareYourWeek({ today, readAt }: Omit<WrappedOfferProps, 'now'>) {
  const now = useNow();
  const [open, setOpen] = useState(false);
  const offer = wrappedOffer(today, now, readAt);
  if (today.week === null || offer === null) return null;
  return (
    <>
      <Button
        label={offer.finished ? WRAPPED_COPY.title : WRAPPED_COPY.soFarTitle}
        icon={Share2}
        variant="outline"
        onPress={() => setOpen(true)}
        fullWidth
      />
      <WrappedSheet
        visible={open}
        week={today.week}
        doingDry={today.dry.doing}
        finished={offer.finished}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
