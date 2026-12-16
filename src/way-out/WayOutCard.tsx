// The way-out card under Auto's reply in the private thread with Auto, and nowhere else (PRD-003
// US-306). Fixed words, no AI caption (strings.ts). "Step back": Step back opens its sheet here, the
// one Settings has (src/sharing/StepBackRow.tsx; what the group sees, in Settings, until the
// switches are read), and the card goes when the sheet closes; Leave the group opens Group settings;
// Not now closes it. Both are about the group on screen, named when the person is in several
// (PRD-003 US-301); nothing of any group goes into the thread. The offer: Have a look opens the
// other app's store page through the checked way (src/navigation/open-page.ts openStorePage), Not
// now rests it for 90 days. When the store does not open, the card says so and stays. The card
// appears under a reply, so its words are told to VoiceOver and TalkBack. Nothing about it is sent
// or logged (use-way-out.ts).

import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ThreadEntry } from '../coaches/thread';
import type { Passing } from '../coaches/turns';
import { useMyGroups } from '../group/use-on-screen';
import { openStorePage } from '../navigation/open-page';
import { routes } from '../navigation/routes';
import { StepBackSheet, useStepBackOffered } from '../sharing/StepBackRow';
import { useTokens } from '../styles/theme';
import { Button, Card, Text, useAnnounce } from '../ui';
import type { WayOutCard as Shown } from './decide';
import { WAY_OUT_COPY } from './strings';
import { PHONE, useWayOut } from './use-way-out';

const LINE_LEVEL = 4;

type Close = (notNow: boolean) => void;

function StepBack({ close }: { readonly close: Close }) {
  const router = useRouter();
  const { onScreen, several } = useMyGroups();
  const named = several ? (onScreen?.name ?? null) : null;
  const offered = useStepBackOffered();
  const [sheet, setSheet] = useState(false);
  const words = named === null ? WAY_OUT_COPY.stepBack : WAY_OUT_COPY.stepBackFrom(named);
  useAnnounce(words);
  const open = (route: string) => {
    close(false);
    router.push(route);
  };
  return (
    <>
      <Text level={LINE_LEVEL} accessibilityLiveRegion="polite">
        {words}
      </Text>
      <Buttons>
        <Button
          label={WAY_OUT_COPY.stepBackButton}
          onPress={() => (offered ? setSheet(true) : open(routes.sharing))}
        />
        <Button
          label={named === null ? WAY_OUT_COPY.leave : WAY_OUT_COPY.leaveNamed(named)}
          variant="outline"
          onPress={() => open(routes.groupSettings)}
        />
        <Button label={WAY_OUT_COPY.notNow} variant="ghost" onPress={() => close(true)} />
      </Buttons>
      <StepBackSheet visible={sheet} onClose={() => close(false)} />
    </>
  );
}

function Offer({
  card,
  close,
}: {
  readonly card: Extract<Shown, { kind: 'offer' }>;
  readonly close: Close;
}) {
  const [failed, setFailed] = useState(false);
  const words = WAY_OUT_COPY.offer(card.name);
  useAnnounce(failed ? WAY_OUT_COPY.storeDidNotOpen : words);
  const look = () => {
    setFailed(false);
    void openStorePage(card.address, PHONE).then((opened) =>
      opened ? close(false) : setFailed(true),
    );
  };
  return (
    <>
      <Text level={LINE_LEVEL} accessibilityLiveRegion="polite">
        {words}
      </Text>
      {failed ? (
        <Text level={5} tone="muted" accessibilityLiveRegion="polite">
          {WAY_OUT_COPY.storeDidNotOpen}
        </Text>
      ) : null}
      <Buttons>
        <Button label={WAY_OUT_COPY.haveALook} onPress={look} />
        <Button label={WAY_OUT_COPY.notNow} variant="ghost" onPress={() => close(true)} />
      </Buttons>
    </>
  );
}

function Buttons({ children }: { readonly children: ReactNode }) {
  const { spacing } = useTokens();
  return <View style={[styles.buttons, { gap: spacing.space2 }]}>{children}</View>;
}

export type WayOutCardProps = {
  readonly entries: readonly ThreadEntry[];
  readonly passing: readonly Passing[];
  readonly streaming: boolean;
};

export function WayOutCard(props: WayOutCardProps) {
  const { spacing } = useTokens();
  const { card, close } = useWayOut(props);
  if (card === null) return null;
  return (
    <Card>
      <View style={{ gap: spacing.space3 }}>
        {card.kind === 'stepBack' ? (
          <StepBack close={close} />
        ) : (
          <Offer card={card} close={close} />
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', flexWrap: 'wrap' },
});
