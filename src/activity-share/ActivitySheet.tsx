// The sheet before steps or distance is shared with the group: the figure the group would see, read
// from the store just now ("41,300 steps so far this week"), what it is and is not (a week's total
// only; never the score, the crown or the coaches; never sleep, heart rate or weight), then Share.
// A person without the wording that names it ("2027-04") is first shown only the lines they have not
// agreed to (HealthConsentStep); agreeing turns on only this switch, Not now changes nothing. A 403
// activity_consent_required from the server shows the same step. Nothing is offered without a figure
// or before the season's first week, and it says why.

import { useState } from 'react';
import { View } from 'react-native';

import type { ActivityKind } from '../boards/schemas';
import { HealthConsentStep } from '../consent/HealthConsentStep';
import { ACTIVITY_VERSION } from '../consent/strings';
import { STORE_NAME } from '../health/strings';
import { useHealthPort } from '../health/use-health';
import { kilometres, wholeNumber } from '../health-more/words';
import { useTokens } from '../styles/theme';
import { WhoSees } from '../today/WhoSees';
import { Button, Card, Sheet, Text } from '../ui';
import { ACTIVITY_KIND_COPY, ACTIVITY_SHARE_COPY } from './strings';
import { usePreviewTotal, type ActivityActions, type ActivityGroup } from './use-activity-share';

const LINE_LEVEL = 4;

const figureOf = (kind: ActivityKind, total: number) =>
  ACTIVITY_KIND_COPY[kind].figure(kind === 'steps' ? wholeNumber(total) : kilometres(total));

type Read = ReturnType<typeof usePreviewTotal>;

function Preview(props: {
  readonly kind: ActivityKind;
  readonly group: ActivityGroup;
  readonly read: Read;
}) {
  const { spacing } = useTokens();
  const store = STORE_NAME[useHealthPort().source];
  const { read } = props;
  if (props.group.week === null)
    return <Text level={LINE_LEVEL}>{ACTIVITY_SHARE_COPY.noWeek}</Text>;
  if (read.state === 'reading')
    return <Text level={LINE_LEVEL}>{ACTIVITY_SHARE_COPY.reading}</Text>;
  if (read.total === null)
    return <Text level={LINE_LEVEL}>{ACTIVITY_KIND_COPY[props.kind].cannotRead(store)}</Text>;
  return (
    <Card>
      <View style={{ gap: spacing.space2 }}>
        <Text variant="eyebrow" tone="muted">
          {ACTIVITY_SHARE_COPY.previewHead}
        </Text>
        <Text variant="title" level={4}>
          {figureOf(props.kind, read.total)}
        </Text>
        <WhoSees seen="group" />
      </View>
    </Card>
  );
}

function Ask(props: {
  readonly kind: ActivityKind;
  readonly group: ActivityGroup;
  readonly actions: ActivityActions;
  readonly onShare: () => void;
  readonly onClose: () => void;
}) {
  const words = ACTIVITY_KIND_COPY[props.kind];
  const read = usePreviewTotal(props.kind, props.group.week);
  const ready = props.group.week !== null && read.state === 'read' && read.total !== null;
  return (
    <>
      <Text variant="title" level={3} accessibilityRole="header">
        {words.sheetTitle}
      </Text>
      {props.group.groupName === null ? null : (
        <Text level={LINE_LEVEL}>{ACTIVITY_SHARE_COPY.forGroup(props.group.groupName)}</Text>
      )}
      <Text level={LINE_LEVEL}>{words.lead}</Text>
      <Preview kind={props.kind} group={props.group} read={read} />
      <Text level={LINE_LEVEL} tone="muted">
        {ACTIVITY_SHARE_COPY.noScore}
      </Text>
      <Button
        label={words.turnOn}
        onPress={props.onShare}
        busy={props.actions.busy}
        disabled={!ready}
        fullWidth
      />
      <Button
        label={ACTIVITY_SHARE_COPY.notNow}
        variant="ghost"
        onPress={props.onClose}
        fullWidth
      />
    </>
  );
}

export function ActivitySheet({
  group,
  actions,
}: {
  readonly group: ActivityGroup;
  readonly actions: ActivityActions;
}) {
  const { spacing } = useTokens();
  const [consenting, setConsenting] = useState(false);
  const kind = actions.asking;
  const close = () => {
    setConsenting(false);
    actions.closeAsk();
  };
  const turnOn = () => {
    if (kind === null) return;
    void actions.turnOn(kind).then((outcome) => {
      if (outcome === 'consent') setConsenting(true);
      if (outcome === 'on') close();
    });
  };
  const share = () => (group.needsConsent ? setConsenting(true) : turnOn());
  const agreed = () => {
    setConsenting(false);
    turnOn();
  };
  return (
    <Sheet visible={kind !== null} onClose={close}>
      <View style={{ gap: spacing.space3, padding: spacing.space4 }}>
        {kind === null ? null : consenting ? (
          <HealthConsentStep
            agreed={group.agreed}
            version={ACTIVITY_VERSION}
            onAgreed={agreed}
            onClose={close}
          />
        ) : (
          <Ask kind={kind} group={group} actions={actions} onShare={share} onClose={close} />
        )}
      </View>
    </Sheet>
  );
}
